import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, G, LinearGradient as SvgGradient, RadialGradient, Stop } from 'react-native-svg';
import { useReduceMotion } from '../home/homeMotion';
import { fetchLeaderboard, formatDuration, LeaderRow } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
import { BottomBar, card, CircleButton, Flame, font, Glyph, PrimaryButton, SoftButton, tint } from './ui';

/**
 * The result: one feeling per score (board result-moods-3d, 6 Dec).
 *   80% and up  "Nailed it!"   gold ring, the cap throws itself, sparkles
 *   50-79%      "Good effort"  the ring stops short of a gold mark at 80%
 *   under 50%   "Tough one"    calmer colour, slow fill, the cap slumps, then nods
 * The ring and the number are drawn here, so any score fills right. The cap is
 * a 3D render played once as an animated picture with a clear background
 * (assets/result; source Web App\GroupMate design\motion\result3d\char.js,
 * page result-clip.html): it looks at the number while the ring fills, then
 * reacts. Its last frame stays as a still. Everything here starts together
 * when the picture first draws. Reduce motion shows the end at once.
 *
 * Below: the sheet's own content (a chapter's test: TestReview), then the
 * friends on this quiz from the real leaderboard. "Again" opens a new quiz,
 * "Done" goes back. Under 80%, where it is offered, "Redo the 4 wrong ones" leads
 * (only those questions again) and Done sits beside it. "Up from 7" joins the
 * chips when this go beat the last one on the chapter.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  title: string;
  total: number;
  score: number;
  bestStreak: number;
  /** The clock ran out before the last question was answered. */
  timedOut: boolean;
  durationMs: number;
  /** Null while a new quiz is still saving: the friends card waits for it. */
  quizId: string | null;
  onBoard?: () => void;
  /** Left out for the daily review: there is no "make another" for it. */
  onAgain?: () => void;
  onDone: () => void;
  /**
   * Redo the 4 wrong ones: those questions again. Under 80% it is the main
   * button and Done moves to the left (board: Good effort, Tough one).
   */
  onFix?: () => void;
  /** The last go on the same chapter: an "Up from 7" chip when this one beat it. */
  previous?: { score: number; total: number } | null;
  /** The sheet's own content where there is no friends board (a chapter's test: TestReview). */
  children?: ReactNode;
  /** No buttons at the bottom: the sheet's content has them (StartScreen's "Save your score"). */
  noBar?: boolean;
};

/** "Up from 7" (same length), "Up from 60%" (another length); null unless this one is better. */
function upFrom(score: number, total: number, previous: { score: number; total: number } | null | undefined): string | null {
  if (!previous || previous.total <= 0 || total <= 0) return null;
  if (previous.total === total) return score > previous.score ? `Up from ${previous.score}` : null;
  const was = previous.score / previous.total;
  return score / total > was ? `Up from ${Math.round(was * 100)}%` : null;
}

const SHOWN = 3;

type Mood = 'great' | 'okay' | 'low';

const CLIP: Record<Mood, number> = {
  great: require('../../assets/result/great.webp'),
  okay: require('../../assets/result/okay.webp'),
  low: require('../../assets/result/low.webp'),
};
const LAST: Record<Mood, number> = {
  great: require('../../assets/result/great-end.webp'),
  okay: require('../../assets/result/okay-end.webp'),
  low: require('../../assets/result/low-end.webp'),
};

// The hero, in the board's pixels: 390 wide, y from the top of the safe area.
const HERO_H = 448;
const RING_Y = 214;
const R = 68;
const C = 2 * Math.PI * R;
const RING_BOX = 200;
/** The picture covers the hero's top 390 x 330 (546 x 462 pixels). */
const PIC_W = 390;
const PIC_H = 330;
const NO_PICTURE_MS = 700; // if the picture never draws, start anyway
/** Seconds: the last thing here (the sheet's rise) is done. */
const END = 3.2;

const ARC = Easing.bezier(0.2, 0.8, 0.3, 1);
const ARC_LOW = Easing.bezier(0.25, 0.7, 0.3, 1);
const SOFT = Easing.bezier(0.2, 0.8, 0.3, 1);

const MOODS: Record<
  Mood,
  {
    word: string;
    /** The ring fills (and the number counts) over these seconds. */
    fill: [number, number];
    ease: (x: number) => number;
    /** The picture plays this long, then its last frame stays. */
    clipMs: number;
    /** Headline, line under it, chips: each 0.1 s after the one before. */
    words: number;
    sheet: number;
    ground: [string, string, string];
    deco: [number, number];
    rail: [string, string];
    arc: [string, string];
    shine: number;
  }
> = {
  great: {
    word: 'Nailed it!',
    fill: [0.25, 1.4],
    ease: ARC,
    clipMs: 3100,
    words: 1.95,
    sheet: 2.4,
    ground: ['#6C80F6', '#7479EE', '#7A70E9'],
    deco: [0.07, 0.035],
    rail: ['#B7BDFF', '#8A91EE'],
    arc: ['#FFDA74', '#F2A516'],
    shine: 0.26,
  },
  okay: {
    word: 'Good effort',
    fill: [0.25, 1.4],
    ease: ARC,
    clipMs: 3300,
    words: 1.45,
    sheet: 2.4,
    ground: ['#6C80F6', '#7479EE', '#7A70E9'],
    deco: [0.07, 0.035],
    rail: ['#B7BDFF', '#8A91EE'],
    arc: ['#FFFFFF', '#D9D5FF'],
    shine: 0.3,
  },
  low: {
    word: 'Tough one',
    fill: [0.25, 1.95],
    ease: ARC_LOW,
    clipMs: 4100,
    words: 2.05,
    sheet: 2.5,
    ground: ['#5F70E4', '#5A62D6', '#5C59CB'],
    deco: [0.05, 0.025],
    rail: ['#A6ACF6', '#7B82E0'],
    arc: ['#F4F2FF', '#C9C4F4'],
    shine: 0.26,
  },
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function moodOf(score: number, total: number): Mood {
  const share = total > 0 ? score / total : 0;
  return share >= 0.8 ? 'great' : share >= 0.5 ? 'okay' : 'low';
}

/** The line under the headline: only what the numbers say. */
function subLine(mood: Mood, score: number, total: number): string {
  const missed = Math.max(0, total - score);
  if (mood === 'great') return missed === 0 ? 'Every one right' : `Only ${missed} ${missed === 1 ? 'mistake' : 'mistakes'}`;
  if (mood === 'okay') {
    const need = Math.max(1, Math.ceil(total * 0.8 - 1e-9) - score);
    return `${need} more for Nailed it`;
  }
  return `${missed} ${missed === 1 ? 'mistake' : 'mistakes'} to fix`;
}

export function QuizResult({
  topInset,
  bottomInset,
  title,
  total,
  score,
  bestStreak,
  timedOut,
  durationMs,
  quizId,
  onBoard,
  onAgain,
  onDone,
  onFix,
  previous,
  children,
  noBar,
}: Props) {
  const reduce = useReduceMotion();
  const mood = moodOf(score, total);
  const m = MOODS[mood];
  const missed = Math.max(0, total - score);
  // Under 80% the next step is the ones you missed; Done steps aside.
  const fixFirst = !!onFix && missed > 0 && mood !== 'great';

  // One clock for the whole hero, in seconds; it starts when the cap's picture first draws.
  const clock = useRef(new Animated.Value(0)).current;
  const [started, setStarted] = useState(false);
  const start = useCallback(() => setStarted(true), []);
  useEffect(() => {
    if (reduce) {
      clock.setValue(END);
      return;
    }
    const t = setTimeout(start, NO_PICTURE_MS);
    return () => clearTimeout(t);
  }, [reduce, clock, start]);
  useEffect(() => {
    if (!started || reduce) return;
    const anim = Animated.timing(clock, { toValue: END, duration: END * 1000, easing: Easing.linear, useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [started, reduce, clock]);

  const sheetIn = {
    opacity: clock.interpolate({ inputRange: [m.sheet, m.sheet + 0.55], outputRange: [0, 1], easing: SOFT, extrapolate: 'clamp' }),
    transform: [{ translateY: clock.interpolate({ inputRange: [m.sheet, m.sheet + 0.55], outputRange: [10, 0], easing: SOFT, extrapolate: 'clamp' }) }],
  };

  // The real board: your attempt is saved beside this screen, so look again
  // once if it isn't on the board yet.
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => {
    if (!quizId) return;
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = (again: boolean) =>
      fetchLeaderboard(quizId)
        .then((r) => {
          if (!alive) return;
          setRows(r);
          if (again && !r.some((x) => x.isMe)) retry = setTimeout(() => load(false), 2000);
        })
        .catch(() => alive && setRows((r) => r ?? []));
    const first = setTimeout(() => load(true), 700);
    return () => {
      alive = false;
      clearTimeout(first);
      if (retry) clearTimeout(retry);
    };
  }, [quizId]);

  const me = rows?.find((r) => r.isMe) ?? null;
  const top = rows ? rows.slice(0, SHOWN) : [];
  const list = me && !top.some((r) => r.isMe) ? [...top, me] : top;

  return (
    <View style={styles.flex}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: (noBar ? 24 : 120) + bottomInset }} showsVerticalScrollIndicator={false}>
        <ResultHero
          mood={mood}
          topInset={topInset}
          title={title}
          total={total}
          score={score}
          bestStreak={bestStreak}
          timedOut={timedOut}
          durationMs={durationMs}
          clock={clock}
          started={started}
          reduce={reduce}
          onPicture={start}
          onDone={onDone}
          up={upFrom(score, total, previous)}
        />

        <View style={styles.body}>
          <Animated.View style={reduce ? null : sheetIn}>
            {children}
            {quizId ? (
              <View style={children ? styles.friendsGap : null}>
                <View style={styles.lab}>
                  <Text style={styles.labText}>Friends' scores</Text>
                  {rows && rows.length > 0 ? <Text style={styles.labText}>{rows.length} played</Text> : null}
                </View>
                <View style={styles.board}>
                  {rows === null ? (
                    <ActivityIndicator color={colors.purple} style={styles.loading} />
                  ) : (
                    list.map((r, i) => (
                      <View key={r.userId} style={[styles.frow, i > 0 && styles.rule, r.isMe && styles.me]}>
                        <Text style={[styles.rank, r.isMe && { color: colors.purple }]}>{r.rank}</Text>
                        <View style={[styles.face, { backgroundColor: r.avatarBg ?? colors.purpleSoft }]}>
                          <Text style={[styles.faceText, { color: r.avatarFg ?? colors.purple }]}>{r.initials}</Text>
                        </View>
                        <Text style={[styles.name, r.isMe && styles.nameMe]} numberOfLines={1}>
                          {r.isMe ? 'You' : r.name}
                        </Text>
                        <Text style={styles.rowScore}>
                          {r.score}
                          <Text style={styles.rowOf}>/{r.total}</Text>
                        </Text>
                      </View>
                    ))
                  )}
                  {onBoard ? (
                    <Pressable
                      onPress={onBoard}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.challenge, list.length > 0 && styles.rule, pressed && styles.pressed]}
                    >
                      <View style={styles.challengeIcon}>
                        <Glyph name="share" size={18} color={colors.purple} strokeWidth={2} />
                      </View>
                      <Text style={styles.challengeText}>{rows && rows.length > 1 ? 'See all and challenge' : 'Challenge friends'}</Text>
                      <Glyph name="chevronRight" size={16} color={tint.rank} strokeWidth={2.2} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}
          </Animated.View>
        </View>
      </ScrollView>

      {noBar ? null : <BottomBar bottomInset={bottomInset}>
        {fixFirst && onFix ? (
          <>
            <SoftButton label="Done" onPress={onDone} />
            <PrimaryButton label={`Redo ${missed} ${missed === 1 ? 'mistake' : 'mistakes'}`} onPress={onFix} style={styles.flex} />
          </>
        ) : (
          <>
            {onAgain ? <SoftButton label="Again" onPress={onAgain} /> : null}
            <PrimaryButton label="Done" onPress={onDone} style={styles.flex} />
          </>
        )}
      </BottomBar>}
    </View>
  );
}

/** The top: ground, light, ring, number, the cap, and the words. Its own component, so the count re-draws only this. */
function ResultHero({
  mood,
  topInset,
  title,
  total,
  score,
  bestStreak,
  timedOut,
  durationMs,
  clock,
  started,
  reduce,
  onPicture,
  onDone,
  up,
}: {
  mood: Mood;
  topInset: number;
  title: string;
  total: number;
  score: number;
  bestStreak: number;
  timedOut: boolean;
  durationMs: number;
  clock: Animated.Value;
  started: boolean;
  reduce: boolean;
  onPicture: () => void;
  onDone: () => void;
  /** "Up from 7": this go beat the last one on the chapter. */
  up: string | null;
}) {
  const { width } = useWindowDimensions();
  const m = MOODS[mood];
  const frac = total > 0 ? Math.min(1, Math.max(0, score / total)) : 0;
  const word = m.word;
  const sub = subLine(mood, score, total);
  const secs = Math.round(durationMs / 1000);

  // The number counts with the ring.
  const [shown, setShown] = useState(reduce ? score : 0);
  useEffect(() => {
    if (reduce) {
      setShown(score);
      return;
    }
    const [a, b] = m.fill;
    const id = clock.addListener(({ value }) => {
      const k = m.ease(Math.min(1, Math.max(0, (value - a) / (b - a))));
      setShown(Math.round(k * score));
    });
    return () => clock.removeListener(id);
  }, [clock, m, score, reduce]);

  // The picture plays once; then its last frame stays (a still that is exactly that frame).
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    if (!started || reduce) return;
    const t = setTimeout(() => setEnded(true), m.clipMs);
    return () => clearTimeout(t);
  }, [started, reduce, m.clipMs]);

  const rise = (at: number) =>
    reduce
      ? null
      : {
          opacity: clock.interpolate({ inputRange: [at, at + 0.5], outputRange: [0, 1], easing: SOFT, extrapolate: 'clamp' }),
          transform: [{ translateY: clock.interpolate({ inputRange: [at, at + 0.5], outputRange: [10, 0], easing: SOFT, extrapolate: 'clamp' }) }],
        };
  // The title steps back while the cap is in the air (Nailed it).
  const titleFade =
    mood === 'great' && !reduce ? { opacity: clock.interpolate({ inputRange: [1.5, 1.64, 2.1, 2.3], outputRange: [1, 0.12, 0.12, 1], extrapolate: 'clamp' }) } : null;
  // The light behind the ring.
  const glowAt = mood === 'great' ? 1.75 : mood === 'okay' ? 1.3 : 1.9;
  const glowLen = mood === 'great' ? 1.4 : mood === 'okay' ? 1.2 : 1.0;
  const glow = reduce
    ? { opacity: mood === 'low' ? 1 : 0.8 }
    : mood === 'low'
      ? { opacity: clock.interpolate({ inputRange: [glowAt, glowAt + glowLen], outputRange: [0, 1], extrapolate: 'clamp' }) }
      : {
          opacity: clock.interpolate({ inputRange: [glowAt, glowAt + 0.45 * glowLen, glowAt + glowLen], outputRange: [0, 1, 0.8], easing: SOFT, extrapolate: 'clamp' }),
          transform: [{ scale: clock.interpolate({ inputRange: [glowAt, glowAt + 0.45 * glowLen, glowAt + glowLen], outputRange: [0.55, 1.08, 1], easing: SOFT, extrapolate: 'clamp' }) }],
        };
  // The arc: from 12 o'clock, clockwise, to the score.
  const dash = reduce
    ? C * (1 - frac)
    : clock.interpolate({ inputRange: m.fill, outputRange: [C, C * (1 - frac)], easing: m.ease, extrapolate: 'clamp' });
  const arcOn = reduce ? 1 : clock.interpolate({ inputRange: [m.fill[0] - 0.01, m.fill[0] + 0.01], outputRange: [0, 1], extrapolate: 'clamp' });

  const cx = RING_BOX / 2;
  const ringTop = topInset + RING_Y - RING_BOX / 2;
  const glowStops: [string, number][] =
    mood === 'great'
      ? [['rgb(255,214,102)', 0.42], ['rgb(255,205,77)', 0.14], ['rgb(255,205,77)', 0]]
      : [['#FFFFFF', mood === 'okay' ? 0.24 : 0.15], ['#FFFFFF', mood === 'okay' ? 0.1 : 0.06], ['#FFFFFF', 0]];

  return (
    <View style={[styles.hero, { height: topInset + HERO_H }]}>
      <LinearGradient colors={m.ground} locations={[0, 0.58, 1]} style={StyleSheet.absoluteFill} />
      <View style={[styles.decoOuter, { backgroundColor: `rgba(255,255,255,${m.deco[1]})` }]} pointerEvents="none" />
      <View style={[styles.decoInner, { backgroundColor: `rgba(255,255,255,${m.deco[0]})` }]} pointerEvents="none" />

      <Animated.View style={[styles.glow, { top: topInset + RING_Y - 180, left: width / 2 - 180 }, glow]} pointerEvents="none">
        <Svg width={360} height={360}>
          <Defs>
            <RadialGradient id="resultGlow" cx="50%" cy="50%" r="50%">
              {glowStops.map(([c, o], i) => (
                <Stop key={i} offset={i === 0 ? 0 : i === 1 ? 0.55 : 1} stopColor={c} stopOpacity={o} />
              ))}
            </RadialGradient>
          </Defs>
          <Circle cx={180} cy={180} r={180} fill="url(#resultGlow)" />
        </Svg>
      </Animated.View>

      {/* the ring: a rail and the score; a faint light line keeps to the side the light comes from */}
      <View style={[styles.ring, { top: ringTop, left: width / 2 - RING_BOX / 2 }]} pointerEvents="none">
        <Svg width={RING_BOX} height={RING_BOX}>
          <Defs>
            <SvgGradient id="resultRail" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={m.rail[0]} />
              <Stop offset="1" stopColor={m.rail[1]} />
            </SvgGradient>
            <SvgGradient id="resultArc" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={m.arc[0]} />
              <Stop offset="1" stopColor={m.arc[1]} />
            </SvgGradient>
          </Defs>
          <Circle cx={cx} cy={cx} r={R} stroke="url(#resultRail)" strokeWidth={7.8} fill="none" />
          <Circle cx={cx - 1.1} cy={cx - 1.4} r={R} stroke="#FFFFFF" strokeOpacity={0.12} strokeWidth={1.2} fill="none" />
          {frac > 0 ? (
            <G transform={`rotate(-90 ${cx} ${cx})`}>
              <AnimatedCircle
                cx={cx}
                cy={cx}
                r={R}
                stroke="url(#resultArc)"
                strokeWidth={10}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${C} ${C}`}
                strokeDashoffset={dash}
                opacity={arcOn}
              />
              {/* rotated -90°: (1.2, -0.9) here is up and to the left on screen; a faint line, not a shine (owner, 7 Dec: "too much glossy") */}
              <AnimatedCircle
                cx={cx + 1.2}
                cy={cx - 0.9}
                r={R}
                stroke="#FFFFFF"
                strokeOpacity={m.shine}
                strokeWidth={1.6}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${C} ${C}`}
                strokeDashoffset={dash}
                opacity={arcOn}
              />
            </G>
          ) : null}
        </Svg>
      </View>

      <View
        style={[styles.numRow, { top: topInset + RING_Y - 42 }]}
        accessible
        accessibilityLabel={`${score} out of ${total} correct. ${word} ${sub}`}
      >
        <Text style={styles.num}>{shown}</Text>
        <Text style={styles.of}>/{total}</Text>
      </View>

      <View style={[styles.topb, { top: topInset + 20 }]}>
        <CircleButton onPress={onDone} label="Close" glyph="close" tone="onColor" />
        <Animated.Text style={[styles.topTitle, titleFade]} numberOfLines={1}>
          {title}
        </Animated.Text>
        <View style={styles.spacer} />
      </View>

      <Animated.Text style={[styles.h1, { top: topInset + 305 }, rise(m.words)]} accessibilityRole="header">
        {word}
      </Animated.Text>
      <Animated.Text style={[styles.sub, { top: topInset + 343 }, rise(m.words + 0.1)]}>{sub}</Animated.Text>
      <Animated.View style={[styles.chips, { top: topInset + 372 }, rise(m.words + 0.2)]}>
        {up ? (
          <View style={styles.chip} accessible accessibilityLabel={`${up} last time`}>
            <Glyph name="arrowUp" size={14} color="#FFFFFF" strokeWidth={2.4} />
            <Text style={styles.chipText}>{up}</Text>
          </View>
        ) : null}
        {bestStreak > 1 ? (
          <View style={styles.chip}>
            <Flame size={14} />
            <Text style={styles.chipText}>{bestStreak} in a row</Text>
          </View>
        ) : null}
        {timedOut ? (
          <View style={styles.chip} accessible accessibilityLabel="Time's up. Unanswered questions count as wrong.">
            <Glyph name="clock" size={13} color="#FFFFFF" strokeWidth={2.2} />
            <Text style={styles.chipText}>Time's up</Text>
          </View>
        ) : secs > 0 ? (
          <View style={styles.chip} accessible accessibilityLabel={`Took ${formatDuration(durationMs)}`}>
            <Glyph name="clock" size={13} color="#FFFFFF" strokeWidth={2.2} />
            <Text style={styles.chipText}>{formatDuration(durationMs)}</Text>
          </View>
        ) : null}
      </Animated.View>

      {/* the cap, over everything; touches go through */}
      <View style={[styles.pic, { top: topInset, left: width / 2 - PIC_W / 2 }]} pointerEvents="none">
        <Image source={LAST[mood]} style={[StyleSheet.absoluteFill, !(reduce || ended) && styles.gone]} contentFit="fill" />
        {!reduce && !ended ? (
          <Image source={CLIP[mood]} style={StyleSheet.absoluteFill} contentFit="fill" priority="high" onDisplay={onPicture} onError={onPicture} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  hero: {
    overflow: 'hidden',
  },
  decoInner: {
    position: 'absolute',
    right: -110,
    top: -120,
    width: 320,
    height: 320,
    borderRadius: 160,
  },
  decoOuter: {
    position: 'absolute',
    right: -162,
    top: -172,
    width: 424,
    height: 424,
    borderRadius: 212,
  },
  glow: {
    position: 'absolute',
    width: 360,
    height: 360,
  },
  ring: {
    position: 'absolute',
    width: RING_BOX,
    height: RING_BOX,
  },
  numRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 84,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 2,
  },
  num: {
    fontFamily: font.display,
    fontSize: 76,
    lineHeight: 84,
    letterSpacing: -1.5,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(30,20,120,0.22)',
    textShadowOffset: { width: 0, height: 5 },
    textShadowRadius: 12,
  },
  of: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 30,
    color: 'rgba(255,255,255,0.75)',
  },
  topb: {
    position: 'absolute',
    left: 20,
    right: 20,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  spacer: {
    width: 44,
  },
  h1: {
    position: 'absolute',
    left: 20,
    right: 20,
    textAlign: 'center',
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  sub: {
    position: 'absolute',
    left: 20,
    right: 20,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.88)',
  },
  chips: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  chip: {
    height: 28,
    paddingHorizontal: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  pic: {
    position: 'absolute',
    width: PIC_W,
    height: PIC_H,
  },
  gone: {
    opacity: 0,
  },
  body: {
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
    minHeight: 120,
  },
  friendsGap: {
    marginTop: 24,
  },
  lab: {
    marginBottom: 10,
    marginHorizontal: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  labText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  board: {
    ...card,
    overflow: 'hidden',
  },
  loading: {
    paddingVertical: 24,
  },
  frow: {
    minHeight: 64,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: look.hairline,
  },
  me: {
    backgroundColor: colors.purpleSoft,
  },
  rank: {
    width: 22,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 20,
    color: tint.rank,
  },
  face: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 18,
  },
  name: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  nameMe: {
    fontFamily: font.medium,
  },
  rowScore: {
    fontFamily: font.medium,
    fontSize: 18,
    lineHeight: 22,
    color: colors.ink,
  },
  rowOf: {
    fontSize: 13,
    color: look.soft,
  },
  challenge: {
    minHeight: 60,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    backgroundColor: '#F7F5FB',
  },
  challengeIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  challengeText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.purple,
  },
});
