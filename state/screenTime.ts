import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { AppInfo, ScreenTime, UsageWindow } from '../modules/screen-time';
import { fail, query, Result } from './studyCall';
import { dayBefore, istIso } from './studyStreak';

/**
 * Screen time (boards SToday, SWeek, SUsage; focus part 2): time on the
 * phone and the apps that pulled the student away, beside the minutes they
 * focused.
 *
 * - Phone time comes from Android's usage log (modules/screen-time), read
 *   on the phone only, never saved or sent anywhere.
 * - Focused minutes are the student's own `focus_sessions` rows (owner-only
 *   RLS), counted on the day they started, like the Focus board.
 * - Days are India time (Asia/Kolkata), like the Study path and the board.
 *
 * Comparisons are fair to a day or week still under way: today is compared
 * with yesterday up to the same time, these 7 days with the 7 before them
 * up to the same time.
 */

const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "Pulled you away": the top apps, at most. */
export const TOP_APPS = 4;
/** App icons are read at this many px (38 pt on a 2.5x screen). */
const ICON_PX = 96;

export type PulledApp = { pkg: string; label: string; icon: string | null; ms: number };

export type ScreenDay = {
  iso: string;
  /** "Mon", or "Today". */
  short: string;
  /** "Monday". */
  long: string;
  today: boolean;
  focusedMin: number;
  phoneMs: number;
};

export type ScreenTimeData = {
  today: {
    focusedMin: number;
    phoneMs: number;
    unlocks: number;
    apps: PulledApp[];
    /** Phone time against yesterday up to now, in % (−40 = down 40%). Null with nothing to compare. */
    change: number | null;
  };
  week: {
    days: ScreenDay[];
    focusedMin: number;
    phoneMs: number;
    /** Phone time against the 7 days before, up to the same time, in %. */
    change: number | null;
    best: ScreenDay | null;
  };
};

export type ScreenTimeLoad =
  | { status: 'unavailable' }
  | { status: 'noAccess' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: ScreenTimeData };

/** Midnight India time of an ISO day, as epoch ms. */
export function istDayStart(iso: string): number {
  return Date.parse(`${iso}T00:00:00+05:30`);
}

/** "2 h 10 m", "4 h 05 m", "58 m", "0 m". */
export function spanText(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return `${min} m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h} h ${String(m).padStart(2, '0')} m`;
}

/** Whole-number % change, or null when there is nothing (or almost nothing) to compare with. */
export function percentChange(now: number, before: number): number | null {
  if (before < 5 * 60_000) return null;
  return Math.round(((now - before) / before) * 100);
}

export const screenTimeApi = {
  /** Minutes focused per India day since `sinceIso`, from finished sessions. */
  async focusByDay(sinceIso: string): Promise<Result<Map<string, number>>> {
    const out = await query<{ started_at: string; focused_seconds: number }[]>(() =>
      supabase
        .from('focus_sessions')
        .select('started_at, focused_seconds')
        .gte('started_at', new Date(istDayStart(sinceIso)).toISOString())
        .not('ended_at', 'is', null)
    );
    if (!out.ok) return out;
    const secs = new Map<string, number>();
    for (const r of out.data ?? []) {
      const day = istIso(Date.parse(r.started_at));
      secs.set(day, (secs.get(day) ?? 0) + (r.focused_seconds ?? 0));
    }
    const mins = new Map<string, number>();
    for (const [day, s] of secs) mins.set(day, Math.round(s / 60));
    return { ok: true, data: mins };
  },

  /** Everything both pages need, in one read of the usage log. */
  async load(now = Date.now()): Promise<Result<ScreenTimeData>> {
    const today = istIso(now);
    const days = Array.from({ length: WEEK_DAYS }, (_, i) => dayBefore(today, WEEK_DAYS - 1 - i));
    const spans = [
      ...days.map((iso) => ({ start: istDayStart(iso), end: Math.min(now, istDayStart(iso) + DAY_MS) })),
      // Yesterday up to this time of day.
      { start: istDayStart(dayBefore(today, 1)), end: now - DAY_MS },
      // The 7 days before these, up to the same time.
      { start: istDayStart(dayBefore(today, 2 * WEEK_DAYS - 1)), end: now - WEEK_DAYS * DAY_MS },
    ];

    let windows: UsageWindow[];
    try {
      windows = await ScreenTime.windows(spans);
    } catch {
      return fail("Couldn't read screen time. Try again.", 'device');
    }
    const focus = await screenTimeApi.focusByDay(days[0]);
    // Phone time still shows if the focus read fails; focused minutes read 0.
    const focused = focus.ok ? focus.data : new Map<string, number>();

    const dayRows: ScreenDay[] = days.map((iso, i) => {
      const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
      return {
        iso,
        short: iso === today ? 'Today' : WEEKDAY[weekday].slice(0, 3),
        long: WEEKDAY[weekday],
        today: iso === today,
        focusedMin: focused.get(iso) ?? 0,
        phoneMs: windows[i]?.totalMs ?? 0,
      };
    });
    const todayWin = windows[WEEK_DAYS - 1];
    const yesterdaySoFar = windows[WEEK_DAYS];
    const weekBefore = windows[WEEK_DAYS + 1];

    const pulled = todayWin.apps.filter((a) => a.launchable && !a.own && a.ms >= 60_000).slice(0, TOP_APPS);
    const infos = await ScreenTime.apps(
      pulled.map((a) => a.pkg),
      ICON_PX
    );
    const info = new Map<string, AppInfo>(infos.map((x) => [x.pkg, x]));

    const weekPhone = dayRows.reduce((n, d) => n + d.phoneMs, 0);
    const best = dayRows.reduce<ScreenDay | null>((top, d) => (d.focusedMin > 0 && (!top || d.focusedMin > top.focusedMin) ? d : top), null);

    return {
      ok: true,
      data: {
        today: {
          focusedMin: focused.get(today) ?? 0,
          phoneMs: todayWin.totalMs,
          unlocks: todayWin.unlocks,
          apps: pulled.map((a) => ({
            pkg: a.pkg,
            label: info.get(a.pkg)?.label ?? a.pkg.split('.').pop() ?? a.pkg,
            icon: info.get(a.pkg)?.icon ?? null,
            ms: a.ms,
          })),
          change: percentChange(todayWin.totalMs, yesterdaySoFar.totalMs),
        },
        week: {
          days: dayRows,
          focusedMin: dayRows.reduce((n, d) => n + d.focusedMin, 0),
          phoneMs: weekPhone,
          change: percentChange(weekPhone, weekBefore.totalMs),
          best,
        },
      },
    };
  },
};

/**
 * Screen time for the pages and the done screen's card. Reads again when
 * the app comes back to the front (the student may have just allowed usage
 * access, or used other apps), and on `refreshKey`.
 */
export function useScreenTime(enabled = true, refreshKey: unknown = 0): { load: ScreenTimeLoad; retry: () => void } {
  const [load, setLoad] = useState<ScreenTimeLoad>(() =>
    !ScreenTime.available ? { status: 'unavailable' } : !ScreenTime.hasAccess() ? { status: 'noAccess' } : { status: 'loading' }
  );
  const [tries, setTries] = useState(0);
  const [front, setFront] = useState(0);
  const hasData = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setFront((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (!ScreenTime.available) {
      setLoad({ status: 'unavailable' });
      return;
    }
    if (!ScreenTime.hasAccess()) {
      hasData.current = false;
      setLoad({ status: 'noAccess' });
      return;
    }
    let alive = true;
    // Coming back to the front: keep what is shown while it reads again.
    if (!hasData.current) setLoad({ status: 'loading' });
    void screenTimeApi.load().then((out) => {
      if (!alive) return;
      if (out.ok) {
        hasData.current = true;
        setLoad({ status: 'ready', data: out.data });
      } else if (!hasData.current) {
        setLoad({ status: 'error', message: out.error });
      }
    });
    return () => {
      alive = false;
    };
  }, [enabled, tries, front, refreshKey]);

  const retry = useCallback(() => setTries((n) => n + 1), []);
  return { load, retry };
}
