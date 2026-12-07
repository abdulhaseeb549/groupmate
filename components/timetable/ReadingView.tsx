import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../home/homeMotion';
import { CornerHalo, ErrorLine, font, Glyph, ink, RoundButton, Sparkle, Spin } from '../calendar/parts';
import { LookButton } from '../projects/LookButton';
import { TimetableArt } from './TimetableArt';
import { Week } from '../../state/timetable';
import { colors, look } from '../../theme';
import { useScrollScrim } from '../StatusScrim';

export type ReadState = { phase: 'reading' } | { phase: 'done'; week: Week } | { phase: 'error'; message: string };

type Props = {
  /** The photo being read; null for a PDF (the paper drawing stands in). */
  imageUri: string | null;
  state: ReadState;
  onClose: () => void;
  onRetry: () => void;
  /** Called once every row has its tick. */
  onDone: () => void;
};

const ROWS = ['subjects', 'classes a week', 'Rooms and labs', 'Free hours'] as const;
const STEP_MS = 380;

/**
 * Board ARead: the photo with a scan line running over it, and four rows
 * that tick off as the week comes back from parse-timetable.
 */
export function ReadingView({ imageUri, state, onClose, onRetry, onDone }: Props) {
  const insets = useSafeAreaInsets();
  const scrim = useScrollScrim(ink.reading);
  const reduce = useReduceMotion();
  // How many rows have their tick. The function answers in one go, so the
  // rows tick one after another once it has.
  const [ticked, setTicked] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (state.phase !== 'done') {
      setTicked(0);
      return;
    }
    if (reduce) {
      setTicked(ROWS.length);
      const t = setTimeout(() => doneRef.current(), 500);
      return () => clearTimeout(t);
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    ROWS.forEach((_, i) => timers.push(setTimeout(() => setTicked(i + 1), STEP_MS * (i + 1))));
    timers.push(setTimeout(() => doneRef.current(), STEP_MS * ROWS.length + 650));
    return () => timers.forEach(clearTimeout);
  }, [state, reduce]);

  const week = state.phase === 'done' ? state.week : null;
  const values = week
    ? [week.summary.subjects, week.summary.classesPerWeek, week.summary.rooms.length, week.summary.freeHoursPerWeek]
    : [];

  return (
    <View style={styles.screen}>
      <CornerHalo size={300} color="#fff" opacity={[0.07, 0.06]} style={{ right: -110, top: -90 }} />
      <ScrollView {...scrim.scroll} contentContainerStyle={[styles.pad, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }]}>
        <View style={styles.top}>
          <RoundButton glyph="close" label="Close" tone="glass" onPress={onClose} />
        </View>

        <View style={styles.photo}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" accessibilityLabel="Your timetable photo" />
          ) : (
            <TimetableArt width={170} />
          )}
          {state.phase === 'reading' ? <ScanLine /> : null}
        </View>

        <View style={styles.eyebrow}>
          <Sparkle size={20} />
          <Text style={styles.eyebrowText}>READING</Text>
        </View>
        <Text style={styles.h1} accessibilityRole="header">
          Your timetable
        </Text>

        {state.phase === 'error' ? (
          <View style={styles.errorBlock}>
            <ErrorLine text={state.message} />
            <LookButton label="Try another photo" onPress={onRetry} style={styles.retry} />
          </View>
        ) : (
          <View style={styles.rows} accessibilityLiveRegion="polite">
            {ROWS.map((label, i) => {
              const done = ticked > i;
              const busy = !done && (state.phase === 'reading' ? i === 0 : ticked === i);
              const faded = !done && !busy && i >= Math.max(1, ticked) + 1;
              return (
                <View key={label} style={[styles.row, faded && styles.faded]} accessibilityLabel={done ? `${values[i]} ${label}` : label}>
                  <Text style={[styles.num, !done && styles.numIdle]}>{done ? String(values[i]) : '·'}</Text>
                  <Text style={styles.rowText}>{label}</Text>
                  {done ? (
                    <View style={[styles.status, styles.statusDone]}>
                      <Glyph name="check" size={13} color="#fff" strokeWidth={3.2} />
                    </View>
                  ) : busy ? (
                    <Spin />
                  ) : (
                    <View style={[styles.status, styles.statusIdle]} />
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
      {scrim.node}
    </View>
  );
}

/** The sun-yellow line sweeping down and up the photo (.a-scan, 2.6s). */
function ScanLine() {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, v]);
  // 8% → 86% of the 262-high card.
  const y = v.interpolate({ inputRange: [0, 1], outputRange: [21, 225] });
  return <Animated.View pointerEvents="none" style={[styles.scan, { transform: [{ translateY: reduce ? 120 : y }] }]} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ink.reading,
    overflow: 'hidden',
  },
  pad: {
    paddingHorizontal: 20,
  },
  top: {
    flexDirection: 'row',
    minHeight: 44,
  },
  photo: {
    marginTop: 18,
    alignSelf: 'center',
    width: 214,
    height: 262,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    width: 190,
    height: 238,
    borderRadius: 8,
  },
  scan: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: look.sun,
    boxShadow: '0 0 18px 6px rgba(255,205,77,0.55)',
  },
  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 26,
  },
  eyebrowText: {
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
    color: '#fff',
  },
  rows: {
    gap: 8,
    marginTop: 20,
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
  faded: {
    opacity: 0.5,
  },
  num: {
    minWidth: 34,
    textAlign: 'right',
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 22,
    color: '#fff',
    fontVariant: ['tabular-nums'],
  },
  numIdle: {
    opacity: 0.5,
  },
  rowText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: '#fff',
  },
  status: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDone: {
    backgroundColor: colors.green,
  },
  statusIdle: {
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  errorBlock: {
    marginTop: 20,
    gap: 14,
  },
  retry: {
    marginTop: 4,
  },
});
