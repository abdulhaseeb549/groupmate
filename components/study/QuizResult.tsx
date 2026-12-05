import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import { Rise, useReduceMotion } from '../home/homeMotion';
import { fetchLeaderboard, formatDuration, LeaderRow } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
import { BottomBar, card, CircleButton, Flame, font, Glyph, PrimaryButton, scoreTone, SoftButton, tint, Twinkle } from './ui';

/**
 * Board NQuizResult: the score big on periwinkle, how it went in chips,
 * then the friends on this quiz from the real leaderboard. "Again" opens a
 * new quiz, "Done" goes back.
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
};

const SHOWN = 3;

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
}: Props) {
  const reduce = useReduceMotion();
  const tone = scoreTone(score, total);

  // The number counts up to the score.
  const fill = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduce) {
      setShown(score);
      return;
    }
    const id = fill.addListener(({ value }) => setShown(Math.round(value * score)));
    const anim = Animated.sequence([
      Animated.delay(150),
      Animated.timing(fill, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]);
    anim.start();
    return () => {
      anim.stop();
      fill.removeListener(id);
    };
  }, [fill, score, reduce]);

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
  const secs = Math.round(durationMs / 1000);

  return (
    <View style={styles.flex}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + bottomInset }} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { paddingTop: topInset + 20 }]}>
          <View style={styles.rings} pointerEvents="none">
            <Svg width={260} height={260} viewBox="0 0 260 260">
              <Circle cx={130} cy={130} r={128} fill="#fff" opacity={0.07} />
              <Circle cx={130} cy={130} r={78} fill="#fff" opacity={0.07} />
            </Svg>
          </View>
          <Twinkle size={30} color={look.sun} style={[styles.tw, { right: 60, top: topInset + 96 }]} />
          <Twinkle size={14} color="#FFFFFF" delay={700} style={[styles.tw, { right: 114, top: topInset + 160 }]} />

          <View style={styles.topb}>
            <CircleButton onPress={onDone} label="Close" glyph="close" tone="onColor" />
            <Text style={styles.topTitle} numberOfLines={1}>
              {title}
            </Text>
            <View style={styles.spacer} />
          </View>

          <Rise>
            <View style={styles.scoreRow} accessible accessibilityLabel={`${score} out of ${total} correct`}>
              <Text style={styles.score}>{shown}</Text>
              <Text style={styles.of}>/{total}</Text>
            </View>
          </Rise>
          <View style={styles.chips}>
            <View style={[styles.chip, styles.chipWhite]}>
              <Text style={[styles.chipText, { color: look.navy }]}>{tone.word}</Text>
            </View>
            {bestStreak > 1 ? (
              <View style={styles.chip}>
                <Flame size={16} />
                <Text style={styles.chipText}>{bestStreak} in a row</Text>
              </View>
            ) : null}
            {timedOut ? (
              <View style={styles.chip} accessible accessibilityLabel="Time's up. Unanswered questions count as wrong.">
                <Glyph name="clock" size={14} color="#FFFFFF" strokeWidth={2.2} />
                <Text style={styles.chipText}>Time's up</Text>
              </View>
            ) : secs > 0 ? (
              <View style={styles.chip} accessible accessibilityLabel={`Took ${formatDuration(durationMs)}`}>
                <Text style={styles.chipText}>{formatDuration(durationMs)}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.body}>
          {quizId ? (
            <Rise delay={120}>
              <View style={styles.lab}>
                <Text style={styles.labText}>Friends on this quiz</Text>
                {rows && rows.length > 0 ? (
                  <Text style={styles.labText}>{rows.length} played</Text>
                ) : null}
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
            </Rise>
          ) : null}
        </View>
      </ScrollView>

      <BottomBar bottomInset={bottomInset}>
        {onAgain ? <SoftButton label="Again" onPress={onAgain} /> : null}
        <PrimaryButton label="Done" onPress={onDone} style={styles.flex} />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  hero: {
    backgroundColor: look.periwinkle,
    paddingHorizontal: 20,
    paddingBottom: 62,
    overflow: 'hidden',
  },
  rings: {
    position: 'absolute',
    right: -90,
    top: -90,
  },
  tw: {
    position: 'absolute',
  },
  topb: {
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
  scoreRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  score: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  of: {
    fontFamily: font.display,
    fontSize: 18,
    lineHeight: 24,
    color: 'rgba(255,255,255,0.7)',
  },
  chips: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.18)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipWhite: {
    backgroundColor: '#FFFFFF',
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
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
