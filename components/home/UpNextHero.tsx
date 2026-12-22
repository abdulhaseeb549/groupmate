import { ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { PressScale, usePop } from './homeMotion';
import { SHEEN, Sheen } from './Sheen';
import { BookArt, FlaskArt, LineIcon, PageArt, PlayMark, QuestionCards } from './homeArt';
import { look } from '../../theme';

/**
 * Board TToday3's "Up next": the one big yellow card. What comes next today
 * (a class or a study session), else the most urgent thing due, with one
 * navy action and how long until it starts. The agent's note about it sits
 * inside (see AgentCard's `band`), so the two can never disagree.
 */

const MANROPE = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
};
const SUB_INK = 'rgba(30,34,87,0.72)';
const PILL_BG = 'rgba(255,255,255,0.62)';
/**
 * "Up next" is about time: a watch face's minute marks around the corner
 * picture, white and quiet (8 Dec, his pick A; the card's own idea, not the
 * circles of To do and the project card beside it). Centred on the picture
 * (112 x 128 at right 4, top -20); clear of the words on the left.
 */
const DIAL_BOX = 140;
const DIAL_RIGHT = 4 + 56 - DIAL_BOX / 2;
const DIAL_TOP = -20 + 64 - DIAL_BOX / 2;

function Dial() {
  const c = DIAL_BOX / 2;
  const marks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    const hour = i % 5 === 0;
    const r1 = hour ? 56 : 61;
    const r2 = 67;
    return (
      <Line
        key={i}
        x1={c + Math.sin(a) * r1}
        y1={c - Math.cos(a) * r1}
        x2={c + Math.sin(a) * r2}
        y2={c - Math.cos(a) * r2}
        stroke="#FFFFFF"
        strokeOpacity={hour ? 0.7 : 0.42}
        strokeWidth={hour ? 2.6 : 1.6}
        strokeLinecap="round"
      />
    );
  });
  return (
    <Svg width={DIAL_BOX} height={DIAL_BOX} viewBox={`0 0 ${DIAL_BOX} ${DIAL_BOX}`} style={styles.dial}>
      {marks}
    </Svg>
  );
}

export type HeroArt = 'cards' | 'page' | 'flask' | 'book';

export type HeroAction = {
  /** "Start" (study session), "Open" (class, task), "Done" (deadline). */
  label: 'Start' | 'Open' | 'Done' | 'Add';
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
};

type Props = {
  /** "Up next · 9:15 PM", "Due today", "Due tomorrow · 9:00 AM". */
  pill: string;
  title: string;
  sub: string;
  art: HeroArt;
  action: HeroAction;
  /** "in 2 h 50 min", "On now"; null to leave it out. */
  countdown: string | null;
  /** The agent's band, drawn inside the card under the action. */
  note?: ReactNode;
  /** On the card itself (Home's swipe row stretches it to To do's height). */
  style?: StyleProp<ViewStyle>;
};

export function UpNextHero({ pill, title, sub, art, action, countdown, note, style }: Props) {
  const { scale, pop } = usePop();
  const [ticked, setTicked] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  // Another item took the card: its button starts fresh.
  useEffect(() => setTicked(false), [title, pill]);

  const isDone = action.label === 'Done';
  function press() {
    if (!isDone) {
      action.onPress();
      return;
    }
    if (ticked) return;
    setTicked(true);
    pop();
    // A beat so the tick registers before the next item takes the card.
    timer.current = setTimeout(action.onPress, 300);
  }

  return (
    <View style={[styles.hero, style]}>
      <Sheen fill={SHEEN.sun} radius={28} />
      <View style={styles.decor} pointerEvents="none">
        <Dial />
      </View>
      <View style={styles.art} pointerEvents="none">
        {art === 'cards' ? <QuestionCards /> : art === 'flask' ? <FlaskArt /> : art === 'book' ? <BookArt /> : <PageArt />}
      </View>

      <View style={styles.head} accessible accessibilityLabel={`${pill}. ${title}${sub ? `. ${sub}` : ''}`}>
        <View style={styles.pill}>
          <LineIcon name="clock" size={15} color={look.navy} strokeWidth={2.2} />
          <Text style={styles.pillText} numberOfLines={1}>
            {pill}
          </Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text style={styles.sub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>

      <View style={styles.actionRow}>
        <PressScale
          onPress={press}
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          accessibilityHint={action.accessibilityHint}
          accessibilityState={isDone ? { disabled: ticked } : undefined}
          style={styles.btn}
        >
          <Sheen fill={SHEEN.navy} radius={24} />
          {isDone ? (
            <Animated.View style={{ transform: [{ scale }] }}>
              <LineIcon name="tick" size={16} color={look.sun} strokeWidth={3} />
            </Animated.View>
          ) : action.label === 'Start' ? (
            <PlayMark size={14} color={look.sun} />
          ) : action.label === 'Add' ? (
            <LineIcon name="plus" size={16} color={look.sun} strokeWidth={2.4} />
          ) : (
            <LineIcon name="upRight" size={16} color={look.sun} strokeWidth={2.4} />
          )}
          <Text style={styles.btnText}>{action.label}</Text>
        </PressScale>
        {countdown ? (
          <Text style={styles.countdown} numberOfLines={1}>
            {countdown}
          </Text>
        ) : null}
      </View>

      {note}
    </View>
  );
}

/**
 * A new student's first day (22 Dec): the same yellow card with the one thing
 * to do, a page of their own notes turned into questions. Alone on the page,
 * so it is full width.
 */
export function SnapHero({ busy, onSnap, onPdf }: { busy: boolean; onSnap: () => void; onPdf: () => void }) {
  return (
    <View style={styles.hero}>
      <Sheen fill={SHEEN.sun} radius={28} />
      <View style={styles.decor} pointerEvents="none">
        <Dial />
      </View>
      <View style={styles.art} pointerEvents="none">
        <QuestionCards />
      </View>
      <View style={styles.head} accessible accessibilityLabel="Snap a page of your notes. 5 questions">
        <View style={styles.pill}>
          <LineIcon name="clock" size={15} color={look.navy} strokeWidth={2.2} />
          <Text style={styles.pillText}>5 questions</Text>
        </View>
        <Text style={styles.title}>{'Snap a page of\nyour notes'}</Text>
      </View>
      <View style={styles.actionRow}>
        <PressScale
          onPress={onSnap}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Snap a page of your notes"
          accessibilityState={{ busy, disabled: busy }}
          style={styles.btn}
        >
          <Sheen fill={SHEEN.navy} radius={24} />
          {busy ? <ActivityIndicator size={18} color={look.sun} /> : <LineIcon name="camera" size={18} color={look.sun} strokeWidth={2} />}
          <Text style={styles.btnText}>Snap</Text>
        </PressScale>
        <PressScale onPress={onPdf} disabled={busy} accessibilityRole="button" style={styles.plain}>
          <Text style={styles.plainText}>Use a PDF</Text>
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A second way beside the navy button: words only, 44 to tap.
  plain: {
    height: 44,
    marginLeft: 6,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  plainText: {
    fontFamily: MANROPE.medium,
    fontSize: 15,
    lineHeight: 20,
    color: look.navy,
  },
  hero: {
    borderRadius: 28,
    backgroundColor: look.sun,
    paddingTop: 16,
    paddingHorizontal: 16,
    // the same 16 all round, so the agent's band never sits tighter at the bottom than at the sides
    paddingBottom: 16,
    boxShadow: '0 14px 28px rgba(240,170,30,0.22)',
  },
  // The dial stays inside the card's corners; the card itself does not clip (its shadow would go).
  decor: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 28,
    overflow: 'hidden',
  },
  dial: {
    position: 'absolute',
    top: DIAL_TOP,
    right: DIAL_RIGHT,
  },
  // homebuild3 `.h-art`: right 6, top -18, popping out of the corner.
  art: {
    position: 'absolute',
    right: 4,
    top: -20,
  },
  head: {
    marginRight: 112,
    alignItems: 'flex-start',
  },
  pill: {
    height: 30,
    paddingLeft: 9,
    paddingRight: 12,
    borderRadius: 15,
    backgroundColor: PILL_BG,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  pillText: {
    fontFamily: MANROPE.medium,
    fontSize: 13,
    lineHeight: 17,
    color: look.navy,
    flexShrink: 1,
  },
  title: {
    marginTop: 12,
    fontFamily: MANROPE.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.1,
    color: look.navy,
  },
  sub: {
    marginTop: 3,
    fontFamily: MANROPE.regular,
    fontSize: 13,
    lineHeight: 17,
    color: SUB_INK,
  },
  actionRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  btn: {
    height: 48,
    paddingLeft: 18,
    paddingRight: 22,
    borderRadius: 24,
    backgroundColor: look.navy,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    // a warm, short shadow: a navy one goes muddy on the yellow
    boxShadow: '0 6px 14px rgba(150,90,0,0.24)',
  },
  btnText: {
    fontFamily: MANROPE.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: '#fff',
  },
  countdown: {
    flex: 1,
    fontFamily: MANROPE.medium,
    fontSize: 13,
    lineHeight: 17,
    color: SUB_INK,
  },
});
