import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { daysUntil, useDeadlines, ymd } from './deadlines';
import { fetchNextExam, fetchSubjects } from './exams';
import { packApi } from './studyPack';
import { DUE_SOON_DAYS } from './today';
import { fetchTodos } from './todos';
import { ExtractedQuestion, fetchQuestionsByIds } from './studyQuiz';

/**
 * Board AskA (his pick, 8 Dec): the empty Ask screen shows the student's day
 * as one-tap asks. Each part comes from what the app already keeps; a part
 * with nothing behind it is null and its card stays away.
 *   topic  the first topic in today's pack ("what I learned today")  -> Explain
 *   exam   the soonest exam from today on                            -> Plan
 *   due    the most urgent open deadline or to-do, 4 days ahead      -> Move
 *   slips  the topic with the most questions last answered wrong     -> Quiz me
 */
export type YourDay = {
  topic: { title: string; subject: string | null } | null;
  exam: { id: string; title: string; days: number } | null;
  due: { title: string; days: number } | null;
  slips: { topic: string | null; questionIds: string[] } | null;
};

/** Fixtures for the web preview (dev/agentFixtures.tsx). */
export const askDayDevOverrides: {
  load?: () => Promise<YourDay>;
  questions?: (ids: string[]) => Promise<ExtractedQuestion[]>;
} = {};

/** The slips as playable questions (four choices, in the order given). */
export async function loadSlipQuestions(ids: string[]): Promise<ExtractedQuestion[]> {
  const rows = askDayDevOverrides.questions ? await askDayDevOverrides.questions(ids) : await fetchQuestionsByIds(ids);
  return rows.filter((q) => !!q.id && q.choices.length >= 2);
}

/** A "Quiz me" sitting: at most this many slips. */
const SLIP_BATCH = 10;
/** Answers older than this no longer count as slips to fix. */
const SLIP_DAYS = 30;

async function todayTopic(): Promise<YourDay['topic']> {
  const out = await packApi.today();
  const first = out.ok ? out.data?.topics.find((t) => t.title.trim()) : undefined;
  if (!first) return null;
  let subject: string | null = null;
  if (first.subjectId) {
    const subjects = await fetchSubjects().catch(() => []);
    subject = subjects.find((s) => s.id === first.subjectId)?.name ?? null;
  }
  return { title: first.title.trim(), subject };
}

async function nextExam(): Promise<YourDay['exam']> {
  const exam = await fetchNextExam();
  return exam ? { id: exam.id, title: exam.title, days: daysUntil(exam.examOn) } : null;
}

async function openTodos(): Promise<{ title: string; dueOn: string; dueAt: string | null }[]> {
  const today = new Date();
  const from = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30));
  const to = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() + DUE_SOON_DAYS));
  const { todos } = await fetchTodos(from, to);
  return (todos ?? []).filter((t) => !t.doneAt);
}

/** The questions whose latest answer was wrong, grouped by topic; the biggest group wins (ties: the most recent). */
async function slipsToFix(): Promise<YourDay['slips']> {
  const since = new Date(Date.now() - SLIP_DAYS * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('practice_results')
    .select('question_id, topic_id, score, out_of')
    .eq('kind', 'mcq')
    .not('question_id', 'is', null)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(400);
  if (error || !data) return null;
  const seen = new Set<string>();
  const groups = new Map<string, string[]>();
  for (const r of data as { question_id: string; topic_id: string | null; score: number; out_of: number }[]) {
    if (seen.has(r.question_id)) continue;
    seen.add(r.question_id);
    if (Number(r.score) >= Number(r.out_of)) continue;
    const key = r.topic_id ?? '';
    groups.set(key, [...(groups.get(key) ?? []), r.question_id]);
  }
  let best: [string, string[]] | null = null;
  for (const g of groups) if (!best || g[1].length > best[1].length) best = g;
  if (!best) return null;
  const [topicId, ids] = best;
  let topic: string | null = null;
  if (topicId) {
    const { data: row } = await supabase.from('syllabus_topics').select('title').eq('id', topicId).maybeSingle();
    topic = (row as { title?: string } | null)?.title?.trim() || null;
  }
  return { topic, questionIds: ids.slice(0, SLIP_BATCH) };
}

/** null while it loads; each part null when there is nothing behind it (or its read failed). */
export function useYourDay(enabled: boolean): YourDay | null {
  const { deadlines } = useDeadlines();
  const [day, setDay] = useState<Omit<YourDay, 'due'> | null>(null);
  const [todos, setTodos] = useState<{ title: string; dueOn: string; dueAt: string | null }[]>([]);
  const [preview, setPreview] = useState<YourDay | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    if (askDayDevOverrides.load) {
      void askDayDevOverrides.load().then((d) => {
        if (alive) setPreview(d);
      });
      return () => {
        alive = false;
      };
    }
    const safe = <T,>(p: Promise<T>) => p.catch(() => null);
    void Promise.all([safe(todayTopic()), safe(nextExam()), safe(slipsToFix()), safe(openTodos())]).then(
      ([topic, exam, slips, open]) => {
        if (!alive) return;
        setTodos(open ?? []);
        setDay({ topic, exam, slips });
      }
    );
    return () => {
      alive = false;
    };
  }, [enabled]);

  if (preview) return preview;
  if (!day) return null;

  // Deadlines live in their provider (kept fresh app-wide); to-dos were read above.
  const today = new Date();
  const candidates = [
    ...deadlines.filter((d) => !d.doneAt).map((d) => ({ title: d.title, days: daysUntil(d.dueOn, today), at: d.dueTime })),
    ...todos.map((t) => ({ title: t.title, days: daysUntil(t.dueOn, today), at: t.dueAt })),
  ]
    .filter((c) => c.days <= DUE_SOON_DAYS && c.title.trim())
    .sort((a, b) => a.days - b.days || (a.at ?? '99').localeCompare(b.at ?? '99') || a.title.localeCompare(b.title));
  const first = candidates[0];
  return { ...day, due: first ? { title: first.title.trim(), days: first.days } : null };
}

/** "In 12 days", "Tomorrow", "Today". */
export function examWhen(days: number): string {
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

/** "Due today", "Due tomorrow", "Due Fri", "Overdue". */
export function dueWhen(days: number, now = new Date()): string {
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `Due ${WEEKDAYS[d.getDay()]}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Tue, 8 Dec" (no Intl: the same on every phone). */
export function dayLine(now = new Date()): string {
  return `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`;
}
