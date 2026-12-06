import { supabase } from '../lib/supabase';
import { requestNotesReschedule } from './learnReminder';

/**
 * Timetable photo → week (boards ASnap, ARead, AWeek, AReady), against the
 * study-agent contract (docs/STUDY_AGENT_API.md §5.1 parse-timetable, §4
 * save_timetable, §3 study_prefs). Times are local "HH:MM", weekdays ISO
 * (1 = Monday).
 */

export type SlotKind = 'lecture' | 'lab' | 'tutorial' | 'other';

export type TtSubject = {
  key: string;
  name: string;
  code: string | null;
  existingSubjectId?: string | null;
};

export type TtSlot = {
  /** Stable id from parse-timetable; checks point at it. */
  index: number;
  subjectKey: string;
  weekday: number;
  start: string;
  end: string;
  kind: SlotKind;
  room: string | null;
  teacher: string | null;
  /** Set once the student changes it on AWeek. */
  edited?: boolean;
};

export type TtPatch = Partial<Pick<TtSlot, 'subjectKey' | 'weekday' | 'start' | 'end' | 'kind' | 'room' | 'teacher'>> & {
  remove?: boolean;
};

export type TtCheck = {
  slotIndex: number;
  question: string;
  options: { label: string; patch: TtPatch }[];
};

export type TtSummary = {
  subjects: number;
  classesPerWeek: number;
  freeHoursPerWeek: number;
  days: number[];
  rooms: string[];
  labs: number;
};

export type Week = {
  subjects: TtSubject[];
  slots: TtSlot[];
  checks: TtCheck[];
  summary: TtSummary;
  termStartsOn: string | null;
  termEndsOn: string | null;
  /** Start times ("HH:MM") of rows the photo marked as a break; drawn as a band, never saved. */
  breaks: { start: string; end: string }[];
};

export type TtImage = { base64: string; mimeType: string };

export type ParseResult = { week: Week | null; error: string | null; code: string | null };

/** Fixtures for the web preview (dev/calendarFixtures.ts). */
export const timetableDevOverrides: {
  parse?: (input: { images?: TtImage[]; text?: string }) => Promise<ParseResult>;
  save?: (week: Week) => Promise<{ error: string | null }>;
  loadPrefs?: () => Promise<StudyPrefs>;
  savePrefs?: (patch: Partial<StudyPrefs>) => Promise<{ error: string | null }>;
} = {};

const OFFLINE = 'Could not reach GroupMate. Check your internet and try again.';

/** A failed invoke() hides the function's own `{ error, code }` in the response body. */
async function readFnError(error: unknown): Promise<{ error: string; code: string | null }> {
  try {
    const body = await (error as { context?: Response }).context?.json();
    if (body && typeof body.error === 'string') return { error: body.error, code: typeof body.code === 'string' ? body.code : null };
  } catch {
    // not JSON
  }
  return { error: OFFLINE, code: null };
}

// ---------------------------------------------------------------------------
// Cleaning what the photo gave back
// ---------------------------------------------------------------------------

const BREAK_NAME = /^\s*(short\s+|long\s+|lunch\s+|tea\s+)?(break|recess|interval|lunch)(\s+break)?\s*$/i;

/** "Break", "Lunch", "Recess": a row on the timetable, never a subject. */
export function isBreakName(name: string): boolean {
  return BREAK_NAME.test(name);
}

function hm(t: string): number {
  const m = /^(\d{1,2})[:.](\d{2})/.exec(t ?? '');
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function toMinutes(t: string): number {
  return hm(t);
}

export function fromMinutes(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Timetables print "1.00, 2.00, 3.00" for the afternoon. No college class
 * starts between 1 and 6 in the morning, so those hours are read as PM.
 */
function afternoon(t: string): string {
  const min = hm(t);
  if (Number.isNaN(min)) return t;
  const h = Math.floor(min / 60);
  return fromMinutes(h >= 1 && h <= 6 ? min + 12 * 60 : min);
}

function cleanKind(k: unknown): SlotKind {
  return k === 'lab' || k === 'tutorial' || k === 'other' ? k : 'lecture';
}

/** Sorts out breaks, PM times and shapes, so AWeek can trust what it draws. */
export function cleanWeek(raw: any): Week {
  const subjectsIn: TtSubject[] = Array.isArray(raw?.subjects) ? raw.subjects : [];
  const slotsIn: any[] = Array.isArray(raw?.slots) ? raw.slots : [];
  const breakKeys = new Set(subjectsIn.filter((s) => isBreakName(s.name ?? '')).map((s) => s.key));

  const breaks: { start: string; end: string }[] = [];
  const slots: TtSlot[] = [];
  slotsIn.forEach((s, i) => {
    const start = afternoon(String(s.start ?? ''));
    let end = afternoon(String(s.end ?? ''));
    if (Number.isNaN(hm(start))) return;
    if (Number.isNaN(hm(end)) || hm(end) <= hm(start)) end = fromMinutes(hm(start) + 60);
    if (breakKeys.has(s.subjectKey)) {
      if (!breaks.some((b) => b.start === start)) breaks.push({ start, end });
      return;
    }
    const weekday = Number(s.weekday);
    if (!(weekday >= 1 && weekday <= 7)) return;
    slots.push({
      index: typeof s.index === 'number' ? s.index : i,
      subjectKey: String(s.subjectKey),
      weekday,
      start,
      end,
      kind: cleanKind(s.kind),
      room: s.room ? String(s.room) : null,
      teacher: s.teacher ? String(s.teacher) : null,
    });
  });

  const used = new Set(slots.map((s) => s.subjectKey));
  const subjects = subjectsIn
    .filter((s) => !breakKeys.has(s.key) && used.has(s.key))
    .map((s) => ({ key: String(s.key), name: String(s.name).trim(), code: s.code ? String(s.code) : null, existingSubjectId: s.existingSubjectId ?? null }));

  const live = new Set(slots.map((s) => s.index));
  const checks: TtCheck[] = (Array.isArray(raw?.checks) ? raw.checks : [])
    .filter((c: any) => live.has(c?.slotIndex) && Array.isArray(c?.options) && c.options.length > 0)
    .map((c: any) => ({
      slotIndex: c.slotIndex,
      question: String(c.question ?? ''),
      options: c.options.map((o: any) => ({ label: String(o.label ?? ''), patch: cleanPatch(o.patch) })),
    }));

  const week: Week = {
    subjects,
    slots,
    checks,
    summary: summarise({ subjects, slots }),
    termStartsOn: raw?.termStartsOn ?? null,
    termEndsOn: raw?.termEndsOn ?? null,
    breaks: breaks.sort((a, b) => hm(a.start) - hm(b.start)),
  };
  return week;
}

function cleanPatch(p: any): TtPatch {
  if (!p || typeof p !== 'object') return {};
  const out: TtPatch = {};
  if (p.remove) out.remove = true;
  if (typeof p.start === 'string') out.start = afternoon(p.start);
  if (typeof p.end === 'string') out.end = afternoon(p.end);
  if (p.kind) out.kind = cleanKind(p.kind);
  if (typeof p.room === 'string') out.room = p.room;
  if (typeof p.teacher === 'string') out.teacher = p.teacher;
  if (typeof p.weekday === 'number') out.weekday = p.weekday;
  if (typeof p.subjectKey === 'string') out.subjectKey = p.subjectKey;
  return out;
}

/** Counts for ARead and AReady, worked out again after every change. */
export function summarise(week: Pick<Week, 'subjects' | 'slots'>): TtSummary {
  const days = Array.from(new Set(week.slots.map((s) => s.weekday))).sort((a, b) => a - b);
  const rooms = Array.from(new Set(week.slots.map((s) => s.room).filter((r): r is string => !!r))).slice(0, 20);
  const used = new Set(week.slots.map((s) => s.subjectKey));
  let free = 0;
  for (const d of days) {
    const day = week.slots.filter((s) => s.weekday === d).sort((a, b) => hm(a.start) - hm(b.start));
    let lastEnd = -1;
    for (const s of day) {
      if (lastEnd >= 0 && hm(s.start) - lastEnd >= 30) free += hm(s.start) - lastEnd;
      lastEnd = Math.max(lastEnd, hm(s.end));
    }
  }
  return {
    subjects: week.subjects.filter((s) => used.has(s.key)).length,
    classesPerWeek: week.slots.length,
    freeHoursPerWeek: Math.round((free / 60) * 2) / 2,
    days,
    rooms,
    labs: week.slots.filter((s) => s.kind === 'lab').length,
  };
}

/** Applies one patch (a check's answer or an edit) to the slot with that index. */
export function patchSlot(week: Week, slotIndex: number, patch: TtPatch): Week {
  let slots: TtSlot[];
  if (patch.remove) {
    slots = week.slots.filter((s) => s.index !== slotIndex);
  } else {
    const { remove: _r, ...rest } = patch;
    slots = week.slots.map((s) => (s.index === slotIndex ? { ...s, ...rest, edited: true } : s));
  }
  const used = new Set(slots.map((s) => s.subjectKey));
  const subjects = week.subjects.filter((s) => used.has(s.key));
  return { ...week, slots, subjects, summary: summarise({ subjects, slots }) };
}

/** Adds a class the photo missed (AWeek, Edit). */
export function addSlot(week: Week, slot: Omit<TtSlot, 'index'>, newSubject?: TtSubject): Week {
  const index = week.slots.reduce((m, s) => Math.max(m, s.index), -1) + 1;
  const subjects = newSubject && !week.subjects.some((s) => s.key === newSubject.key) ? [...week.subjects, newSubject] : week.subjects;
  const slots = [...week.slots, { ...slot, index, edited: true }];
  return { ...week, subjects, slots, summary: summarise({ subjects, slots }) };
}

/** A subject typed by the student: reuse one with the same name, or make a new key. */
export function subjectFor(week: Week, name: string): { key: string; created?: TtSubject } {
  const clean = name.trim();
  const found = week.subjects.find((s) => s.name.toLowerCase() === clean.toLowerCase());
  if (found) return { key: found.key };
  let n = week.subjects.length + 1;
  while (week.subjects.some((s) => s.key === `n${n}`)) n++;
  const created = { key: `n${n}`, name: clean, code: null };
  return { key: created.key, created };
}

// ---------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------

export async function parseTimetable(input: { images?: TtImage[]; text?: string; className?: string | null }): Promise<ParseResult> {
  if (timetableDevOverrides.parse) return timetableDevOverrides.parse(input);
  const body: Record<string, unknown> = {};
  if (input.images?.length) body.images = input.images.slice(0, 3);
  if (input.text) body.text = input.text.slice(0, 12000);
  if (input.className) body.className = input.className;
  const { data, error } = await supabase.functions.invoke<{ week?: unknown; error?: string; code?: string }>('parse-timetable', { body });
  if (error) {
    const e = await readFnError(error);
    return { week: null, error: e.error, code: e.code };
  }
  if (!data || data.error || !data.week) {
    return { week: null, error: data?.error ?? 'Could not read that. Try another photo.', code: data?.code ?? null };
  }
  const week = cleanWeek(data.week);
  if (week.slots.length === 0) return { week: null, error: 'No classes found in that picture. Try another photo.', code: 'unreadable' };
  return { week, error: null, code: null };
}

/** Saves the checked week (replaces the old timetable; attendance history stays). */
export async function saveTimetable(week: Week): Promise<{ error: string | null }> {
  if (timetableDevOverrides.save) return timetableDevOverrides.save(week);
  const used = new Set(week.slots.map((s) => s.subjectKey));
  const payload = {
    subjects: week.subjects.filter((s) => used.has(s.key)).map((s) => ({ key: s.key, name: s.name, code: s.code })),
    slots: week.slots.map((s) => ({
      subjectKey: s.subjectKey,
      weekday: s.weekday,
      start: s.start,
      end: s.end,
      kind: s.kind,
      room: s.room,
      teacher: s.teacher,
      source: s.edited ? 'edited' : 'photo',
    })),
    termStartsOn: week.termStartsOn,
    termEndsOn: week.termEndsOn,
  };
  const { error } = await supabase.rpc('save_timetable', { p_payload: payload, p_replace: true });
  // The notes reminder follows the classes: one after each.
  if (!error) requestNotesReschedule();
  return { error: error ? 'Could not save your week. Try again.' : null };
}

/** One class added from the calendar (RCalAdd › Class): added to the week, nothing replaced. */
export async function addOneClass(c: {
  name: string;
  weekday: number;
  start: string;
  end: string;
  room: string | null;
  kind: SlotKind;
}): Promise<{ error: string | null }> {
  if (timetableDevOverrides.save) return { error: null };
  const payload = {
    subjects: [{ key: 'k1', name: c.name.trim(), code: null }],
    slots: [{ subjectKey: 'k1', weekday: c.weekday, start: c.start, end: c.end, kind: c.kind, room: c.room, teacher: null, source: 'typed' }],
  };
  const { error } = await supabase.rpc('save_timetable', { p_payload: payload, p_replace: false });
  if (!error) requestNotesReschedule();
  return { error: error ? 'Could not add that class. Try again.' : null };
}

// ---------------------------------------------------------------------------
// study_prefs (AReady switches)
// ---------------------------------------------------------------------------

export type StudyPrefs = {
  classReminders: boolean;
  classReminderMinutes: number;
  planFreeHours: boolean;
  trackAttendance: boolean;
  morningPlan: boolean;
};

export const DEFAULT_PREFS: StudyPrefs = {
  classReminders: true,
  classReminderMinutes: 10,
  planFreeHours: true,
  trackAttendance: true,
  morningPlan: true,
};

const PREF_COLUMN: Record<keyof StudyPrefs, string> = {
  classReminders: 'class_reminders',
  classReminderMinutes: 'class_reminder_minutes',
  planFreeHours: 'plan_free_hours',
  trackAttendance: 'track_attendance',
  morningPlan: 'morning_plan',
};

export async function loadStudyPrefs(): Promise<StudyPrefs> {
  if (timetableDevOverrides.loadPrefs) return timetableDevOverrides.loadPrefs();
  const { data } = await supabase
    .from('study_prefs')
    .select('class_reminders, class_reminder_minutes, plan_free_hours, track_attendance, morning_plan')
    .maybeSingle();
  if (!data) return DEFAULT_PREFS;
  return {
    classReminders: data.class_reminders ?? true,
    classReminderMinutes: data.class_reminder_minutes ?? 10,
    planFreeHours: data.plan_free_hours ?? true,
    trackAttendance: data.track_attendance ?? true,
    morningPlan: data.morning_plan ?? true,
  };
}

export async function saveStudyPrefs(patch: Partial<StudyPrefs>): Promise<{ error: string | null }> {
  if (timetableDevOverrides.savePrefs) return timetableDevOverrides.savePrefs(patch);
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) return { error: OFFLINE };
  const row: Record<string, unknown> = { owner_id: uid };
  (Object.keys(patch) as (keyof StudyPrefs)[]).forEach((k) => {
    row[PREF_COLUMN[k]] = patch[k];
  });
  const { error } = await supabase.from('study_prefs').upsert(row, { onConflict: 'owner_id' });
  return { error: error ? 'Could not save that. Try again.' : null };
}
