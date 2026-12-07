import { Task } from '../../data/tasks';
import { daysUntil, Deadline, DeadlineKind, formatClock, KIND_LABEL, ymd } from '../../state/deadlines';
import type { Todo } from '../../state/todos';

/**
 * Home B's week: which of your things belong to which day of this week, so
 * the strip can put a status dot under each date and the list under it can
 * show the day you pick. Pure, built from the same rows Home already reads
 * (personal deadlines and your own project tasks); nothing new is stored.
 *
 * Where a thing sits:
 * - a deadline on the day it is due; an open one that is already late sits
 *   on today, so it is never lost on a day that has passed;
 * - an open task on its day (pinned due date or the schedule's latest safe
 *   finish, as Home's "due soon" uses), late ones on today;
 * - a finished task on the day it was finished;
 * - a to-do of your own on its day; an open one from a day gone by sits on
 *   today, like a late deadline.
 * Something ticked on this screen stays on the day it was ticked from until
 * Home is opened again, so a row never jumps away under your finger.
 */

export type DayEntry = {
  /** Same keys as buildDueSoon: `d-<id>` / `t-<id>`; a to-do `o-<id>`. */
  key: string;
  source: 'deadline' | 'task' | 'todo';
  id: string;
  title: string;
  meta: string;
  /** A deadline's course; a to-do's subject name (null for a task). */
  course: string | null;
  /** A to-do's subject (null otherwise). */
  subjectId: string | null;
  /** The day it is due (YYYY-MM-DD); for a finished task, the day it was finished. */
  dueOn: string;
  dueTime: string | null;
  /** Whole days from today to dueOn (negative = late). */
  days: number;
  done: boolean;
  kind: DeadlineKind | null;
  effortHours: number | null;
};

export type DayTone = 'done' | 'late' | 'soon' | 'later';

export function buildWeekPlan(input: {
  week: Date[];
  today: Date;
  deadlines: Deadline[];
  /** Your own tasks, finished ones included. */
  myTasks: Task[];
  taskDay: (t: Task) => Date | null;
  projectName: string;
  /** Rows ticked on this screen → the day they were showing on. */
  pinned: Record<string, string>;
  /** The student's own to-dos (board PlanAdd). */
  todos?: Todo[];
  subjectName?: (id: string | null) => string | null;
}): Record<string, DayEntry[]> {
  const { week, today, deadlines, myTasks, taskDay, projectName, pinned, todos = [], subjectName = () => null } = input;
  const todayKey = ymd(today);
  const plan: Record<string, DayEntry[]> = {};
  for (const d of week) plan[ymd(d)] = [];

  function place(entry: DayEntry, naturalDay: string) {
    const day = pinned[entry.key] ?? naturalDay;
    plan[day]?.push(entry);
  }

  for (const d of deadlines) {
    const days = daysUntil(d.dueOn, today);
    const done = d.doneAt !== null;
    const kind = KIND_LABEL[d.kind];
    place(
      {
        key: `d-${d.id}`,
        source: 'deadline',
        id: d.id,
        title: d.title,
        meta: d.course ? `${d.course} · ${kind}` : kind,
        course: d.course,
        subjectId: null,
        dueOn: d.dueOn,
        dueTime: d.dueTime,
        days,
        done,
        kind: d.kind,
        effortHours: null,
      },
      !done && days < 0 ? todayKey : d.dueOn
    );
  }

  for (const t of myTasks) {
    const done = t.status === 'completed';
    let day: string | null = null;
    if (done) {
      day = t.completedAt ? ymd(new Date(t.completedAt)) : null;
    } else {
      const when = taskDay(t);
      day = when ? ymd(when) : null;
    }
    if (!day && !pinned[`t-${t.id}`]) continue;
    const days = day ? daysUntil(day, today) : 0;
    place(
      {
        key: `t-${t.id}`,
        source: 'task',
        id: t.id,
        title: t.title,
        meta: projectName,
        course: null,
        subjectId: null,
        dueOn: day ?? todayKey,
        dueTime: null,
        days,
        done,
        kind: null,
        effortHours: t.effortHours ?? null,
      },
      !done && days < 0 ? todayKey : (day ?? todayKey)
    );
  }

  for (const t of todos) {
    const days = daysUntil(t.dueOn, today);
    const done = t.doneAt !== null;
    const name = subjectName(t.subjectId);
    place(
      {
        key: `o-${t.id}`,
        source: 'todo',
        id: t.id,
        title: t.title,
        meta: name ?? '',
        course: name,
        subjectId: t.subjectId,
        dueOn: t.dueOn,
        dueTime: t.dueAt,
        days,
        done,
        kind: null,
        effortHours: null,
      },
      !done && days < 0 ? todayKey : t.dueOn
    );
  }

  for (const key of Object.keys(plan)) {
    plan[key].sort(
      (a, b) => a.days - b.days || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99') || a.title.localeCompare(b.title)
    );
  }
  return plan;
}

/** The dot under a date: mint all done, coral due today or late, amber tomorrow, grey later. */
export function dayTone(entries: DayEntry[]): DayTone | null {
  if (entries.length === 0) return null;
  const open = entries.filter((e) => !e.done);
  if (open.length === 0) return 'done';
  const soonest = Math.min(...open.map((e) => e.days));
  if (soonest <= 0) return 'late';
  if (soonest === 1) return 'soon';
  return 'later';
}

export type EntryTag = { tone: 'coral' | 'amber' | 'grey'; label: string; clock?: boolean };

/** The status tag at the end of a row (board: coral "by 5 PM", amber "11:59 PM", grey "9 AM" / "5h"). */
export function entryTag(e: DayEntry): EntryTag | null {
  if (e.done) return null;
  if (e.days < 0) {
    const n = -e.days;
    return { tone: 'coral', label: `${n} day${n === 1 ? '' : 's'} late` };
  }
  if (e.source === 'task') {
    const h = e.effortHours ? Math.round(e.effortHours) : 0;
    return h > 0 ? { tone: 'grey', label: `${h}h`, clock: true } : null;
  }
  if (e.source === 'todo') return e.dueTime ? { tone: 'grey', label: formatClock(e.dueTime) } : null;
  if (e.days === 0) return { tone: 'coral', label: e.dueTime ? `by ${formatClock(e.dueTime)}` : 'Today' };
  if (e.days === 1) return { tone: 'amber', label: e.dueTime ? formatClock(e.dueTime) : 'Tomorrow' };
  return e.dueTime ? { tone: 'grey', label: formatClock(e.dueTime) } : null;
}

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** "Thu, 12 Nov" */
export function shortDate(d: Date): string {
  return `${WEEK_SHORT[d.getDay()]}, ${d.getDate()} ${MONTH[d.getMonth()]}`;
}

/** "9 – 15 Nov", or "30 Nov – 6 Dec" across a month. */
export function weekRangeLabel(week: Date[]): string {
  const first = week[0];
  const last = week[week.length - 1];
  return first.getMonth() === last.getMonth()
    ? `${first.getDate()} – ${last.getDate()} ${MONTH[last.getMonth()]}`
    : `${first.getDate()} ${MONTH[first.getMonth()]} – ${last.getDate()} ${MONTH[last.getMonth()]}`;
}

/** "9 December" for a day pill's spoken label. */
export function spokenDate(d: Date): string {
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${WEEKDAY[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}

/** The hero's pill for something due: "Due today · 6 PM", "Due tomorrow", "Due Mon · 10 AM", "1 day late". */
export function duePillLabel(days: number, dueOn: string, dueTime: string | null, fromYmd: (s: string) => Date): string {
  const time = dueTime ? ` · ${formatClock(dueTime)}` : '';
  if (days < 0) {
    const n = -days;
    return `${n} day${n === 1 ? '' : 's'} late`;
  }
  if (days === 0) return `Due today${time}`;
  if (days === 1) return `Due tomorrow${time}`;
  return `Due ${WEEK_SHORT[fromYmd(dueOn).getDay()]}${time}`;
}

/** Up next's eyebrow: "TODAY 6 PM", "TOMORROW", "MON 10 AM", "1 DAY LATE". */
export function whenLabel(days: number, dueOn: string, dueTime: string | null, fromYmd: (s: string) => Date): string {
  const time = dueTime ? ` ${formatClock(dueTime)}` : '';
  if (days < 0) {
    const n = -days;
    return `${n} DAY${n === 1 ? '' : 'S'} LATE`;
  }
  if (days === 0) return `TODAY${time}`;
  if (days === 1) return `TOMORROW${time}`;
  return `${WEEK_SHORT[fromYmd(dueOn).getDay()].toUpperCase()}${time}`;
}
