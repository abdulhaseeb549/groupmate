import { useEffect, useRef } from 'react';
import { calendarDevOverrides, CalItem } from '../state/calendar';
import { addDaysYmd, ymd } from '../state/deadlines';
import { examDevOverrides, ExamOverview, Subject, SubjectSource } from '../state/exams';
import { useNavigation } from '../state/NavigationProvider';
import { AgentChange, agentDevOverrides, AskStage, ExamPlanPreview, PlanDayKind, PlanResult } from '../state/studyAgent';
import type { AgentRoute } from '../state/agentRoutes';
import { previewBookAnswer } from './readerFixtures';
import { askPreviewSeed } from '../screens/AskScreen';

/**
 * Fake study-agent data for DEV_PREVIEW (boards AHome, AAsk, AChange,
 * AExamAdd, AExamPlan, AExam). Installed by dev/PreviewGate; nothing here
 * runs in a release build. Pick a screen on web with `?agent=ask`,
 * `change`, `examAdd`, `examPlan` or `exam` (Home is the default), or set
 * PREVIEW_AGENT_SCREEN below on a phone.
 */
export const PREVIEW_AGENT_SCREEN: AgentRoute['name'] | null = null;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const today = () => ymd(new Date());
const EXAM_ID = 'preview-exam';

function hhmm(min: number): string {
  const m = Math.max(0, Math.min(23 * 60 + 59, min));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`;
}

const SUBJECTS: Subject[] = [
  { id: 'sub-maths', name: 'Maths', code: 'MA201' },
  { id: 'sub-dbms', name: 'DBMS', code: 'CS302' },
  { id: 'sub-bio', name: 'Biology', code: 'BI101' },
  { id: 'sub-phy', name: 'Physics', code: 'PH101' },
  { id: 'sub-eng', name: 'English', code: 'EN101' },
];

const MATHS_UNITS = ['Unit 1 Limits', 'Unit 2 Derivatives', 'Unit 3 Integrals', 'Unit 4 Series', 'Unit 5 Vectors'];

function sourceFor(subjectId: string): SubjectSource {
  if (subjectId === 'sub-maths') {
    return { title: 'Maths notes.pdf', units: MATHS_UNITS.map((t, i) => ({ id: `u${i + 1}`, title: t, position: i + 1 })) };
  }
  if (subjectId === 'sub-eng') return { title: 'Syllabus', units: [] };
  return { title: 'Syllabus', units: [1, 2, 3, 4].map((n) => ({ id: `${subjectId}-u${n}`, title: `Unit ${n}`, position: n })) };
}

/** A believable 25-day plan: three days a unit, a rest day every sixth, a mock two days out, a review the day before. */
export function previewPlan(daysLeft = 25): PlanResult {
  const t = today();
  const examOn = addDaysYmd(t, daysLeft);
  const order = [4, 1, 2, 3, 5];
  const byDay: ExamPlanPreview['byDay'] = [];
  for (let i = 0; i < daysLeft; i++) {
    const date = addDaysYmd(t, i);
    let kind: PlanDayKind = 'unit';
    let unitIndex: number | undefined;
    if (i === daysLeft - 1) kind = 'review';
    else if (i === daysLeft - 2) kind = 'mock';
    else if (i % 6 === 2) kind = 'rest';
    else unitIndex = order[Math.floor(i / 3) % order.length];
    byDay.push(unitIndex ? { date, kind, unitIndex } : { date, kind });
  }
  byDay.push({ date: examOn, kind: 'exam' });
  const thisWeek = byDay
    .filter((d) => d.date < addDaysYmd(t, 7) && (d.kind === 'unit' || d.kind === 'review'))
    .slice(0, 4)
    .map((d, i) => ({
      date: d.date,
      time: ['20:00', '19:00', '11:00', '20:00'][i] ?? '20:00',
      title: [`Unit ${d.unitIndex} · 10 questions`, `Unit ${d.unitIndex} · 2 written answers`, `Unit ${d.unitIndex} · quick review`, `Unit ${d.unitIndex} · read + short notes`][i],
      minutes: 30,
      kind: ['practice', 'written', 'review', 'learn'][i],
    }));
  const preview: ExamPlanPreview = {
    kind: 'exam_plan',
    examId: EXAM_ID,
    title: 'Maths mid-sem',
    examOn,
    examTime: '09:00',
    daysLeft,
    sessions: byDay.filter((d) => d.kind === 'unit' || d.kind === 'review' || d.kind === 'mock').length,
    minutesPerDay: 30,
    mockTests: 1,
    restDays: byDay.filter((d) => d.kind === 'rest').length,
    unscheduled: 0,
    busyDays: 0,
    units: MATHS_UNITS.map((title, i) => ({ unitId: `u${i + 1}`, index: i + 1, title, label: 'new' })),
    byDay,
    thisWeek,
  };
  return {
    change: { id: 'preview-plan', status: 'proposed', summary: `${preview.sessions} sessions · 30 min a day · 1 mock test`, reason: null, preview },
    sessions: [],
  };
}

function previewOverview(): ExamOverview {
  const t = today();
  return {
    examId: EXAM_ID,
    title: 'Maths mid-sem',
    examOn: addDaysYmd(t, 25),
    examTime: '09:00',
    room: 'Hall B',
    daysLeft: 25,
    readyPct: 58,
    units: [
      { unitId: 'u1', title: 'Unit 1 Limits', answered: 24, readyPct: 82, label: 'strong' },
      { unitId: 'u2', title: 'Unit 2 Derivatives', answered: 18, readyPct: 64, label: 'ok' },
      { unitId: 'u3', title: 'Unit 3 Integrals', answered: 2, readyPct: null, label: 'new' },
      { unitId: 'u4', title: 'Unit 4 Series', answered: 20, readyPct: 45, label: 'weak' },
      { unitId: 'u5', title: 'Unit 5 Vectors', answered: 0, readyPct: null, label: 'new' },
    ],
    weakSpots: [
      { topicId: 't1', title: 'Integration by parts', accuracyPct: 38, slip: null },
      { topicId: 't2', title: 'Limits at infinity', accuracyPct: 44, slip: null },
      { topicId: 't3', title: 'Chain rule', accuracyPct: 52, slip: null },
    ],
    sessions: { planned: 18, done: 3, missedOpen: 0, mockTests: 1 },
    onTrack: true,
    nextSession: { id: 's1', title: 'Unit 4 · 10 questions', kind: 'practice', planned_on: t, starts_at: '20:00:00', minutes: 30, unit_id: 'u4' },
  };
}

/** Home's card: one study session moved after a missed slot (AHome). */
function replanChange(): AgentChange {
  const t = today();
  return {
    id: 'preview-replan',
    status: 'applied',
    summary: 'Study moved to 9:15 PM',
    reason: 'Biology lab runs late',
    // The same session as calendarFixtures' ss-1 (now at 9:15 PM), so Home's Up next and the note agree.
    preview: { kind: 'replan', moved: [{ id: 'ss-1', title: 'Unit 4 · 5 questions', from: `${t} 20:00`, to: `${t} 21:15` }], missed: [] },
  };
}

/** AChange: two sessions missed, a new plan proposed. */
export function previewChangeSheet(): AgentChange {
  const t = new Date();
  const fri = addDaysYmd(today(), ((5 - t.getDay() + 7) % 7) || 7);
  const sun = addDaysYmd(fri, 2);
  const mon = addDaysYmd(fri, 3);
  return {
    id: 'preview-change',
    status: 'proposed',
    summary: '2 study sessions moved',
    reason: 'Missed earlier',
    preview: {
      kind: 'replan',
      moved: [
        { id: 'c1', title: 'Unit 4 · written', from: `${fri} 19:00`, to: `${sun} 19:00` },
        { id: 'c2', title: 'Unit 1 · review', from: `${sun} 11:00`, to: `${mon} 11:00` },
      ],
      missed: [],
    },
  };
}

const EXPLAIN_SUM = {
  blocks: [
    { type: 'text', text: 'Use the first equation of motion:', label: '', meta: '' },
    { type: 'formula', text: 'v = u + at', label: '', meta: '' },
    { type: 'step', text: 'u = 0 m/s · a = 4 m/s² · t = 5 s', label: 'Write what you know', meta: '' },
    { type: 'step', text: 'v = 0 + 4 × 5', label: 'Put them in', meta: '' },
    { type: 'step', text: 'v = 20', label: 'Work it out', meta: '' },
    { type: 'answer', text: 'v = 20 m/s', label: '', meta: '' },
    { type: 'tip', text: 'Always write the unit. “v = 20” on its own can lose you a mark.', label: '', meta: '' },
  ],
  keywords: [],
  suggestions: ['Try another sum', 'Why v = u + at?'],
};

const EXPLAIN_DEFINITION = {
  blocks: [
    { type: 'definition', text: 'Osmosis is the movement of water molecules from a dilute solution to a concentrated solution through a partially permeable membrane.', label: '', meta: '' },
    { type: 'text', text: 'Think of a raisin in a glass of water. The inside of the raisin is more concentrated, so water moves in and it swells up.', label: '', meta: '' },
    { type: 'mistake', text: 'Osmosis is only about water. Don’t write “particles move”.', label: '', meta: '' },
  ],
  keywords: [
    { word: 'partially permeable membrane', meaning: 'A thin layer that lets water through but stops bigger things, like sugar.' },
    { word: 'concentrated', meaning: 'Has a lot of something dissolved in it.' },
  ],
  suggestions: ['Simpler, please', 'Show an example', 'Osmosis vs diffusion'],
};

const EXPLAIN_REACTION = {
  blocks: [
    { type: 'text', text: 'When you change a reaction at equilibrium, it shifts to undo the change. Your teacher’s example:', label: '', meta: '' },
    { type: 'formula', text: 'N₂ + 3H₂ ⇌ 2NH₃', label: '', meta: 'ΔH = −92 kJ · gives out heat' },
    { type: 'text', text: 'Heat it and it moves left, because making ammonia gives out heat. Add more N₂ and it moves right to use it up.', label: '', meta: '' },
    { type: 'tip', text: 'Say which way it shifts AND why. The reason carries the mark.', label: '', meta: '' },
  ],
  keywords: [{ word: 'equilibrium', meaning: 'When the forward and backward reactions go at the same speed.' }],
  suggestions: ['Simpler, please', '3 more examples'],
};

/** Board LAsk: an MBBS answer from a chapter of the student's own book. */
const EXPLAIN_AXILLA = {
  blocks: [
    { type: 'text', text: 'About 75% of the breast’s lymph drains to the axillary nodes, mostly the pectoral group.', label: '', meta: '' },
    { type: 'text', text: 'So cancer cells that get into the lymph reach the axilla first.', label: '', meta: '' },
  ],
  keywords: [],
  suggestions: [],
};

/** What study-agent would stream for the preview's questions (its `stage` line). */
function askStage(text: string): AskStage | null {
  const s = text.toLowerCase();
  if (/where is|kahan|how do i/.test(s)) return { intent: 'app_help' };
  if (/axilla|breast/.test(s)) return { intent: 'explain', topic: 'Lymph drainage of the breast', chapter: 'Pectoral region', book: 'BD Chaurasia' };
  if (/cardiac cycle/.test(s)) return { intent: 'explain', topic: 'Cardiac cycle' };
  if (/osmosis|define|kya hai|simpler/.test(s)) return { intent: 'explain', topic: 'Osmosis', chapter: 'Transport in plants', book: 'Biology Class 11' };
  if (/explain|chatelier|equilibrium|example|why/.test(s)) return { intent: 'explain', topic: "Le Chatelier's principle", chapter: 'Equilibrium' };
  if (/chapters|syllabus/.test(s)) return { intent: 'question', question: 'syllabus' };
  if (/due/.test(s)) return { intent: 'question', question: 'due' };
  if (/move|shift|postpone|later/.test(s)) return { intent: 'move_session', day: 'Thu' };
  if (/missed/.test(s)) return { intent: 'missed_class', day: 'today' };
  return null;
}

function askReply(text: string): any {
  const t = today();
  const s = text.toLowerCase();
  // app_help (8 Dec): where something is in the app, from study-agent's APP_GUIDE.
  if (/where is|kahan|how do i/.test(s)) {
    return { intent: 'app_help', reply: "Open Today, tap Today's prep, then Viva. It's a call: the cap asks out loud and you answer out loud.", suggestions: [], change: null };
  }
  // Board LAsk: a book answer, and a question nothing of theirs covers (study-agent's two "not covered" replies).
  if (/axilla|breast/.test(s)) {
    return { intent: 'explain', explain: EXPLAIN_AXILLA, source: { book: 'BD Chaurasia', pages: 'p. 52' }, change: null };
  }
  if (/cardiac cycle/.test(s)) {
    return { intent: 'explain', reply: "Cardiac cycle isn't in your books or syllabus. Ask me about a chapter you have.", suggestions: ['Which chapters do I have?'], change: null };
  }
  if (/krebs/.test(s)) {
    return { intent: 'explain', answer: { kind: 'syllabus', title: 'Add a book or your syllabus first, then ask me about any chapter in it.', lines: [] }, change: null };
  }
  if (/chapters|syllabus/.test(s)) return { intent: 'question', answer: { kind: 'syllabus', title: 'No syllabus added yet', lines: [] }, change: null };
  if (/osmosis|define|kya hai|simpler/.test(s)) {
    // A chapter of the student's own book: the "From your book" line under the answer.
    return { intent: 'explain', explain: EXPLAIN_DEFINITION, source: { book: 'Biology Class 11', pages: 'p. 112–118' }, change: null };
  }
  if (/how fast|velocity|speeds up|sum/.test(s)) return { intent: 'explain', explain: EXPLAIN_SUM, change: null };
  if (/explain|chatelier|equilibrium|example|why/.test(s)) return { intent: 'explain', explain: EXPLAIN_REACTION, change: null };
  if (/write|essay|solve|answer/.test(s)) {
    return { intent: 'refuse', reply: "I won't write it for you, but I can plan time to do it.", suggestions: ['Plan 1 hour for it tonight', "What's due?"], change: null };
  }
  if (/test|exam/.test(s)) {
    const plan = previewPlan(10).change.preview as ExamPlanPreview;
    const examOn = addDaysYmd(t, 4);
    return {
      intent: 'add_exam',
      change: {
        id: `ask-${Date.now()}`,
        status: 'applied',
        summary: 'Physics test added · 3 sessions',
        reason: null,
        preview: {
          kind: 'exam_added',
          exam: { id: EXAM_ID, title: 'Physics test', examOn, examTime: '09:00', unitsLabel: 'Units 1–3', subject: 'Physics' },
          sessions: 3,
          minutes: 30,
          firstDays: [1, 2, 3].map((n) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][(new Date().getDay() + n) % 7]),
          plan,
        },
      },
    };
  }
  if (/free|after|tonight/.test(s)) {
    return {
      intent: 'free_time',
      change: {
        id: `ask-${Date.now()}`,
        status: 'applied',
        summary: 'Study moved to 9:15 PM',
        reason: null,
        preview: { kind: 'moved', sessions: [{ id: 'x1', title: 'Study session', from: { date: t, time: '20:00' }, to: { date: t, time: '21:15' }, minutes: 30 }] },
      },
    };
  }
  if (/due/.test(s)) {
    return {
      intent: 'question',
      answer: { kind: 'due', title: "What's due this week", lines: ['DBMS assignment 3 (DBMS) · Fri', 'Maths mid-sem · Mon'] },
      change: null,
    };
  }
  if (/missed/.test(s)) {
    return {
      intent: 'missed_class',
      change: {
        id: `ask-${Date.now()}`,
        status: 'applied',
        summary: 'DBMS: marked absent',
        reason: null,
        preview: { kind: 'attendance', subject: 'DBMS', date: t, status: 'absent', catchUp: { date: addDaysYmd(t, 1), time: '18:00' } },
      },
    };
  }
  return { intent: 'unclear', reply: 'Which class?', suggestions: [], change: null };
}

function todaysClasses(): CalItem[] {
  const now = new Date();
  const at = now.getHours() * 60 + now.getMinutes();
  const t = today();
  const make = (id: string, title: string, place: string, start: number, mins: number): CalItem => ({
    kind: 'class',
    id,
    onDate: t,
    startsAt: hhmm(start),
    endsAt: hhmm(start + mins),
    title,
    detail: 'lecture',
    place,
    status: null,
    subjectId: null,
    examId: null,
  });
  return [make('k1', 'Maths', 'B-204', at - 180, 60), make('k2', 'DBMS', 'Lab 3', at + 20, 50), make('k3', 'Biology', 'Lab 1', at + 150, 60)].filter(
    (c) => c.startsAt! < c.endsAt!
  );
}

/** Explain under a missed question (explain_miss): points, the story and the trick, as the function sends them. */
function previewMissExplained(body: Record<string, unknown>) {
  if (/pectoralis major is inserted/i.test(String(body.prompt ?? ''))) {
    return {
      points: [
        'Pectoralis major is inserted into the lateral lip of the bicipital groove of the humerus.',
        'The lesser tubercle takes subscapularis, so it is a neighbour, not the answer.',
      ],
      story:
        'The bicipital groove is a narrow lane with two majors and a lady. Pectoralis major lives on the lateral lip, teres major on the medial lip, and latissimus dorsi, the lady, sits on the floor between them. Subscapularis has its own house up the road, on the lesser tubercle.',
      trick: 'A lady between two majors: pec major lateral, latissimus floor, teres major medial.',
    };
  }
  const right = String(body.right ?? 'The right answer');
  const picked = typeof body.picked === 'string' ? body.picked : null;
  return {
    points: [`${right} is right: ${String(body.explanation ?? '').trim() || 'it is what the page says.'}`, ...(picked ? [`${picked} sits close by, which is why it tempts.`] : [])],
    story: `Picture the chapter as a hostel corridor. ${right} has its own room with its name on the door${picked ? `, and ${picked} lives next door` : ''}. Knock on the right door and the answer opens.`,
    trick: `Right room, right name: ${right}.`,
  };
}

let installed = false;

export function installAgentFixtures() {
  if (installed) return;
  installed = true;
  agentDevOverrides.invoke = async (body, onStage) => {
    const slow = Number(new URLSearchParams((globalThis as { location?: { search?: string } }).location?.search ?? '').get('askms')) || 800;
    // A streamed ask: what the agent works out comes a third of the way in, as the first AI call ends.
    const stage = body.action === 'ask' && !body.context && onStage ? askStage(String(body.text ?? '')) : null;
    if (stage) {
      await wait(slow / 3);
      onStage!(stage);
      await wait((slow * 2) / 3);
    } else await wait(body.action === 'replan' ? 300 : slow);
    if (body.action === 'replan') return { data: { change: replanChange(), moved: [], missed: [] }, error: null };
    if (body.action === 'plan_exam') return { data: previewPlan(), error: null };
    if (body.action === 'ask' && body.context) return { data: previewBookAnswer(body), error: null };
    if (body.action === 'ask') return { data: askReply(String(body.text ?? '')), error: null };
    if (body.action === 'explain_miss') return { data: previewMissExplained(body), error: null };
    return { data: null, error: { message: 'Not in the preview.', code: 'input' } };
  };
  agentDevOverrides.rpc = async (fn, change) => {
    await wait(500);
    return { change: { ...change, status: fn === 'apply' ? 'applied' : fn === 'undo' ? 'undone' : 'dismissed' }, error: null };
  };
  examDevOverrides.subjects = async () => {
    await wait(200);
    return SUBJECTS;
  };
  examDevOverrides.source = async (id) => {
    await wait(200);
    return sourceFor(id);
  };
  examDevOverrides.overview = async () => {
    await wait(300);
    return previewOverview();
  };
  examDevOverrides.mock = async () => {
    const examOn = addDaysYmd(today(), 25);
    return { id: 'mock', planned_on: addDaysYmd(examOn, -2), starts_at: '10:00:00', minutes: 120 };
  };
  examDevOverrides.save = async () => {
    await wait(400);
    return { examId: EXAM_ID, error: null };
  };
  examDevOverrides.remove = async () => {};
  examDevOverrides.practice = async () => {
    await wait(900);
    return { quizId: 'preview-quiz', error: null };
  };
  examDevOverrides.load = async () => ({
    subjectId: 'sub-maths',
    subjectName: 'Maths',
    examOn: addDaysYmd(today(), 25),
    examTime: '09:00',
    unitIds: ['u1', 'u2', 'u3', 'u4', 'u5'],
    minutesPerDay: 30,
  });
  // Agent A's calendar fixtures win when they are installed too.
  if (!calendarDevOverrides.items) calendarDevOverrides.items = async () => todaysClasses();
}

function startRoute(): AgentRoute['name'] | null {
  let name: string | null = PREVIEW_AGENT_SCREEN;
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    if (search) name = new URLSearchParams(search).get('agent') ?? name;
  } catch {
    // not on web
  }
  return name === 'ask' || name === 'change' || name === 'examAdd' || name === 'examPlan' || name === 'exam' ? name : null;
}

/** Opens the picked agent screen once, inside the preview's NavigationProvider. */
export function AgentPreviewStart() {
  const { openAgent } = useNavigation();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const name = startRoute();
    if (name === 'ask') {
      // ?say=… asks a first question, to show Ask mid-talk.
      const say = new URLSearchParams((globalThis as { location?: { search?: string } }).location?.search ?? '').get('say');
      if (say) askPreviewSeed.say = say;
      openAgent({ name: 'ask' });
    } else if (name === 'examAdd') openAgent({ name: 'examAdd' });
    else if (name === 'examPlan') openAgent({ name: 'examPlan', plan: previewPlan() });
    else if (name === 'exam') openAgent({ name: 'exam', examId: EXAM_ID });
    else if (name === 'change') openAgent({ name: 'change', change: previewChangeSheet() });
  }, [openAgent]);
  return null;
}
