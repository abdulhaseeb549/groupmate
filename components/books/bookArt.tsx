import { ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { PressScale } from '../home/homeMotion';
import { colors, gradients, look } from '../../theme';
import { font } from '../study/ui';

/**
 * Pieces shared by the books, syllabus and pack boards (BBooks, FBook,
 * FSyllabus, BLearned, BPack, FNotes, FDone). Sizes and colours are the
 * boards'; weights follow the owner's rule (Dec 2026): one display title per
 * screen, 600 only for section heads, the main button and key numbers.
 */

/** A subject's colour family, given in order of the subject list. */
export type SubjectTone = { bg: string; ink: string };

const TONES: SubjectTone[] = [
  { bg: look.lavender, ink: look.lavenderInk },
  { bg: look.mintPale, ink: look.mintInk },
  { bg: look.sky, ink: look.skyInk },
  { bg: look.butter, ink: look.butterInk },
  { bg: look.peach, ink: look.peachInk },
  { bg: look.blush, ink: look.blushInk },
];

export function toneAt(i: number): SubjectTone {
  return TONES[((i % TONES.length) + TONES.length) % TONES.length];
}

/** The same subject keeps the same colour on every screen: by its place in `order`. */
export function toneFor(subjectId: string | null | undefined, order: (string | null | undefined)[]): SubjectTone {
  const i = subjectId ? order.indexOf(subjectId) : -1;
  return toneAt(i < 0 ? order.length : i);
}

/* ------------------------------------------------------------------ */
/* Glyphs                                                              */
/* ------------------------------------------------------------------ */

export type ArtName =
  | 'sigma'
  | 'database'
  | 'doc'
  | 'plus'
  | 'notes'
  | 'list'
  | 'pen'
  | 'camera'
  | 'target'
  | 'file'
  | 'image'
  | 'type'
  | 'flask'
  | 'atom'
  | 'leaf';

export function Art({
  name,
  size = 20,
  color = colors.ink,
  strokeWidth = 1.9,
}: {
  name: ArtName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'sigma' ? <Path d="M17 5H7l6 7-6 7h10" {...p} /> : null}
      {name === 'database' ? (
        <>
          <Ellipse cx={12} cy={6} rx={7} ry={2.8} {...p} />
          <Path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8" {...p} />
        </>
      ) : null}
      {name === 'doc' ? (
        <Path
          d="M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5zM14.5 3.5v5h5M8.5 13h7M8.5 16.5h4.5"
          {...p}
        />
      ) : null}
      {name === 'file' ? (
        <Path d="M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5zM14.5 3.5v5h5" {...p} />
      ) : null}
      {name === 'plus' ? <Path d="M12 5.5v13M5.5 12h13" {...p} /> : null}
      {name === 'notes' ? (
        <Path d="M6.5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM8.5 8.5h7M8.5 12h7M8.5 15.5h4" {...p} />
      ) : null}
      {name === 'list' ? (
        <>
          <Circle cx={6} cy={7} r={1.6} {...p} />
          <Circle cx={6} cy={12} r={1.6} {...p} />
          <Circle cx={6} cy={17} r={1.6} {...p} />
          <Path d="M10.5 7h9M10.5 12h9M10.5 17h9" {...p} />
        </>
      ) : null}
      {name === 'pen' ? <Path d="M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5zM14.5 6.5l3 3" {...p} /> : null}
      {name === 'camera' ? (
        <>
          <Path d="M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z" {...p} />
          <Circle cx={12} cy={13} r={3.4} {...p} />
        </>
      ) : null}
      {name === 'image' ? (
        <Path d="M5.5 4.5h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM4.5 15.5l4.5-4.5 4 4 2.5-2.5 4 4M15 9.5h.01" {...p} />
      ) : null}
      {name === 'type' ? <Path d="M5.5 7V5.5h13V7M12 5.5v13M9.5 18.5h5" {...p} /> : null}
      {name === 'target' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Circle cx={12} cy={12} r={4.2} {...p} />
          <Circle cx={12} cy={12} r={0.6} fill={color} />
        </>
      ) : null}
      {name === 'flask' ? <Path d="M9.5 3.5h5M10.5 3.5v5.2L5.2 18a2 2 0 0 0 1.8 3h10a2 2 0 0 0 1.8-3l-5.3-9.3V3.5M7.6 14h8.8" {...p} /> : null}
      {name === 'atom' ? (
        <>
          <Circle cx={12} cy={12} r={1.6} {...p} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} {...p} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} transform="rotate(60 12 12)" {...p} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} transform="rotate(120 12 12)" {...p} />
        </>
      ) : null}
      {name === 'leaf' ? <Path d="M5 19.5C5 11 10 5 19.5 4.5 19 14 13 19 5 19.5zM5 19.5 13 11.5" {...p} /> : null}
    </Svg>
  );
}

/** The cover glyph for a subject: Σ for maths, a cylinder for databases, a flask, an atom, a leaf (KBooks), a page otherwise. */
export function coverArt(name: string | null | undefined): ArtName {
  const n = (name ?? '').toLowerCase();
  if (/math|calculus|algebra|statistic/.test(n)) return 'sigma';
  if (/data|dbms|sql/.test(n)) return 'database';
  if (/chem/.test(n)) return 'flask';
  if (/physic/.test(n)) return 'atom';
  if (/bio|botany|zoology/.test(n)) return 'leaf';
  return 'doc';
}

/* ------------------------------------------------------------------ */
/* Book cover                                                          */
/* ------------------------------------------------------------------ */

/** `.b-cover`: a book with a darker spine, its glyph faint in the top corner. */
export function BookCover({
  tone,
  art,
  height = 176,
  glyphSize = 92,
  style,
  children,
}: {
  tone: { bg: string; ink: string };
  art: ArtName;
  height?: number;
  glyphSize?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return (
    <View style={[s.cover, { height, backgroundColor: tone.bg }, style]}>
      <View style={s.spine} />
      <View style={s.coverGlyph} pointerEvents="none">
        <Art name={art} size={glyphSize} color={tone.ink} strokeWidth={1.3} />
      </View>
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

/** A progress ring (BBooks' 60px ring on the periwinkle card). */
export function Ring({
  size = 60,
  stroke = 7,
  progress,
  track = 'rgba(255,255,255,0.25)',
  fill = '#FFFFFF',
  children,
}: {
  size?: number;
  stroke?: number;
  progress: number;
  track?: string;
  fill?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {p > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={fill}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - p)}
          />
        ) : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, s.center]}>{children}</View>
    </View>
  );
}

/** A small turning ring in a subject's ink (the "Reading" chips and covers). */
export function TintSpinner({ size = 14, color }: { size?: number; color: string }) {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Progress itself, so it keeps turning even with reduced motion.
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [turn]);
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: `${color}4D`,
        borderTopColor: color,
        transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
      }}
    />
  );
}

/** `.plusb`: the round glossy add button in a top bar. */
export function PlusButton({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} to={0.94} style={s.plus}>
      <LinearGradient colors={gradients.purpleDeep} style={s.plusFill}>
        <Art name="plus" size={22} color="#FFFFFF" strokeWidth={2.4} />
      </LinearGradient>
    </PressScale>
  );
}

/** The green done tick on a row (FBook). */
export function DoneTick({ size = 28 }: { size?: number }) {
  return (
    <View style={[s.tick, { width: size, height: size, borderRadius: size / 2 }]}>
      <Svg width={13} height={13} viewBox="0 0 24 24">
        <Path d="m5.5 12.5 4 4 9-9" stroke="#FFFFFF" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </View>
  );
}

/** `.f-row` hairline: from the text column to the right edge. */
export function RowLine({ left = 66 }: { left?: number }) {
  return <View style={[s.rowLine, { left }]} />;
}

/** A drawn notebook page (the boards' stand-in where no photo is kept). */
export function NotebookPage({ width = 38, height = 48 }: { width?: number; height?: number }) {
  return (
    <View style={{ width, height, borderRadius: 8, overflow: 'hidden', boxShadow: '0 8px 16px rgba(28,22,51,0.12)' }}>
      <Svg width={width} height={height} viewBox="0 0 76 98" preserveAspectRatio="xMidYMid slice">
        <Path d="M0 0h76v98H0z" fill="#FFFDF4" />
        <Path d="M14 0v98" stroke="#F3A9A4" strokeWidth={1} />
        {[17, 26.5, 36, 45.5, 55, 64.5, 74, 83.5, 93].map((y) => (
          <Path key={y} d={`M0 ${y}h76`} stroke="#D8E3F2" strokeWidth={0.8} />
        ))}
        <Path d="M20 14q6-5 12 0t12 0" fill="none" stroke="#1E3FA8" strokeWidth={1.8} strokeLinecap="round" />
        {[23.5, 33, 42.5, 52, 61.5, 71, 80.5].map((y) => (
          <Path
            key={y}
            d={`M18 ${y}q2.5-3 5 0t5 0 M31 ${y}q2-3 4 0t4 0 M42 ${y}q2.5-3 5 0t5 0`}
            fill="none"
            stroke="#2B4BB5"
            strokeWidth={1.1}
            strokeLinecap="round"
          />
        ))}
      </Svg>
    </View>
  );
}

export const art = StyleSheet.create({
  /** `.a-h`: the one display title on a screen. */
  title: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  /** `.a-sub` at 12.5. */
  sub: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  rowTitle: {
    fontFamily: font.medium,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.ink,
  },
  /** `.f-row`: 64 tall, 12 gap. */
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  topb: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
  },
});

const s = StyleSheet.create({
  cover: {
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    paddingTop: 14,
    paddingRight: 14,
    paddingBottom: 14,
    paddingLeft: 22,
    boxShadow: '0 14px 24px rgba(28,22,51,0.12)',
  },
  spine: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 10,
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  coverGlyph: {
    position: 'absolute',
    right: -14,
    top: -10,
    opacity: 0.5,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: {
    width: 44,
    height: 44,
    borderRadius: 22,
    boxShadow: '0 8px 18px rgba(88,54,214,0.3)',
  },
  plusFill: {
    flex: 1,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: {
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  rowLine: {
    position: 'absolute',
    right: 14,
    top: 0,
    height: 0.5,
    backgroundColor: look.hairline,
  },
});

