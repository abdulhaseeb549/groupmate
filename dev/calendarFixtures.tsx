import { useEffect, useRef } from 'react';
import { useNavigation } from '../state/NavigationProvider';
import { attendanceDevOverrides, SubjectAttendance } from '../state/attendance';
import { addDays, calendarDevOverrides, CalendarPage, CalItem, fromYmd, SubjectRow, ymd } from '../state/calendar';
import { cleanWeek, DEFAULT_PREFS, StudyPrefs, timetableDevOverrides } from '../state/timetable';
import { timetablePhotoDevOverride } from '../utils/timetablePhoto';
import { Todo, todoDevOverrides } from '../state/todos';

/**
 * Fake data for the calendar, timetable and attendance screens in the web
 * preview (DEV_PREVIEW in App.tsx). Nothing here reaches the network.
 * `?calendar=day|add|timetable|attendance` opens a screen on web.
 *
 * The timetable is the owner's test photo (test-inputs/timetable-1.jpg):
 * Mon–Sat, 8 periods 8:00–3:30, a Break at 11:00, and afternoon times
 * written 1.00 / 2.00 / 3.00, as parse-timetable could send them back.
 */

const PERIODS: [string, string][] = [
  ['8.00', '8.55'],
  ['9.00', '9.55'],
  ['10.00', '10.55'],
  ['11.00', '11.55'],
  ['12.00', '12.55'],
  ['1.00', '1.55'],
  ['2.00', '2.55'],
  ['3.00', '3.30'],
];

const GRID: string[][] = [
  ['Math', 'Biology', 'Chem', 'Break', 'Science', 'Arts', 'Sports', 'Bio'],
  ['Arts', 'Sports', 'Music', 'Break', 'Social', 'Bio', 'Math', 'Chem'],
  ['Science', 'Math', 'Arts', 'Break', 'Music', 'Chem', 'Social', 'Biology'],
  ['Chem', 'Social', 'Biology', 'Break', 'Math', 'Arts', 'Music', 'Sports'],
  ['Music', 'Chem', 'Sports', 'Break', 'Biology', 'Science', 'Math', 'Social'],
  ['Social', 'Arts', 'Math', 'Break', 'Chem', 'Sports', 'Biology', 'Music'],
];

const NAMES = ['Math', 'Biology', 'Chem', 'Science', 'Arts', 'Sports', 'Music', 'Social', 'Bio', 'Break'];
const KEY: Record<string, string> = Object.fromEntries(NAMES.map((n, i) => [n, `k${i + 1}`]));

function rawWeek() {
  const slots: any[] = [];
  GRID.forEach((row, d) =>
    row.forEach((name, p) => slots.push({ index: slots.length, subjectKey: KEY[name], weekday: d + 1, start: PERIODS[p][0], end: PERIODS[p][1], kind: 'lecture', room: null, teacher: null }))
  );
  const monBio = slots.find((s) => s.weekday === 1 && s.subjectKey === KEY.Bio).index;
  const satLast = slots.find((s) => s.weekday === 6 && s.start === '3.00').index;
  return {
    subjects: NAMES.map((n) => ({ key: KEY[n], name: n, code: null, existingSubjectId: null })),
    slots,
    checks: [
      {
        slotIndex: monBio,
        question: 'Bio on Monday: is it Biology?',
        options: [
          { label: "Yes, it's Biology", patch: { subjectKey: KEY.Biology } },
          { label: 'No, keep Bio', patch: {} },
        ],
      },
      {
        slotIndex: satLast,
        question: 'Last class on Saturday ends 3:30?',
        options: [
          { label: 'Looks right', patch: {} },
          { label: 'No, 4:00', patch: { end: '4.00' } },
        ],
      },
    ],
    summary: { subjects: 9, classesPerWeek: 42, freeHoursPerWeek: 0, days: [1, 2, 3, 4, 5, 6], rooms: [], labs: 0 },
    termStartsOn: null,
    termEndsOn: null,
  };
}

const SUBJECTS: SubjectRow[] = ['Math', 'Biology', 'Chem', 'Science', 'Arts', 'Sports', 'Music', 'Social'].map((name, i) => ({
  id: `sub-${name}`,
  name,
  code: null,
  position: i,
}));

const ROOMS: Record<string, string> = { Math: 'Room 204', Biology: 'Bio lab', Chem: 'Lab 3', Science: 'Room 112', Arts: 'Art room', Sports: 'Ground', Music: 'Room 9', Social: 'Room 301' };

function hhmm(t: string): string {
  const [h, m] = t.split('.').map(Number);
  const hh = h >= 1 && h <= 6 ? h + 12 : h;
  return `${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
}

/**
 * `?home=later`: Home with nothing due, no to-dos and today's classes gone
 * (the yellow card falls back to the next class on a later day);
 * `?home=empty`: no classes at all either ("Nothing next").
 */
export function homeCase(): 'later' | 'empty' | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    const params = search ? new URLSearchParams(search) : null;
    // The first day (?firstDay=1) has nothing in it either.
    const v = params?.has('firstDay') ? 'empty' : params?.get('home');
    return v === 'later' || v === 'empty' ? v : null;
  } catch {
    return null;
  }
}

function itemsFor(from: string, to: string): CalItem[] {
  const today = ymd(new Date());
  const out: CalItem[] = [];
  const only = homeCase();
  if (only === 'empty') return out;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (only === 'later' && d <= today) continue;
    const wd = ((fromYmd(d).getDay() + 6) % 7) + 1;
    if (wd <= 6) {
      GRID[wd - 1].forEach((raw, p) => {
        if (raw === 'Break') return;
        const name = raw === 'Bio' ? 'Biology' : raw;
        out.push({
          kind: 'class',
          id: `slot-${wd}-${p}`,
          onDate: d,
          startsAt: hhmm(PERIODS[p][0]),
          endsAt: hhmm(PERIODS[p][1]),
          title: name,
          detail: name === 'Chem' && p > 4 ? 'lab' : 'lecture',
          place: ROOMS[name] ?? null,
          status: d < today ? 'present' : null,
          subjectId: `sub-${name}`,
          examId: null,
        });
      });
    }
  }
  const add = (n: number, it: Omit<CalItem, 'onDate'>) => {
    const day = addDays(today, n);
    if (day >= from && day <= to) out.push({ ...it, onDate: day });
  };
  add(0, { kind: 'deadline', id: 'dl-1', startsAt: '17:00:00', endsAt: null, title: 'Pay the exam form fee', detail: null, place: null, status: null, subjectId: null, examId: null });
  add(0, { kind: 'deadline', id: 'dl-2', startsAt: '18:00:00', endsAt: null, title: 'Enzymes lab record', detail: 'Biology', place: null, status: null, subjectId: null, examId: null });
  // At 9:15 PM: the agent fake (agentFixtures replanChange) moved it there from 8:00 PM.
  add(0, { kind: 'session', id: 'ss-1', startsAt: '21:15:00', endsAt: '21:45:00', title: 'Unit 4 · 5 questions', detail: 'practice', place: null, status: 'planned', subjectId: 'sub-Math', examId: null });
  add(1, { kind: 'deadline', id: 'dl-3', startsAt: '23:59:00', endsAt: null, title: 'Chem assignment 3', detail: 'Chem', place: null, status: null, subjectId: null, examId: null });
  add(2, { kind: 'exam', id: 'ex-1', startsAt: '09:00:00', endsAt: null, title: 'Maths test', detail: 'test', place: 'Hall B', status: null, subjectId: 'sub-Math', examId: 'ex-1' });
  add(19, { kind: 'task', id: 'tk-1', startsAt: null, endsAt: null, title: 'Your part: solar vs wind', detail: 'Energy Report', place: null, status: null, subjectId: null, examId: null });
  add(25, { kind: 'exam', id: 'ex-2', startsAt: '10:00:00', endsAt: null, title: 'Mid-sems', detail: 'midsem', place: null, status: null, subjectId: null, examId: 'ex-2' });
  return out.sort((a, b) => (a.onDate + (a.startsAt ?? '99')).localeCompare(b.onDate + (b.startsAt ?? '99')));
}

const ATTENDANCE: SubjectAttendance[] = [
  ['Math', 46, 42, 3],
  ['Biology', 40, 35, 2],
  ['Chem', 42, 34, 1],
  ['Science', 31, 23, 0],
  ['Arts', 30, 27, 2],
  ['Sports', 28, 24, 2],
  ['Music', 29, 26, 1],
  ['Social', 33, 28, 1],
].map(([name, held, attended, canMiss]) => ({
  subjectId: `sub-${name}`,
  name: name as string,
  code: null,
  target: 75,
  held: held as number,
  attended: attended as number,
  percent: Math.round((100 * (attended as number)) / (held as number)),
  canMiss: canMiss as number,
  mustAttend: canMiss === 0 ? 2 : 0,
}));

/** The student's own to-dos (boards PlanDay / PlanWeek), around today. */
function sampleTodos(): Todo[] {
  const today = ymd(new Date());
  const t = (n: number, id: string, title: string, subject: string | null, dueAt: string | null, done = false): Todo => ({
    id,
    title,
    dueOn: addDays(today, n),
    dueAt,
    subjectId: subject ? `sub-${subject}` : null,
    remindAt: null,
    doneAt: done ? new Date().toISOString() : null,
  });
  return [
    t(0, 'td-1', 'Read chapter 4: Cell division', 'Biology', null),
    t(0, 'td-2', 'Revise trigonometry', 'Math', null, true),
    t(0, 'td-3', 'Get record signed', 'Chem', '16:30:00'),
    t(1, 'td-4', 'Practise map work', 'Social', null),
    t(3, 'td-5', 'Bring the art file', 'Arts', '09:00:00'),
    t(5, 'td-6', 'Revise: Photosynthesis', 'Biology', null),
  ];
}

let todos: Todo[] | null = null;
let installed = false;
let prefs: StudyPrefs = DEFAULT_PREFS;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function installCalendarFixtures() {
  if (installed) return;
  installed = true;
  timetablePhotoDevOverride.pick = async () => ({ base64: '', mimeType: 'image/jpeg', uri: '' });
  timetableDevOverrides.parse = async () => {
    await wait(1600);
    return { week: cleanWeek(rawWeek()), error: null, code: null };
  };
  timetableDevOverrides.save = async () => {
    await wait(500);
    return { error: null };
  };
  timetableDevOverrides.loadPrefs = async () => prefs;
  timetableDevOverrides.savePrefs = async (patch) => {
    prefs = { ...prefs, ...patch };
    return { error: null };
  };
  calendarDevOverrides.items = async (from, to) => {
    await wait(250);
    return itemsFor(from, to);
  };
  calendarDevOverrides.subjects = async () => SUBJECTS;
  calendarDevOverrides.addSession = async () => ({ id: 'ss-new', error: null });
  calendarDevOverrides.removeSession = async () => ({ error: null });
  todoDevOverrides.list = async (from, to) => {
    await wait(200);
    todos = todos ?? (homeCase() ? [] : sampleTodos());
    return todos.filter((x) => x.dueOn >= from && x.dueOn <= to);
  };
  todoDevOverrides.add = async (input) => {
    await wait(300);
    const made: Todo = { id: `td-${Date.now()}`, ...input, doneAt: null };
    todos = [...(todos ?? sampleTodos()), made];
    return made;
  };
  todoDevOverrides.update = async (id, patch) => {
    todos = (todos ?? sampleTodos()).map((x) => (x.id === id ? { ...x, ...patch } : x));
  };
  todoDevOverrides.remove = async (id) => {
    todos = (todos ?? sampleTodos()).filter((x) => x.id !== id);
  };
  todoDevOverrides.hints = async () => [
    { phrase: 'cell division', subjectId: 'sub-Biology' },
    { phrase: 'photosynthesis', subjectId: 'sub-Biology' },
    { phrase: 'trigonometry', subjectId: 'sub-Math' },
  ];
  attendanceDevOverrides.summary = async () => ATTENDANCE;
  attendanceDevOverrides.mark = async () => ({ error: null });
}

function startPage(): CalendarPage | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    const v = search ? new URLSearchParams(search).get('calendar') : null;
    return v === 'day' || v === 'add' || v === 'timetable' || v === 'attendance' ? v : null;
  } catch {
    return null;
  }
}

/** Opens the picked calendar page once, inside the preview's NavigationProvider. */
export function CalendarPreviewStart() {
  const { openCalendar } = useNavigation();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const page = startPage();
    if (page) openCalendar(page);
  }, [openCalendar]);
  return null;
}
