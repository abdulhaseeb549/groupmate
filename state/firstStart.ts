import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { starterSet, starterTitle } from '../data/starterQuestions';
import { loadAboutYou, saveAboutYou, saveSetupSeen, StudyTrack, TRACK_LABEL } from './aboutYou';
import { markSnapPrompted } from './snapPrompt';
import { packApi } from './studyPack';
import { commitQuiz, hasMyAttempt, recordAttempt, recordBestScore } from './studyQuiz';

/**
 * A new student's first two minutes (22 Dec): pick a course, answer five
 * questions, see the score, and only then make an account.
 *
 * `Start` is what they did before the account: it waits on this phone,
 * because confirming the email leaves the app and comes back. When the
 * account signs in here, adoptStart() puts it in: the course at once, then
 * the quiz, its score and every answer (so the wrong ones are in Mistakes).
 * Anything that doesn't get through is tried again the next time the app opens.
 *
 * `FirstDay` keeps Today and Study in their short, first-day form until the
 * student has something of their own.
 */

export type StartAnswer = { chosen: number; seconds: number };

export type Start = {
  track: StudyTrack;
  /** One per question, in order; empty when the questions were closed. */
  answers: StartAnswer[];
  at: string;
  /** The account it went to, once one has signed in. */
  userId?: string;
  /** Set once the quiz is saved, so a second try never saves it twice. */
  quizId?: string;
  questionIds?: (string | null)[];
};

const START_KEY = 'groupmate:firstStart';
const dayKey = (userId: string) => `groupmate:firstDay:${userId}`;
/** A start nobody made an account for is forgotten after this long. */
const KEEP_MS = 30 * 86_400_000;

/** The web preview's stand-ins (dev/PreviewGate.tsx); never set in a release build. */
export const firstStartDevOverrides: { ownThings?: () => Promise<boolean> } = {};

/* ------------------------------------------------------------------ */
/* Before the account                                                  */
/* ------------------------------------------------------------------ */

export async function loadStart(): Promise<Start | null> {
  try {
    const raw = await AsyncStorage.getItem(START_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Start>;
    if (!s.track || !(s.track in TRACK_LABEL) || !Array.isArray(s.answers) || typeof s.at !== 'string') return null;
    if (!(Date.now() - Date.parse(s.at) < KEEP_MS)) return null;
    const count = starterSet(s.track).questions.length;
    return { ...(s as Start), answers: s.answers.length === count ? s.answers : [] };
  } catch {
    return null;
  }
}

export async function saveStart(start: Start): Promise<void> {
  await AsyncStorage.setItem(START_KEY, JSON.stringify(start)).catch(() => {});
}

export async function clearStart(): Promise<void> {
  await AsyncStorage.removeItem(START_KEY).catch(() => {});
}

/** The score page's numbers, from the answers. */
export function startScore(start: Pick<Start, 'track' | 'answers'>): { score: number; total: number; bestStreak: number; durationMs: number } {
  const { questions } = starterSet(start.track);
  let score = 0;
  let run = 0;
  let bestStreak = 0;
  let seconds = 0;
  start.answers.forEach((a, i) => {
    const right = questions[i]?.correctIndex === a.chosen;
    score += right ? 1 : 0;
    run = right ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
    seconds += a.seconds;
  });
  return { score, total: questions.length, bestStreak, durationMs: seconds * 1000 };
}

/* ------------------------------------------------------------------ */
/* The first day                                                       */
/* ------------------------------------------------------------------ */

export type FirstDay = { userId: string; track: StudyTrack };

let day: FirstDay | null = null;
const watchers = new Set<() => void>();

function setDay(next: FirstDay | null) {
  day = next;
  watchers.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
  };
}

const now = () => day;

/**
 * This account's first day, or null once it is over (and for everyone who
 * started before 22 Dec). `again`: looked at again each time it changes (a
 * page that may have added something has closed).
 */
export function useFirstDay(userId: string | undefined, again?: unknown): FirstDay | null {
  const value = useSyncExternalStore(subscribe, now, now);
  const mine = value && value.userId === userId ? value : null;
  const on = mine !== null;
  useEffect(() => {
    if (on) void checkFirstDay();
  }, [on, again]);
  return mine;
}

/** Read before the app draws (FirstRunGate), so Today never shows one form and then the other. */
export async function loadFirstDay(userId: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(dayKey(userId));
    const saved = raw ? (JSON.parse(raw) as Partial<FirstDay>) : null;
    setDay(saved?.track && saved.track in TRACK_LABEL ? { userId, track: saved.track } : null);
  } catch {
    setDay(null);
  }
}

/** The student has something of their own now: the full Today and Study from here on. */
function endFirstDay() {
  if (!day) return;
  const { userId } = day;
  setDay(null);
  void AsyncStorage.removeItem(dayKey(userId)).catch(() => {});
}

/** Looks for anything of the student's own (made here or on another phone) and ends the first day if there is. */
async function checkFirstDay(): Promise<void> {
  const mine = day;
  if (!mine) return;
  const own = await (firstStartDevOverrides.ownThings ?? (() => ownThings(mine.track)))().catch(() => false);
  if (own && day?.userId === mine.userId) endFirstDay();
}

/**
 * Any subject (a timetable or a syllabus makes them), book, to-do, deadline,
 * study time, exam, prep, or quiz other than the first five. RLS keeps each
 * to this account.
 */
async function ownThings(track: StudyTrack): Promise<boolean> {
  const firstFive = starterTitle(starterSet(track));
  const any = async (table: string) => {
    const { data, error } = await supabase.from(table).select('id').limit(1);
    return !error && !!data && data.length > 0;
  };
  const quizzes = async () => {
    const { data, error } = await supabase.from('quizzes').select('title').limit(5);
    return !error && !!data && data.some((r) => r.title !== firstFive);
  };
  const found = await Promise.all([
    ...['subjects', 'books', 'todos', 'deadlines', 'study_sessions', 'exams', 'daily_packs', 'written_quizzes'].map(any),
    quizzes(),
  ]);
  return found.some(Boolean);
}

/* ------------------------------------------------------------------ */
/* The account                                                         */
/* ------------------------------------------------------------------ */

/**
 * An account has signed in on this phone. If a start is waiting, it goes to
 * this account: true when it did (the older setup is then not shown).
 * `createdAt`: when the account was made. One older than the start keeps its
 * own Today; only its score is added.
 */
export async function adoptStart(userId: string, createdAt: string | undefined): Promise<boolean> {
  const start = await loadStart();
  if (!start) return false;
  if (start.userId && start.userId !== userId) return false;
  const first = !start.userId;
  const mine: Start = { ...start, userId };
  if (first) {
    // The account's clock is the server's and the start's is the phone's: an hour's slack.
    const isNew = !createdAt || Date.parse(createdAt) > Date.parse(start.at) - 3_600_000;
    await saveStart(mine);
    if (!(await loadAboutYou(userId))) await saveAboutYou(userId, { track: start.track, className: null, mbbsYear: null });
    await saveSetupSeen(userId);
    // "Snap today's notes" waits a day: Today already asks for the same thing.
    await markSnapPrompted(userId);
    if (isNew) {
      setDay({ userId, track: start.track });
      await AsyncStorage.setItem(dayKey(userId), JSON.stringify({ track: start.track })).catch(() => {});
    }
  }
  void saveToAccount(mine);
  return true;
}

let saving = false;

/** The quiz, its score and its answers into the account. Stops at the first thing that fails; the next open carries on. */
async function saveToAccount(start: Start): Promise<void> {
  if (saving) return;
  saving = true;
  try {
    if (start.answers.length === 0) {
      await clearStart();
      return;
    }
    const set = starterSet(start.track);
    const { score, total, durationMs } = startScore(start);
    let { quizId, questionIds } = start;
    if (!quizId) {
      const out = await commitQuiz({ title: starterTitle(set), questions: set.questions }, 'easy', null);
      if (!out.quizId) return;
      quizId = out.quizId;
      questionIds = out.questionIds;
      await saveStart({ ...start, quizId, questionIds });
    }
    if (!(await hasMyAttempt(quizId))) await recordAttempt(quizId, score, total, durationMs);
    await recordBestScore(quizId, score);
    const answers = start.answers.flatMap((a, i) => {
      const questionId = questionIds?.[i];
      return questionId ? [{ questionId, chosen: a.chosen, correct: a.chosen === set.questions[i].correctIndex, seconds: a.seconds }] : [];
    });
    const saved = await packApi.recordAnswers(answers);
    if (!saved.ok) return;
    await clearStart();
  } catch {
    // No internet: the start is still on this phone for next time.
  } finally {
    saving = false;
  }
}
