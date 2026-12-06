import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QuizResult } from '../components/study/QuizResult';
import { ReviewItem, TestReview } from '../components/books/TestReview';

/**
 * ?result=9/10 (or 6/10, 3/10, …) on web: a chapter test's result screen on
 * its own, with a made-up attempt, so the three moods can be checked without
 * playing a test. Close / Done plays it again. Preview only (PreviewGate).
 */

const POOL: Omit<ReviewItem, 'picked' | 'source'>[] = [
  { prompt: 'Which nerve pierces pectoralis minor?', choices: ['Lateral pectoral nerve', 'Medial pectoral nerve', 'Long thoracic nerve', 'Thoracodorsal nerve'], correctIndex: 1, explanation: 'The medial pectoral nerve passes through pectoralis minor to reach pectoralis major.' },
  { prompt: 'Pectoralis major is inserted into the…', choices: ['Medial lip of the bicipital groove', 'Floor of the bicipital groove', 'Lateral lip of the bicipital groove', 'Lesser tubercle'], correctIndex: 2, explanation: 'Its tendon is inserted into the lateral lip of the intertubercular (bicipital) groove.' },
  { prompt: 'Pectoralis minor arises from which ribs?', choices: ['1st to 3rd', '3rd to 5th', '5th to 7th', '2nd to 6th'], correctIndex: 1, explanation: 'It arises from the 3rd, 4th and 5th ribs near their costal cartilages.' },
  { prompt: 'Which nerve supplies serratus anterior?', choices: ['Thoracodorsal nerve', 'Long thoracic nerve', 'Dorsal scapular nerve', 'Suprascapular nerve'], correctIndex: 1, explanation: 'The long thoracic nerve (C5, C6, C7) supplies serratus anterior.' },
  { prompt: 'The nerve to subclavius comes from the…', choices: ['Upper trunk', 'Middle trunk', 'Lateral cord', 'Medial cord'], correctIndex: 0, explanation: 'The nerve to subclavius (C5, C6) is a branch of the upper trunk.' },
  { prompt: 'The clavipectoral fascia is pierced by all EXCEPT the…', choices: ['Cephalic vein', 'Thoracoacromial artery', 'Lateral pectoral nerve', 'Medial pectoral nerve'], correctIndex: 3, explanation: 'The medial pectoral nerve pierces pectoralis minor, not the clavipectoral fascia.' },
  { prompt: 'Pectoralis major is supplied by the…', choices: ['Lateral pectoral nerve only', 'Medial pectoral nerve only', 'Medial and lateral pectoral nerves', 'Long thoracic nerve'], correctIndex: 2, explanation: 'Both pectoral nerves supply pectoralis major.' },
  { prompt: 'The breast lies mostly over which muscle?', choices: ['Pectoralis major', 'Pectoralis minor', 'Serratus anterior', 'External oblique'], correctIndex: 0, explanation: 'About two-thirds of the breast lies on the deep fascia over pectoralis major.' },
  { prompt: 'Which artery comes from the second part of the axillary artery?', choices: ['Superior thoracic', 'Thoracoacromial', 'Subscapular', 'Anterior circumflex humeral'], correctIndex: 1, explanation: 'The second part gives the thoracoacromial and lateral thoracic arteries.' },
  { prompt: 'Pectoralis minor divides the axillary artery into how many parts?', choices: ['Two', 'Three', 'Four', 'Five'], correctIndex: 1, explanation: 'Above, behind and below the muscle: three parts.' },
];

export function resultFromQuery(): { score: number; total: number } | null {
  const search = (globalThis as { location?: { search?: string } }).location?.search;
  const v = search ? new URLSearchParams(search).get('result') : null;
  const m = v ? /^(\d+)\/(\d+)$/.exec(v) : null;
  if (!m) return null;
  const total = Math.min(POOL.length, Math.max(1, +m[2]));
  return { score: Math.min(total, +m[1]), total };
}

export function ResultPreview({ score, total }: { score: number; total: number }) {
  const insets = useSafeAreaInsets();
  const [run, setRun] = useState(0);
  // The misses spread through the test, not all at the end.
  const wrong = new Set(Array.from({ length: total - score }, (_, i) => Math.floor(((i + 0.5) * total) / (total - score))));
  const items: ReviewItem[] = POOL.slice(0, total).map((q, i) => ({
    ...q,
    picked: wrong.has(i) ? (q.correctIndex + 1) % q.choices.length : q.correctIndex,
    source: 'BD Chaurasia Vol 1 · Pectoral region',
  }));
  let best = 0;
  let now = 0;
  for (const r of items) {
    now = r.picked === r.correctIndex ? now + 1 : 0;
    best = Math.max(best, now);
  }
  return (
    <View style={{ flex: 1 }} key={run}>
      <QuizResult
        topInset={insets.top}
        bottomInset={insets.bottom}
        title="Pectoral region · Medium"
        total={total}
        score={score}
        bestStreak={best}
        timedOut={false}
        durationMs={312000}
        quizId={null}
        onAgain={() => setRun((r) => r + 1)}
        onDone={() => setRun((r) => r + 1)}
      >
        <TestReview items={items} revision={null} revisedDay={null} />
      </QuizResult>
    </View>
  );
}
