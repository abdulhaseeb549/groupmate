import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { localIso, query, Result } from './studyCall';

/**
 * The Study path tile on Home (board RHomeB): the streak of days with a
 * finished pack, the last three days, today and tomorrow. All from one read
 * of the owner's built packs (`daily_packs`, owner-only RLS) for the last
 * few weeks.
 */

/** A built pack, as the path needs it. */
export type PathPackRow = { id: string; pack_on: string; done_at: string | null };

export type StudyPath = {
  /** Days in a row with a finished pack, up to today (or yesterday while today is open). */
  streak: number;
  /** The three days before today, oldest first. */
  past: { day: string; done: boolean }[];
  todayDone: boolean;
  /** Today's newest built pack, opened on a tap; null when none is made yet. */
  todayPack: { id: string; done: boolean } | null;
};

// The streak can't count past what was read; 60 days keeps it one small read.
const WINDOW_DAYS = 60;

function dayBefore(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return localIso(new Date(y, m - 1, d - n));
}

export const streakApi = {
  /** Built packs since `WINDOW_DAYS` ago, newest first. */
  async recent(): Promise<Result<PathPackRow[]>> {
    const since = dayBefore(localIso(), WINDOW_DAYS);
    const out = await query<PathPackRow[]>(() =>
      supabase
        .from('daily_packs')
        .select('id, pack_on, done_at')
        .gte('pack_on', since)
        .eq('status', 'ready')
        .order('pack_on', { ascending: false })
        .order('created_at', { ascending: false })
    );
    if (!out.ok) return out;
    return { ok: true, data: out.data ?? [] };
  },
};

export function buildStudyPath(rows: PathPackRow[], now: Date = new Date()): StudyPath {
  const today = localIso(now);
  const doneDays = new Set(rows.filter((r) => r.done_at).map((r) => r.pack_on));
  const todayDone = doneDays.has(today);

  let streak = 0;
  let day = todayDone ? today : dayBefore(today, 1);
  while (doneDays.has(day)) {
    streak += 1;
    day = dayBefore(day, 1);
  }

  const past = [3, 2, 1].map((n) => {
    const d = dayBefore(today, n);
    return { day: d, done: doneDays.has(d) };
  });

  // Rows come newest first, so the first of today's is the one PackCard shows.
  const newest = rows.find((r) => r.pack_on === today);
  return {
    streak,
    past,
    todayDone,
    todayPack: newest ? { id: newest.id, done: !!newest.done_at } : null,
  };
}

/**
 * The path for Home; null until the first read lands (or if it fails).
 * `refreshKey` re-reads it, e.g. when the pack screens close.
 */
export function useStudyPath(enabled: boolean, refreshKey?: unknown): StudyPath | null {
  const [path, setPath] = useState<StudyPath | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void streakApi.recent().then((out) => {
      if (alive && out.ok) setPath(buildStudyPath(out.data));
    });
    return () => {
      alive = false;
    };
  }, [enabled, refreshKey]);
  return path;
}
