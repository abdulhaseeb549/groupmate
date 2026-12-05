import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import { useReduceMotion } from '../home/homeMotion';
import { colors, look } from '../../theme';
import { font, Glyph, Sparkle, Spinner, Twinkle } from './ui';

/**
 * Board NMaking: the periwinkle "Your questions" screen while the AI
 * reads the pages and writes. Every row is a real step: the pages read so
 * far (counted live), then the questions being written.
 */

export type ReadProgress = { done: number; total: number };

type Props = {
  topInset: number;
  count: number;
  /** Live page count while the chosen pages are read on the phone; null once read (or never). */
  reading: ReadProgress | null;
  /** How many pages the read covers, when the source is a PDF read on the phone. */
  pages: number | null;
  /** Shown instead of a page count: the PDF's name (sent whole) or "Your notes". */
  sourceLabel: string;
};

const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

export function MakingView({ topInset, count, reading, pages, sourceLabel }: Props) {
  const writing = reading === null;
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.rings} pointerEvents="none">
        <Svg width={300} height={300} viewBox="0 0 300 300">
          <Circle cx={150} cy={150} r={148} fill="#fff" opacity={0.07} />
          <Circle cx={150} cy={150} r={90} fill="#fff" opacity={0.07} />
        </Svg>
      </View>

      <View style={[styles.pad, { paddingTop: topInset + 20 }]}>
        {/* The board's close button is left out: writing can't be stopped half way. */}
        <View style={styles.topb} />
        <Cards />

        <View style={styles.eyebrowRow}>
          <Sparkle size={20} />
          <Text style={styles.eyebrow}>{writing ? 'WRITING' : 'READING'}</Text>
        </View>
        <Text style={styles.h1} accessibilityRole="header">
          Your questions
        </Text>

        <View style={styles.rows} accessibilityLiveRegion="polite">
          {pages !== null ? (
            <Row
              big={String(reading ? reading.done : pages)}
              text={reading ? `of ${reading.total} pages read` : pages === 1 ? 'page read' : 'pages read'}
              state={reading ? 'running' : 'done'}
            />
          ) : (
            <Row big="·" text={sourceLabel} state="done" />
          )}
          <Row big={String(count)} text={count === 1 ? 'question' : 'questions'} state={writing ? 'running' : 'waiting'} />
        </View>
      </View>
    </View>
  );
}

function Row({ big, text, state }: { big: string; text: string; state: 'done' | 'running' | 'waiting' }) {
  return (
    <View
      style={[styles.row, state === 'waiting' && styles.rowWaiting]}
      accessible
      accessibilityLabel={`${big === '·' ? '' : `${big} `}${text}, ${state === 'done' ? 'done' : state === 'running' ? 'working' : 'next'}`}
    >
      <Text style={styles.big}>{big}</Text>
      <Text style={styles.rowText} numberOfLines={1}>
        {text}
      </Text>
      {state === 'done' ? (
        <View style={[styles.st, { backgroundColor: colors.green }]}>
          <Glyph name="check" size={13} color="#FFFFFF" strokeWidth={3.2} />
        </View>
      ) : state === 'running' ? (
        <Spinner />
      ) : (
        <View style={[styles.st, styles.stWaiting]} />
      )}
    </View>
  );
}

/** The three cards popping in, one after another, then floating; the green answer line blinks. */
function Cards() {
  const reduce = useReduceMotion();
  const pops = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const float = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduce) {
      pops.forEach((p) => p.setValue(1));
      float.setValue(0.5);
      blink.setValue(1);
      return;
    }
    const popIn = Animated.stagger(
      150,
      pops.map((p) =>
        Animated.timing(p, { toValue: 1, duration: 700, easing: EASE, useNativeDriver: true })
      )
    );
    const bob = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.45, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    const t = setTimeout(() => popIn.start(), 100);
    bob.start();
    pulse.start();
    return () => {
      clearTimeout(t);
      popIn.stop();
      bob.stop();
      pulse.stop();
    };
  }, [blink, float, pops, reduce]);

  // .e-pop: scale .6 → 1.06 → 1 with the card's own tilt.
  const popStyle = (p: Animated.Value, rotate: string) => ({
    opacity: p.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 1] }),
    transform: [
      { scale: p.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.6, 1.06, 1] }) },
      { rotate },
    ],
  });

  return (
    <Animated.View
      style={[
        styles.fl,
        { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-5, 6] }) }] },
      ]}
      pointerEvents="none"
    >
      <Animated.View style={[styles.cardBack, { top: 54, backgroundColor: '#B9BCF7' }, popStyle(pops[0], '-9deg')]} />
      <Animated.View style={[styles.cardBack, { top: 44, backgroundColor: look.sun }, popStyle(pops[1], '7deg')]} />
      <Animated.View style={[styles.cardFront, popStyle(pops[2], '0deg')]}>
        <View style={[styles.line, { width: '78%' }]} />
        <View style={[styles.line, { width: '52%', marginTop: 7 }]} />
        <View style={[styles.option, { marginTop: 14, backgroundColor: look.field }]} />
        <Animated.View style={[styles.option, { marginTop: 7, backgroundColor: look.mintPale, opacity: blink }]} />
      </Animated.View>
      <Twinkle size={24} color={look.sun} style={styles.tw1} />
      <Twinkle size={14} color="#FFFFFF" delay={800} style={styles.tw2} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: look.periwinkle,
    overflow: 'hidden',
  },
  rings: {
    position: 'absolute',
    right: -110,
    top: -90,
  },
  pad: {
    paddingHorizontal: 20,
  },
  topb: {
    minHeight: 44,
  },
  fl: {
    height: 230,
    marginTop: 20,
  },
  cardBack: {
    position: 'absolute',
    left: '50%',
    marginLeft: -95,
    width: 190,
    height: 120,
    borderRadius: 22,
    boxShadow: '0 14px 26px rgba(30,34,87,0.25)',
  },
  cardFront: {
    position: 'absolute',
    left: '50%',
    marginLeft: -105,
    top: 30,
    width: 210,
    height: 140,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    padding: 16,
    boxShadow: '0 18px 30px rgba(30,34,87,0.3)',
  },
  line: {
    height: 8,
    borderRadius: 4,
    backgroundColor: look.navy,
  },
  option: {
    height: 20,
    borderRadius: 10,
  },
  tw1: {
    position: 'absolute',
    left: 46,
    top: 30,
  },
  tw2: {
    position: 'absolute',
    right: 36,
    top: 150,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eyebrow: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.85)',
  },
  h1: {
    marginTop: 6,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: '#FFFFFF',
  },
  rows: {
    marginTop: 20,
    gap: 8,
  },
  row: {
    height: 60,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 16,
  },
  rowWaiting: {
    opacity: 0.5,
  },
  big: {
    minWidth: 34,
    textAlign: 'right',
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 22,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  rowText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  st: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stWaiting: {
    boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.3)',
  },
});
