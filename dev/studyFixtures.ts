import AsyncStorage from '@react-native-async-storage/async-storage';
import { reviewDevOverrides } from '../state/dailyReview';
import { ExtractedQuestion, NotePage, QuizSummary, studyDevOverrides } from '../state/studyQuiz';
import type { WrittenSummary } from '../state/writtenQuiz';
import { studyFactsDevOverrides } from '../components/study/studyFacts';
import { PREVIEW_USER_ID } from './previewFixtures';

/**
 * Fake Study data for the preview (board TStudy2 and "Your chapters"):
 * a few first-year MBBS chapters with MCQs, points to remember and written
 * answers, two upcoming exams, and a review that is due. Installed from
 * PreviewGate; nothing here runs in a release build.
 *
 * `?study=chapters|mcq|notes|chapter` on web opens Your chapters (with that
 * chip) or the Brachial plexus chapter (StudyScreen reads it under __DEV__).
 * `?study=empty` shows a student with no chapters yet.
 */

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const QUIZZES: QuizSummary[] = [
  { id: 'sq-bp-easy', title: 'Brachial plexus', difficulty: 'easy', questionCount: 5, bestScore: 4, noteCount: 4, joined: false },
  { id: 'sq-bp-hard', title: 'Brachial plexus', difficulty: 'hard', questionCount: 5, bestScore: null, noteCount: 0, joined: false },
  { id: 'sq-cc', title: 'Cardiac cycle', difficulty: 'medium', questionCount: 10, bestScore: null, noteCount: 3, joined: false },
  { id: 'sq-enz', title: 'Enzymes', difficulty: 'medium', questionCount: 8, bestScore: 6, noteCount: 0, joined: false },
  { id: 'sq-scalp', title: 'Scalp and face', difficulty: 'medium', questionCount: 6, bestScore: 5, noteCount: 0, joined: true },
];

const WRITTEN: WrittenSummary[] = [
  { id: 'sw-bp', title: 'Brachial plexus', questionCount: 3, totalMarks: 10, bestMarks: 6 },
  { id: 'sw-bp-missed', title: 'Brachial plexus: missed', questionCount: 2, totalMarks: 4, bestMarks: null },
  { id: 'sw-gly', title: 'Glycolysis', questionCount: 4, totalMarks: 17, bestMarks: null },
];

const BP_QUESTIONS: ExtractedQuestion[] = [
  {
    prompt: 'The brachial plexus is formed by the ventral rami of which nerves?',
    choices: ['C5 to T1', 'C3 to C7', 'C6 to T2', 'C4 to C8'],
    correctIndex: 0,
    explanation: 'Roots C5, C6, C7, C8 and T1 form the plexus.',
  },
  {
    prompt: 'Erb’s point injury (upper trunk) causes which deformity?',
    choices: ['Claw hand', 'Waiter’s tip', 'Wrist drop', 'Ape thumb'],
    correctIndex: 1,
    explanation: 'C5–C6 damage: the arm hangs adducted and medially rotated, forearm pronated.',
  },
  {
    prompt: 'Which nerve arises from the posterior cord?',
    choices: ['Musculocutaneous', 'Ulnar', 'Radial', 'Median'],
    correctIndex: 2,
    explanation: 'The posterior cord gives the axillary and radial nerves.',
  },
  {
    prompt: 'Klumpke’s paralysis involves which roots?',
    choices: ['C5, C6', 'C7', 'C8, T1', 'C6, C7'],
    correctIndex: 2,
    explanation: 'Lower trunk (C8, T1) injury: claw hand, sometimes Horner’s syndrome.',
  },
  {
    prompt: 'The long thoracic nerve supplies which muscle?',
    choices: ['Serratus anterior', 'Latissimus dorsi', 'Rhomboid major', 'Pectoralis minor'],
    correctIndex: 0,
    explanation: 'Injury gives a winged scapula.',
  },
];

const CC_QUESTIONS: ExtractedQuestion[] = [
  {
    prompt: 'Which phase of the cardiac cycle has all four valves closed?',
    choices: ['Rapid filling', 'Isovolumetric contraction', 'Ejection', 'Atrial systole'],
    correctIndex: 1,
    explanation: 'Pressure rises with no change in volume.',
  },
  {
    prompt: 'The first heart sound is caused by the closure of the…',
    choices: ['Aortic and pulmonary valves', 'Mitral and tricuspid valves', 'Mitral valve only', 'Pulmonary valve only'],
    correctIndex: 1,
    explanation: 'S1: AV valves close at the start of ventricular systole.',
  },
];

const ENZ_QUESTIONS: ExtractedQuestion[] = [
  {
    prompt: 'A competitive inhibitor changes which kinetic value?',
    choices: ['Raises Km, Vmax same', 'Lowers Vmax, Km same', 'Lowers both', 'Raises both'],
    correctIndex: 0,
    explanation: 'More substrate can out-compete it, so Vmax is unchanged.',
  },
];

const NOTES: Record<string, NotePage[]> = {
  'sq-bp-easy': [
    { eyebrow: 'Brachial plexus', heading: 'Roots, trunks,\ndivisions, cords', points: ['C5 to T1 ventral rami.', 'Read That Damn Cadaver Book.'] },
    { eyebrow: 'Brachial plexus', heading: 'Erb’s palsy', points: ['Upper trunk, C5–C6.', 'Waiter’s tip position.'] },
    { eyebrow: 'Brachial plexus', heading: 'Klumpke’s palsy', points: ['Lower trunk, C8–T1.', 'Claw hand; may show Horner’s.'] },
    { eyebrow: 'Brachial plexus', heading: 'Posterior cord', points: ['Axillary and radial nerves.', 'Upper and lower subscapular, thoracodorsal.'] },
  ],
  'sq-cc': [
    { eyebrow: 'Cardiac cycle', heading: 'Isovolumetric\ncontraction', points: ['All valves closed.', 'Steepest rise in pressure.'] },
    { eyebrow: 'Cardiac cycle', heading: 'Heart sounds', points: ['S1: AV valves close.', 'S2: semilunar valves close.'] },
    { eyebrow: 'Cardiac cycle', heading: 'Duration', points: ['0.8 s at 75 beats a minute.', 'Systole 0.3 s, diastole 0.5 s.'] },
  ],
};

/** Today at 4:10 PM, or an hour ago when it is not 4:10 PM yet. */
function openedAt(): string {
  const now = new Date();
  const at = new Date(now);
  at.setHours(16, 10, 0, 0);
  return (at.getTime() <= now.getTime() ? at : new Date(now.getTime() - 3_600_000)).toISOString();
}

function previewParam(): string | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get('study') : null;
  } catch {
    return null;
  }
}

let installed = false;

export function installStudyFixtures() {
  if (installed) return;
  installed = true;
  const empty = previewParam() === 'empty';

  studyDevOverrides.quizzes = async () => {
    await wait(250);
    return empty ? [] : QUIZZES;
  };
  studyDevOverrides.written = async () => {
    await wait(250);
    return empty ? [] : WRITTEN;
  };
  studyDevOverrides.questions = async (quizId) => {
    await wait(200);
    if (quizId.startsWith('sq-bp')) return BP_QUESTIONS;
    if (quizId === 'sq-cc') return CC_QUESTIONS;
    return ENZ_QUESTIONS;
  };
  studyDevOverrides.notes = async (quizId) => {
    await wait(200);
    return NOTES[quizId] ?? [];
  };
  studyFactsDevOverrides.upcomingExams = async () => {
    await wait(200);
    // agentFixtures' exam, so the tile opens a page the preview can draw.
    return empty ? { count: 0, nextId: null } : { count: 2, nextId: 'preview-exam' };
  };
  reviewDevOverrides.dueCount = async () => (empty ? 0 : 6);
  reviewDevOverrides.dueQuestions = async () => BP_QUESTIONS.slice(0, 3);
  reviewDevOverrides.record = async () => {};

  // The Continue card's "Opened today, 4:10 PM": Brachial plexus, on each preview load.
  void AsyncStorage.setItem(
    `groupmate:studyLastOpened:${PREVIEW_USER_ID}`,
    JSON.stringify({ key: 'brachial plexus', at: openedAt() })
  );
}
