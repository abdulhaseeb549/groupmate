import { supabase } from '../lib/supabase';
import { AgentError } from './studyAgent';

/**
 * Exams (migration 0034) for the exam screens: subjects and their syllabus
 * units to pick from, the exam row itself, `exam_overview` for the exam
 * page, and the study-pack calls behind "practise" and the mock test.
 * Plans themselves come from the study agent (state/studyAgent.ts).
 */

export type Subject = { id: string; name: string; code: string | null };
export type Unit = { id: string; title: string; position: number };
export type SubjectSource = { title: string; units: Unit[] };

export type ExamDraft = {
  subjectId: string | null;
  subjectName: string;
  examOn: string;
  /** "HH:MM" or null. */
  examTime: string | null;
  unitIds: string[];
  minutesPerDay: number;
};

export type UnitLabel = 'strong' | 'ok' | 'weak' | 'new';

export type ExamOverview = {
  examId: string;
  title: string;
  examOn: string;
  examTime: string | null;
  room: string | null;
  daysLeft: number;
  readyPct: number | null;
  units: { unitId: string; title: string; answered: number; readyPct: number | null; label: UnitLabel }[];
  weakSpots: { topicId: string; title: string; accuracyPct: number; slip: string | null }[];
  sessions: { planned: number; done: number; missedOpen: number; mockTests: number };
  onTrack: boolean;
  nextSession: {
    id: string;
    title: string;
    kind: string;
    planned_on: string;
    starts_at: string;
    minutes: number;
    unit_id: string | null;
  } | null;
};

export type MockSession = { id: string; planned_on: string; starts_at: string | null; minutes: number };

const NETWORK = "Couldn't reach GroupMate. Try again.";

/** DEV_PREVIEW swaps these in (dev/PreviewGate); nothing in a release build sets them. */
export const examDevOverrides: {
  subjects?: () => Promise<Subject[]>;
  source?: (subjectId: string) => Promise<SubjectSource>;
  overview?: (examId: string) => Promise<ExamOverview | null>;
  mock?: (examId: string) => Promise<MockSession | null>;
  save?: (draft: ExamDraft, examId: string | null) => Promise<{ examId: string | null; error: string | null }>;
  remove?: (examId: string) => Promise<void>;
  practice?: () => Promise<{ quizId: string | null; error: AgentError | null }>;
  load?: (examId: string) => Promise<ExamDraft | null>;
} = {};

export async function fetchSubjects(): Promise<Subject[]> {
  if (examDevOverrides.subjects) return examDevOverrides.subjects();
  const { data, error } = await supabase
    .from('subjects')
    .select('id, name, code')
    .is('archived_at', null)
    .order('position')
    .order('name');
  if (error) throw error;
  return (data ?? []) as Subject[];
}

/** A subject's syllabus units, and the name of what they came from (its first book, else "Syllabus"). */
export async function fetchSubjectSource(subjectId: string): Promise<SubjectSource> {
  if (examDevOverrides.source) return examDevOverrides.source(subjectId);
  const [units, books] = await Promise.all([
    supabase.from('syllabus_units').select('id, title, position').eq('subject_id', subjectId).order('position'),
    supabase.from('books').select('title').eq('subject_id', subjectId).order('created_at').limit(1),
  ]);
  if (units.error) throw units.error;
  const title = (books.data?.[0] as { title?: string } | undefined)?.title ?? 'Syllabus';
  return { title, units: (units.data ?? []) as Unit[] };
}

/** An exam row and its units, back into the form (the plan's "Change"). */
export async function loadExamDraft(examId: string): Promise<ExamDraft | null> {
  if (examDevOverrides.load) return examDevOverrides.load(examId);
  const [exam, units] = await Promise.all([
    supabase.from('exams').select('subject_id, title, exam_on, exam_time, minutes_per_day, subjects(name)').eq('id', examId).maybeSingle(),
    supabase.from('exam_units').select('unit_id').eq('exam_id', examId),
  ]);
  if (exam.error || !exam.data) return null;
  const row = exam.data as any;
  return {
    subjectId: row.subject_id ?? null,
    subjectName: row.subjects?.name ?? row.title,
    examOn: row.exam_on,
    examTime: row.exam_time ? String(row.exam_time).slice(0, 5) : null,
    unitIds: (units.data ?? []).map((u: any) => u.unit_id as string),
    minutesPerDay: row.minutes_per_day ?? 30,
  };
}

/**
 * Saves the exam and its units, then the caller asks the agent for a plan.
 * With `examId` it updates that exam and replaces its units.
 */
export async function saveExam(draft: ExamDraft, examId: string | null): Promise<{ examId: string | null; error: string | null }> {
  if (examDevOverrides.save) return examDevOverrides.save(draft, examId);
  const row = {
    subject_id: draft.subjectId,
    title: `${draft.subjectName} exam`.slice(0, 120),
    kind: 'test',
    exam_on: draft.examOn,
    exam_time: draft.examTime ? `${draft.examTime}:00` : null,
    minutes_per_day: draft.minutesPerDay,
  };
  let id = examId;
  if (id) {
    const { error } = await supabase.from('exams').update(row).eq('id', id);
    if (error) return { examId: null, error: "Couldn't save the exam. Try again." };
    const { error: delError } = await supabase.from('exam_units').delete().eq('exam_id', id);
    if (delError) return { examId: null, error: "Couldn't save the exam. Try again." };
  } else {
    const { data, error } = await supabase.from('exams').insert(row).select('id').single();
    if (error || !data) return { examId: null, error: "Couldn't save the exam. Try again." };
    id = (data as { id: string }).id;
  }
  if (draft.unitIds.length) {
    const { error } = await supabase.from('exam_units').insert(draft.unitIds.map((unit_id) => ({ exam_id: id, unit_id })));
    if (error) return { examId: id, error: "Couldn't save the units. Try again." };
  }
  return { examId: id, error: null };
}

/** Deletes an exam; its units and sessions go with it. */
export async function deleteExam(examId: string): Promise<void> {
  if (examDevOverrides.remove) return examDevOverrides.remove(examId);
  await supabase.from('exams').delete().eq('id', examId);
}

/** The student's soonest exam from today on (Study's Exams tile), or null. */
export async function fetchNextExam(): Promise<{ id: string; title: string; examOn: string } | null> {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const { data, error } = await supabase
    .from('exams')
    .select('id, title, exam_on')
    .gte('exam_on', today)
    .order('exam_on')
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return { id: data.id, title: data.title, examOn: data.exam_on };
}

export async function fetchExamOverview(examId: string): Promise<ExamOverview | null> {
  if (examDevOverrides.overview) return examDevOverrides.overview(examId);
  const { data, error } = await supabase.rpc('exam_overview', { p_exam_id: examId });
  if (error) throw error;
  if (!data) return null;
  const o = data as ExamOverview;
  return { ...o, examTime: o.examTime ? String(o.examTime).slice(0, 5) : null };
}

/** The exam's next planned mock test session, if the plan has one. */
export async function fetchMockSession(examId: string): Promise<MockSession | null> {
  if (examDevOverrides.mock) return examDevOverrides.mock(examId);
  const { data } = await supabase
    .from('study_sessions')
    .select('id, planned_on, starts_at, minutes')
    .eq('exam_id', examId)
    .eq('kind', 'mock')
    .eq('status', 'planned')
    .order('planned_on')
    .limit(1);
  return ((data ?? [])[0] as MockSession | undefined) ?? null;
}

async function invokePack(body: Record<string, unknown>): Promise<{ quizId: string | null; error: AgentError | null }> {
  if (examDevOverrides.practice) return examDevOverrides.practice();
  try {
    const { data, error } = await supabase.functions.invoke<{ quiz?: { id: string }; error?: string; code?: string }>(
      'study-pack',
      { body }
    );
    if (error) {
      let message: string | undefined;
      let code = 'server';
      try {
        const res = await (error as { context?: Response }).context?.json();
        if (res && typeof res.error === 'string') message = res.error;
        if (res && typeof res.code === 'string') code = res.code;
      } catch {
        // not JSON
      }
      return { quizId: null, error: { message: message ?? NETWORK, code } };
    }
    if (!data || data.error || !data.quiz) {
      return { quizId: null, error: { message: data?.error ?? NETWORK, code: data?.code ?? 'server' } };
    }
    return { quizId: data.quiz.id, error: null };
  } catch {
    return { quizId: null, error: { message: NETWORK, code: 'server' } };
  }
}

/** A 20-question mock over the exam's units (saved as a quiz in Study). */
export function makeMockTest(examId: string) {
  return invokePack({ action: 'mcq', examId, questionCount: 20 });
}

/** 10 questions on one weak spot. */
export function practiseTopic(topic: { topicId: string; title: string }) {
  return invokePack({ action: 'mcq', topics: [{ title: topic.title, topicId: topic.topicId }], questionCount: 10 });
}

/** 10 questions on one unit's topics (the exam page's next session). */
export async function practiseUnit(unitId: string) {
  if (examDevOverrides.practice) return examDevOverrides.practice();
  const { data } = await supabase.from('syllabus_topics').select('id, title').eq('unit_id', unitId).order('position').limit(12);
  const topics = ((data ?? []) as { id: string; title: string }[]).map((t) => ({ title: t.title, topicId: t.id, unitId }));
  if (topics.length === 0) return { quizId: null, error: { message: 'No topics in this unit yet.', code: 'no_material' } };
  return invokePack({ action: 'mcq', topics, questionCount: 10 });
}
