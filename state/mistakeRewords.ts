import { supabase } from '../lib/supabase';
import { loadMistakes } from './mistakes';
import { callFn } from './studyCall';
import { ExtractedQuestion } from './studyQuiz';

/**
 * Mistakes come back reworded (his pick 8 Dec). A question the student got
 * wrong is asked again (mixed into Today's prep, or the notebook's Re-test)
 * in new words and with its options shuffled, so they have to know the
 * answer, not recognise the sentence or where the answer sat.
 *
 * - The new words are written on the server ahead of time (Edge Function
 *   mistake-reword, migration 0051), quietly in the background: when the
 *   Study tab shows and after a prep set. Only the question line changes;
 *   the options keep their exact words. No new words yet (or none safe):
 *   the old line, still shuffled.
 * - A shuffled question carries `shownFrom` (each shown option's place in
 *   the original), and its answer is saved as the original option
 *   (originalChoice), so the server's marking, the notebook and the tricks
 *   stay as they are.
 */

const PER_CALL = 6;
const GAP_MS = 5 * 60_000;
/** Reading the new lines never holds a set up for longer than this. */
const LINES_WAIT_MS = 4000;
/** Kinds the server rewords (statements, assertion-reason and match come back as they were). */
const REWORD_KINDS = new Set(['single', 'case', 'numerical']);
/** Kinds whose options come in a set order: never shuffled. */
const FIXED_ORDER = new Set(['statements', 'assertion_reason']);
/** An option that points at the others, or text that names one by letter ("option B"): the order stays. */
const ORDER_BOUND = [
  /\b(all|none|both|neither) of (the )?(above|these)\b/i,
  /\bboth\s*\(?[a-d]\)?\s*(and|&)\s*\(?[a-d]\)?(?![\p{L}])/iu,
  /\b[Oo]ptions?\s*\(?[A-D]\)?(?=$|[\s.,;:?!)])|\b[Cc]hoices?\s*\(?[A-D]\)?(?=$|[\s.,;:?!)])/,
];

let lastRun = 0;
let running: Promise<number> | null = null;
/** Set when the server doesn't have the function or table yet (an old backend): stop asking until the app restarts. */
let unavailable = false;

/** DEV_PREVIEW only (dev/prepFixtures.ts). */
export const mistakeRewordsDevOverrides: { make?: () => Promise<number>; lines?: () => Promise<Map<string, string>> } = {};

/** Asks for new words for up to 6 open mistakes that have none yet. Resolves to how many were written (0 on any failure). */
export function makeMistakeRewords(): Promise<number> {
  if (mistakeRewordsDevOverrides.make) return mistakeRewordsDevOverrides.make();
  if (running) return running;
  if (unavailable || Date.now() - lastRun < GAP_MS) return Promise.resolve(0);
  lastRun = Date.now();
  running = run().finally(() => {
    running = null;
  });
  return running;
}

const missingTable = (code?: string) => code === '42P01' || code === 'PGRST205';

async function run(): Promise<number> {
  try {
    const mistakes = await loadMistakes();
    if (!mistakes.ok) return 0;
    // Newest first, as the notebook lists them (the next to come back).
    const wanted = mistakes.data
      .filter((m) => m.question.id && REWORD_KINDS.has(m.question.kind ?? 'single'))
      .map((m) => m.question.id as string);
    if (wanted.length === 0) return 0;

    const { data: asked, error } = await supabase.from('mistake_rewords').select('question_id').in('question_id', wanted.slice(0, 60));
    if (error) {
      // 0051 not live yet: nothing to do until it is.
      if (missingTable(error.code)) unavailable = true;
      return 0;
    }
    const done = new Set((asked ?? []).map((r: { question_id: string }) => r.question_id));
    const send = wanted.filter((id) => !done.has(id)).slice(0, PER_CALL);
    if (send.length === 0) return 0;

    const out = await callFn<{ rewords?: unknown[] }>('mistake-reword', { questionIds: send });
    if (!out.ok) {
      // No connection: try again next time. Anything else (no such function yet,
      // today's cap, the AI busy): leave it until the app is opened again.
      if (out.code !== 'offline') unavailable = true;
      return 0;
    }
    return Array.isArray(out.data.rewords) ? out.data.rewords.length : 0;
  } catch {
    return 0;
  }
}

/** The new lines kept for these questions; empty when there are none (or they can't be read in time). */
async function newLines(ids: string[]): Promise<Map<string, string>> {
  if (mistakeRewordsDevOverrides.lines) return mistakeRewordsDevOverrides.lines();
  if (ids.length === 0 || unavailable) return new Map();
  const read = (async () => {
    try {
      const { data, error } = await supabase
        .from('mistake_rewords')
        .select('question_id, prompt')
        .in('question_id', ids)
        .not('prompt', 'is', null);
      if (error) {
        if (missingTable(error.code)) unavailable = true;
        return new Map<string, string>();
      }
      const rows = (data ?? []) as { question_id: string; prompt: string | null }[];
      return new Map(rows.filter((r) => typeof r.prompt === 'string' && r.prompt.trim()).map((r) => [r.question_id, (r.prompt as string).trim()]));
    } catch {
      return new Map<string, string>();
    }
  })();
  const late = new Promise<Map<string, string>>((resolve) => setTimeout(() => resolve(new Map()), LINES_WAIT_MS));
  return Promise.race([read, late]);
}

/** Mistakes as they come back: in new words where there are some, the options shuffled. */
export async function asComeBack(questions: ExtractedQuestion[]): Promise<ExtractedQuestion[]> {
  if (questions.length === 0) return questions;
  const lines = await newLines(questions.map((q) => q.id).filter((x): x is string => !!x));
  return questions.map((q) => shuffled(q.id && lines.has(q.id) ? { ...q, prompt: lines.get(q.id)! } : q));
}

/** The options in a new order, the right one never where it was. Kinds with a set order, and options that point at each other, stay as they are. */
export function shuffled(q: ExtractedQuestion, random: () => number = Math.random): ExtractedQuestion {
  const n = q.choices.length;
  if (n < 2 || q.shownFrom || FIXED_ORDER.has(q.kind ?? 'single')) return q;
  if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= n) return q;
  if ([...q.choices, q.explanation ?? ''].some((t) => ORDER_BOUND.some((re) => re.test(t)))) return q;
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // The right answer moves: if it landed where it was, it swaps with any other place, evenly.
  const at = order.indexOf(q.correctIndex);
  if (at === q.correctIndex) {
    const k = (at + 1 + Math.floor(random() * (n - 1))) % n;
    [order[at], order[k]] = [order[k], order[at]];
  }
  const slips = q.detail?.slips;
  return {
    ...q,
    choices: order.map((k) => q.choices[k]),
    correctIndex: order.indexOf(q.correctIndex),
    // Why each wrong option tempts: kept with its option (dropped if it doesn't line up).
    detail: q.detail && Array.isArray(slips) ? { ...q.detail, slips: slips.length === n ? order.map((k) => slips[k]) : undefined } : q.detail,
    shownFrom: order,
  };
}

/** The option as the server knows it: on a shuffled question, the shown option's first place. */
export function originalChoice(q: ExtractedQuestion, shown: number): number {
  const from = q.shownFrom?.[shown];
  return typeof from === 'number' ? from : shown;
}
