import { ReactNode, useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import { useReduceMotion } from '../../home/homeMotion';
import { hm } from '../../../state/focusTimer';
import { dayBefore, StudyPath } from '../../../state/studyStreak';
import { FocusWeek, istWeekStart } from '../../../state/weekStats';
import { colors, look } from '../../../theme';
import { Appear, EASE, font, Glyph } from './parts';

/**
 * Board TFocus2's "This week": three tinted tiles (focus time, sessions,
 * streak) and "Each day", the week's minutes as hatched bars, Monday to
 * Sunday, today solid with its minutes over it. `week` / `path` are null
 * until their reads land (or when a read fails): the tiles show a dash.
 */

const C = {
  lavTop: '#F0F0FF',
  lavInk: '#5A5FD6',
  mintTop: '#E6F8EF',
  butterTop: '#FFF6DA',
  tileText: '#4A4757',
  tileIcon: 'rgba(255,255,255,0.85)',
  stripe: '#D3D1F8',
  barLine: 'rgba(116,121,238,0.28)',
  nowTop: '#8A93F8',
  zero: '#DAD7E3',
} as const;

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TRACK = 120;
const BAR_W = 28;
const TIP_ROOM = 32;

export function WeekSection({ week, path }: { week: FocusWeek | null; path: StudyPath | null }) {
  const streak = path ? path.streak : null;
  return (
    <View>
      <Text style={s.h2} accessibilityRole="header">
        This week
      </Text>
      <View style={s.tiles}>
        <Tile
          top={C.lavTop}
          bottom={look.lavender}
          icon={<Glyph name="clock" size={16} color={C.lavInk} />}
          value={week ? hm(week.totalMinutes) : '–'}
          label="Focus time"
          delay={100}
        />
        <Tile
          top={C.mintTop}
          bottom={look.mintPale}
          icon={<Glyph name="checkc" size={16} color={look.mintInk} />}
          value={week ? String(week.sessions) : '–'}
          label="Sessions"
          delay={140}
        />
        <Tile
          top={C.butterTop}
          bottom={look.butter}
          icon={<Flame />}
          value={streak === null ? '–' : `${streak} ${streak === 1 ? 'day' : 'days'}`}
          label="Streak"
          delay={180}
        />
      </View>
      <Appear delay={200}>
        <DayChart week={week} />
      </Appear>
    </View>
  );
}

function Tile({ top, bottom, icon, value, label, delay }: { top: string; bottom: string; icon: ReactNode; value: string; label: string; delay: number }) {
  return (
    <Appear delay={delay} style={s.tileBox}>
      <LinearGradient colors={[top, bottom]} style={s.tile}>
        <View style={s.tileIcon}>{icon}</View>
        <View style={s.tileWords} accessible accessibilityLabel={`${label}, ${value === '–' ? 'not known yet' : value}`}>
          <Text style={s.tileValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {value}
          </Text>
          <Text style={s.tileLabel} numberOfLines={1}>
            {label}
          </Text>
        </View>
      </LinearGradient>
    </Appear>
  );
}

function Flame() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path
        d="M12.5 2.5c.6 3.3-1 5-2.6 6.6C8.3 10.7 7 12.2 7 14.6a5 5 0 0 0 10 0c0-1.7-.7-3-1.6-4.1.1 1.4-.4 2.4-1.4 2.9.5-3.7-.4-8.3-1.5-10.9z"
        fill="#FF8A3D"
      />
      <Path d="M12 21.2a3 3 0 0 1-3-3c0-1.6 1.3-2.4 2.1-3.4.3 1.1 1 1.6 1.7 1.8.2-.8.2-1.6 0-2.4 1.3 1 2.2 2.3 2.2 4a3 3 0 0 1-3 3z" fill="#FFC94A" />
    </Svg>
  );
}

function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}`;
}

function DayChart({ week }: { week: FocusWeek | null }) {
  const start = week?.days[0]?.iso ?? istWeekStart();
  const end = week?.days[6]?.iso ?? dayBefore(start, -6);
  const days = week?.days ?? Array.from({ length: 7 }, (_, i) => ({ iso: dayBefore(start, -i), minutes: 0 }));
  const today = week ? week.todayIndex : -1;
  // Never let one short day fill the whole height.
  const scale = Math.max(60, ...days.map((d) => d.minutes));
  const heights = days.map((d) => (d.minutes > 0 ? Math.max(12, Math.round((TRACK * d.minutes) / scale)) : 0));
  const todayH = today >= 0 ? heights[today] : 0;
  const headroom = todayH > 0 ? Math.max(0, todayH + TIP_ROOM - TRACK) : 0;
  const said = days.map((d, i) => `${DAY_NAMES[i]} ${hm(d.minutes)}`).join(', ');

  return (
    <View style={s.card}>
      <View style={s.cardHead}>
        <Text style={s.cardTitle}>Each day</Text>
        <Text style={s.range}>
          {shortDate(start)} – {shortDate(end)}
        </Text>
      </View>
      <View style={[s.bars, { height: 150 + headroom }]} accessible accessibilityRole="image" accessibilityLabel={`Focus each day: ${said}`}>
        {days.map((d, i) => {
          const now = i === today;
          const h = heights[i];
          return (
            <View key={d.iso} style={s.col}>
              <View style={s.track}>
                {h > 0 ? <Bar h={h} now={now} delay={200 + i * 50} /> : <View style={s.zero} />}
                {now && h > 0 ? (
                  <View style={[s.tipWrap, { bottom: h + 8 }]} pointerEvents="none">
                    <View style={s.tip}>
                      <Text style={s.tipText}>{hm(d.minutes)}</Text>
                    </View>
                  </View>
                ) : null}
              </View>
              <Text style={[s.day, now && s.dayNow]}>{DAY_LETTERS[i]}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

let hatchIds = 0;

/** One day's bar: grows up from the bottom once (Reduce motion: shown as is). */
function Bar({ h, now, delay }: { h: number; now: boolean; delay: number }) {
  const reduce = useReduceMotion();
  const id = useRef(`focus-hatch-${++hatchIds}`).current;
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, { toValue: 1, duration: 600, delay, easing: EASE, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [reduce, delay, v]);
  const r = Math.min(BAR_W / 2, h / 2);
  return (
    <Animated.View style={[{ width: BAR_W, height: h, transformOrigin: 'bottom' }, { transform: [{ scaleY: v }] }]}>
      {now ? (
        <LinearGradient colors={[C.nowTop, look.periwinkle]} style={{ flex: 1, borderRadius: r }} />
      ) : (
        <Svg width={BAR_W} height={h}>
          <Defs>
            <Pattern id={id} patternUnits="userSpaceOnUse" width={7} height={7} patternTransform="rotate(45)">
              <Rect x={0} y={0} width={7} height={7} fill={look.lavender} />
              <Rect x={0} y={0} width={3} height={7} fill={C.stripe} />
            </Pattern>
          </Defs>
          <Rect x={0.5} y={0.5} width={BAR_W - 1} height={h - 1} rx={r - 0.5} ry={r - 0.5} fill={`url(#${id})`} stroke={C.barLine} strokeWidth={1} />
        </Svg>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  h2: { marginTop: 26, marginBottom: 10, marginHorizontal: 2, fontFamily: font.medium, fontSize: 17, lineHeight: 22, color: colors.ink },
  tiles: { flexDirection: 'row', gap: 10 },
  tileBox: { flex: 1 },
  tile: { height: 100, borderRadius: 22, padding: 12, justifyContent: 'space-between' },
  tileIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: C.tileIcon, alignItems: 'center', justifyContent: 'center' },
  tileWords: { gap: 1 },
  // The app's stat-number role, not the heavy display face (owner, 6 Dec: "too bold and big").
  tileValue: { fontFamily: font.semiBold, fontSize: 18, lineHeight: 23, letterSpacing: -0.2, color: colors.ink, fontVariant: ['tabular-nums'] },
  tileLabel: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: C.tileText },
  card: {
    marginTop: 12,
    paddingTop: 16,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderRadius: 24,
    backgroundColor: colors.surface,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 2 },
  cardTitle: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  range: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  bars: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 14, paddingHorizontal: 4 },
  col: { width: 34, alignItems: 'center', gap: 8 },
  track: { width: BAR_W, height: TRACK, alignItems: 'center', justifyContent: 'flex-end' },
  zero: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.zero },
  tipWrap: { position: 'absolute', left: -40, right: -40, alignItems: 'center' },
  tip: { height: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: look.navy, justifyContent: 'center' },
  tipText: { fontFamily: font.semiBold, fontSize: 12, lineHeight: 16, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  day: { fontFamily: font.medium, fontSize: 12, lineHeight: 15, color: colors.muted },
  dayNow: { fontFamily: font.semiBold, color: colors.ink },
});
