import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { query, Result } from './studyCall';

/**
 * The Study path tile on Home (board RHomeB) and on the focus timer's done
 * screen: the streak of study days, the last three days, today and tomorrow.
 *
 * A day counts (India time, Asia/Kolkata) when either
 *   - that day's pack is finished (`daily_packs`, owner-only RLS), or
 *   - a focus session of 25 minutes or more finished that day
 *     (`focus_sessions`, owner-only RLS; owner's rule, 5 Dec).
 * Two small reads for the last few weeks.
 */

/** A built pack, as the path needs it. */
export type PathPackRow = { id: string; pack_on: string; done_at: string | null };

/** A finished focus session this long counts its day on the path. */
export const PATH_FOCUS_SECONDS = 1500;

export type StudyPath = {
  /** Study days in a row, up to today (or yesterday while today is open). */
  streak: number;
  /** The three days before today, oldest first. */
  past: { day: string; done: boolean }[];
  todayDone: boolean;
  /** Today's newest built pack, opened on a tap; null when none is made yet. */
  todayPack: { id: string; done: boolean } | null;
  /** Yesterday was missed and today isn't done yet, after at least one study day: the streak broke. */
  broken: boolean;
};

// The streak can't count past what was read; 60 days keeps it one small read.
const WINDOW_DAYS = 60;

const IST_OFFSET_MS = 5.5 * 3_600_000;

/** The India date (YYYY-MM-DD) of a moment. */
export function istIso(at: number | Date = Date.now()): string {
  return new Date(+at + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function dayBefore(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}

export const streakApi = {
  /** Built packs since `WINDOW_DAYS` ago, newest first. */
  async recent(): Promise<Result<PathPackRow[]>> {
    const since = dayBefore(istIso(), WINDOW_DAYS);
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

  /** India days with a finished focus session of 25 min or more, since `WINDOW_DAYS` ago. */
  async focusDays(): Promise<Result<string[]>> {
    const since = new Date(Date.parse(`${dayBefore(istIso(), WINDOW_DAYS)}T00:00:00+05:30`)).toISOString();
    const out = await query<{ ended_at: string }[]>(() =>
      supabase
        .from('focus_sessions')
        .select('ended_at')
        .gte('ended_at', since)
        .gte('focused_seconds', PATH_FOCUS_SECONDS)
        .not('ended_at', 'is', null)
    );
    if (!out.ok) return out;
    return { ok: true, data: [...new Set((out.data ?? []).map((r) => istIso(Date.parse(r.ended_at))))] };
  },

  /**
   * Both reads. The path still shows from the packs if the focus read fails
   * (it only adds days).
   */
  async path(): Promise<Result<{ packs: PathPackRow[]; focusDays: string[] }>> {
    const [packs, focus] = await Promise.all([streakApi.recent(), streakApi.focusDays()]);
    if (!packs.ok) return packs;
    return { ok: true, data: { packs: packs.data, focusDays: focus.ok ? focus.data : [] } };
  },
};

/** Days that count: a finished pack, or a 25+ minute focus session. */
export function studyDays(rows: PathPackRow[], focusDays: Iterable<string> = []): Set<string> {
  const days = new Set(rows.filter((r) => r.done_at).map((r) => r.pack_on));
  for (const d of focusDays) days.add(d);
  return days;
}

export function buildStudyPath(rows: PathPackRow[], now: Date = new Date(), focusDays: Iterable<string> = []): StudyPath {
  const today = istIso(now);
  const doneDays = studyDays(rows, focusDays);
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

  // Rows come newest first, so the first of today's is the one Today's pack tile opens.
  const newest = rows.find((r) => r.pack_on === today);
  return {
    streak,
    past,
    todayDone,
    todayPack: newest ? { id: newest.id, done: !!newest.done_at } : null,
    broken: !todayDone && !doneDays.has(dayBefore(today, 1)) && doneDays.size > 0,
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
    void streakApi.path().then((out) => {
      if (alive && out.ok) setPath(buildStudyPath(out.data.packs, new Date(), out.data.focusDays));
    });
    return () => {
      alive = false;
    };
  }, [enabled, refreshKey]);
  return path;
}
