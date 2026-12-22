import { supabase } from '../lib/supabase';
import { ExtractedQuestion, fetchQuestionsByIds } from './studyQuiz';

/**
 * The 5-minute daily review (migration 0024): every MCQ the student has
 * made comes back on a spaced schedule through `review_items`. The app only
 * reads what is due and says right or wrong per answer; `record_review`
 * does all the scheduling in the database.
 */

/** One sitting: at most this many questions (about 5 minutes at 30 s each). */
export const REVIEW_BATCH = 10;

/** Fixtures for the web preview. */
export const reviewDevOverrides: {
  dueCount?: () => Promise<number>;
  dueQuestions?: () => Promise<ExtractedQuestion[]>;
  record?: (questionId: string, correct: boolean) => Promise<void>;
} = {};

/** The phone's local date, "YYYY-MM-DD" (the server schedules by the student's local date too). */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** How many questions are due today or earlier. 0 on any error: the row simply hides. */
export async function fetchDueReviewCount(): Promise<number> {
  if (reviewDevOverrides.dueCount) return reviewDevOverrides.dueCount();
  const { count, error } = await supabase
    .from('review_items')
    .select('question_id', { count: 'exact', head: true })
    .lte('due_on', today());
  if (error) return 0;
  return count ?? 0;
}

/** Today's sitting: the most overdue first, at most REVIEW_BATCH. */
export async function fetchDueReview(): Promise<ExtractedQuestion[]> {
  if (reviewDevOverrides.dueQuestions) return reviewDevOverrides.dueQuestions();
  const { data, error } = await supabase
    .from('review_items')
    .select('question_id')
    .lte('due_on', today())
    .order('due_on', { ascending: true })
    .limit(REVIEW_BATCH);
  if (error) throw new Error('Could not load your questions. Check your internet and try again.');
  const ids = (data ?? []).map((r: { question_id: string }) => r.question_id);
  // Only questions with four choices play in the quiz player.
  return (await fetchQuestionsByIds(ids)).filter((q) => !!q.id && q.choices.length >= 2);
}

/** Right or wrong for one question; the next due date is the server's call. Fire-and-forget. */
export async function recordReview(questionId: string, correct: boolean): Promise<void> {
  if (reviewDevOverrides.record) return reviewDevOverrides.record(questionId, correct);
  await supabase.rpc('record_review', { p_question_id: questionId, p_correct: correct });
}
