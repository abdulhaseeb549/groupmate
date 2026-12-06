import AsyncStorage from '@react-native-async-storage/async-storage';
import { localIso } from './studyCall';

/**
 * Revising a learned chapter (boards LBook, LRevise): four stops, 1, 3, 7
 * and 21 days after the day it was learned. There is no table for this and
 * the backend stays as it is, so the done stops are kept on this phone, per
 * account, book and chapter (the same way state/aboutYou.ts keeps its
 * answers): `{ learnedOn, done: { '1': 'YYYY-MM-DD', … } }`.
 */

export const REVISION_DAYS = [1, 3, 7, 21] as const;
export type RevisionDay = (typeof REVISION_DAYS)[number];

export type RevisionRecord = {
  learnedOn: string;
  done: Partial<Record<'1' | '3' | '7' | '21', string>>;
};

export type RevisionStop = {
  day: RevisionDay;
  /** The day it falls on, YYYY-MM-DD. */
  on: string;
  /** done; due = today or overdue and not done; missed = passed, a later stop is due; upcoming. */
  state: 'done' | 'due' | 'missed' | 'upcoming';
};

export type ChapterRevision = {
  learnedOn: string;
  learnedToday: boolean;
  stops: RevisionStop[];
  /** The stop to do now, or null. */
  due: RevisionStop | null;
  /** The next stop after today that isn't done, or null. */
  next: RevisionStop | null;
  /** Stops done so far. */
  doneCount: number;
};

const key = (userId: string, bookId: string, chapterId: string) => `groupmate:revision:${userId}:${bookId}:${chapterId}`;

/** YYYY-MM-DD plus `n` days, counted on the calendar (no clock or zone drift). */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return localIso(new Date(y, (m || 1) - 1, (d || 1) + n));
}

/** The schedule for a chapter learned on `learnedOn`, with what's done. */
export function chapterRevision(
  learnedOn: string,
  done: RevisionRecord['done'] = {},
  today: string = localIso()
): ChapterRevision {
  const raw = REVISION_DAYS.map((day) => ({ day, on: addDays(learnedOn, day), isDone: !!done[String(day) as '1'] }));
  // The latest stop that has come round and isn't done: doing it covers any missed before it.
  let dueAt = -1;
  raw.forEach((s, i) => {
    if (!s.isDone && s.on <= today) dueAt = i;
  });
  const stops: RevisionStop[] = raw.map((s, i) => ({
    day: s.day,
    on: s.on,
    state: s.isDone ? 'done' : i === dueAt ? 'due' : s.on <= today ? 'missed' : 'upcoming',
  }));
  return {
    learnedOn,
    learnedToday: learnedOn === today,
    stops,
    due: dueAt >= 0 ? stops[dueAt] : null,
    next: stops.find((s) => s.state === 'upcoming') ?? null,
    doneCount: stops.filter((s) => s.state === 'done').length,
  };
}

async function read(k: string): Promise<RevisionRecord | null> {
  try {
    const raw = await AsyncStorage.getItem(k);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RevisionRecord>;
    if (typeof parsed.learnedOn !== 'string') return null;
    return { learnedOn: parsed.learnedOn, done: parsed.done && typeof parsed.done === 'object' ? parsed.done : {} };
  } catch {
    return null;
  }
}

/**
 * The revision of each learned chapter of a book, by chapter id. `learned`
 * gives each chapter's learned day (from its first finished pack); a day
 * kept on the phone for the same learning wins, so the done stops stay.
 */
export async function loadBookRevisions(
  userId: string | null | undefined,
  bookId: string,
  learned: Record<string, string>,
  today: string = localIso()
): Promise<Record<string, ChapterRevision>> {
  const out: Record<string, ChapterRevision> = {};
  const ids = Object.keys(learned);
  const saved = userId ? await Promise.all(ids.map((id) => read(key(userId, bookId, id)))) : ids.map(() => null);
  ids.forEach((id, i) => {
    const rec = saved[i];
    // Learned again on another day (a new first pack): the old stops don't count.
    const done = rec && rec.learnedOn === learned[id] ? rec.done : {};
    out[id] = chapterRevision(learned[id], done, today);
  });
  return out;
}

/** Marks a stop done today, with any missed stops before it. Returns the new revision. */
export async function markRevised(
  userId: string | null | undefined,
  bookId: string,
  chapterId: string,
  learnedOn: string,
  day: RevisionDay,
  today: string = localIso()
): Promise<ChapterRevision> {
  const k = userId ? key(userId, bookId, chapterId) : null;
  const rec = k ? await read(k) : null;
  const done: RevisionRecord['done'] = rec && rec.learnedOn === learnedOn ? { ...rec.done } : {};
  for (const d of REVISION_DAYS) {
    if (d <= day && !done[String(d) as '1']) done[String(d) as '1'] = today;
  }
  if (k) {
    try {
      await AsyncStorage.setItem(k, JSON.stringify({ learnedOn, done } satisfies RevisionRecord));
    } catch {
      // Losing a tick on this phone is survivable.
    }
  }
  return chapterRevision(learnedOn, done, today);
}

/** For the preview: write a chapter's record straight in. */
export async function saveRevisionRecord(userId: string, bookId: string, chapterId: string, rec: RevisionRecord): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId, bookId, chapterId), JSON.stringify(rec));
  } catch {
    // preview only
  }
}
