import { supabase } from '../lib/supabase';
import { requestAlarmReschedule } from './studyAlarm';

/**
 * The calendar (boards RCalendar, RCalendarLong, RCalAdd): one list of
 * classes, study sessions, exams, deadlines and project tasks from the
 * `calendar_items` RPC (docs/STUDY_AGENT_API.md §4). Dates are local
 * "YYYY-MM-DD", times "HH:MM:SS".
 */

/** Which calendar page opens (NavigationProvider.openCalendar). `add` = the day with "Add to calendar" up. */
export type CalendarPage = 'day' | 'add' | 'timetable' | 'attendance';

export type CalKind = 'class' | 'session' | 'exam' | 'deadline' | 'task';

export type CalItem = {
  kind: CalKind;
  id: string;
  onDate: string;
  startsAt: string | null;
  endsAt: string | null;
  title: string;
  /** class: lecture|lab|tutorial|other · session: its kind · exam: its kind · deadline: course · task: project name */
  detail: string | null;
  place: string | null;
  /** class: present|absent|cancelled · session: planned|done|… · deadline/task: done */
  status: string | null;
  subjectId: string | null;
  examId: string | null;
};

export type SubjectRow = { id: string; name: string; code: string | null; position: number };

/** Fixtures for the web preview (dev/calendarFixtures.ts). */
export const calendarDevOverrides: {
  items?: (from: string, to: string) => Promise<CalItem[]>;
  subjects?: () => Promise<SubjectRow[]>;
  addSession?: (s: NewSession) => Promise<{ id: string | null; error: string | null }>;
  removeSession?: (id: string) => Promise<{ error: string | null }>;
} = {};

export async function fetchCalendar(from: string, to: string): Promise<{ items: CalItem[] | null; error: string | null }> {
  if (calendarDevOverrides.items) return { items: await calendarDevOverrides.items(from, to), error: null };
  const { data, error } = await supabase.rpc('calendar_items', { p_from: from, p_to: to });
  if (error) return { items: null, error: 'Could not load your calendar. Check your internet and try again.' };
  const items: CalItem[] = (data ?? []).map((r: any) => ({
    kind: r.kind,
    id: r.id,
    onDate: r.on_date,
    startsAt: r.starts_at ?? null,
    endsAt: r.ends_at ?? null,
    title: r.title ?? '',
    detail: r.detail ?? null,
    place: r.place ?? null,
    status: r.status ?? null,
    subjectId: r.subject_id ?? null,
    examId: r.exam_id ?? null,
  }));
  return { items, error: null };
}

/** The student's subjects, for a steady colour per subject. */
export async function fetchSubjects(): Promise<SubjectRow[]> {
  if (calendarDevOverrides.subjects) return calendarDevOverrides.subjects();
  const { data } = await supabase
    .from('subjects')
    .select('id, name, code, position')
    .is('archived_at', null)
    .order('position')
    .order('name');
  return (data ?? []) as SubjectRow[];
}

export type NewSession = { title: string; plannedOn: string; startsAt: string; minutes: number };

/** RCalAdd › Study session: the student's own session (source student). */
export async function addStudySession(s: NewSession): Promise<{ id: string | null; error: string | null }> {
  if (calendarDevOverrides.addSession) return calendarDevOverrides.addSession(s);
  const { data, error } = await supabase
    .from('study_sessions')
    .insert({
      title: s.title.trim(),
      planned_on: s.plannedOn,
      starts_at: s.startsAt.length === 5 ? `${s.startsAt}:00` : s.startsAt,
      minutes: s.minutes,
      kind: 'other',
      status: 'planned',
      source: 'student',
    })
    .select('id')
    .single();
  if (error || !data) return { id: null, error: 'Could not add that. Try again.' };
  requestAlarmReschedule();
  return { id: data.id as string, error: null };
}

/** Undo for a session the student just added. */
export async function removeStudySession(id: string): Promise<{ error: string | null }> {
  if (calendarDevOverrides.removeSession) return calendarDevOverrides.removeSession(id);
  const { error } = await supabase.from('study_sessions').delete().eq('id', id);
  if (!error) requestAlarmReschedule();
  return { error: error ? 'Could not undo that. Try again.' : null };
}

// ---------------------------------------------------------------------------
// Dates and times (local, pure)
// ---------------------------------------------------------------------------

export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = fromYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

/** Monday of the week holding `s`. */
export function mondayOf(s: string): string {
  const d = fromYmd(s);
  const back = (d.getDay() + 6) % 7;
  return addDays(s, -back);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((fromYmd(b).getTime() - fromYmd(a).getTime()) / 86400000);
}

/** "HH:MM[:SS]" → minutes after midnight. */
export function minutesOf(t: string | null): number | null {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** "9:30" (no AM/PM). */
export function clock(t: string | null): string {
  const min = minutesOf(t);
  if (min === null) return '';
  const h = Math.floor(min / 60) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(min % 60).padStart(2, '0')}`;
}

export function meridiem(t: string | null): 'AM' | 'PM' | '' {
  const min = minutesOf(t);
  if (min === null) return '';
  return min >= 12 * 60 ? 'PM' : 'AM';
}

/** "30 min", "1 hour", "1 hour 30 min". */
export function span(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h} hour${h > 1 ? 's' : ''}${m ? ` ${m} min` : ''}`;
}
