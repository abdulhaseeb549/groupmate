import { useEffect, useState } from 'react';
import { CalItem, fetchCalendar } from '../../state/calendar';
import { ymd } from '../../state/deadlines';

/**
 * Today's classes and study sessions for Home's Up next card (board
 * TToday3): the next class still to come today (from the timetable, through
 * `calendar_items`), else the next study session.
 */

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

/** "9:15 PM" from "21:15:00". */
export function clockOf(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** Minutes from now until a time today ("21:15:00"); negative once it has passed. */
export function minutesUntil(t: string, now: Date): number {
  return minutesOf(t) - (now.getHours() * 60 + now.getMinutes());
}

/** "in 2 h 50 min", "in 20 min", "On now". */
export function countdown(c: CalItem, now: Date): string {
  const mins = minutesUntil(c.startsAt!, now);
  if (mins <= 0) return 'On now';
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `in ${h} h ${m} min` : `in ${h} h`;
}

/** A study session still to come (or on now) today, or null. */
export function nextSession(sessions: CalItem[], now: Date): CalItem | null {
  return nextClass(sessions, now);
}
