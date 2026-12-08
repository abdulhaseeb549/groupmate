import { callFn, fail, Result } from './studyCall';
import { askAboutPage, askAgent } from './studyAgent';
import { MarkedAnswer, SchemePoint } from './writtenQuiz';

/**
 * Viva practice as a call (docs/VIVA_CALL_PLAN.md, boards VivaPrep …
 * VivaReview, approved 8 Dec): the pack's viva questions (study-pack
 * `viva`), one follow-up per question built on what the student said
 * (written-quiz `follow`), and the marking after the call (written-quiz
 * `mark` with the follow-up and its answer). The set is saved like a written
 * set (written_quizzes, origin 'viva') but never listed with them.
 */

export type VivaQuestion = {
  kind: 'viva';
  marks: number;
  prompt: string;
  scheme: SchemePoint[];
  /** What a strong student would say out loud (read out in the review). */
  modelAnswer: string;
  /** Words the answer needs: hints for the phone's speech recognition. */
  keyTerms: string[];
  source?: { bookId?: string | null; page?: number | null; label?: string | null } | null;
};

export type VivaSet = { id: string; title: string; totalMarks: number; questions: VivaQuestion[] };

/** One answer on the call: what was said, the follow-up, and what was said to it. */
export type VivaTurn = { said: string; followUp: string; saidFollow: string };

/** An answer at 80% or more counts as a good one (the result screen's score). */
export const VIVA_GOOD = 0.8;
/** Minutes a viva question takes on the call (with its follow-up). */
export const VIVA_MIN_EACH = 2;
export const VIVA_DEFAULT = 3;

/** A follow-up that isn't back in this time is skipped: the call moves on. */
const FOLLOW_LIMIT_MS = 8_000;

function toQuestion(q: any): VivaQuestion | null {
  if (!q || typeof q.prompt !== 'string' || !q.prompt.trim() || !Array.isArray(q.scheme)) return null;
  return {
    kind: 'viva',
    marks: Number(q.marks) || 4,
    prompt: q.prompt.trim(),
    scheme: q.scheme
      .filter((p: any) => p && typeof p.point === 'string')
      .map((p: any) => ({ point: String(p.point), marks: Number(p.marks) || 1 })),
    modelAnswer: typeof q.modelAnswer === 'string' ? q.modelAnswer : '',
    keyTerms: Array.isArray(q.keyTerms) ? q.keyTerms.filter((t: unknown): t is string => typeof t === 'string') : [],
    source: q.source ?? null,
  };
}

export function isGood(m: MarkedAnswer | null): boolean {
  return !!m && m.outOf > 0 && m.total / m.outOf >= VIVA_GOOD;
}

export const vivaApi = {
  /** The pack's viva set; null when the pack has none. A second call returns the same set at no cost. */
  async forPack(packId: string): Promise<Result<VivaSet | null>> {
    const out = await callFn<{ viva: any }>('study-pack', { action: 'viva', packId });
    if (!out.ok) return out;
    const v = out.data.viva;
    if (!v) return { ok: true, data: null };
    const questions = (Array.isArray(v.questions) ? v.questions : []).map(toQuestion).filter((q: VivaQuestion | null): q is VivaQuestion => !!q);
    return {
      ok: true,
      data: { id: v.id, title: v.title ?? 'Viva', totalMarks: v.totalMarks ?? questions.reduce((n: number, q: VivaQuestion) => n + q.marks, 0), questions },
    };
  },

  /** The follow-up to what they said; '' when there is none (or it came too late). */
  async follow(question: VivaQuestion, said: string): Promise<string> {
    const out = await callFn<{ followUp?: string }>('written-quiz', { action: 'follow', question, said: said.slice(0, 4000) }, FOLLOW_LIMIT_MS);
    return out.ok && typeof out.data.followUp === 'string' ? out.data.followUp.trim() : '';
  },

  /** Marks one answer of the call, with its follow-up. */
  async mark(question: VivaQuestion, turn: VivaTurn): Promise<Result<MarkedAnswer>> {
    const followUp = turn.followUp.trim();
    const out = await callFn<{ marked?: MarkedAnswer }>('written-quiz', {
      action: 'mark',
      question,
      answerText: turn.said,
      followUp: followUp || undefined,
      followUpAnswer: followUp ? turn.saidFollow : undefined,
    });
    if (!out.ok) return out;
    const m = out.data.marked;
    if (!m || !Array.isArray(m.points)) return fail('Something went wrong marking that answer.');
    return { ok: true, data: m };
  },
};

/* ------------------------------------------------------------------ */
/* Explain under an answer in the review                                */
/* ------------------------------------------------------------------ */

export type VivaExplained = { points: string[]; trick: string | null };

const AGAIN = 'No answer came back. Try again.';
const TRICK = /^remember(\s+it)?\s*[:\-–—,]\s*/i;

function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function split(lines: string[]): VivaExplained {
  let trick: string | null = null;
  const points: string[] = [];
  for (const line of lines) {
    const l = line.trim();
    if (!l) continue;
    if (!trick && TRICK.test(l)) trick = l.replace(TRICK, '').trim() || null;
    else points.push(l);
  }
  return { points: points.slice(0, 5), trick };
}

/**
 * The points they missed, explained in short steps with one memory trick:
 * from the book page when the question came from their book (the reader's
 * page ask), else through Ask. One of the day's asks, like Explain under a
 * missed MCQ (state/explainMiss).
 */
export async function explainVivaMiss(m: {
  prompt: string;
  missed: string[];
  bookId: string | null;
  page: number | null;
}): Promise<{ explained: VivaExplained | null; error: string | null }> {
  const points = m.missed.map((p) => clip(p, 80)).slice(0, 3);
  const ask = points.length
    ? `In a viva I missed: ${points.map((p) => `"${p}"`).join(', ')}. Explain these in short steps.`
    : 'Explain the answer in short steps.';

  if (m.bookId && m.page) {
    const out = await askAboutPage(
      { bookId: m.bookId, page: m.page, text: '', selection: clip(m.prompt, 500) },
      `${ask} Use this page. Last point: one memory trick that starts "Remember:".`
    );
    if (!out.points) return { explained: null, error: out.error?.message ?? AGAIN };
    const explained = split(out.points);
    return explained.points.length ? { explained, error: null } : { explained: null, error: AGAIN };
  }

  const out = await askAgent(clip(`${clip(m.prompt, 120)} ${ask} Give a memory trick too.`, 300));
  const r = out.result;
  if (!r) return { explained: null, error: out.error?.message ?? AGAIN };
  if (r.type === 'explain') {
    let trick: string | null = null;
    const pts: string[] = [];
    for (const b of r.explain.blocks) {
      const text = String(b.text ?? '').trim();
      if (!text) continue;
      if (b.type === 'tip' && !trick) trick = text.replace(TRICK, '').trim() || null;
      else pts.push(b.type === 'step' && b.label ? `${b.label}: ${text}` : text);
    }
    return pts.length ? { explained: { points: pts.slice(0, 5), trick }, error: null } : { explained: null, error: AGAIN };
  }
  if (r.type === 'answer') {
    return r.answer.lines.length ? { explained: split(r.answer.lines), error: null } : { explained: null, error: r.answer.title || AGAIN };
  }
  if (r.type === 'reply' && r.reply) return { explained: null, error: r.reply };
  return { explained: null, error: AGAIN };
}
