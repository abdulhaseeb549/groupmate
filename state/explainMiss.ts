import { explainMissedQuestion, MissQuestion } from './studyAgent';

/**
 * Explain under a missed question in a test's review (6 Dec design; one call
 * since 11 Dec): why the right answer is right and the student's pick isn't,
 * in 2 or 3 short points, the same idea told as a short story, then one
 * memory trick. Any question the app showed: from the student's own book
 * (explained with that page), a quiz made from a PDF, a shared set. Before
 * 11 Dec a question not from one of their books went through Ask, which
 * turned away a topic outside their syllabus and books, so a PDF's questions
 * could not be explained. It is one of the day's asks.
 */

export type Miss = MissQuestion;

export type MissExplained = { points: string[]; story: string | null; trick: string | null };

const AGAIN = 'No answer came back. Try again.';

export async function explainMiss(m: Miss): Promise<{ explained: MissExplained | null; error: string | null }> {
  const out = await explainMissedQuestion(m);
  if (!out.answer) return { explained: null, error: out.error?.message ?? AGAIN };
  return { explained: out.answer, error: null };
}
