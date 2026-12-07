import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { addDays, fromYmd, mondayOf, SubjectRow, WEEKDAY_SHORT, ymd } from './calendar';

/**
 * The student's own to-dos (boards PlanAdd, PlanDay, PlanWeek; table
 * `todos`, migration 0040). Each sits on a day, at a time or "Anytime",
 * with an optional subject and an optional reminder. They are read on their
 * own, beside calendar_items, so apps from before them never meet one.
 *
 * Typing does the work: "Brachial plexus drawing in journal by Friday"
 * picks Friday, and Anatomy when a subject, book, unit or topic of the
 * student's names it (guessDay / guessTime / guessSubject, plain rules on
 * the phone). A reminder is a local notification set from remind_at, set
 * again on every app open, prefix `todo:` (state/learnReminder.ts and
 * state/studyAlarm.ts keep their own).
 */

export type Todo = {
  id: string;
  title: string;
  /** "YYYY-MM-DD" */
  dueOn: string;
  /** "HH:MM:SS", or null = Anytime. */
  dueAt: string | null;
  subjectId: string | null;
  /** ISO time of the reminder; null = none. */
  remindAt: string | null;
  doneAt: string | null;
};

export type TodoInput = {
  title: string;
  dueOn: string;
  dueAt: string | null;
  subjectId: string | null;
  remindAt: string | null;
};

/** A word or name that points at one subject (a book, a unit, a topic). */
export type SubjectHint = { phrase: string; subjectId: string };

/** Fakes for the web preview (dev/calendarFixtures.tsx). */
export const todoDevOverrides: {
  list?: (from: string, to: string) => Promise<Todo[]>;
  add?: (t: TodoInput) => Promise<Todo>;
  update?: (id: string, patch: Partial<TodoInput> & { doneAt?: string | null }) => Promise<void>;
  remove?: (id: string) => Promise<void>;
  hints?: () => Promise<SubjectHint[]>;
} = {};

const COLUMNS = 'id, title, due_on, due_at, subject_id, remind_at, done_at';

function fromRow(r: any): Todo {
  return {
    id: r.id,
    title: r.title ?? '',
    dueOn: r.due_on,
    dueAt: r.due_at ?? null,
    subjectId: r.subject_id ?? null,
    remindAt: r.remind_at ?? null,
    doneAt: r.done_at ?? null,
  };
}

/** The to-dos on the days from..to (both included), Anytime first on each day. */
export async function fetchTodos(from: string, to: string): Promise<{ todos: Todo[] | null; error: string | null }> {
  if (todoDevOverrides.list) return { todos: sortTodos(await todoDevOverrides.list(from, to)), error: null };
  const { data, error } = await supabase
    .from('todos')
    .select(COLUMNS)
    .gte('due_on', from)
    .lte('due_on', to)
    .order('due_on')
    .order('created_at');
  if (error) return { todos: null, error: 'Could not load your to-dos.' };
  return { todos: sortTodos((data ?? []).map(fromRow)), error: null };
}

export async function addTodo(t: TodoInput): Promise<{ todo: Todo | null; error: string | null }> {
  if (todoDevOverrides.add) return { todo: await todoDevOverrides.add(t), error: null };
  const { data, error } = await supabase
    .from('todos')
    .insert({ title: t.title.trim(), due_on: t.dueOn, due_at: t.dueAt, subject_id: t.subjectId, remind_at: t.remindAt })
    .select(COLUMNS)
    .single();
  if (error || !data) return { todo: null, error: 'Could not add that. Check your internet and try again.' };
  requestTodoReschedule();
  return { todo: fromRow(data), error: null };
}

export async function updateTodo(id: string, t: TodoInput): Promise<{ error: string | null }> {
  if (todoDevOverrides.update) {
    await todoDevOverrides.update(id, t);
    return { error: null };
  }
  const { error } = await supabase
    .from('todos')
    .update({ title: t.title.trim(), due_on: t.dueOn, due_at: t.dueAt, subject_id: t.subjectId, remind_at: t.remindAt })
    .eq('id', id);
  if (error) return { error: 'Could not save that. Check your internet and try again.' };
  requestTodoReschedule();
  return { error: null };
}

/** Ticks it (done) or un-ticks it; a ticked one never reminds. */
export async function setTodoDone(id: string, done: boolean): Promise<{ error: string | null }> {
  const doneAt = done ? new Date().toISOString() : null;
  if (todoDevOverrides.update) {
    await todoDevOverrides.update(id, { doneAt });
    return { error: null };
  }
  const { error } = await supabase.from('todos').update({ done_at: doneAt }).eq('id', id);
  if (error) return { error: 'Could not save that. Try again.' };
  requestTodoReschedule();
  return { error: null };
}

export async function removeTodo(id: string): Promise<{ error: string | null }> {
  if (todoDevOverrides.remove) {
    await todoDevOverrides.remove(id);
    return { error: null };
  }
  const { error } = await supabase.from('todos').delete().eq('id', id);
  if (error) return { error: 'Could not delete that. Try again.' };
  requestTodoReschedule();
  return { error: null };
}

/** By day, then Anytime before timed ones, then by time. */
export function sortTodos(list: Todo[]): Todo[] {
  return [...list].sort((a, b) => a.dueOn.localeCompare(b.dueOn) || (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
}

// ---------------------------------------------------------------------------
// Reminders (local notifications)
// ---------------------------------------------------------------------------

export const TODO_REMINDER_KIND = 'todo-reminder';
const ID_PREFIX = 'todo:';
const CHANNEL = 'todo-reminders';
const MAX_REMINDERS = 40;

let channelReady: Promise<void> | null = null;
function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelReady) {
    channelReady = Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'To-do reminders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      enableVibrate: true,
    })
      .then(() => {})
      .catch(() => {
        channelReady = null;
      });
  }
  return channelReady;
}

let applying: Promise<void> = Promise.resolve();

/**
 * Cancels this phone's to-do reminders and sets one for each open to-do
 * whose reminder is still ahead (the signed-in student's own, by RLS).
 * Offline, what the phone already has stays. Never throws; nothing on web.
 */
export function reapplyTodoReminders(): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  applying = applying.then(async () => {
    try {
      const { data, error } = await supabase
        .from('todos')
        .select(COLUMNS)
        .is('done_at', null)
        .gt('remind_at', new Date(Date.now() + 5_000).toISOString())
        .order('remind_at')
        .limit(MAX_REMINDERS);
      if (error) return;
      const all = await Notifications.getAllScheduledNotificationsAsync();
      await Promise.all(
        all
          .filter((n) => n.identifier.startsWith(ID_PREFIX) || (n.content.data as { kind?: string } | null)?.kind === TODO_REMINDER_KIND)
          .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {}))
      );
      const todos = (data ?? []).map(fromRow);
      if (todos.length === 0) return;
      await ensureChannel();
      for (const t of todos) {
        const at = new Date(t.remindAt!);
        await Notifications.scheduleNotificationAsync({
          identifier: `${ID_PREFIX}${t.id}`,
          content: {
            title: t.title,
            body: reminderBody(t, at),
            data: { kind: TODO_REMINDER_KIND, id: t.id, on: t.dueOn },
            sound: 'default',
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
        });
      }
    } catch {
      // A reminder that couldn't be set must never break the app.
    }
  });
  return applying;
}

let again: ReturnType<typeof setTimeout> | null = null;

/** A to-do changed: set the reminders again shortly (several quick changes, once). */
export function requestTodoReschedule(delayMs = 1200): void {
  if (Platform.OS === 'web') return;
  if (again) clearTimeout(again);
  again = setTimeout(() => {
    again = null;
    void reapplyTodoReminders();
  }, delayMs);
}

/** "To do today at 5 PM", "To do tomorrow", "To do on Fri 11", said from the reminder's own day. */
function reminderBody(t: Todo, at: Date): string {
  const from = ymd(at);
  const time = t.dueAt ? ` at ${shortClock(t.dueAt)}` : '';
  if (t.dueOn === from) return `To do today${time}`;
  if (t.dueOn === addDays(from, 1)) return `To do tomorrow${time}`;
  const d = fromYmd(t.dueOn);
  return `To do on ${WEEKDAY_SHORT[d.getDay()]} ${d.getDate()}${time}`;
}

/** A to-do's reminder tap → the day it is on; null for any other notification. */
export function todoReminderDay(data: unknown): string | null {
  const d = data as { kind?: unknown; on?: unknown } | null;
  return d && d.kind === TODO_REMINDER_KIND && typeof d.on === 'string' ? d.on : null;
}

/**
 * When to remind, by itself: an hour before a timed one (else ten minutes
 * before); for an Anytime one, 8 PM the evening before, else 5 PM on the
 * day, else in about an hour that same day. Null when it is too late.
 */
export function defaultRemindAt(dueOn: string, dueAt: string | null, now: Date = new Date()): Date | null {
  const soon = now.getTime() + 60_000;
  if (dueAt) {
    const due = dateAt(dueOn, dueAt).getTime();
    for (const before of [60, 10]) {
      const at = due - before * 60_000;
      if (at > soon) return new Date(at);
    }
    return null;
  }
  for (const at of [dateAt(addDays(dueOn, -1), '20:00'), dateAt(dueOn, '17:00')]) {
    if (at.getTime() > soon) return at;
  }
  const later = new Date(now.getTime() + 60 * 60_000);
  later.setSeconds(0, 0);
  later.setMinutes(later.getMinutes() <= 30 ? 30 : 60);
  if (ymd(later) === dueOn && later.getHours() < 23) return later;
  return null;
}

/** "Today, 8:00 PM", "Tomorrow, 8:00 PM", "Thu 10, 8:00 PM". */
export function remindLabel(at: Date, now: Date = new Date()): string {
  const day = ymd(at);
  const today = ymd(now);
  const h = at.getHours();
  const clock = `${h % 12 || 12}:${String(at.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  if (day === today) return `Today, ${clock}`;
  if (day === addDays(today, 1)) return `Tomorrow, ${clock}`;
  return `${WEEKDAY_SHORT[at.getDay()]} ${at.getDate()}, ${clock}`;
}

/** "5 PM", "5:30 PM" (from "HH:MM[:SS]"). */
export function shortClock(t: string): string {
  const [h, m] = t.split(':').map(Number);
  const h12 = h % 12 || 12;
  const suffix = h < 12 ? 'AM' : 'PM';
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`;
}

function dateAt(on: string, time: string): Date {
  const d = fromYmd(on);
  const [h, m] = time.split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

// ---------------------------------------------------------------------------
// Reading the typed words: day, time, subject
// ---------------------------------------------------------------------------

export type Found = { value: string; phrase: string };

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
  sun: 0,
};

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const MONTH_WORD = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const LEAD = '(?:(?:by|on|before|till|until|for)\\s+)?';
const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 };

/** A date on or after `today`: this year's, or next year's once it has passed. */
function nextDate(today: string, month: number, day: number): string | null {
  const t = fromYmd(today);
  for (const year of [t.getFullYear(), t.getFullYear() + 1]) {
    const d = new Date(year, month, day);
    if (d.getMonth() !== month) return null;
    const s = ymd(d);
    if (s >= today) return s;
  }
  return null;
}

/**
 * The day the words name: "today", "tonight", "tomorrow", "day after
 * tomorrow", "by Friday", "next Mon", "next week", "in 3 days", "12 Dec",
 * "Dec 12", "12/12", "on the 12th". Null when none does.
 */
export function guessDay(text: string, today: string): Found | null {
  const tries: [RegExp, (m: RegExpMatchArray) => string | null][] = [
    [new RegExp(`\\b${LEAD}(?:the\\s+)?day after (?:tomorrow|tmrw|tmr)\\b`, 'i'), () => addDays(today, 2)],
    [new RegExp(`\\b${LEAD}(?:tomorrow|tomorow|tommorow|tommorrow|tmrw|tmr)\\b`, 'i'), () => addDays(today, 1)],
    [new RegExp(`\\b${LEAD}(?:today|tonight|this evening)\\b`, 'i'), () => today],
    [new RegExp(`\\b${LEAD}next week\\b`, 'i'), () => addDays(mondayOf(today), 7)],
    [
      /\bin\s+(\d{1,2}|a|an|one|two|three|four|five|six|seven|ten)\s+(days?|weeks?)\b/i,
      (m) => {
        const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()];
        return n ? addDays(today, /^week/i.test(m[2]) ? n * 7 : n) : null;
      },
    ],
    [
      new RegExp(`\\b${LEAD}(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_WORD}\\b`, 'i'),
      (m) => nextDate(today, MONTHS[m[2].slice(0, 3).toLowerCase()], Number(m[1])),
    ],
    [
      new RegExp(`\\b${LEAD}${MONTH_WORD}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'),
      (m) => nextDate(today, MONTHS[m[1].slice(0, 3).toLowerCase()], Number(m[2])),
    ],
    [
      new RegExp(`\\b${LEAD}(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{2,4}))?\\b`, 'i'),
      // Day first, as written in India.
      (m) => (Number(m[2]) >= 1 && Number(m[2]) <= 12 ? nextDate(today, Number(m[2]) - 1, Number(m[1])) : null),
    ],
    [
      /\b(?:by|on|before|till|until)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/i,
      (m) => {
        // This month's, or next month's once it has passed.
        const t = fromYmd(today);
        const n = Number(m[1]);
        for (const add of [0, 1]) {
          const d = new Date(t.getFullYear(), t.getMonth() + add, n);
          if (d.getDate() === n && ymd(d) >= today) return ymd(d);
        }
        return null;
      },
    ],
    [
      // "sat" and "sun" alone are words too; they count only after by / on / this / next.
      /\b(?:(by|on|before|till|until|this|next|coming)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|tues|thurs|thur|mon|tue|wed|thu|fri)\b|\b(by|on|before|till|until|this|next|coming)\s+(sat|sun)\b/i,
      (m) => {
        const lead = (m[1] ?? m[3] ?? '').toLowerCase();
        const word = (m[2] ?? m[4]).toLowerCase();
        const want = WEEKDAYS[word];
        if (want === undefined) return null;
        const now = fromYmd(today).getDay();
        let ahead = (want - now + 7) % 7;
        // The same weekday as today means next week's, unless "this".
        if (ahead === 0 && lead !== 'this') ahead = 7;
        let day = addDays(today, ahead);
        if (lead === 'next' && mondayOf(day) === mondayOf(today)) day = addDays(day, 7);
        return day;
      },
    ],
  ];
  for (const [re, pick] of tries) {
    const m = text.match(re);
    if (!m) continue;
    const day = pick(m);
    if (day) return { value: day, phrase: m[0].trim() };
  }
  return null;
}

/** A clock hour said without AM/PM: 1–7 is the afternoon or evening, 8–11 the morning, 13–23 as written. */
function hourOf(h: number, mer: string | null): number | null {
  if (mer) {
    if (h < 1 || h > 12) return null;
    const pm = /^p/i.test(mer);
    return pm ? (h % 12) + 12 : h % 12;
  }
  if (h >= 13 && h <= 23) return h;
  if (h === 0 || h === 12) return h;
  if (h >= 1 && h <= 7) return h + 12;
  if (h >= 8 && h <= 11) return h;
  return null;
}

/** The time the words name ("at 5", "5pm", "5:30 PM", "17:00", "by 6 p.m.", "noon"); "HH:MM:00". */
export function guessTime(text: string): Found | null {
  const lead = '(?:(?:at|by|before|around|@)\\s*)?';
  const tries: RegExp[] = [
    new RegExp(`\\b${lead}(\\d{1,2})(?:[:.](\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)(?![a-z])`, 'i'),
    new RegExp(`\\b${lead}(\\d{1,2}):(\\d{2})\\b`, 'i'),
    /\b(?:at|@)\s*(\d{1,2})(?:\.(\d{2}))?\b(?!\s*(?:st|nd|rd|th|%|days?|weeks?|pages?|questions?|mcqs?|min|mins|minutes|hours?|hrs?|chapters?)\b)/i,
  ];
  for (const re of tries) {
    const m = text.match(re);
    if (!m) continue;
    const mer = m[3] ?? null;
    const h = hourOf(Number(m[1]), mer);
    const min = m[2] ? Number(m[2]) : 0;
    if (h === null || min > 59) continue;
    return { value: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00`, phrase: m[0].trim() };
  }
  const noon = text.match(/\b(?:at|by|before|around)?\s*(?:noon|midday)\b/i);
  if (noon) return { value: '12:00:00', phrase: noon[0].trim() };
  return null;
}

/** The words as written, minus the day and time phrases it was read from ("… by Friday" → "…"). */
export function cleanTitle(text: string, phrases: string[]): string {
  let out = text;
  for (const p of phrases) {
    if (!p) continue;
    const at = out.toLowerCase().lastIndexOf(p.toLowerCase());
    if (at >= 0) out = `${out.slice(0, at)} ${out.slice(at + p.length)}`;
  }
  out = out
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
    .replace(/(?:[\s,;:–-]+|\s+(?:by|on|at|before|for|till|until))+$/i, '')
    .trim();
  return out || text.trim();
}

function norm(s: string): string {
  return ` ${s
    .toLowerCase()
    .replace(/['’]s\b/g, 's')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

/** Well-known MBBS books → the start of their subject's name. */
const BOOKS: [RegExp, string[]][] = [
  [/ (chaurasia|bdc|grays|netter|snell|inderbir|vishram|cunningham) /, ['anat']],
  [/ (guyton|ganong|sembulingam|ak jain) /, ['physio']],
  [/ (harper|satyanarayana|vasudevan|chatterjea) /, ['bioch']],
  [/ (robbins|harsh mohan) /, ['path']],
  [/ (tripathi|katzung|kdt) /, ['pharm']],
  [/ (ananthanarayan|apurba) /, ['micro']],
];

const ALIASES: Record<string, string> = { bio: 'biolog', chem: 'chemis', phy: 'physic', maths: 'math' };

/** Words that say nothing about a subject on their own. */
const GENERIC = new Set(['introduction', 'overview', 'revision', 'revise', 'practical', 'practicals', 'theory', 'chapter', 'unit', 'general', 'basics', 'applied', 'miscellaneous', 'others', 'notes', 'journal', 'record', 'assignment']);

/**
 * The subject the words point at: its name or code ("anatomy", "physio"),
 * a well-known book ("BD Chaurasia"), or one of the student's own books,
 * units or topics ("Axilla", "Brachial plexus"). Null when nothing does,
 * or the words point at two subjects equally.
 */
export function guessSubject(text: string, subjects: SubjectRow[], hints: SubjectHint[]): string | null {
  if (subjects.length === 0) return null;
  const t = norm(text);
  if (t.trim() === '') return null;
  const names = subjects.map((s) => ({ id: s.id, name: norm(s.name).trim(), code: s.code ? norm(s.code).trim() : '' }));

  // 1. The subject named: whole name, its code, or a word that starts it ("physio", "biochem").
  for (const s of names) {
    if (t.includes(` ${s.name} `) || (s.code.length >= 2 && t.includes(` ${s.code} `))) return s.id;
  }
  const words = t.trim().split(' ');
  for (const w of words) {
    const stem = ALIASES[w] ?? (w.length >= 4 ? w : null);
    if (!stem) continue;
    const hit = names.filter((s) => s.name.split(' ')[0].startsWith(stem));
    if (hit.length === 1) return hit[0].id;
  }

  // 2. A well-known book.
  for (const [re, starts] of BOOKS) {
    if (!re.test(t)) continue;
    const hit = names.find((s) => starts.some((p) => s.name.startsWith(p) || s.code.startsWith(p)));
    if (hit) return hit.id;
  }

  // 3. The student's own books, units and topics: the longest one in the words.
  const found = hints.filter((h) => t.includes(` ${h.phrase} `));
  if (found.length === 0) return null;
  const longest = Math.max(...found.map((h) => h.phrase.length));
  const ids = new Set(found.filter((h) => h.phrase.length === longest).map((h) => h.subjectId));
  const id = ids.size === 1 ? [...ids][0] : null;
  return id && subjects.some((s) => s.id === id) ? id : null;
}

/** "Brachial plexus: roots and trunks" → ["brachial plexus roots and trunks", "brachial plexus"]. */
function phrasesOf(title: string): string[] {
  const out: string[] = [];
  const whole = norm(title).trim();
  if (whole.length >= 4 && !GENERIC.has(whole)) out.push(whole);
  const head = norm(title.split(/[:,(–—-]/)[0] ?? '').trim();
  if (head.length >= 5 && head !== whole && !GENERIC.has(head) && !/^(chapter|unit|part|lesson)\s*\d*$/.test(head)) out.push(head);
  return out;
}

let hintCache: { at: number; hints: SubjectHint[] } | null = null;

/**
 * The student's books, units and topics as subject hints, read once and
 * kept for ten minutes. A phrase two subjects share is left out.
 */
export async function loadSubjectHints(): Promise<SubjectHint[]> {
  if (todoDevOverrides.hints) return todoDevOverrides.hints();
  if (hintCache && Date.now() - hintCache.at < 10 * 60_000) return hintCache.hints;
  try {
    const [books, units, topics] = await Promise.all([
      supabase.from('books').select('title, subject_id').not('subject_id', 'is', null).limit(500),
      supabase.from('syllabus_units').select('id, title, subject_id').limit(2000),
      supabase.from('syllabus_topics').select('title, unit_id').limit(4000),
    ]);
    const unitSubject = new Map<string, string>();
    const raw: { title: string; subjectId: string }[] = [];
    for (const u of (units.data ?? []) as { id: string; title: string; subject_id: string | null }[]) {
      if (!u.subject_id) continue;
      unitSubject.set(u.id, u.subject_id);
      raw.push({ title: u.title, subjectId: u.subject_id });
    }
    for (const b of (books.data ?? []) as { title: string; subject_id: string | null }[]) {
      if (b.subject_id) raw.push({ title: b.title, subjectId: b.subject_id });
    }
    for (const tp of (topics.data ?? []) as { title: string; unit_id: string }[]) {
      const sid = unitSubject.get(tp.unit_id);
      if (sid) raw.push({ title: tp.title, subjectId: sid });
    }
    const owner = new Map<string, string | null>();
    for (const r of raw) {
      for (const p of phrasesOf(r.title)) {
        const had = owner.get(p);
        owner.set(p, had === undefined || had === r.subjectId ? r.subjectId : null);
      }
    }
    const hints: SubjectHint[] = [];
    for (const [phrase, id] of owner) if (id) hints.push({ phrase, subjectId: id });
    hintCache = { at: Date.now(), hints };
    return hints;
  } catch {
    return [];
  }
}

/** The subject a deadline's course names: the same name or code, else one name starting with the other. */
export function subjectForCourse(course: string | null, subjects: SubjectRow[]): string | null {
  if (!course) return null;
  const c = course.trim().toLowerCase();
  const exact = subjects.find((s) => s.name.trim().toLowerCase() === c || (s.code ?? '').trim().toLowerCase() === c);
  if (exact) return exact.id;
  const near = subjects.find((s) => {
    const n = s.name.trim().toLowerCase();
    return n.length >= 4 && c.length >= 4 && (c.startsWith(n) || n.startsWith(c));
  });
  return near?.id ?? null;
}
