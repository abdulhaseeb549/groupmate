import { ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useReduceMotion } from '../home/homeMotion';
import { colors, gradients, look } from '../../theme';

/**
 * Shared pieces for the timetable, calendar and attendance screens (boards
 * ASnap, ARead, AWeek, AReady, RCalendar, RCalAdd, ASubjects). Sizes and
 * colours are the boards' CSS. Weights follow the owner's font rule
 * (5 Dec): Cabinet Grotesk only for the one page title, Inclusive Sans 600 only
 * for section heads, the main button and key numbers, 500 for rows and
 * chips, 400 for times and secondary text. Never fontWeight on these faces.
 */

export const font = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
  display: 'CabinetGrotesk-Bold',
} as const;

/** Board colours with no token in theme/colors.ts. */
export const ink = {
  ring: '#C9C4D6',
  softBtn: '#EFEDF3',
  pastText: '#ABA7B6',
  dayLabel: '#8E8A99',
  todayRing: '#DCD9F7',
  rail: '#E6E3EE',
  chip: '#F1EFF5',
  examTitle: '#B8332E',
  examSub: '#B5524E',
  snapBg: '#12132B',
  snapGlow: '#2A2C52',
  reading: '#7479EE',
  askAmber: '#E9A321',
  askPale: '#FFF7E5',
  askText: '#9A6400',
} as const;

/** A subject's colour family: tile, its ink, and the stroke of its big corner icon. */
export type Tone = { bg: string; ink: string; sub: string; art: string };

/** The boards give each subject one of six pale families, in this order. */
export const TONES: Tone[] = [
  { bg: look.lavender, ink: look.lavenderInk, sub: '#5257C4', art: '#7479EE' },
  { bg: look.mintPale, ink: look.mintInk, sub: '#2E8A62', art: '#3DBB88' },
  { bg: look.butter, ink: look.butterInk, sub: look.sunInk, art: '#E0A400' },
  { bg: look.sky, ink: look.skyInk, sub: '#3C6DB8', art: '#6E9BE0' },
  { bg: look.peach, ink: look.peachInk, sub: '#B4612D', art: '#E99A66' },
  { bg: look.blush, ink: look.blushInk, sub: '#A8466F', art: '#E07AA3' },
];

export const EXAM_TONE: Tone = { bg: colors.redSoft, ink: ink.examTitle, sub: ink.examSub, art: colors.red };

/** A steady colour per saved subject: its place in the student's list picks the family. */
export function subjectTones(subjects: { id: string }[]): (id: string | null) => Tone {
  const map = new Map(subjects.map((s, i) => [s.id, TONES[i % TONES.length]]));
  return (id) => (id ? map.get(id) ?? TONES[0] : TONES[0]);
}

/** Two letters for a grid cell ("MA", "DB"), unique within the list. */
export function abbreviations(names: { key: string; name: string; code?: string | null }[]): Record<string, string> {
  const out: Record<string, string> = {};
  const taken = new Set<string>();
  for (const s of names) {
    const letters = s.name.replace(/[^A-Za-z]/g, '').toUpperCase();
    const code = (s.code ?? '').replace(/[^A-Za-z]/g, '').toUpperCase();
    const tries: string[] = [];
    if (code.length >= 2 && code.length <= 3) tries.push(code.slice(0, 2));
    if (letters.length >= 2) {
      tries.push(letters.slice(0, 2));
      for (let i = 2; i < letters.length; i++) tries.push(letters[0] + letters[i]);
    }
    tries.push((letters[0] ?? '?') + String(taken.size + 1));
    const pick = tries.find((t) => !taken.has(t)) ?? tries[tries.length - 1];
    taken.add(pick);
    out[s.key] = pick;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Glyphs, path for path from the boards
// ---------------------------------------------------------------------------

export type GlyphName =
  | 'back'
  | 'close'
  | 'plus'
  | 'arrow'
  | 'check'
  | 'pencil'
  | 'file'
  | 'picture'
  | 'people'
  | 'camera'
  | 'pin'
  | 'cup'
  | 'more'
  | 'flag'
  | 'grid'
  | 'book'
  | 'bell'
  | 'sun'
  | 'checkCircle'
  | 'examDoc'
  | 'sigma'
  | 'database'
  | 'flask'
  | 'trash'
  // A class's subject (classArt)
  | 'atom'
  | 'leaf'
  | 'palette'
  | 'ball'
  | 'bone'
  | 'heart'
  | 'microscope'
  | 'pill'
  | 'stethoscope'
  | 'globe'
  | 'landmark'
  | 'music'
  | 'code'
  | 'chart';

export function Glyph({
  name,
  size = 20,
  color = colors.ink,
  strokeWidth = 1.9,
}: {
  name: GlyphName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  if (name === 'more') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Circle cx={5.5} cy={12} r={1.7} fill={color} />
        <Circle cx={12} cy={12} r={1.7} fill={color} />
        <Circle cx={18.5} cy={12} r={1.7} fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'back' ? <Path d="M14.5 5.5 8 12l6.5 6.5" {...p} /> : null}
      {name === 'close' ? <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" {...p} /> : null}
      {name === 'plus' ? <Path d="M12 5.5v13M5.5 12h13" {...p} /> : null}
      {name === 'arrow' ? <Path d="M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5" {...p} /> : null}
      {name === 'check' ? <Path d="m5.5 12.5 4 4 9-9" {...p} /> : null}
      {name === 'pencil' ? <Path d="M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5zM14.5 6.5l3 3" {...p} /> : null}
      {name === 'file' ? <Path d="M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5zM14.5 3.5v5h5" {...p} /> : null}
      {name === 'examDoc' ? (
        <Path d="M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5zM14.5 3.5v5h5M8.5 13h7M8.5 16.5h4.5" {...p} />
      ) : null}
      {name === 'picture' ? (
        <>
          <Rect x={3.5} y={4.5} width={17} height={15} rx={3} {...p} />
          <Circle cx={9} cy={10} r={1.6} {...p} />
          <Path d="m5 17.5 4.5-4.5 3.5 3.5 2.5-2.5 3.5 3.5" {...p} />
        </>
      ) : null}
      {name === 'people' ? (
        <>
          <Circle cx={9} cy={8.5} r={3.2} {...p} />
          <Path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" {...p} />
          <Circle cx={16.6} cy={9.6} r={2.6} {...p} />
          <Path d="M15.6 14.6c2.6-.3 4.6 1.3 5 4.4" {...p} />
        </>
      ) : null}
      {name === 'camera' ? (
        <>
          <Path d="M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z" {...p} />
          <Circle cx={12} cy={13} r={3.4} {...p} />
        </>
      ) : null}
      {name === 'pin' ? (
        <>
          <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" {...p} />
          <Circle cx={12} cy={10} r={2.4} {...p} />
        </>
      ) : null}
      {name === 'cup' ? <Path d="M5 9.5h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5v2.5M12 3.5v2.5" {...p} /> : null}
      {name === 'flag' ? <Path d="M6 21V4.5M6 4.5h11l-2.2 4 2.2 4H6" {...p} /> : null}
      {name === 'grid' ? (
        <>
          <Rect x={4} y={4.5} width={16} height={15.5} rx={2.5} {...p} />
          <Path d="M4 9.5h16M9.5 9.5V20" {...p} />
        </>
      ) : null}
      {name === 'book' ? (
        <Path d="M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13" {...p} />
      ) : null}
      {name === 'bell' ? <Path d="M18 8.5a6 6 0 1 0-12 0c0 5-2.5 6.5-2.5 6.5h17S18 13.5 18 8.5zM13.7 19a2 2 0 0 1-3.4 0" {...p} /> : null}
      {name === 'sun' ? (
        <>
          <Circle cx={12} cy={12} r={4} {...p} />
          <Path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" {...p} />
        </>
      ) : null}
      {name === 'checkCircle' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Path d="m8.5 12.3 2.4 2.4 4.6-4.9" {...p} />
        </>
      ) : null}
      {name === 'sigma' ? <Path d="M17 5H7l6 7-6 7h10" {...p} /> : null}
      {name === 'database' ? (
        <>
          <Ellipse cx={12} cy={6} rx={7} ry={2.8} {...p} />
          <Path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8" {...p} />
        </>
      ) : null}
      {name === 'flask' ? <Path d="M9.5 3.5h5M10.5 3.5v5.2L5.2 18a2 2 0 0 0 1.8 3h10a2 2 0 0 0 1.8-3l-5.3-9.3V3.5M7.6 14h8.8" {...p} /> : null}
      {name === 'trash' ? <Path d="M5 7h14M10 4.5h4M7 7l.8 11.2A1.9 1.9 0 0 0 9.7 20h4.6a1.9 1.9 0 0 0 1.9-1.8L17 7" {...p} /> : null}
      {name === 'atom' ? (
        <>
          <Circle cx={12} cy={12} r={1.6} {...p} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} {...p} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} transform="rotate(60 12 12)" {...p} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} transform="rotate(120 12 12)" {...p} />
        </>
      ) : null}
      {name === 'leaf' ? <Path d="M5 19.5C5 11 10 5 19.5 4.5 19 14 13 19 5 19.5zM5 19.5 13 11.5" {...p} /> : null}
      {name === 'palette' ? (
        <>
          <Path d="M12 3.5c-4.8 0-8.5 3.7-8.5 8.5s3.7 8.5 8.5 8.5c1 0 1.6-.7 1.6-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1 0-.9.7-1.5 1.5-1.5h1.8c2.6 0 4.4-1.9 4.4-4.4 0-4-3.8-7.5-8.5-7.5z" {...p} />
          <Circle cx={7.6} cy={12} r={1.25} fill={color} />
          <Circle cx={9.4} cy={7.8} r={1.25} fill={color} />
          <Circle cx={14} cy={7.3} r={1.25} fill={color} />
          <Circle cx={17.2} cy={10.4} r={1.25} fill={color} />
        </>
      ) : null}
      {name === 'ball' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Path d="M3.5 12h17M12 3.5v17M6.3 5.7c2.8 3 2.8 9.6 0 12.6M17.7 5.7c-2.8 3-2.8 9.6 0 12.6" {...p} />
        </>
      ) : null}
      {name === 'bone' ? (
        // The Study tab's bone: drawn level, turned 45° and scaled up 1.22.
        <G transform="rotate(-45 12 12) translate(12 12) scale(1.22) translate(-12 -12)">
          <Path
            d="M15.38 10.6A2.2 2.2 0 1 1 18.42 12A2.2 2.2 0 1 1 15.38 13.4H8.62A2.2 2.2 0 1 1 5.58 12A2.2 2.2 0 1 1 8.62 10.6Z"
            {...p}
            strokeWidth={strokeWidth / 1.22}
          />
        </G>
      ) : null}
      {name === 'heart' ? <Path d="M12 19.5s-7.5-4.5-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.5-7.5 10-7.5 10z" {...p} /> : null}
      {name === 'microscope' ? (
        <Path d="M8.5 3.5h4M9.3 3.5h2.4a.8.8 0 0 1 .8.8v7.4a.8.8 0 0 1-.8.8H9.3a.8.8 0 0 1-.8-.8V4.3a.8.8 0 0 1 .8-.8zM10.5 12.5v2.5M7 15.5h7M14 8.5a6 6 0 0 1 0 12M4.5 20.5h15" {...p} />
      ) : null}
      {name === 'pill' ? (
        <G transform="rotate(-45 12 12)">
          <Rect x={3.5} y={8.3} width={17} height={7.4} rx={3.7} {...p} />
          <Path d="M12 8.3v7.4" {...p} />
        </G>
      ) : null}
      {name === 'stethoscope' ? (
        <>
          <Path d="M5 3.5h2.5M13.5 3.5H16M6.5 3.5v5a4 4 0 0 0 8 0v-5M10.5 12.5v2.5a4.5 4.5 0 0 0 9 0v-2" {...p} />
          <Circle cx={19.5} cy={11} r={2} {...p} />
        </>
      ) : null}
      {name === 'globe' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5z" {...p} />
        </>
      ) : null}
      {name === 'landmark' ? <Path d="M4 9 12 4.5 20 9zM6.5 9v8M10 9v8M14 9v8M17.5 9v8M4.5 17h15M3.5 20.5h17" {...p} /> : null}
      {name === 'music' ? (
        <>
          <Path d="M9 18V6l10-2.5v12" {...p} />
          <Circle cx={6.5} cy={18} r={2.5} {...p} />
          <Circle cx={16.5} cy={15.5} r={2.5} {...p} />
        </>
      ) : null}
      {name === 'code' ? <Path d="M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5M13.6 5.5l-3.2 13" {...p} /> : null}
      {name === 'chart' ? <Path d="M4 20h16M5 15.5l4.5-4.5 3.5 3 6-6.5M15 7.5h4v4" {...p} /> : null}
    </Svg>
  );
}

/**
 * A class's picture, by its subject (his 7 Dec ask: "match icons with
 * their role"): Σ for maths, a leaf for biology, an atom for physics and
 * science, a palette for art, a ball for sports, a bone for anatomy, a heart
 * for physiology... A lab with no subject we know keeps the flask; anything
 * else, a book. The calendar cards and the class sheet share it.
 */
export function classArt(title: string, detail?: string | null): GlyphName {
  const n = title.toLowerCase();
  // MBBS first, so "Biochemistry" is not read as biology or chemistry
  if (/bio\s*-?\s*chem/.test(n)) return 'flask';
  if (/anatom|dissect|osteo/.test(n)) return 'bone';
  if (/physio/.test(n)) return 'heart';
  if (/patholog|microbio|histolog/.test(n)) return 'microscope';
  if (/pharma/.test(n)) return 'pill';
  if (/community|\bpsm\b/.test(n)) return 'people';
  if (/medicine|surgery|paediat|pediat|obstet|gyn|\bobg\b|\bent\b|ophthal|clinic/.test(n)) return 'stethoscope';
  if (/math|calculus|algebra|statistic|geometr|trigonometr/.test(n)) return 'sigma';
  if (/dbms|database|data|sql/.test(n)) return 'database';
  if (/comput|program|coding|software|python|java|\bit\b|\bcs\b/.test(n)) return 'code';
  if (/sport|games|physical\s*ed|\bpe\b|\bpt\b|yoga|athlet/.test(n)) return 'ball';
  if (/chem/.test(n)) return 'flask';
  if (/histor|civics|politic|\blaw\b|legal/.test(n)) return 'landmark';
  if (/geograph|social|\bsst\b/.test(n)) return 'globe';
  if (/bio|botany|zoolog|ecolog|environment|\bevs\b|\blife\b/.test(n)) return 'leaf';
  if (/physic|science/.test(n)) return 'atom';
  if (/econom|commerce|account|business|financ|manage/.test(n)) return 'chart';
  if (/\barts?\b|drawing|paint|craft|sketch/.test(n)) return 'palette';
  if (/music|vocal|\bsongs?\b/.test(n)) return 'music';
  if (detail === 'lab' || /\blab\b|practical/.test(n)) return 'flask';
  return 'book';
}

/** The boards' filled play triangle. */
export function PlayMark({ size = 14, color = look.navy }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill={color} />
    </Svg>
  );
}

/** The four-point sun sparkle. */
export function Sparkle({ size = 20, color = look.sun }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z" fill={color} />
    </Svg>
  );
}

/** Two soft circles in a corner (ARead, AReady). */
export function CornerHalo({ size, color, opacity, style }: { size: number; color: string; opacity: [number, number]; style: ViewStyle }) {
  const r = size / 2;
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={r} cy={r} r={r - 2} fill={color} opacity={opacity[0]} />
        <Circle cx={r} cy={r} r={r * 0.615} fill={color} opacity={opacity[1]} />
      </Svg>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

/** .circle-btn: 44 round. `tone` white = .white-btn, soft = #EFEDF3, glass = white 16% on colour. */
export function RoundButton({
  glyph,
  label,
  onPress,
  tone = 'white',
  style,
}: {
  glyph: GlyphName;
  label: string;
  onPress: () => void;
  tone?: 'white' | 'soft' | 'glass';
  style?: StyleProp<ViewStyle>;
}) {
  const stroke = tone === 'glass' ? '#fff' : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        tone === 'white' ? styles.roundWhite : tone === 'soft' ? styles.roundSoft : styles.roundGlass,
        pressed && styles.pressed,
        style,
      ]}
    >
      <Glyph name={glyph} size={tone === 'soft' ? 18 : 20} color={stroke} strokeWidth={2.2} />
    </Pressable>
  );
}

/** .a-sw: 48×30 purple switch, thumb slides. */
export function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const reduce = useReduceMotion();
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(x, {
      toValue: value ? 1 : 0,
      duration: reduce ? 0 : 220,
      easing: Easing.bezier(0.2, 0.8, 0.3, 1),
      useNativeDriver: false,
    }).start();
  }, [value, reduce, x]);
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={8}
    >
      <Animated.View
        style={[
          styles.sw,
          { backgroundColor: x.interpolate({ inputRange: [0, 1], outputRange: ['#D9D5E3', colors.purple] }) },
        ]}
      >
        <Animated.View style={[styles.swThumb, { left: x.interpolate({ inputRange: [0, 1], outputRange: [3, 21] }) }]} />
      </Animated.View>
    </Pressable>
  );
}

/** A turning ring (ARead's .a-spin). */
export function Spin({ size = 30, color = '#fff', track = 'rgba(255,255,255,0.3)' }: { size?: number; color?: string; track?: string }) {
  const reduce = useReduceMotion();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduce, turn]);
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2.5,
        borderColor: track,
        borderTopColor: color,
        transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
      }}
    />
  );
}

/** A soft red note for errors (shared look with the other new-look screens). */
export function ErrorLine({ text, onRetry, style }: { text: string; onRetry?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.error, style]} accessibilityRole="alert">
      <Text style={styles.errorText}>{text}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={10} style={({ pressed }) => pressed && styles.pressed}>
          <Text style={styles.errorRetry}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The navy pill that says what just changed, with Undo. Stays 5 seconds.
 * Parent keeps `toast` state and clears it through onHide.
 */
export function UndoToast({
  text,
  onUndo,
  onHide,
  bottom,
}: {
  text: string | null;
  onUndo?: () => void;
  onHide: () => void;
  bottom: number;
}) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState<string | null>(text);
  const hideRef = useRef(onHide);
  hideRef.current = onHide;

  useEffect(() => {
    if (!text) {
      Animated.timing(v, { toValue: 0, duration: reduce ? 0 : 160, useNativeDriver: true }).start(() => setShown(null));
      return;
    }
    setShown(text);
    Animated.timing(v, { toValue: 1, duration: reduce ? 0 : 260, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: true }).start();
    const t = setTimeout(() => hideRef.current(), 5000);
    return () => clearTimeout(t);
  }, [text, reduce, v]);

  if (!shown) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        { bottom, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
      ]}
    >
      <Text style={styles.toastText} numberOfLines={1}>
        {shown}
      </Text>
      {onUndo ? (
        <Pressable onPress={onUndo} accessibilityRole="button" hitSlop={10} style={({ pressed }) => [styles.toastBtn, pressed && styles.pressed]}>
          <Text style={styles.toastUndo}>Undo</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

/**
 * .a-btn with the boards' arrow after the label ("Looks right →",
 * "Open my day →"): the one main action, 56 high, purple gradient.
 */
export function MainButton({
  label,
  onPress,
  arrow = true,
  loading,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  arrow?: boolean;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [styles.main, disabled ? styles.mainOff : styles.mainShadow, pressed && !inactive && styles.mainPressed, style]}
    >
      <LinearGradient colors={gradients.purpleDeep} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.mainFill}>
        <View style={styles.mainSheen} pointerEvents="none" />
        {loading ? <ActivityIndicator color="#fff" size="small" /> : null}
        <Text style={styles.mainText}>{label}</Text>
        {arrow && !loading ? <Glyph name="arrow" size={18} color="#fff" strokeWidth={2.2} /> : null}
      </LinearGradient>
    </Pressable>
  );
}

/** A field label above an input in the small add sheets. */
export function FieldLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.fieldLabel}>{children}</Text>;
}

export const styles = StyleSheet.create({
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundWhite: {
    backgroundColor: colors.surface,
    boxShadow: '0 6px 18px rgba(28,22,51,0.08), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  roundSoft: {
    backgroundColor: ink.softBtn,
  },
  roundGlass: {
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  pressed: {
    opacity: 0.6,
  },
  sw: {
    width: 48,
    height: 30,
    borderRadius: 15,
  },
  swThumb: {
    position: 'absolute',
    top: 3,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#fff',
    boxShadow: '0 2px 5px rgba(0,0,0,0.18)',
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.redSoft,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  errorText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.redText,
  },
  errorRetry: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.purple,
  },
  toast: {
    position: 'absolute',
    left: 20,
    right: 20,
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: look.navy,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 18,
    paddingRight: 6,
    gap: 8,
    boxShadow: '0 12px 24px rgba(30,34,87,0.26)',
  },
  toastText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: '#fff',
  },
  toastBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastUndo: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: look.sun,
  },
  main: {
    height: 56,
    borderRadius: 28,
  },
  mainShadow: {
    boxShadow: '0 12px 24px rgba(88,54,214,0.3)',
  },
  mainOff: {
    opacity: 0.45,
  },
  mainPressed: {
    transform: [{ scale: 0.97 }],
  },
  mainFill: {
    flex: 1,
    borderRadius: 28,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  mainSheen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  mainText: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: '#fff',
  },
  fieldLabel: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
    marginTop: 16,
    marginBottom: 8,
    marginHorizontal: 2,
  },
});
