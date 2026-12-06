import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { font } from './ui';
import { FrontIconName } from './frontIcons';

/** A subject's colours on board TStudy2: the mark (ring, icon), the pale tint, and the ink for text on it. */
export type SubjectHue = { mark: string; tint: string; ink: string; icon: FrontIconName };

const ANATOMY: SubjectHue = { mark: '#E46A9A', tint: '#FDE6EF', ink: '#A33461', icon: 'bone' };
const PHYSIOLOGY: SubjectHue = { mark: '#4A86E0', tint: '#E1EEFF', ink: '#2B5FB0', icon: 'heart' };
const BIOCHEMISTRY: SubjectHue = { mark: '#20A875', tint: '#DDF3E8', ink: '#147A52', icon: 'flask' };
const LAVENDER: SubjectHue = { mark: '#7479EE', tint: '#ECEBFF', ink: '#3F44B8', icon: 'book' };
const BUTTER: SubjectHue = { mark: '#E9A321', tint: '#FFF1CC', ink: '#8A6A00', icon: 'book' };
const PEACH: SubjectHue = { mark: '#EE8A4F', tint: '#FFE8D9', ink: '#A8501A', icon: 'book' };

const ORDER = [ANATOMY, PHYSIOLOGY, BIOCHEMISTRY, LAVENDER, BUTTER, PEACH];

function byName(name: string): SubjectHue | null {
  const n = name.toLowerCase();
  if (/anat/.test(n)) return ANATOMY;
  if (/physio/.test(n)) return PHYSIOLOGY;
  if (/bio\s*-?\s*chem/.test(n)) return BIOCHEMISTRY;
  return null;
}

/**
 * One hue per subject: the three first-year MBBS subjects keep the board's
 * pink, blue and green by name; any other subject takes the next hue not
 * used yet, in order.
 */
export function subjectHues(names: string[]): SubjectHue[] {
  const fixed = names.map(byName);
  const used = new Set(fixed.filter(Boolean));
  const free = ORDER.filter((h) => !used.has(h));
  let next = 0;
  return fixed.map((h, i) => {
    if (h) return h;
    const pick = free.length > 0 ? free[next % free.length] : ORDER[i % ORDER.length];
    next += 1;
    // Only the three named subjects keep their own drawings.
    return { ...pick, icon: 'book' };
  });
}

/** `.v-ring`: a round progress ring with the percent inside. */
export function Ring({
  size,
  percent,
  mark,
  track,
  ink,
  width = 4.5,
  fontSize = 12,
}: {
  size: number;
  percent: number;
  mark: string;
  track: string;
  ink: string;
  width?: number;
  fontSize?: number;
}) {
  const r = (size - width) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, percent));
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={width} />
          {p > 0 ? (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={mark}
              strokeWidth={width}
              strokeLinecap="round"
              strokeDasharray={`${c} ${c}`}
              strokeDashoffset={c * (1 - p / 100)}
            />
          ) : null}
        </G>
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={ring.center}>
          <Text style={[ring.text, { fontSize, lineHeight: fontSize + 4, color: ink }]}>{Math.round(p)}%</Text>
        </View>
      </View>
    </View>
  );
}

const ring = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: font.semiBold,
    fontVariant: ['tabular-nums'],
  },
});
