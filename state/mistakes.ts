import { supabase } from '../lib/supabase';
import { reportedIds } from './reports';
import { ExtractedQuestion, fetchQuestionsByIds } from './studyQuiz';
import { Result } from './studyCall';
import { formatShortDate } from '../utils/dates';

/**
 * The Mistakes notebook (board PrepMistakes, his pick 8 Dec): every MCQ the
 * student got wrong, worked out from the answers already saved
 * (practice_results, one row per answer). A mistake leaves once it has been
 * answered right twice since it was last missed. A question they reported
 * leaves too (state/reports).
 */

export type Mistake = {
  question: ExtractedQuestion;
  /** Times it was answered wrong. */
  misses: number;
  /** Right answers since the last miss: 0, or 1 ("Right once"); two and it leaves. */
  rightSince: number;
  /** When it was last missed. */
  missedAt: string;
  /** The option picked that time, when the server keeps it (practice_results.chosen). */
  picked: number | null;
  subject: string | null;
  topic: string | null;
};

/** How far back the notebook reads, and how many it shows at most. */
const DAYS = 120;
const MAX = 200;
/** A re-test asks this many, newest mistakes first. */
export const RETEST_SIZE = 10;

type Row = {
  question_id: string;
  subject_id: string | null;
  topic_id: string | null;
  unit_id: string | null;
  score: number;
  out_of: number;
  created_at: string;
  chosen?: number | null;
};

/** DEV_PREVIEW only (dev/prepFixtures.ts): a notebook without a server. */
export const mistakesDevOverrides: { load?: () => Promise<Mistake[]> } = {};

async function answers(): Promise<Row[]> {
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const run = (columns: string) =>
    supabase
      .from('practice_results')
      .select(columns)
      .eq('kind', 'mcq')
      .not('question_id', 'is', null)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(2000);
  // `chosen` arrives with migration 0048; before that, the notebook shows only the right answer.
  const first = await run('question_id, subject_id, topic_id, unit_id, score, out_of, created_at, chosen');
  if (!first.error) return (first.data ?? []) as unknown as Row[];
  if (first.error.code === '42703' || /column/i.test(first.error.message)) {
    const old = await run('question_id, subject_id, topic_id, unit_id, score, out_of, created_at');
    if (old.error) throw old.error;
    return (old.data ?? []) as unknown as Row[];
  }
  throw first.error;
}

/** The questions still open, newest miss first, with what's needed to show them. */
function openOnes(rows: Row[], reported: Set<string>) {
  const byQuestion = new Map<string, Row[]>();
  for (const r of rows) {
    if (reported.has(r.question_id)) continue;
    const list = byQuestion.get(r.question_id);
    if (list) list.push(r);
    else byQuestion.set(r.question_id, [r]);
  }
  const out: { id: string; misses: number; rightSince: number; missedAt: string; picked: number | null; row: Row }[] = [];
  for (const [id, list] of byQuestion) {
    // Newest first: rights until the first wrong.
    let rightSince = 0;
    let lastWrong: Row | null = null;
    for (const r of list) {
      if (Number(r.score) < Number(r.out_of)) {
        lastWrong = r;
        break;
      }
      rightSince++;
    }
    if (!lastWrong || rightSince >= 2) continue;
    const misses = list.filter((r) => Number(r.score) < Number(r.out_of)).length;
    out.push({ id, misses, rightSince, missedAt: lastWrong.created_at, picked: lastWrong.chosen ?? null, row: lastWrong });
  }
  out.sort((a, b) => b.missedAt.localeCompare(a.missedAt));
  return out.slice(0, MAX);
}

export async function loadMistakes(): Promise<Result<Mistake[]>> {
  try {
    if (mistakesDevOverrides.load) return { ok: true, data: await mistakesDevOverrides.load() };
    const [rows, reported] = await Promise.all([answers(), reportedIds()]);
    const open = openOnes(rows, reported);
    if (open.length === 0) return { ok: true, data: [] };
    const subjectIds = [...new Set(open.map((o) => o.row.subject_id).filter((x): x is string => !!x))];
    const topicIds = [...new Set(open.map((o) => o.row.topic_id).filter((x): x is string => !!x))];
    const [questions, subjects, topics] = await Promise.all([
      fetchQuestionsByIds(open.map((o) => o.id)),
      subjectIds.length ? supabase.from('subjects').select('id, name').in('id', subjectIds) : Promise.resolve({ data: [] }),
      topicIds.length ? supabase.from('syllabus_topics').select('id, title').in('id', topicIds) : Promise.resolve({ data: [] }),
    ]);
    const subjectName = new Map(((subjects.data ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
    const topicName = new Map(((topics.data ?? []) as { id: string; title: string }[]).map((t) => [t.id, t.title]));
    const byId = new Map(questions.map((q) => [q.id ?? '', q]));
    const data: Mistake[] = [];
    for (const o of open) {
      const question = byId.get(o.id);
      if (!question || question.choices.length < 2) continue;
      data.push({
        question,
        misses: o.misses,
        rightSince: o.rightSince,
        missedAt: o.missedAt,
        picked: o.picked !== null && o.picked >= 0 && o.picked < question.choices.length && o.picked !== question.correctIndex ? o.picked : null,
        subject: (o.row.subject_id && subjectName.get(o.row.subject_id)) || question.sourceLabel?.split(' · ')[0] || null,
        topic: (o.row.topic_id && topicName.get(o.row.topic_id)) || null,
      });
    }
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't read your mistakes.", code: 'server' };
  }
}

/** How many mistakes are open (the Study tile); null when it can't be read. */
export async function countMistakes(): Promise<number | null> {
  try {
    if (mistakesDevOverrides.load) return (await mistakesDevOverrides.load()).length;
    const [rows, reported] = await Promise.all([answers(), reportedIds()]);
    return openOnes(rows, reported).length;
  } catch {
    return null;
  }
}

/** Mistakes this many pages from today's count as the same chapter's. */
const NEAR_PAGES = 40;

/**
 * Up to `n` open mistakes to mix into today's MCQs (board PrepParts: "15
 * questions · 4 mistakes"), never one the set already has. On a day of a
 * chapter (`place`), the ones from the pages before it come first, the
 * closest pages first; then the ones on today's topics; then the newest.
 */
export async function mistakesFor(
  topicIds: string[],
  skip: Set<string>,
  place: { bookId: string; from: number; to: number } | null = null,
  n = 4
): Promise<ExtractedQuestion[]> {
  const out = await loadMistakes();
  if (!out.ok) return [];
  const wanted = new Set(topicIds);
  const list = out.data.filter((m) => m.question.id && !skip.has(m.question.id));
  const away = (m: Mistake): number | null => {
    const { sourceBookId, sourcePage } = m.question;
    if (!place || sourceBookId !== place.bookId || !sourcePage || sourcePage > place.to) return null;
    const pages = Math.max(0, place.from - sourcePage);
    return pages <= NEAR_PAGES ? pages : null;
  };
  // The list is newest first, and a sort keeps that order between equals.
  const chapter = list.filter((m) => away(m) !== null).sort((a, b) => (away(a) ?? 0) - (away(b) ?? 0));
  const topic = list.filter((m) => !chapter.includes(m) && m.question.topicId && wanted.has(m.question.topicId));
  const rest = list.filter((m) => !chapter.includes(m) && !topic.includes(m));
  return [...chapter, ...topic, ...rest].slice(0, n).map((m) => m.question);
}

/** "Missed 3 times" / "Missed once" / "Right once". */
export function mistakeState(m: Mistake): { label: string; good: boolean } {
  if (m.rightSince >= 1) return { label: 'Right once', good: true };
  return { label: m.misses === 1 ? 'Missed once' : `Missed ${m.misses} times`, good: false };
}

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The notebook's day groups (board PrepMistakes): Today, Yesterday, then "Fri 4 Dec". */
export function whenGroup(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start - t) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${DAYS_SHORT[d.getDay()]} ${formatShortDate(d, now)}`;
}
