import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { fetch as streamFetch } from 'expo/fetch';
import { supabase } from '../lib/supabase';
import { deviceTimezone } from './deadlines';
import { requestAlarmReschedule } from './studyAlarm';

/**
 * The study agent (docs/STUDY_AGENT_API.md, section 5.4): exam plans, the
 * quiet re-plan on app open, and the ask box. The agent never changes
 * anything by itself except `replan`; every change is an `agent_changes`
 * row the student can Apply, Undo or dismiss.
 */

// ---------------------------------------------------------------------------
// Shapes (as the study-agent function returns them)
// ---------------------------------------------------------------------------

export type ChangeStatus = 'proposed' | 'applied' | 'undone' | 'dismissed';

export type PlanDayKind = 'unit' | 'rest' | 'mock' | 'review' | 'exam';

export type ExamPlanPreview = {
  kind: 'exam_plan';
  examId: string;
  title: string;
  examOn: string;
  examTime: string | null;
  daysLeft: number;
  sessions: number;
  minutesPerDay: number;
  mockTests: number;
  restDays: number;
  unscheduled: number;
  busyDays: number;
  units: { unitId: string | null; index: number; title: string; label: string }[];
  byDay: { date: string; kind: PlanDayKind; unitIndex?: number }[];
  thisWeek: { date: string; time: string; title: string; minutes: number; kind: string }[];
};

export type ReplanPreview = {
  kind: 'replan';
  moved: { id: string; title: string; from: string; to: string }[];
  missed: { id: string; title: string }[];
};

export type ExamAddedPreview = {
  kind: 'exam_added';
  exam: { id: string; title: string; examOn: string; examTime: string | null; unitsLabel: string | null; subject: string | null };
  sessions: number;
  minutes: number;
  firstDays: string[];
  plan: ExamPlanPreview | { kind: 'exam_plan' };
};

export type DeadlineAddedPreview = {
  kind: 'deadline_added';
  deadline: { id: string; title: string; course: string | null; dueOn: string; dueTime: string | null };
};

export type SessionAddedPreview = {
  kind: 'session_added';
  session: { id: string; title: string; date: string; time: string; minutes: number };
};

export type MovedPreview = {
  kind: 'moved';
  sessions: {
    id: string;
    title: string;
    from: { date: string; time: string };
    to: { date: string; time: string } | null;
    minutes: number;
  }[];
};

export type AttendancePreview = {
  kind: 'attendance';
  subject: string;
  date: string;
  status: 'absent' | 'cancelled';
  catchUp: { date?: string; time?: string; title?: string } | null;
};

export type ChangePreview =
  | ExamPlanPreview
  | ReplanPreview
  | ExamAddedPreview
  | DeadlineAddedPreview
  | SessionAddedPreview
  | MovedPreview
  | AttendancePreview;

export type AgentChange = {
  id: string;
  status: ChangeStatus;
  summary: string;
  reason: string | null;
  preview: ChangePreview | null;
  created_at?: string;
  /** Set when the function tried to apply it and the apply failed. */
  applyError?: string;
};

export type PlannedSession = {
  id: string;
  title: string;
  kind: string;
  planned_on: string;
  starts_at: string;
  minutes: number;
};

export type PlanResult = { change: AgentChange; sessions: PlannedSession[] };

export type AskAnswer = { kind: string; title: string; lines: string[] };

/** A subject question explained (6 Dec): typed blocks the app draws one by one. */
export type ExplainBlockType = 'text' | 'formula' | 'step' | 'answer' | 'definition' | 'tip' | 'mistake';
export type ExplainBlock = { type: ExplainBlockType; text: string; label: string; meta: string };
/** The student's own book the explained chapter is from; pages like "p. 52–60". */
export type ExplainSource = { book: string; pages: string | null };
export type Explain = {
  blocks: ExplainBlock[];
  keywords: { word: string; meaning: string }[];
  suggestions: string[];
  source?: ExplainSource | null;
};

export type AskResult =
  | { type: 'change'; intent: string; change: AgentChange }
  | { type: 'answer'; intent: string; answer: AskAnswer }
  | { type: 'explain'; intent: string; explain: Explain }
  | { type: 'reply'; intent: string; reply: string; suggestions: string[] };

export type AgentError = { message: string; code: string };

/** One row that moves: what a change card and the change sheet list. */
export type MoveRow = {
  id: string;
  title: string;
  from: { date: string; time: string };
  to: { date: string; time: string } | null;
};

/** Replan and ask describe moves in two shapes; the cards read one. */
export function moveRows(preview: ChangePreview | null): MoveRow[] {
  if (!preview) return [];
  if (preview.kind === 'replan') {
    const split = (s: string) => {
      const [date, time] = s.split(' ');
      return { date, time: (time ?? '').slice(0, 5) };
    };
    return [
      ...preview.moved.map((m) => ({ id: m.id, title: m.title, from: split(m.from), to: split(m.to) })),
    ];
  }
  if (preview.kind === 'moved') {
    return preview.sessions.map((s) => ({
      id: s.id,
      title: s.title,
      from: { date: s.from.date, time: (s.from.time ?? '').slice(0, 5) },
      to: s.to ? { date: s.to.date, time: (s.to.time ?? '').slice(0, 5) } : null,
    }));
  }
  return [];
}

// ---------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------

const NETWORK = "Couldn't reach CapBuddy. Try again.";
export const STALE_MESSAGE = 'This changed since. Ask again.';

/**
 * The preview builds (DEV_PREVIEW) swap these in, the same way the
 * deadlines flow does; nothing in a release build sets them.
 */
export const agentDevOverrides: {
  invoke?: (body: Record<string, unknown>, onStage?: (stage: AskStage) => void) => Promise<{ data: any; error: AgentError | null }>;
  rpc?: (fn: 'apply' | 'undo' | 'dismiss', change: AgentChange) => Promise<{ change: AgentChange | null; error: AgentError | null }>;
} = {};

async function invokeAgent<T>(body: Record<string, unknown>): Promise<{ data: T | null; error: AgentError | null }> {
  const full = { timezone: deviceTimezone(), ...body };
  if (agentDevOverrides.invoke) return agentDevOverrides.invoke(full);
  try {
    const { data, error } = await supabase.functions.invoke<T & { error?: string; code?: string }>('study-agent', {
      body: full,
    });
    if (error) {
      // A cap is HTTP 429; its message for the student is in the body.
      let message: string | undefined;
      let code = 'server';
      try {
        const res = await (error as { context?: Response }).context?.json();
        if (res && typeof res.error === 'string') message = res.error;
        if (res && typeof res.code === 'string') code = res.code;
      } catch {
        // not JSON
      }
      return { data: null, error: { message: message ?? NETWORK, code } };
    }
    if (!data) return { data: null, error: { message: NETWORK, code: 'server' } };
    if (typeof data.error === 'string') return { data: null, error: { message: data.error, code: data.code ?? 'server' } };
    return { data, error: null };
  } catch {
    return { data: null, error: { message: NETWORK, code: 'server' } };
  }
}

/**
 * What Ask has worked out before it answers (study-agent `stream`, 8 Dec): the chapter and
 * topic it found, the kind of question, or the day of the plan it is changing. The
 * "Thinking" lines are written from it, so they follow the real work.
 */
export type AskStage = {
  intent: string;
  topic?: string;
  chapter?: string;
  book?: string;
  question?: string;
  day?: string;
};

function readStage(raw: unknown): AskStage | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.intent !== 'string') return null;
  const s = (k: string) => (typeof o[k] === 'string' && (o[k] as string).trim() ? (o[k] as string).trim().slice(0, 80) : undefined);
  return { intent: o.intent, topic: s('topic'), chapter: s('chapter'), book: s('book'), question: s('question'), day: s('day') };
}

/**
 * Ask, streamed: the function sends a {"stage"} line as soon as it knows what the question is
 * about, then {"done": <the usual reply>}. A server that doesn't stream yet answers with the
 * usual reply alone, which reads the same (no stage, so the lines just wait for the answer).
 */
async function streamAgent(body: Record<string, unknown>, onStage: (stage: AskStage) => void): Promise<{ data: any; error: AgentError | null }> {
  const full = { timezone: deviceTimezone(), ...body, stream: true };
  if (agentDevOverrides.invoke) return agentDevOverrides.invoke(full, onStage);
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const { data: auth } = await supabase.auth.getSession();
  const token = auth.session?.access_token;
  if (!url || !key || !token) return invokeAgent(body);
  try {
    const res = await streamFetch(`${url}/functions/v1/study-agent`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(full),
    });
    let done: any = null;
    const take = (line: string) => {
      if (!line.trim()) return;
      let o: any;
      try {
        o = JSON.parse(line);
      } catch {
        return;
      }
      if (o && typeof o === 'object' && 'stage' in o) {
        const st = readStage(o.stage);
        if (st) onStage(st);
      } else if (o && typeof o === 'object' && 'done' in o) done = o.done;
      else done = o;
    };
    let buf = '';
    const reader = res.ok ? res.body?.getReader() : undefined;
    if (reader) {
      const dec = new TextDecoder();
      for (;;) {
        const { value, done: end } = await reader.read();
        if (end) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf('\n')) >= 0) {
          take(buf.slice(0, i));
          buf = buf.slice(i + 1);
        }
      }
      buf += dec.decode();
    } else buf = await res.text();
    buf.split('\n').forEach(take);
    if (!done || typeof done !== 'object') return { data: null, error: { message: NETWORK, code: 'server' } };
    if (typeof done.error === 'string') return { data: null, error: { message: done.error, code: typeof done.code === 'string' ? done.code : 'server' } };
    if (!res.ok) return { data: null, error: { message: NETWORK, code: 'server' } };
    return { data: done, error: null };
  } catch {
    return { data: null, error: { message: NETWORK, code: 'server' } };
  }
}

export async function planExam(examId: string): Promise<{ plan: PlanResult | null; error: AgentError | null }> {
  const { data, error } = await invokeAgent<PlanResult>({ action: 'plan_exam', examId });
  if (error || !data?.change) return { plan: null, error: error ?? { message: NETWORK, code: 'server' } };
  return { plan: { change: data.change, sessions: data.sessions ?? [] }, error: null };
}

export async function askAgent(
  text: string,
  previous?: string | null,
  talk?: { asked: string; replied: string } | null,
  onStage?: (stage: AskStage) => void,
): Promise<{ result: AskResult | null; error: AgentError | null }> {
  // Never autoApply: an ask comes back as a proposed change card, and only
  // the student's Apply tap changes their plan (Undo stays after that).
  // talk = the last exchange, so a short answer ("Photosynthesis" after "Which topic?") keeps its meaning.
  const ask = {
    action: 'ask',
    text: text.slice(0, 300),
    ...(previous ? { previous: previous.slice(0, 300) } : {}),
    ...(talk ? { talk: { asked: talk.asked.slice(0, 300), replied: talk.replied.slice(0, 300) } } : {}),
  };
  const { data, error } = onStage ? await streamAgent(ask, onStage) : await invokeAgent<any>(ask);
  if (error || !data) return { result: null, error: error ?? { message: NETWORK, code: 'server' } };
  const intent = String(data.intent ?? '');
  if (data.change) return { result: { type: 'change', intent, change: data.change as AgentChange }, error: null };
  if (data.answer) return { result: { type: 'answer', intent, answer: data.answer as AskAnswer }, error: null };
  if (data.explain && Array.isArray(data.explain.blocks) && data.explain.blocks.length) {
    const ex = data.explain;
    const src = data.source;
    const source: ExplainSource | null =
      src && typeof src.book === 'string' && src.book.trim()
        ? { book: src.book.trim(), pages: typeof src.pages === 'string' && src.pages.trim() ? src.pages.trim() : null }
        : null;
    return {
      result: {
        type: 'explain',
        intent,
        explain: {
          blocks: ex.blocks,
          keywords: Array.isArray(ex.keywords) ? ex.keywords : [],
          suggestions: Array.isArray(ex.suggestions) ? ex.suggestions : [],
          source,
        },
      },
      error: null,
    };
  }
  return {
    result: {
      type: 'reply',
      intent,
      reply: typeof data.reply === 'string' ? data.reply : '',
      suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
    },
    error: null,
  };
}

/** One page of the student's own book, as the source for an ask (the book reader). */
export type BookContext = {
  bookId: string;
  page: number;
  /** That page's text, read on the phone; empty for a photo book (the server reads its own copy). */
  text: string;
  selection?: string | null;
};

/** Page text sent with an ask: one page, never more (STUDY_AGENT_API.md, "ask with a book page"). */
export const BOOK_PAGE_TEXT_LIMIT = 6000;

/**
 * Explain / Ask / "Give an example" in the reader: 3 to 5 short points
 * about one page. Counts against the same 40 asks a day.
 */
export async function askAboutPage(
  context: BookContext,
  question: string
): Promise<{ points: string[] | null; error: AgentError | null }> {
  const { data, error } = await invokeAgent<any>({
    action: 'ask',
    text: question.slice(0, 300),
    context: {
      bookId: context.bookId,
      page: context.page,
      text: context.text.slice(0, BOOK_PAGE_TEXT_LIMIT),
      selection: context.selection ? context.selection.slice(0, 500) : null,
    },
  });
  if (error || !data) return { points: null, error: error ?? { message: NETWORK, code: 'server' } };
  const lines = Array.isArray(data.answer?.lines) ? (data.answer.lines as unknown[]).filter((l): l is string => typeof l === 'string') : [];
  if (lines.length === 0) return { points: null, error: { message: 'No answer came back. Try again.', code: 'server' } };
  return { points: lines.slice(0, 5), error: null };
}

/** One missed question as the review showed it (state/explainMiss). */
export type MissQuestion = {
  prompt: string;
  choices: string[];
  right: string;
  /** null: not answered (the clock ran out). */
  picked: string | null;
  /** The quiz's own short why, so the explanation agrees with it. */
  explanation: string;
  bookId: string | null;
  page: number | null;
};

export type MissAnswer = { points: string[]; story: string | null; trick: string | null };

/**
 * Explain under a missed question (study-agent `explain_miss`, 11 Dec): one AI call for
 * any question the app showed, from a book page or not. 2 or 3 points, the same idea as
 * a short story, and a memory trick. One of the same 40 asks a day.
 */
export async function explainMissedQuestion(q: MissQuestion): Promise<{ answer: MissAnswer | null; error: AgentError | null }> {
  const { data, error } = await invokeAgent<any>({
    action: 'explain_miss',
    prompt: q.prompt.slice(0, 500),
    choices: q.choices.slice(0, 6).map((c) => c.slice(0, 200)),
    right: q.right.slice(0, 200),
    picked: q.picked ? q.picked.slice(0, 200) : null,
    explanation: q.explanation.slice(0, 500),
    ...(q.bookId && q.page ? { bookId: q.bookId, page: q.page } : {}),
  });
  if (error || !data) return { answer: null, error: error ?? { message: NETWORK, code: 'server' } };
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const points = (Array.isArray(data.points) ? (data.points as unknown[]) : []).map(text).filter((p): p is string => !!p);
  if (points.length === 0) return { answer: null, error: { message: 'No answer came back. Try again.', code: 'server' } };
  const trick = text(data.trick)?.replace(/^remember(\s+it)?\s*[:\-–—,]\s*/i, '') || null;
  return { answer: { points: points.slice(0, 4), story: text(data.story), trick }, error: null };
}

async function replanOnce(): Promise<AgentChange | null> {
  const { data } = await invokeAgent<{ change: AgentChange | null }>({ action: 'replan', autoApply: true });
  if (data?.change) requestAlarmReschedule();
  return data?.change ?? null;
}

const RPC_NAME = { apply: 'apply_agent_change', undo: 'undo_agent_change', dismiss: 'dismiss_agent_change' } as const;

/** The change log's SQL errors, in words for the student. */
function rpcMessage(code: string | undefined, fallback: string): string {
  if (code === 'GM409') return STALE_MESSAGE;
  if (code === 'GM410') return 'Already done.';
  if (code === 'GM404') return 'That change is gone.';
  return fallback;
}

async function changeRpc(fn: 'apply' | 'undo' | 'dismiss', change: AgentChange): Promise<{ change: AgentChange | null; error: AgentError | null }> {
  if (agentDevOverrides.rpc) return agentDevOverrides.rpc(fn, change);
  try {
    const { data, error } = await supabase.rpc(RPC_NAME[fn], { p_change_id: change.id });
    if (error) {
      return { change: null, error: { message: rpcMessage(error.code, NETWORK), code: error.code ?? 'server' } };
    }
    const status: ChangeStatus = fn === 'apply' ? 'applied' : fn === 'undo' ? 'undone' : 'dismissed';
    // Applied or undone sessions move the study alarms.
    if (fn !== 'dismiss') requestAlarmReschedule();
    const row = (Array.isArray(data) ? data[0] : data) as Partial<AgentChange> | null;
    return { change: { ...change, status: (row?.status as ChangeStatus) ?? status, applyError: undefined }, error: null };
  } catch {
    return { change: null, error: { message: NETWORK, code: 'server' } };
  }
}

export const applyChange = (c: AgentChange) => changeRpc('apply', c);
export const undoChange = (c: AgentChange) => changeRpc('undo', c);
export const dismissChange = (c: AgentChange) => changeRpc('dismiss', c);

// ---------------------------------------------------------------------------
// The quiet re-plan on app open, and the card it leaves on Home
// ---------------------------------------------------------------------------

/** Re-plan again when the app comes back after this long. */
const REPLAN_AFTER_MS = 15 * 60_000;

let notice: AgentChange | null = null;
let lastReplanAt = 0;
let running = false;
let appStateHooked = false;
const listeners = new Set<(c: AgentChange | null) => void>();

function setNotice(next: AgentChange | null) {
  notice = next;
  listeners.forEach((l) => l(next));
}

/** Runs `replan` at most once per REPLAN_AFTER_MS; nothing shows if nothing was missed or the call failed. */
export async function replanQuietly(force = false): Promise<void> {
  if (running) return;
  if (!force && Date.now() - lastReplanAt < REPLAN_AFTER_MS) return;
  running = true;
  lastReplanAt = Date.now();
  try {
    const change = await replanOnce();
    if (change && (change.status === 'applied' || change.status === 'proposed')) setNotice(change);
  } finally {
    running = false;
  }
}

/** Takes the card off Home if it shows this change (it was undone elsewhere). */
export function clearAgentNotice(changeId: string) {
  if (notice?.id === changeId) setNotice(null);
}

/** Puts a change on Home's agent card (an ask or a plan the student just made). */
export function showAgentNotice(change: AgentChange | null) {
  setNotice(change);
}

/**
 * Home's agent card: the newest change the agent made on its own. Calls
 * `replan` when first used (app open) and again when the app returns to
 * the foreground after a while.
 */
export function useAgentNotice(enabled: boolean): [AgentChange | null, (c: AgentChange | null) => void] {
  const [current, setCurrent] = useState<AgentChange | null>(notice);
  useEffect(() => {
    listeners.add(setCurrent);
    setCurrent(notice);
    return () => {
      listeners.delete(setCurrent);
    };
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void replanQuietly();
    if (appStateHooked) return;
    appStateHooked = true;
    AppState.addEventListener('change', (s) => {
      if (s === 'active') void replanQuietly();
    });
  }, [enabled]);
  return [current, setNotice];
}

// ---------------------------------------------------------------------------
// Words shared by the cards
// ---------------------------------------------------------------------------

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** "8:00 PM" (the boards always show minutes). */
export function clock12(hhmm: string, suffix = true): string {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const base = `${h12}:${String(m || 0).padStart(2, '0')}`;
  return suffix ? `${base} ${h >= 12 ? 'PM' : 'AM'}` : base;
}

export function weekdayShort(ymdStr: string): string {
  return WEEKDAY[parseYmd(ymdStr).getDay()];
}

export function monthShort(ymdStr: string): string {
  return MONTH[parseYmd(ymdStr).getMonth()];
}

/** "Mon 7 Dec". */
export function dayMonth(ymdStr: string): string {
  const d = parseYmd(ymdStr);
  return `${WEEKDAY[d.getDay()]} ${d.getDate()} ${MONTH[d.getMonth()]}`;
}
