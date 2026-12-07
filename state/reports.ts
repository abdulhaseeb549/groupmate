import { supabase } from '../lib/supabase';
import { Result } from './studyCall';

/**
 * "Report this question" (board PrepReport, his pick 8 Dec). A reported
 * question leaves the student's sets, re-tests and Mistakes while it is
 * checked (migration 0048, question_reports: each student sees only their
 * own reports).
 */

export type ReportReason = 'wrong' | 'two_right' | 'not_in_notes' | 'unclear' | 'format';

export const REPORT_REASONS: { key: ReportReason; label: string }[] = [
  { key: 'wrong', label: 'The answer is wrong' },
  { key: 'two_right', label: 'Two answers are right' },
  { key: 'not_in_notes', label: 'Not in my notes or books' },
  { key: 'unclear', label: 'Hard to understand' },
  { key: 'format', label: 'Spelling or format' },
];

/** DEV_PREVIEW only (dev/prepFixtures.ts): reports kept in memory. */
export const reportsDevOverrides: {
  send?: (questionId: string, reason: ReportReason, note: string) => Promise<void>;
  ids?: () => Promise<Set<string>>;
} = {};

let cache: Set<string> | null = null;

/** The questions this student has reported. Empty when the table isn't there yet or can't be read. */
export async function reportedIds(): Promise<Set<string>> {
  if (cache) return cache;
  if (reportsDevOverrides.ids) return (cache = await reportsDevOverrides.ids());
  const { data, error } = await supabase.from('question_reports').select('question_id').limit(1000);
  if (error) return new Set();
  cache = new Set(((data ?? []) as { question_id: string }[]).map((r) => r.question_id));
  return cache;
}

export async function reportQuestion(questionId: string, reason: ReportReason, note: string): Promise<Result<null>> {
  const text = note.trim().slice(0, 300);
  try {
    if (reportsDevOverrides.send) await reportsDevOverrides.send(questionId, reason, text);
    else {
      const { error } = await supabase.from('question_reports').insert({ question_id: questionId, reason, note: text || null });
      // Reported twice: it is already being checked.
      if (error && error.code !== '23505') return { ok: false, error: "Couldn't send that. Try again.", code: error.code ?? 'server' };
    }
    (cache ??= new Set()).add(questionId);
    return { ok: true, data: null };
  } catch {
    return { ok: false, error: "Couldn't send that. Try again.", code: 'network' };
  }
}

/** Leaves out questions this student reported. */
export async function withoutReported<T extends { id?: string | null }>(questions: T[]): Promise<T[]> {
  const gone = await reportedIds();
  if (gone.size === 0) return questions;
  return questions.filter((q) => !q.id || !gone.has(q.id));
}
