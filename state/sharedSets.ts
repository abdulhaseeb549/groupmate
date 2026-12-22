import { supabase } from '../lib/supabase';
import { callRpc, fail, Result } from './studyCall';
import { Difficulty, fetchLeaderboard, fetchQuizQuestions, joinQuiz, LeaderRow, recordAttempt } from './studyQuiz';
import type { ExtractedQuestion } from './studyQuiz';
import { groupApi } from './groups';

/**
 * Shared sets (backend migration 0042_class_shared_sets.sql): a chapter's
 * MCQs shared with your class, or with friends by a six-letter code. The
 * server makes one fixed copy of the set (only what the AI wrote, and the
 * page numbers), so everyone gets the same questions and one ranking:
 * first try only, score then time (quiz_leaderboard, 0027).
 *
 * Every call returns { ok, data } or { ok: false, error } and never throws.
 */

export type Face = { initials: string; bg: string | null; fg: string | null };

/**
 * A class or a study group (0043) you can share to: its size, and three
 * people for the card's faces. `spaceId` is the class's id, or the group's.
 */
export type ShareTarget = { kind: 'class' | 'group'; spaceId: string; name: string; members: number; faces: Face[] };

export type SharedSet = {
  quizId: string;
  title: string;
  /** "Anatomy", as the sharer saw it. */
  subject: string | null;
  difficulty: Difficulty;
  questionCount: number;
  sharerId: string;
  sharerName: string;
  /** The class it reached you through; null for a code or your own share. */
  spaceId: string | null;
  spaceName: string | null;
  spaceSize: number | null;
  sharedAt: string;
  /** How many people took it (their first try). */
  took: number;
  best: number | null;
  /** Your first try and your place; null until you take it. */
  myScore: number | null;
  myRank: number | null;
  mine: boolean;
};

/** dev/PreviewGate swaps these for fixtures; unused in real builds. */
export const sharedSetDevOverrides: {
  targets?: () => Promise<Result<ShareTarget[]>>;
  list?: () => Promise<Result<SharedSet[]>>;
  open?: (quizId: string) => Promise<Result<SharedSet>>;
  share?: (input: ShareInput) => Promise<Result<{ quizId: string; code: string }>>;
  ranking?: (quizId: string) => Promise<LeaderRow[]>;
  questions?: (quizId: string) => Promise<ExtractedQuestion[]>;
  /** Saved first tries in the preview (nothing reaches the server). */
  attempt?: (quizId: string, score: number, total: number, durationMs: number) => void;
} = {};

/** Missing table/function = 0042 not on this database yet. */
function friendly<T>(out: Result<T>): Result<T> {
  if (out.ok) return out;
  if (out.code === 'PGRST202' || out.code === '42883' || out.code === '42P01') {
    return fail('Sharing with your class is not switched on yet.', 'not_ready');
  }
  if (out.code === 'P0002') return fail('This set is not shared with you.', 'not_found');
  return out;
}

function toSet(r: any): SharedSet {
  return {
    quizId: r.quiz_id,
    title: r.title ?? 'MCQs',
    subject: r.subject_label ?? null,
    difficulty: (['easy', 'medium', 'hard'].includes(r.difficulty) ? r.difficulty : 'medium') as Difficulty,
    questionCount: r.question_count ?? 0,
    sharerId: r.sharer_id,
    sharerName: r.sharer_name ?? 'A classmate',
    spaceId: r.space_id ?? null,
    spaceName: r.space_name ?? null,
    spaceSize: r.space_size ?? null,
    sharedAt: r.shared_at,
    took: r.took ?? 0,
    best: r.best_score ?? null,
    myScore: r.my_score ?? null,
    myRank: r.my_rank ?? null,
    mine: !!r.is_mine,
  };
}

export type ShareInput = {
  /** The quiz the chapter set was played from (the pack's or the practice set's). */
  quizId: string;
  title: string;
  subject: string | null;
  difficulty: Difficulty;
  spaceIds: string[];
  /** Your result: it goes on the ranking as your first try. Null = not played yet. */
  score: number | null;
  total: number | null;
  durationMs: number | null;
};

export const sharedSetApi = {
  /** Your classes, then your study groups, with how many are in each. */
  async targets(): Promise<Result<ShareTarget[]>> {
    if (sharedSetDevOverrides.targets) return sharedSetDevOverrides.targets();
    const [raw, groups] = await Promise.all([callRpc<any[]>('share_targets'), groupApi.list()]);
    const out = friendly(raw);
    // Groups not on the server yet (0043): the classes alone, as before.
    const groupTargets: ShareTarget[] = groups.ok
      ? groups.data.map((g) => ({ kind: 'group', spaceId: g.groupId, name: g.name, members: g.members, faces: g.faces }))
      : [];
    if (!out.ok) return groupTargets.length > 0 ? { ok: true, data: groupTargets } : out;
    const classTargets = (out.data ?? []).map(
      (r): ShareTarget => ({
        kind: 'class',
        spaceId: r.space_id,
        name: r.name,
        members: r.members ?? 0,
        faces: (Array.isArray(r.faces) ? r.faces : []).slice(0, 3).map((f: any) => ({
          initials: typeof f?.initials === 'string' ? f.initials : '··',
          bg: f?.bg ?? null,
          fg: f?.fg ?? null,
        })),
      })
    );
    return { ok: true, data: [...classTargets, ...groupTargets] };
  },

  /** Makes (or reuses) the shared copy, shares it with the classes, and returns its code. */
  async share(input: ShareInput): Promise<Result<{ quizId: string; code: string }>> {
    if (sharedSetDevOverrides.share) return sharedSetDevOverrides.share(input);
    const out = friendly(
      await callRpc<any[]>('share_set', {
        p_quiz_id: input.quizId,
        p_title: input.title,
        p_subject: input.subject,
        p_difficulty: input.difficulty,
        p_space_ids: input.spaceIds,
        p_score: input.score,
        p_total: input.total,
        p_duration_ms: input.durationMs === null ? null : Math.max(0, Math.min(7_200_000, Math.round(input.durationMs))),
      })
    );
    if (!out.ok) return out;
    const row = Array.isArray(out.data) ? out.data[0] : out.data;
    if (!row?.quiz_id || !row?.code) return fail('Could not share it. Try again.');
    return { ok: true, data: { quizId: row.quiz_id, code: row.code } };
  },

  /**
   * Tells the classes it was just shared with (one push each; the server
   * writes the words and keeps it to one such push per class every 3 hours).
   * Fire and forget: a push that fails never undoes the share.
   */
  notifyClass(quizId: string): void {
    if (sharedSetDevOverrides.share) return;
    void supabase.functions.invoke('send-push', { body: { setShareQuizId: quizId } }).catch(() => undefined);
  },

  /** Sets shared with you and the ones you shared, newest first. */
  async list(): Promise<Result<SharedSet[]>> {
    if (sharedSetDevOverrides.list) return sharedSetDevOverrides.list();
    const out = friendly(await callRpc<any[]>('shared_sets'));
    if (!out.ok) return out;
    return { ok: true, data: (out.data ?? []).map(toSet) };
  },

  /** Opens one set: a classmate becomes a member of it, so they can play it. */
  async open(quizId: string): Promise<Result<SharedSet>> {
    if (sharedSetDevOverrides.open) return sharedSetDevOverrides.open(quizId);
    const out = friendly(await callRpc<any[]>('open_shared_set', { p_quiz_id: quizId }));
    if (!out.ok) return out;
    const row = Array.isArray(out.data) ? out.data[0] : out.data;
    if (!row) return fail('This set is not shared with you.', 'not_found');
    return { ok: true, data: toSet(row) };
  },

  /** A friend's code (WhatsApp): joins the set; null quizId when the code is wrong. */
  async join(code: string): Promise<Result<string>> {
    const out = await joinQuiz(code);
    if (!out.quizId) return fail(out.error ?? 'Could not join. Try again.');
    return { ok: true, data: out.quizId };
  },

  /** The ranking: everyone's first try, score then time. */
  async ranking(quizId: string): Promise<LeaderRow[]> {
    if (sharedSetDevOverrides.ranking) return sharedSetDevOverrides.ranking(quizId);
    return fetchLeaderboard(quizId);
  },

  /** The set's questions (once you're on it: open() first). */
  async questions(quizId: string): Promise<Result<ExtractedQuestion[]>> {
    try {
      const qs = sharedSetDevOverrides.questions ? await sharedSetDevOverrides.questions(quizId) : await fetchQuizQuestions(quizId);
      return { ok: true, data: qs };
    } catch {
      return fail("Couldn't load the questions. Try again.");
    }
  },

  /**
   * Sharing a chapter's MCQs straight from the chapter (no result screen):
   * the same one copy and code, with your first try on the chapter's own set
   * as your score, so you are on the ranking your friends join.
   */
  async codeFor(quiz: { id: string; title: string; difficulty: Difficulty }): Promise<Result<{ quizId: string; code: string }>> {
    let mine: LeaderRow | undefined;
    try {
      mine = (await fetchLeaderboard(quiz.id)).find((r) => r.isMe);
    } catch {
      mine = undefined;
    }
    return sharedSetApi.share({
      quizId: quiz.id,
      title: setTitle(quiz.title),
      subject: null,
      difficulty: quiz.difficulty,
      spaceIds: [],
      score: mine?.score ?? null,
      total: mine?.total ?? null,
      durationMs: mine?.durationMs ?? null,
    });
  },

  /** Your go on it. Only your first one counts on the ranking; the server keeps that rule. */
  async attempt(quizId: string, score: number, total: number, durationMs: number): Promise<void> {
    if (sharedSetDevOverrides.attempt) return sharedSetDevOverrides.attempt(quizId, score, total, durationMs);
    try {
      await recordAttempt(quizId, score, total, durationMs);
    } catch {
      // The ranking just won't have this go; the result still shows.
    }
  },
};

/** "Metals and Non-metals · MCQs" → "Metals and Non-metals", for the share words. */
export function setTitle(title: string): string {
  return title.replace(/\s*·\s*MCQs?\s*$/i, '').trim() || title;
}

/** "Join my Pectoral region MCQs on GroupMate …": the WhatsApp message. */
export function setShareMessage(title: string, count: number, code: string): string {
  return (
    `Try my "${title}" MCQs on CapBuddy: ${count} questions, the same for everyone.\n` +
    `${setLink(code)}\n\n` +
    `No link? Open CapBuddy, tap Study, then Friend's code, and type ${code}.`
  );
}

/**
 * The set's link: the invite web page (see groupLink in state/groups.ts),
 * which WhatsApp makes tappable; it opens the app on groupmate://set/CODE.
 */
export function setLink(code: string): string {
  return `https://groupmate-app.pages.dev/s/${code}`;
}

/** Pulls the code out of a groupmate://set/CODE (or invite page /s/CODE) link. Null for any other URL. */
export function parseSetCode(url: string | null): string | null {
  if (!url) return null;
  const match = /(?:\/\/set\/|groupmate-app\.pages\.dev\/s\/)([A-Za-z0-9]{6})\b/.exec(url);
  return match ? match[1].toUpperCase() : null;
}

/** "1st", "2nd", "3rd", "4th", "11th", "22nd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/** "Ayesha Khan" -> "Ayesha". */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}
