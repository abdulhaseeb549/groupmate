import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QuizResult } from '../components/study/QuizResult';
import { VivaCallView } from '../components/viva/VivaCall';
import { VivaMarkingView } from '../components/viva/VivaFlow';
import { VivaAnswer, VivaReview } from '../components/viva/VivaReview';
import { isGood, VivaQuestion, VivaSet, VivaTurn } from '../state/viva';
import { MarkedAnswer } from '../state/writtenQuiz';

/**
 * ?viva=call|you|follow|paused|mic|marking|result|answer on web: one moment
 * of the viva call drawn with the boards' words (VivaCall …, VivaReview), so
 * each can be checked against the approved boards without a microphone.
 * Nothing listens or speaks here. Preview only (PreviewGate).
 */

export type VivaPreviewScreen = 'call' | 'you' | 'follow' | 'paused' | 'mic' | 'marking' | 'result' | 'answer';
const SCREENS: VivaPreviewScreen[] = ['call', 'you', 'follow', 'paused', 'mic', 'marking', 'result', 'answer'];

export function vivaFromQuery(): VivaPreviewScreen | null {
  const search = (globalThis as { location?: { search?: string } }).location?.search;
  const v = search ? new URLSearchParams(search).get('viva') : null;
  return SCREENS.includes(v as VivaPreviewScreen) ? (v as VivaPreviewScreen) : null;
}

const scheme = (points: string[]) => points.map((point) => ({ point, marks: 1 }));

export const PREVIEW_VIVA: VivaSet = {
  id: 'preview-viva',
  title: 'Brachial plexus · Axilla · viva',
  totalMarks: 12,
  questions: [
    {
      kind: 'viva',
      marks: 4,
      prompt: 'Describe the brachial plexus: its roots, trunks and cords.',
      scheme: scheme(['Ventral rami of C5 to T1', 'Three trunks: upper, middle, lower', 'Divisions, then three cords', 'Upper trunk is C5 and C6']),
      modelAnswer:
        'The brachial plexus is formed by the ventral rami of C5 to T1. C5 and C6 join to form the upper trunk, C7 continues as the middle trunk, and C8 and T1 form the lower trunk. Each trunk splits into an anterior and a posterior division, and these join to make the lateral, medial and posterior cords around the axillary artery.',
      keyTerms: ['C5', 'T1', 'ventral rami', 'upper trunk', 'posterior cord'],
      source: { bookId: 'book-anat', page: 55, label: 'BD Chaurasia Vol 1 · p. 55' },
    },
    {
      kind: 'viva',
      marks: 4,
      prompt: 'Name the walls of the axilla.',
      scheme: scheme(['Anterior wall: pectoral muscles', 'Posterior wall: subscapularis, teres major, latissimus', 'Medial wall: serratus anterior', 'Lateral wall: bicipital groove']),
      modelAnswer: 'The axilla has an anterior wall of pectoralis major and minor, a posterior wall of subscapularis, teres major and latissimus dorsi, a medial wall of serratus anterior over the ribs, and a narrow lateral wall at the bicipital groove.',
      keyTerms: ['pectoralis minor', 'subscapularis', 'serratus anterior'],
      source: { bookId: 'book-anat', page: 56, label: 'BD Chaurasia Vol 1 · p. 56' },
    },
    {
      kind: 'viva',
      marks: 4,
      prompt: 'What does the radial nerve supply in the arm?',
      scheme: scheme(['Triceps', 'Anconeus', 'Brachioradialis', 'Lateral part of brachialis']),
      modelAnswer: 'In the arm the radial nerve supplies the triceps and anconeus, then brachioradialis, extensor carpi radialis longus and the lateral part of brachialis.',
      keyTerms: ['triceps', 'anconeus', 'brachioradialis'],
      source: { bookId: 'book-anat', page: 92, label: 'BD Chaurasia Vol 1 · p. 92' },
    },
  ] as VivaQuestion[],
};

export const PREVIEW_MARKS: MarkedAnswer[] = [
  {
    total: 2.5,
    outOf: 4,
    points: [
      { point: 'Ventral rami of C5 to T1', marks: 1, got: 1, note: '' },
      { point: 'Three trunks: upper, middle, lower', marks: 1, got: 1, note: '' },
      { point: 'Divisions, then three cords', marks: 1, got: 0.5, note: 'You named the cords, not the divisions' },
      { point: 'Upper trunk is C5 and C6', marks: 1, got: 0, note: 'You said C5 only' },
    ],
    feedback: 'Good start: say the divisions before the cords, and which roots make each trunk.',
  },
  {
    total: 4,
    outOf: 4,
    points: [
      { point: 'Anterior wall: pectoral muscles', marks: 1, got: 1, note: '' },
      { point: 'Posterior wall: subscapularis, teres major, latissimus', marks: 1, got: 1, note: '' },
      { point: 'Medial wall: serratus anterior', marks: 1, got: 1, note: '' },
      { point: 'Lateral wall: bicipital groove', marks: 1, got: 1, note: '' },
    ],
    feedback: '',
  },
  {
    total: 3.5,
    outOf: 4,
    points: [
      { point: 'Triceps', marks: 1, got: 1, note: '' },
      { point: 'Anconeus', marks: 1, got: 1, note: '' },
      { point: 'Brachioradialis', marks: 1, got: 1, note: '' },
      { point: 'Lateral part of brachialis', marks: 1, got: 0.5, note: 'You said brachialis, not which part' },
    ],
    feedback: '',
  },
];

export const PREVIEW_TURNS: VivaTurn[] = [
  {
    said: 'It is formed by the ventral rami of C5 to T1. The roots join into three trunks, upper, middle and lower. Then it forms the lateral, medial and posterior cords.',
    followUp: 'You said the roots join into three trunks. Which roots make the upper trunk?',
    saidFollow: 'C5.',
  },
  { said: 'Pectoralis major and minor in front, subscapularis teres major and latissimus behind, serratus anterior medially and the bicipital groove laterally.', followUp: '', saidFollow: '' },
  { said: 'Triceps, anconeus, brachioradialis and brachialis.', followUp: 'You said brachialis. Which part of it?', saidFollow: 'The lateral part I think.' },
];

/** A still voice level: older sound on the left, the newest on the right. */
const LEVELS = [5, 8, 14, 20, 12, 7, 10, 18, 24, 16, 9, 6, 9, 15, 22, 17, 11, 13, 19, 25, 21, 13, 8, 6, 11, 17, 23, 18, 12, 9, 15, 20, 14, 8].map((h) => (h - 4) / 22);

const noop = () => {};

export function VivaPreview({ screen }: { screen: VivaPreviewScreen }) {
  const insets = useSafeAreaInsets();
  const [answer, setAnswer] = useState<number | null>(screen === 'answer' ? 0 : null);
  const title = 'Brachial plexus';
  const base = {
    topInset: insets.top,
    bottomInset: insets.bottom,
    title: `${title} · Viva`,
    levels: LEVELS,
    problem: null,
    paused: false,
    onPause: noop,
    onEnd: noop,
  };

  if (screen === 'call')
    return (
      <VivaCallView
        {...base}
        clock="0:09"
        face="talk"
        talking
        small={false}
        chip="Question 1 of 3"
        chipIcon="speaker"
        caption={{ said: 'Describe the brachial plexus: its roots, trunks', next: ' and cords.' }}
        heard={null}
        onDone={null}
        onRepeat={noop}
      />
    );
  if (screen === 'you')
    return (
      <VivaCallView
        {...base}
        clock="0:41"
        face="listen"
        talking={false}
        small
        chip="Your turn"
        chipIcon="live"
        caption={null}
        heard={{
          text: 'It is formed by the ventral rami of C5 to T1. The roots join into three trunks, upper, middle and lower. Then it forms the lateral, medial and',
          pending: 'posterior cords',
        }}
        onDone={noop}
        onRepeat={noop}
      />
    );
  if (screen === 'follow')
    return (
      <VivaCallView
        {...base}
        clock="1:28"
        face="follow"
        talking
        small={false}
        chip="Follow-up"
        chipIcon="follow"
        caption={{ said: 'You said the roots join into three trunks. Which roots make', next: ' the upper trunk?' }}
        heard={null}
        onDone={null}
        onRepeat={noop}
      />
    );
  if (screen === 'paused')
    return (
      <VivaCallView
        {...base}
        clock="2:03"
        face="listen"
        talking={false}
        small={false}
        chip="Paused"
        chipIcon="pause"
        caption={null}
        heard={null}
        paused
        onDone={null}
        onRepeat={null}
      />
    );
  if (screen === 'mic')
    return (
      <VivaCallView
        {...base}
        clock="0:00"
        face="listen"
        talking={false}
        small={false}
        chip="Microphone"
        chipIcon="mic"
        caption={null}
        heard={null}
        problem={{ text: 'Turn on the microphone for GroupMate in Settings.', action: { label: 'Open settings', onPress: noop } }}
        onDone={null}
        onRepeat={null}
      />
    );
  if (screen === 'marking')
    return <VivaMarkingView topInset={insets.top} bottomInset={insets.bottom} title={title} error={null} onLeave={noop} onRetry={noop} />;

  const qs = PREVIEW_VIVA.questions;
  if (answer !== null)
    return (
      <VivaAnswer
        topInset={insets.top}
        bottomInset={insets.bottom}
        n={answer + 1}
        q={qs[answer]}
        m={PREVIEW_MARKS[answer]}
        turn={PREVIEW_TURNS[answer]}
        recording={null}
        onBack={() => setAnswer(null)}
      />
    );
  const good = PREVIEW_MARKS.filter(isGood).length;
  return (
    <QuizResult
      topInset={insets.top}
      bottomInset={insets.bottom}
      title={`${title} · Viva`}
      total={qs.length}
      score={good}
      bestStreak={2}
      timedOut={false}
      durationMs={6 * 60_000}
      quizId={null}
      onDone={noop}
      onFix={noop}
    >
      <VivaReview questions={qs} marks={PREVIEW_MARKS} recordings={[{ uri: 'preview', ms: 72_000 }, null, null]} onOpenAnswer={setAnswer} />
    </QuizResult>
  );
}
