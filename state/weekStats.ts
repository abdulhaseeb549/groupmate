import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { query, Result } from './studyCall';
import { dayBefore, istIso } from './studyStreak';
import { SubjectProgress, syllabusApi } from './syllabus';

/**
 * The numbers behind Home's three number tiles (board TToday3) and the
 * Focus tab's "This week" (board TFocus2). Owner-only reads (RLS):
 *   - focus_sessions (0039): finished sessions of a minute or more, counted
 *     on the India day they started, weeks Monday to Sunday — the same rules
 *     as the class focus board, so the two never disagree;
 *   - quiz_attempts (0027): every finished MCQ attempt (StudyScreen records
 *     one per quiz played), for "MCQs right";
 *   - syllabus_progress (RPC): topics learned out of topics, for "Syllabus".
 * Front-end reads only; nothing here changes the database.
 */

export type FocusRow = { started_at: string; focused_seconds: number };
export type AttemptRow = { score: number; total: number };

export type FocusWeek = {
  /** Monday first: the India date (YYYY-MM-DD) and the minutes focused that day. */
  days: { iso: string; minutes: number }[];
  /** 0 = Monday … 6 = Sunday. */
  todayIndex: number;
  totalMinutes: number;
  /** Finished sessions of a minute or more. */
  sessions: number;
};

/** Right answers out of questions answered, over the last MCQ_DAYS days. */
export type McqScore = { right: number; total: number };

/** `percent` is null when there is no syllabus with topics yet. */
export type SyllabusPercent = { percent: number | null; subjects: SubjectProgress[] };

/** "MCQs right" looks back this far: recent form, and one small read. */
export const MCQ_DAYS = 30;

/** Monday of the India week holding `now`, as YYYY-MM-DD. */
export function istWeekStart(now: Date = new Date()): string {
  const today = istIso(now);
  const [y, m, d] = today.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Sun … 6 Sat
  return dayBefore(today, (dow + 6) % 7);
}

/** The moment an India day begins, as an ISO time for a query. */
function istDayStart(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00+05:30`)).toISOString();
}

/** The week's seven India dates, Monday first. */
function weekDays(weekStart: string): string[] {
  return [0, 1, 2, 3, 4, 5, 6].map((n) => dayBefore(weekStart, -n));
}

export const weekStatsApi = {
  /** This week's finished focus sessions of a minute or more. */
  async focusSessions(weekStart: string): Promise<Result<FocusRow[]>> {
    const out = await query<FocusRow[]>(() =>
      supabase
        .from('focus_sessions')
        .select('started_at, focused_seconds')
        .gte('started_at', istDayStart(weekStart))
        .not('ended_at', 'is', null)
        .gte('focused_seconds', 60)
    );
    if (!out.ok) return out;
    return { ok: true, data: out.data ?? [] };
  },

  /** The student's MCQ attempts since `sinceIso`. */
  async attempts(sinceIso: string): Promise<Result<AttemptRow[]>> {
    const out = await query<AttemptRow[]>(() =>
      supabase.from('quiz_attempts').select('score, total').gte('created_at', sinceIso)
    );
    if (!out.ok) return out;
    return { ok: true, data: out.data ?? [] };
  },
};

/** Buckets sessions into the week's days (pure; exported for tests and fixtures). */
export function buildFocusWeek(rows: FocusRow[], now: Date = new Date()): FocusWeek {
  const start = istWeekStart(now);
  const isos = weekDays(start);
  const secs = new Map<string, number>(isos.map((iso) => [iso, 0]));
  let sessions = 0;
  for (const r of rows) {
    const day = istIso(Date.parse(r.started_at));
    if (!secs.has(day)) continue;
    secs.set(day, (secs.get(day) ?? 0) + Math.min(r.focused_seconds, 43_200));
    sessions += 1;
  }
  const days = isos.map((iso) => ({ iso, minutes: Math.round((secs.get(iso) ?? 0) / 60) }));
  return {
    days,
    todayIndex: Math.max(0, isos.indexOf(istIso(now))),
    totalMinutes: days.reduce((sum, d) => sum + d.minutes, 0),
    sessions,
  };
}

/**
 * This week's focus. Null until the first read lands (or if it fails).
 * `refreshKey` re-reads it, e.g. when the focus timer closes.
 */
export function useFocusWeek(enabled: boolean, refreshKey?: unknown): FocusWeek | null {
  const [week, setWeek] = useState<FocusWeek | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void weekStatsApi.focusSessions(istWeekStart()).then((out) => {
      if (alive && out.ok) setWeek(buildFocusWeek(out.data));
    });
    return () => {
      alive = false;
    };
  }, [enabled, refreshKey]);
  return week;
}

/** MCQs right over the last MCQ_DAYS days; `total` 0 = none answered yet. */
export function useMcqScore(enabled: boolean, refreshKey?: unknown): McqScore | null {
  const [score, setScore] = useState<McqScore | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const since = istDayStart(dayBefore(istIso(), MCQ_DAYS));
    void weekStatsApi.attempts(since).then((out) => {
      if (!alive || !out.ok) return;
      setScore(
        out.data.reduce<McqScore>((acc, a) => ({ right: acc.right + a.score, total: acc.total + a.total }), {
          right: 0,
          total: 0,
        })
      );
    });
    return () => {
      alive = false;
    };
  }, [enabled, refreshKey]);
  return score;
}

/** Topics learned out of all topics, across subjects; per subject too. */
export function useSyllabusPercent(enabled: boolean, refreshKey?: unknown): SyllabusPercent | null {
  const [value, setValue] = useState<SyllabusPercent | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void syllabusApi.progress().then((out) => {
      if (!alive || !out.ok) return;
      const topics = out.data.reduce((sum, s) => sum + s.topics, 0);
      const learned = out.data.reduce((sum, s) => sum + s.topicsLearned, 0);
      setValue({ percent: topics > 0 ? Math.round((learned / topics) * 100) : null, subjects: out.data });
    });
    return () => {
      alive = false;
    };
  }, [enabled, refreshKey]);
  return value;
}
