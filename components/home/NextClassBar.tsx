import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { PressScale } from './homeMotion';
import { SHEEN, Sheen } from './Sheen';
import { CalItem, fetchCalendar } from '../../state/calendar';
import { ymd } from '../../state/deadlines';
import { look } from '../../theme';

/**
 * Board AHome's "Next class" bar: the yellow slot on Home goes to the next
 * class still to come today (from the timetable, through `calendar_items`).
 * With no class left today, Home keeps its Up next bar.
 */

const MANROPE = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
};
const SUB_INK = 'rgba(30,34,87,0.72)';

/**
 * Today's classes (not cancelled) and study sessions (still planned), from
 * the timetable and the study plan. "now" ticks every minute so "starts in"
 * stays true; `reloadKey` re-reads them (Home passes the open calendar /
 * agent screen, so a session moved or added there shows on return).
 */
export function useTodayClasses(
  enabled: boolean,
  reloadKey?: unknown
): { classes: CalItem[]; sessions: CalItem[]; now: Date } {
  const [classes, setClasses] = useState<CalItem[]>([]);
  const [sessions, setSessions] = useState<CalItem[]>([]);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const day = ymd(new Date());
    const byStart = (a: CalItem, b: CalItem) => (a.startsAt ?? '').localeCompare(b.startsAt ?? '');
    fetchCalendar(day, day)
      .then(({ items }) => {
        if (!alive || !items) return;
        setClasses(items.filter((i) => i.kind === 'class' && i.status !== 'cancelled' && i.startsAt).sort(byStart));
        setSessions(items.filter((i) => i.kind === 'session' && i.status === 'planned' && i.startsAt).sort(byStart));
      })
      .catch(() => {});
    const tick = setInterval(() => setNow(new Date()), 60_000);
    return () => {
      alive = false;
      clearInterval(tick);
    };
  }, [enabled, reloadKey]);
  return { classes, sessions, now };
}

function minutesOf(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** The class on now or next today, or null. */
export function nextClass(classes: CalItem[], now: Date): CalItem | null {
  const at = now.getHours() * 60 + now.getMinutes();
  return (
    classes.find((c) => {
      const end = c.endsAt ? minutesOf(c.endsAt) : minutesOf(c.startsAt!) + 60;
      return end > at;
    }) ?? null
  );
}

function clock(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function startsIn(c: CalItem, now: Date): string {
  const at = now.getHours() * 60 + now.getMinutes();
  const mins = minutesOf(c.startsAt!) - at;
  if (mins <= 0) return 'On now';
  if (mins < 60) return `Starts in ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `Starts in ${h} h ${m} min` : `Starts in ${h} h`;
}

/** A study session still to come (or on now) today, or null. */
export function nextSession(sessions: CalItem[], now: Date): CalItem | null {
  return nextClass(sessions, now);
}

export function NextClassBar({ item, now, onOpen }: { item: CalItem; now: Date; onOpen?: () => void }) {
  const isSession = item.kind === 'session';
  const title = item.place ? `${item.title} · ${item.place}` : item.title;
  const when = clock(item.startsAt!);
  const sub = startsIn(item, now);
  const label = `${isSession ? 'Study session' : 'Next class'}, ${title} at ${when}. ${sub}`;

  const body = (
    <>
      <View style={styles.tile}>
        <Svg width={34} height={34} viewBox="0 0 24 24" fill="none">
          <Ellipse cx={12} cy={6} rx={7} ry={2.8} stroke={look.navy} strokeWidth={1.8} />
          <Path
            d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"
            stroke={look.navy}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <View style={styles.text}>
        <Text style={styles.eyebrow} numberOfLines={1}>
          {isSession ? 'STUDY' : 'NEXT CLASS'} · {when}
        </Text>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </>
  );

  if (!onOpen) {
    return (
      <View style={styles.bar} accessible accessibilityLabel={label}>
        <Sheen fill={SHEEN.sun} radius={24} />
        {body}
      </View>
    );
  }
  return (
    <PressScale onPress={onOpen} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Opens your day" style={styles.bar}>
      <Sheen fill={SHEEN.sun} radius={24} />
      {body}
      <View style={styles.go}>
        <Sheen fill={SHEEN.navy} radius={23} />
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
          <Path d="M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5" stroke={look.sun} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 88,
    borderRadius: 24,
    backgroundColor: look.sun,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    boxShadow: '0 12px 24px rgba(240,170,30,0.25)',
  },
  tile: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontFamily: MANROPE.medium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.5,
    color: look.sunInk,
  },
  title: {
    fontFamily: MANROPE.medium,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.2,
    color: look.navy,
  },
  sub: {
    fontFamily: MANROPE.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: SUB_INK,
  },
  go: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
