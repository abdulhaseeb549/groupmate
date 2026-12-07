import { ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { F } from './parts';
import { colors } from '../../theme';
import { dueWhen, examWhen, YourDay as Day } from '../../state/askDay';

/**
 * Board AskA "Your day" (his pick, 8 Dec): the empty Ask screen's one-tap
 * asks. Today's class topic (Explain), the next exam (Plan), what's due
 * (Move), and the slips to fix (Quiz me). Cards with nothing behind them stay
 * away; with none at all Ask keeps its orb.
 */

/** Pastel surfaces: top, bottom (the token), ink. */
const SKY = ['#E8F2FF', '#E1EEFF', '#2B5FB0'] as const;
const CORAL = ['#FFEFEC', '#FFE9E7', '#C4403B'] as const;
const BUTTER = ['#FFF6DA', '#FFF1CC', '#9A6400'] as const;
const NAVY = ['#1C2860', '#1E2257'] as const;
const SUN = '#FFCD4D';

const P_BOOK =
  'M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13';
const P_FLAG = 'M6 21V4.5M6 4.5h11l-2.2 4 2.2 4H6';
const P_CLOCK_HANDS = 'M12 7.5V12l3 2';
const P_LIST_LINES = 'M10.5 7h9M10.5 12h9M10.5 17h9';
const P_PLAY = 'M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z';

export function hasYourDay(day: Day | null): boolean {
  return !!day && !!(day.topic || day.exam || day.due || day.slips);
}

export function YourDay({
  day,
  onExplain,
  onPlan,
  onMove,
  onQuiz,
}: {
  day: Day;
  onExplain: (topic: string) => void;
  onPlan: (examId: string) => void;
  onMove: (title: string) => void;
  onQuiz: () => void;
}) {
  const { topic, exam, due, slips } = day;
  const smalls: ReactNode[] = [];
  if (exam) {
    smalls.push(
      <Small
        key="plan"
        c={CORAL}
        icon="flag"
        eye="Plan"
        title={exam.title}
        meta={examWhen(exam.days)}
        delay={140}
        tall={!!topic && !due}
        label={`Plan for ${exam.title}, ${examWhen(exam.days).toLowerCase()}`}
        onPress={() => onPlan(exam.id)}
      />
    );
  }
  if (due) {
    smalls.push(
      <Small
        key="move"
        c={BUTTER}
        icon="clock"
        eye="Move"
        title={due.title}
        meta={dueWhen(due.days)}
        delay={200}
        tall={!!topic && !exam}
        label={`Move ${due.title}, ${dueWhen(due.days).toLowerCase()}`}
        onPress={() => onMove(due.title)}
      />
    );
  }
  const slipCount = slips?.questionIds.length ?? 0;
  const slipLine = slips
    ? slips.topic
      ? `${slips.topic} · ${slipCount} ${slipCount === 1 ? 'slip' : 'slips'}`
      : `${slipCount} ${slipCount === 1 ? 'slip' : 'slips'} to fix`
    : '';

  return (
    <View>
      {topic || smalls.length ? (
        <View style={s.grid}>
          {topic ? (
            <Rise delay={80} style={smalls.length ? s.bigCol : s.full}>
              <PressScale
                onPress={() => onExplain(topic.title)}
                accessibilityRole="button"
                accessibilityLabel={`Explain ${topic.title}`}
              >
                <LinearGradient colors={[SKY[0], SKY[1]]} style={[s.card, smalls.length ? s.big : s.bigAlone]}>
                  <View style={s.ic}>
                    <Icon name="book" size={20} color={SKY[2]} />
                  </View>
                  <View style={s.page} pointerEvents="none">
                    <NotePage />
                  </View>
                  <View style={s.words}>
                    <Text style={[s.eye, { color: SKY[2] }]}>Explain</Text>
                    <Text style={s.title} numberOfLines={2}>
                      {topic.title}
                    </Text>
                    <Text style={s.meta} numberOfLines={1}>
                      {topic.subject ? `Today's class · ${topic.subject}` : "Today's class"}
                    </Text>
                  </View>
                </LinearGradient>
              </PressScale>
            </Rise>
          ) : null}
          {smalls.length ? <View style={topic ? s.smallCol : s.smallRow}>{smalls}</View> : null}
        </View>
      ) : null}
      {slips ? (
        <Rise delay={260} style={topic || smalls.length ? s.navyGap : null}>
          <PressScale onPress={onQuiz} accessibilityRole="button" accessibilityLabel={`Quiz me, ${slipLine}`}>
            <LinearGradient colors={[NAVY[0], NAVY[1]]} style={s.navy}>
              <View style={[s.ic, s.icNavy]}>
                <Icon name="list" size={20} color={SUN} />
              </View>
              <View style={s.navyWords}>
                <Text style={s.navyEye}>Quiz me</Text>
                <Text style={s.navyTitle} numberOfLines={1}>
                  {slipLine}
                </Text>
              </View>
              <View style={s.sun}>
                <Svg width={16} height={16} viewBox="0 0 24 24">
                  <Path d={P_PLAY} fill={NAVY[1]} />
                </Svg>
              </View>
            </LinearGradient>
          </PressScale>
        </Rise>
      ) : null}
    </View>
  );
}

function Small({
  c,
  icon,
  eye,
  title,
  meta,
  delay,
  tall,
  label,
  onPress,
}: {
  c: readonly [string, string, string];
  icon: 'flag' | 'clock';
  eye: string;
  title: string;
  meta: string;
  delay: number;
  /** The only card beside Explain: as tall as Explain. */
  tall: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Rise delay={delay} style={s.smallWrap}>
      <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
        <LinearGradient colors={[c[0], c[1]]} style={[s.card, s.small, tall && s.smallTall]}>
          <View style={s.smallTop}>
            <Text style={[s.eye, { color: c[2] }]}>{eye}</Text>
            <View style={[s.ic, s.icSmall]}>
              <Icon name={icon} size={16} color={c[2]} />
            </View>
          </View>
          <View style={s.words}>
            <Text style={s.title} numberOfLines={1}>
              {title}
            </Text>
            <Text style={s.meta} numberOfLines={1}>
              {meta}
            </Text>
          </View>
        </LinearGradient>
      </PressScale>
    </Rise>
  );
}

/** The boards' `z-in`: up 10 px and in, 0.5 s, one after another. */
function Rise({ delay, style, children }: { delay: number; style?: object | null; children: ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(v, {
      toValue: 1,
      duration: reduce ? 150 : 500,
      delay: reduce ? 0 : delay,
      easing: Easing.bezier(0.2, 0.8, 0.3, 1),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [delay, reduce, v]);
  const y = reduce ? 0 : v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: y }] }]}>{children}</Animated.View>;
}

function Icon({ name, size, color }: { name: 'book' | 'flag' | 'clock' | 'list'; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'book' ? <Path d={P_BOOK} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /> : null}
      {name === 'flag' ? <Path d={P_FLAG} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /> : null}
      {name === 'clock' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={2} />
          <Path d={P_CLOCK_HANDS} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
      {name === 'list' ? (
        <>
          <Circle cx={6} cy={7} r={1.6} fill={color} />
          <Circle cx={6} cy={12} r={1.6} fill={color} />
          <Circle cx={6} cy={17} r={1.6} fill={color} />
          <Path d={P_LIST_LINES} stroke={color} strokeWidth={2} strokeLinecap="round" />
        </>
      ) : null}
    </Svg>
  );
}

/** The board's photo of a ruled notebook page (agentbuild2.note_page(7)), drawn at 62 x 80. */
const RULES = [17, 26.5, 36, 45.5, 55, 64.5, 74, 83.5, 93];
const INK = [
  'M18 23.5q1.5-3 3.0 0t3.0 0 M28 23.5q1.2-2 2.5 0t2.5 0 M37 23.5q1.2-3 2.5 0t2.5 0 M46 23.5q1.2-4 2.5 0t2.5 0 M53 23.5q1.2-2 2.5 0t2.5 0',
  'M18 33.0q1.2-2 2.5 0t2.5 0 M25 33.0q2.2-3 4.5 0t4.5 0 M36 33.0q2.8-4 5.5 0t5.5 0 M49 33.0q1.5-4 3.0 0t3.0 0 M59 33.0q2.2-2 4.5 0t4.5 0',
  'M18 42.5q2.0-2 4.0 0t4.0 0 M28 42.5q1.2-4 2.5 0t2.5 0 M35 42.5q1.8-3 3.5 0t3.5 0 M44 42.5q2.2-2 4.5 0t4.5 0 M57 42.5q1.8-4 3.5 0t3.5 0',
  'M18 52.0q1.2-4 2.5 0t2.5 0 M27 52.0q2.5-2 5.0 0t5.0 0 M40 52.0q1.2-4 2.5 0t2.5 0 M49 52.0q1.2-4 2.5 0t2.5 0',
  'M18 61.5q1.5-3 3.0 0t3.0 0 M28 61.5q2.2-3 4.5 0t4.5 0 M40 61.5q2.0-4 4.0 0t4.0 0 M51 61.5q1.8-3 3.5 0t3.5 0 M60 61.5q2.8-2 5.5 0t5.5 0',
  'M18 71.0q1.2-4 2.5 0t2.5 0 M26 71.0q2.2-3 4.5 0t4.5 0 M38 71.0q2.5-3 5.0 0t5.0 0 M51 71.0q2.2-2 4.5 0t4.5 0',
  'M18 80.5q2.0-2 4.0 0t4.0 0 M29 80.5q1.5-3 3.0 0t3.0 0 M38 80.5q1.2-4 2.5 0t2.5 0 M45 80.5q2.8-4 5.5 0t5.5 0 M60 80.5q2.8-3 5.5 0t5.5 0',
  'M18 90.0q1.8-4 3.5 0t3.5 0 M28 90.0q2.2-3 4.5 0t4.5 0 M39 90.0q2.8-2 5.5 0t5.5 0 M53 90.0q2.0-4 4.0 0t4.0 0 M65 90.0q1.2-2 2.5 0t2.5 0',
];

function NotePage() {
  return (
    <Svg width={62} height={80} viewBox="0 0 76 98">
      <Rect width={76} height={98} fill="#FFFDF4" />
      <Path d="M14 0v98" stroke="#F3A9A4" strokeWidth={1} />
      {RULES.map((y) => (
        <Path key={y} d={`M0 ${y}h76`} stroke="#D8E3F2" strokeWidth={0.8} />
      ))}
      <Path d="M20 14.0q6-5 12 0t12 0" fill="none" stroke="#1E3FA8" strokeWidth={1.8} strokeLinecap="round" />
      {INK.map((d, i) => (
        <Path key={i} d={d} fill="none" stroke="#2B4BB5" strokeWidth={1.1} strokeLinecap="round" />
      ))}
    </Svg>
  );
}

const s = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'stretch',
  },
  bigCol: {
    flex: 1.05,
  },
  full: {
    flex: 1,
  },
  smallCol: {
    flex: 1,
    gap: 10,
  },
  smallRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
  },
  smallWrap: {
    flex: 1,
  },
  card: {
    borderRadius: 26,
    padding: 14,
    overflow: 'hidden',
  },
  big: {
    height: 212,
  },
  bigAlone: {
    height: 168,
  },
  small: {
    height: 101,
    paddingTop: 12,
  },
  smallTall: {
    height: 212,
  },
  smallTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  ic: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icSmall: {
    width: 32,
    height: 32,
    borderRadius: 11,
  },
  icNavy: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  page: {
    position: 'absolute',
    right: 14,
    top: 16,
    borderRadius: 8,
    overflow: 'hidden',
    transform: [{ rotate: '6deg' }],
    boxShadow: '0 8px 16px rgba(43,95,176,0.16)',
  },
  words: {
    marginTop: 'auto',
    gap: 1,
  },
  eye: {
    fontFamily: F.medium,
    fontSize: 12.5,
    lineHeight: 16,
  },
  title: {
    fontFamily: F.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  meta: {
    fontFamily: F.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  navyGap: {
    marginTop: 10,
  },
  navy: {
    borderRadius: 24,
    minHeight: 76,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  navyWords: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  navyEye: {
    fontFamily: F.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.7)',
  },
  navyTitle: {
    fontFamily: F.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: '#fff',
  },
  sun: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: SUN,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 16px rgba(240,170,30,0.3)',
  },
});
