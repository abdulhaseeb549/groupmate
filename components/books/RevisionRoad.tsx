import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { ChapterRevision, RevisionStop } from '../../state/revision';
import { shortDate } from '../../state/studyCall';
import { colors, look } from '../../theme';
import { font } from '../study/ui';

/**
 * Board LRevise's "Revision" road: a soft lane with four stops, Day 1, 3, 7
 * and 21. Done = mint tick, due = yellow with the revise mark and "Today",
 * still to come (or passed while a later one is due) = a white ring.
 */

const W = 318;
const H = 70;
// The stops' places on the board (x, y), and where the lane starts and ends.
const AT: [number, number][] = [
  [36, 48],
  [122, 30],
  [208, 50],
  [290, 32],
];
const LANE = smooth([[-6, 58], ...AT, [326, 40]]);

function smooth(pts: [number, number][], t = 1 / 6): string {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = i > 0 ? pts[i - 1] : pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i + 2 < pts.length ? pts[i + 2] : p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export function RevisionRoad({ revision }: { revision: ChapterRevision }) {
  // The card's inside on a 390 phone is 318; narrower phones scale the road down.
  const { width: screen } = useWindowDimensions();
  const w = Math.min(W, Math.max(240, screen - 72));
  const k = w / W;
  const label = revision.stops
    .map((s) => `Day ${s.day}, ${s.state === 'due' ? 'today' : shortDate(s.on)}, ${s.state === 'done' ? 'done' : s.state === 'due' ? 'due' : 'not done'}`)
    .join('; ');
  return (
    <View style={[s.wrap, { width: w }]} accessible accessibilityLabel={label}>
      <Svg width={w} height={H * k} viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <SvgGradient id="lane" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={LANE_FILL} stopOpacity={0} />
            <Stop offset="0.08" stopColor={LANE_FILL} stopOpacity={1} />
            <Stop offset="0.92" stopColor={LANE_FILL} stopOpacity={1} />
            <Stop offset="1" stopColor={LANE_FILL} stopOpacity={0} />
          </SvgGradient>
          <SvgGradient id="dots" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={LANE_DOTS} stopOpacity={0} />
            <Stop offset="0.08" stopColor={LANE_DOTS} stopOpacity={1} />
            <Stop offset="0.92" stopColor={LANE_DOTS} stopOpacity={1} />
            <Stop offset="1" stopColor={LANE_DOTS} stopOpacity={0} />
          </SvgGradient>
        </Defs>
        <Path d={LANE} fill="none" stroke="url(#lane)" strokeWidth={18} strokeLinecap="round" />
        <Path d={LANE} fill="none" stroke="url(#dots)" strokeWidth={2} strokeLinecap="round" strokeDasharray="1 7" />
        {revision.stops.map((stop, i) => (
          <StopMark key={stop.day} stop={stop} x={AT[i][0]} y={AT[i][1]} />
        ))}
      </Svg>
      <View style={s.labels}>
        {revision.stops.map((stop, i) => (
          <View key={stop.day} style={[s.label, { left: AT[i][0] * k - 40 }]}>
            <Text style={s.day}>Day {stop.day}</Text>
            <Text style={[s.date, stop.state === 'due' && s.dateDue]}>{stop.state === 'due' ? 'Today' : shortDate(stop.on)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function StopMark({ stop, x, y }: { stop: RevisionStop; x: number; y: number }) {
  if (stop.state === 'done') {
    return (
      <G>
        <Circle cx={x} cy={y} r={13} fill={colors.green} />
        <Path
          d={`M${x - 5} ${y + 0.5}l3.4 3.4 6.6-7`}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>
    );
  }
  if (stop.state === 'due') {
    return (
      <G>
        <Circle cx={x} cy={y} r={23} fill={look.sun} opacity={0.28} />
        <Circle cx={x} cy={y} r={16} fill={look.sun} />
        <G transform={`translate(${x - 8.5} ${y - 8.5}) scale(0.71)`}>
          <Path
            d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.2h3.2M12 8.5V12l2.5 1.5"
            fill="none"
            stroke={look.navy}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </G>
      </G>
    );
  }
  return <Circle cx={x} cy={y} r={11} fill="#FFFFFF" stroke={RING} strokeWidth={2} />;
}

/** Board-only colours. */
const LANE_FILL = '#EFEEFB';
const LANE_DOTS = '#D9D8FA';
const RING = '#D3D2F6';
/** "Today" under the due stop: the board's dark yellow, 6.1:1 on white. */
const DUE_INK = '#8A6A00';

const s = StyleSheet.create({
  wrap: { alignSelf: 'center' },
  labels: { height: 36, marginTop: 6 },
  label: { position: 'absolute', top: 0, width: 80, alignItems: 'center' },
  day: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: colors.ink },
  date: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  dateDue: { fontFamily: font.medium, color: DUE_INK },
});
