import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { classSpaceApi, MySpace } from './classSpace';

/**
 * The weekly focus board (boards QBoard, QClass's "This week", TDone's
 * class rank): `focus_board(p_space_id, p_week_start)` from migration 0039.
 * Every member of the class with their minutes for the week (Monday to
 * Sunday, India time), ranked; only a member of the class gets an answer.
 */

export type BoardRow = {
  userId: string;
  name: string;
  initials: string;
  bg: string;
  fg: string;
  avatarUrl: string | null;
  minutes: number;
  todayMinutes: number;
  sessions: number;
  rank: number;
  isMe: boolean;
};

export type BoardLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; rows: BoardRow[] };

/** The web preview's fake board (dev/focusTimerFixtures.tsx). */
export const focusBoardDevOverrides: { load?: (spaceId: string, weekStart: string) => Promise<BoardRow[]> } = {};

const IST_OFFSET_MS = 5.5 * 3_600_000;

/** Monday of this week (0) or an earlier one (-1 = last week), India time, as YYYY-MM-DD. */
export function weekStartIst(weeksBack = 0, now: number = Date.now()): string {
  const ist = new Date(now + IST_OFFSET_MS);
  const dow = (ist.getUTCDay() + 6) % 7; // Monday 0
  const monday = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - dow + weeksBack * 7);
  return new Date(monday).toISOString().slice(0, 10);
}

function friendly(err: { code?: string; message?: string } | null): string {
  if (err && (err.code === 'PGRST202' || err.code === '42883' || err.code === '42P01')) {
    return 'The focus board is not switched on yet.';
  }
  return 'Could not load the board. Check your internet and try again.';
}

type RawRow = {
  user_id: string;
  full_name: string | null;
  initials: string | null;
  avatar_bg: string | null;
  avatar_fg: string | null;
  avatar_url: string | null;
  focused_minutes: number;
  today_minutes: number;
  sessions: number;
  rank: number;
  is_me: boolean;
};

export async function loadBoard(spaceId: string, weekStart: string): Promise<{ rows: BoardRow[]; error: null } | { rows: null; error: string }> {
  if (focusBoardDevOverrides.load) {
    try {
      return { rows: await focusBoardDevOverrides.load(spaceId, weekStart), error: null };
    } catch (e) {
      return { rows: null, error: e instanceof Error ? e.message : friendly(null) };
    }
  }
  try {
    const { data, error } = await supabase.rpc('focus_board', { p_space_id: spaceId, p_week_start: weekStart });
    if (error) return { rows: null, error: friendly(error) };
    const rows = ((data ?? []) as RawRow[]).map((r) => ({
      userId: r.user_id,
      name: r.full_name?.trim() || 'Classmate',
      initials: r.initials || '?',
      bg: r.avatar_bg || '#ECEBFF',
      fg: r.avatar_fg || '#3F44B8',
      avatarUrl: r.avatar_url,
      minutes: Number(r.focused_minutes) || 0,
      todayMinutes: Number(r.today_minutes) || 0,
      sessions: Number(r.sessions) || 0,
      rank: Number(r.rank) || 0,
      isMe: !!r.is_me,
    }));
    return { rows, error: null };
  } catch {
    return { rows: null, error: friendly(null) };
  }
}

/** The board for one week; `refreshKey` reads it again (Try again, a saved session). Null spaceId = off. */
export function useFocusBoard(spaceId: string | null, weekStart: string, refreshKey: unknown = 0): BoardLoad {
  const [load, setLoad] = useState<BoardLoad>({ status: 'loading' });
  useEffect(() => {
    if (!spaceId) return;
    let alive = true;
    setLoad({ status: 'loading' });
    void loadBoard(spaceId, weekStart).then((out) => {
      if (!alive) return;
      setLoad(out.error !== null ? { status: 'error', message: out.error } : { status: 'ready', rows: out.rows });
    });
    return () => {
      alive = false;
    };
  }, [spaceId, weekStart, refreshKey]);
  return load;
}

/** Who shows on the board: anyone with minutes, and you even at 0. */
export function boardShown(rows: BoardRow[]): BoardRow[] {
  return rows.filter((r) => r.minutes > 0 || r.isMe);
}

/** Your line under your name: "40 min to #3", or null at the top / with nobody above. */
export function gapToNext(rows: BoardRow[]): { rank: number; minutes: number } | null {
  const me = rows.find((r) => r.isMe);
  if (!me) return null;
  const above = rows.filter((r) => r.minutes > me.minutes).sort((a, b) => a.minutes - b.minutes)[0];
  if (!above) return null;
  // Ties share a rank, so drawing level is enough to reach it.
  return { rank: above.rank, minutes: above.minutes - me.minutes };
}

/** "40 min", "1 h 05 m": how far to the next place. */
export function gapText(minutes: number): string {
  return minutes < 60 ? `${Math.max(1, Math.round(minutes))} min` : boardTime(minutes);
}

/** "6 h 10 m", "40 m". */
export function boardTime(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} m`;
  return `${h} h ${String(r).padStart(2, '0')} m`;
}

// ---------------------------------------------------------------------------
// The student's class (the newest one joined): TStart's "With CSE 3B", TDone's rank
// ---------------------------------------------------------------------------

export type MyClass = { status: 'loading' | 'ready' | 'error'; space: MySpace | null };

let classCache: { at: number; space: MySpace | null } | null = null;
const CLASS_TTL_MS = 60_000;

/** Read again on the next use (after joining or leaving a class). */
export function forgetMyClass() {
  classCache = null;
}

export function useMyClass(): MyClass {
  const fresh = classCache && Date.now() - classCache.at < CLASS_TTL_MS ? classCache : null;
  const [state, setState] = useState<MyClass>(fresh ? { status: 'ready', space: fresh.space } : { status: 'loading', space: classCache?.space ?? null });
  useEffect(() => {
    if (fresh) return;
    let alive = true;
    void classSpaceApi.mySpaces().then((out) => {
      if (!alive) return;
      if (out.error !== null) {
        setState({ status: 'error', space: null });
        return;
      }
      const space = out.data[0] ?? null;
      classCache = { at: Date.now(), space };
      setState({ status: 'ready', space });
    });
    return () => {
      alive = false;
    };
    // Once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}
