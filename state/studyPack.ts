import { supabase } from '../lib/supabase';
import { Difficulty, ExtractedQuestion, NoteCardParts, QuestionDetail, QuestionKind, QuestionLevel } from './studyQuiz';
import { WrittenQuiz } from './writtenQuiz';
import { callFn, callRpc, fail, localIso, query, Result } from './studyCall';
import { ChapterPart, readPart } from './chapterPath';

/**
 * Today's pack (migration 0033, `study-pack`): what the student learned
 * today becomes short notes, advanced MCQs and written questions, made from
 * their own books and notebook. The flow (boards BLearned → BPack → FNotes →
 * BQuestion → FWritten → FDone): save a `learned_entries` row, call `start`,
 * show the notes while `mcq` and `written` run, then write the results back
 * onto the `daily_packs` row as each part ends.
 */

export type PackTopic = {
  title: string;
  subjectId?: string | null;
  unitId?: string | null;
  topicId?: string | null;
  from?: 'notebook' | 'picked';
  /** A chapter of the student's own book: the pack takes its next pages (state/chapterPath). */
  bookId?: string | null;
  chapterId?: string | null;
  /** Practice only: just these pages of the chapter (first, last). */
  pages?: [number, number];
};

export type NoteSource = {
  kind: 'book' | 'notebook';
  bookId?: string | null;
  bookTitle?: string | null;
  page?: number | null;
  label?: string | null;
};

/** A pack card: the same kinds as the Study notes (In short, Remember, Memory trick, Quick question). */
export type PackNote = {
  eyebrow: string;
  heading: string;
  formula: string | null;
  points: string[];
  source: NoteSource | null;
} & NoteCardParts;

export type PackSource =
  | { kind: 'notebook'; pages: number }
  | {
      kind: 'book';
      bookId: string;
      title: string;
      subject: string | null;
      chapter: string | null;
      pages: number[];
      /** A pack on one chapter (22 Dec): which chapter, and which day of it. */
      chapterId?: string | null;
      part?: unknown;
    };

/** The chapter and pages a pack covers, when it is one day of a chapter. */
export function packChapter(pack: Pick<Pack, 'sources'>): { bookId: string; chapterId: string | null; part: ChapterPart } | null {
  for (const src of pack.sources) {
    const part = src.kind === 'book' ? readPart(src.part) : null;
    if (src.kind === 'book' && part) return { bookId: src.bookId, chapterId: src.chapterId ?? null, part };
  }
  return null;
}

export type Pack = {
  id: string;
  packOn: string;
  title: string;
  minutes: number;
  topics: PackTopic[];
  notes: PackNote[];
  sources: PackSource[];
  /** Asked for at `start`; null when the pack was read back from the table. */
  mcqCount: number | null;
  writtenCount: number | null;
  /** Viva call questions (study-pack `viva`); null when read back from the table (the server's default is 3). */
  vivaCount: number | null;
  quizId: string | null;
  writtenQuizId: string | null;
  vivaQuizId: string | null;
  notesDoneAt: string | null;
  mcqScore: number | null;
  mcqTotal: number | null;
  writtenMarks: number | null;
  writtenTotal: number | null;
  vivaMarks: number | null;
  vivaTotal: number | null;
  minutesSpent: number | null;
  doneAt: string | null;
};

export type PackQuiz = { id: string; title: string; questions: ExtractedQuestion[] };
export type PackWritten = { id: string; title: string; totalMarks: number; quiz: WrittenQuiz };
export type AnswerCheck = { correct: boolean; correctIndex: number; slip: string | null };
export type NotebookRead = { notebookText: string; topics: PackTopic[]; readable: boolean };

export type PackResults = Partial<{
  notes_done_at: string;
  mcq_score: number;
  mcq_total: number;
  written_marks: number;
  written_total: number;
  viva_marks: number;
  viva_total: number;
  minutes_spent: number;
  done_at: string;
}>;

const BASE_COLUMNS =
  'id, pack_on, status, title, minutes, topics, notes, sources, quiz_id, written_quiz_id, notes_done_at, mcq_score, mcq_total, written_marks, written_total, minutes_spent, done_at';
const PACK_COLUMNS = `${BASE_COLUMNS}, viva_quiz_id, viva_marks, viva_total`;

/** Postgres "no such column": the viva columns (migration 0052) aren't live yet. */
const NO_COLUMN = '42703';

/** A pack select, with the viva columns when the table has them. */
async function selectPacks<T>(run: (columns: string) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<Result<T>> {
  const out = await query<T>(() => run(PACK_COLUMNS));
  if (out.ok || out.code !== NO_COLUMN) return out;
  return query<T>(() => run(BASE_COLUMNS));
}

function fromRow(r: any): Pack {
  return {
    id: r.id,
    packOn: r.pack_on,
    title: r.title ?? '',
    minutes: r.minutes ?? 0,
    topics: Array.isArray(r.topics) ? r.topics : [],
    notes: Array.isArray(r.notes) ? r.notes : [],
    sources: Array.isArray(r.sources) ? r.sources : [],
    mcqCount: null,
    writtenCount: null,
    vivaCount: null,
    quizId: r.quiz_id ?? null,
    writtenQuizId: r.written_quiz_id ?? null,
    vivaQuizId: r.viva_quiz_id ?? null,
    notesDoneAt: r.notes_done_at ?? null,
    mcqScore: r.mcq_score ?? null,
    mcqTotal: r.mcq_total ?? null,
    writtenMarks: r.written_marks ?? null,
    writtenTotal: r.written_total ?? null,
    vivaMarks: r.viva_marks == null ? null : Number(r.viva_marks),
    vivaTotal: r.viva_total ?? null,
    minutesSpent: r.minutes_spent ?? null,
    doneAt: r.done_at ?? null,
  };
}

/** A pack from `start`: new, or (22 Dec) an unfinished day of a chapter opened again, with what is already done on it. */
function fromStart(p: any): Pack {
  return {
    id: p.id,
    packOn: p.packOn,
    title: p.title ?? '',
    minutes: p.minutes ?? 0,
    topics: Array.isArray(p.topics) ? p.topics : [],
    notes: Array.isArray(p.notes) ? p.notes : [],
    sources: Array.isArray(p.sources) ? p.sources : [],
    mcqCount: p.mcqCount ?? null,
    writtenCount: p.writtenCount ?? null,
    vivaCount: p.vivaCount ?? null,
    quizId: p.quizId ?? null,
    writtenQuizId: p.writtenQuizId ?? null,
    vivaQuizId: p.vivaQuizId ?? null,
    notesDoneAt: p.notesDoneAt ?? null,
    mcqScore: p.mcqScore ?? null,
    mcqTotal: p.mcqTotal ?? null,
    writtenMarks: p.writtenMarks == null ? null : Number(p.writtenMarks),
    writtenTotal: p.writtenTotal ?? null,
    vivaMarks: p.vivaMarks == null ? null : Number(p.vivaMarks),
    vivaTotal: p.vivaTotal ?? null,
    minutesSpent: p.minutesSpent ?? null,
    doneAt: p.doneAt ?? null,
  };
}

/** A question from `study-pack` `mcq`, in the shape the quiz player takes. */
function toQuestion(q: any): ExtractedQuestion {
  const detail: QuestionDetail | null = q.detail ?? null;
  return {
    id: q.id,
    prompt: q.prompt,
    choices: q.choices,
    correctIndex: q.correctIndex,
    explanation: q.explanation ?? '',
    kind: (q.kind as QuestionKind) ?? 'single',
    level: (q.level as QuestionLevel | null) ?? null,
    detail,
    sourceLabel: q.source?.label ?? detail?.sourceLabel ?? null,
    sourceBookId: typeof q.source?.bookId === 'string' ? q.source.bookId : null,
    sourcePage: Number.isInteger(q.source?.page) && q.source.page > 0 ? q.source.page : null,
    subjectId: q.subjectId ?? null,
    unitId: q.unitId ?? null,
    topicId: q.topicId ?? null,
  };
}

function toQuiz(q: any): PackQuiz {
  return {
    id: q.id,
    title: q.title ?? 'MCQs',
    questions: (Array.isArray(q.questions) ? q.questions : []).map(toQuestion),
  };
}

export const packApi = {
  /** The newest pack made today, or null. */
  async today(): Promise<Result<Pack | null>> {
    const out = await selectPacks<any[]>((columns) =>
      supabase
        .from('daily_packs')
        .select(columns)
        .eq('pack_on', localIso())
        .neq('status', 'failed')
        .order('created_at', { ascending: false })
        .limit(1)
    );
    if (!out.ok) return out;
    const row = out.data?.[0];
    return { ok: true, data: row && Array.isArray(row.notes) && row.notes.length > 0 ? fromRow(row) : null };
  },

  async get(id: string): Promise<Result<Pack>> {
    const out = await selectPacks<any>((columns) => supabase.from('daily_packs').select(columns).eq('id', id).single());
    if (!out.ok) return out;
    return { ok: true, data: fromRow(out.data) };
  },

  /** The notes of these packs as one list, in the order given (a chapter learned over several days). */
  async notesOf(ids: string[]): Promise<Result<PackNote[]>> {
    const out = await query<any[]>(() => supabase.from('daily_packs').select('id, notes').in('id', ids));
    if (!out.ok) return out;
    const byId = new Map((out.data ?? []).map((r) => [r.id as string, Array.isArray(r.notes) ? (r.notes as PackNote[]) : []]));
    return { ok: true, data: ids.flatMap((id) => byId.get(id) ?? []) };
  },

  /** Up to 6 notebook photos (JPEG base64) read into text and topics. */
  async readNotebook(images: string[], pickedTopicIds: string[]): Promise<Result<NotebookRead>> {
    const out = await callFn<{ notebook?: { notebookText: string; topics: PackTopic[]; readable: boolean } }>('read-study', {
      action: 'notebook',
      images: images.slice(0, 6).map((base64) => ({ base64, mimeType: 'image/jpeg' })),
      pickedTopicIds,
    });
    if (!out.ok) return out;
    const n = out.data.notebook;
    if (!n) return fail("Couldn't read those pages. Try a clearer photo.", 'unreadable');
    return {
      ok: true,
      data: { notebookText: n.notebookText ?? '', topics: Array.isArray(n.topics) ? n.topics : [], readable: n.readable !== false },
    };
  },

  /** Saves "what I learned today": 1 to 12 topics, plus the notebook text if any. */
  async saveLearned(input: { notebookText: string | null; topics: PackTopic[] }): Promise<Result<string>> {
    const out = await query<{ id: string }>(() =>
      supabase
        .from('learned_entries')
        .insert({
          learned_on: localIso(),
          notebook_text: input.notebookText ? input.notebookText.slice(0, 20_000) : null,
          topics: input.topics.slice(0, 12).map((t) => ({
            title: t.title,
            subjectId: t.subjectId ?? null,
            unitId: t.unitId ?? null,
            topicId: t.topicId ?? null,
            from: t.from ?? 'picked',
          })),
        })
        .select('id')
        .single()
    );
    if (!out.ok) return out;
    return { ok: true, data: out.data.id };
  },

  async start(input: {
    learnedEntryId?: string;
    topics?: PackTopic[];
    mcqCount?: number;
    writtenCount?: number;
    vivaCount?: number;
  }): Promise<Result<Pack>> {
    const out = await callFn<{ pack: any }>('study-pack', {
      action: 'start',
      learnedEntryId: input.learnedEntryId,
      topics: input.learnedEntryId ? undefined : input.topics,
      mcqCount: input.mcqCount ?? 12,
      writtenCount: input.writtenCount ?? 2,
      vivaCount: input.vivaCount ?? 3,
      packOn: localIso(),
    });
    // The server still says "pack" in a few errors.
    if (!out.ok) return { ...out, error: out.error.replace(/\bthe pack\b/g, "today's prep").replace(/\bpacks\b/g, 'preps') };
    return { ok: true, data: fromStart(out.data.pack) };
  },

  /** The pack's MCQs. A second call returns the same quiz at no cost. */
  async mcq(packId: string): Promise<Result<PackQuiz>> {
    const out = await callFn<{ quiz: any }>('study-pack', { action: 'mcq', packId });
    if (!out.ok) return out;
    return { ok: true, data: toQuiz(out.data.quiz) };
  },

  /**
   * A practice set on a few topics: 4 to 30 questions, easy / medium / hard.
   * (Until study-pack's 6 Dec change is live, the server stops at 15 and
   * every set is medium.)
   */
  async practice(topics: PackTopic[], questionCount = 4, difficulty: Difficulty = 'medium'): Promise<Result<PackQuiz>> {
    const out = await callFn<{ quiz: any }>('study-pack', {
      action: 'mcq',
      topics: topics.map((t) => ({
        title: t.title,
        subjectId: t.subjectId,
        unitId: t.unitId,
        topicId: t.topicId,
        bookId: t.bookId ?? undefined,
        chapterId: t.chapterId ?? undefined,
        pages: t.pages,
      })),
      questionCount: Math.max(4, Math.min(30, questionCount)),
      difficulty,
    });
    if (!out.ok) return out;
    return { ok: true, data: toQuiz(out.data.quiz) };
  },

  /** The pack's written questions; null when the pack has none. */
  async written(packId: string): Promise<Result<PackWritten | null>> {
    const out = await callFn<{ written: any }>('study-pack', { action: 'written', packId });
    if (!out.ok) return out;
    const w = out.data.written;
    if (!w) return { ok: true, data: null };
    return {
      ok: true,
      data: {
        id: w.id,
        title: w.title ?? 'Written',
        totalMarks: w.totalMarks ?? 0,
        quiz: { title: w.title ?? 'Written', questions: Array.isArray(w.questions) ? w.questions : [] },
      },
    };
  },

  /** Saves the answer (practice_results) and says why a wrong choice was tempting. */
  async recordAnswer(questionId: string, chosen: number, seconds?: number): Promise<Result<AnswerCheck>> {
    const out = await callRpc<any>('record_answer', {
      p_question_id: questionId,
      p_chosen: chosen,
      p_seconds: seconds != null ? Math.round(seconds) : null,
    });
    if (!out.ok) return out;
    const row = Array.isArray(out.data) ? out.data[0] : out.data;
    return {
      ok: true,
      data: { correct: !!row?.correct, correctIndex: row?.correct_index ?? -1, slip: row?.slip ?? null },
    };
  },

  /** Several answers in one go: the ones given while a new quiz was still being saved (StudyScreen). */
  async recordAnswers(answers: { questionId: string; chosen: number; correct: boolean; seconds: number }[]): Promise<Result<null>> {
    if (answers.length === 0) return { ok: true, data: null };
    const rows = answers.map((a) => ({
      kind: 'mcq',
      question_id: a.questionId,
      score: a.correct ? 1 : 0,
      out_of: 1,
      chosen: a.chosen,
      seconds: Math.max(0, Math.min(7200, Math.round(a.seconds))),
    }));
    const out = await query(() => supabase.from('practice_results').insert(rows));
    if (!out.ok) return out;
    return { ok: true, data: null };
  },

  async saveResults(packId: string, patch: PackResults): Promise<Result<null>> {
    const out = await query(() => supabase.from('daily_packs').update(patch).eq('id', packId));
    if (!out.ok) return out;
    return { ok: true, data: null };
  },

  /** The days of this week (Monday first) with a finished pack, as YYYY-MM-DD. */
  async weekDone(): Promise<Result<string[]>> {
    const now = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const out = await query<any[]>(() =>
      supabase.from('daily_packs').select('pack_on').gte('pack_on', localIso(monday)).not('done_at', 'is', null)
    );
    if (!out.ok) return out;
    return { ok: true, data: [...new Set((out.data ?? []).map((r) => r.pack_on as string))] };
  },
};

/** The week strip under "Done for today": Monday to Sunday as YYYY-MM-DD. */
export function thisWeek(now: Date = new Date()): string[] {
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return localIso(d);
  });
}
