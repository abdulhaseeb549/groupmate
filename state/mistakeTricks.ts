import { supabase } from '../lib/supabase';
import { loadMistakes } from './mistakes';
import { callFn, fail, Result } from './studyCall';
import { Trick, tricksIn } from './tricks';

/**
 * A trick for each mistake (his pick 8 Dec): once a question has been missed
 * twice, the server (Edge Function mistake-trick, migration 0049) writes a
 * short "Remember it" trick for it, and it joins the student's Tricks.
 *
 * Runs quietly in the background: when the Study tab shows and after a
 * prep set. At most 3 questions a call, at most one call every few minutes,
 * and a question is only ever sent once (the server keeps a row for each,
 * trick or not). Any failure just waits for the next time.
 */

const MISSES_NEEDED = 2;
const PER_CALL = 3;
const GAP_MS = 5 * 60_000;

let lastRun = 0;
let running: Promise<number> | null = null;
/** Set when the server doesn't have the function yet (an old backend): stop asking until the app restarts. */
let unavailable = false;

/** DEV_PREVIEW only (dev/prepFixtures.ts). */
export const mistakeTricksDevOverrides: { make?: () => Promise<number>; again?: (questionId: string) => Promise<Trick | null> } = {};

/**
 * "New trick" (his ask 8 Dec: a trick read as confusing): the server writes a
 * different, clearer one for the same question and keeps it in place of the
 * old. null = no better one; the old one stays.
 */
export async function newTrickFor(questionId: string): Promise<Result<Trick | null>> {
  if (mistakeTricksDevOverrides.again) {
    try {
      return { ok: true, data: await mistakeTricksDevOverrides.again(questionId) };
    } catch {
      return fail("Couldn't make one.");
    }
  }
  const out = await callFn<{ trick?: unknown }>('mistake-trick', { again: questionId });
  if (!out.ok) return out;
  const trick = out.data.trick ? tricksIn([out.data.trick])[0] : undefined;
  return { ok: true, data: trick ? { ...trick, questionId } : null };
}

/** Makes tricks for up to 3 mistakes that need one. Resolves to how many were made (0 on any failure). */
export function makeMistakeTricks(): Promise<number> {
  if (mistakeTricksDevOverrides.make) return mistakeTricksDevOverrides.make();
  if (running) return running;
  if (unavailable || Date.now() - lastRun < GAP_MS) return Promise.resolve(0);
  lastRun = Date.now();
  running = run().finally(() => {
    running = null;
  });
  return running;
}

async function run(): Promise<number> {
  try {
    const mistakes = await loadMistakes();
    if (!mistakes.ok) return 0;
    // Newest first, as the notebook lists them.
    const wanted = mistakes.data.filter((m) => m.misses >= MISSES_NEEDED && m.question.id).map((m) => m.question.id as string);
    if (wanted.length === 0) return 0;

    const { data: asked, error } = await supabase.from('mistake_tricks').select('question_id').in('question_id', wanted.slice(0, 60));
    if (error) {
      // 0049 not live yet: nothing to do until it is.
      if (error.code === '42P01' || error.code === 'PGRST205') unavailable = true;
      return 0;
    }
    const done = new Set((asked ?? []).map((r: { question_id: string }) => r.question_id));
    const send = wanted.filter((id) => !done.has(id)).slice(0, PER_CALL);
    if (send.length === 0) return 0;

    const out = await callFn<{ tricks?: unknown[] }>('mistake-trick', { questionIds: send });
    if (!out.ok) {
      // No connection: try again next time. Anything else (no such function yet,
      // today's cap, the AI busy): leave it until the app is opened again.
      if (out.code !== 'offline') unavailable = true;
      return 0;
    }
    return Array.isArray(out.data.tricks) ? out.data.tricks.length : 0;
  } catch {
    return 0;
  }
}
