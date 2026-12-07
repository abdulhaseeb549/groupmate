import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QuizResult } from '../components/study/QuizResult';
import { ReviewItem, TestReview } from '../components/books/TestReview';
import { ReaderView } from '../components/books/reader/ReaderView';
import { Book } from '../state/books';

/**
 * ?result=9/10 (or 6/10, 3/10, …) on web: a chapter test's result screen on
 * its own, with a made-up attempt, so the three moods can be checked without
 * playing a test. Close / Done plays it again. Open page opens the reader
 * over it, as BooksScreen does. &prev=4 is the last go on the chapter (the
 * "Up from 4" chip); Redo the N wrong ones plays a made-up fix round with every
 * one right. Preview only (PreviewGate).
 */

export type PoolItem = Omit<ReviewItem, 'picked' | 'source' | 'slips'> & { page: number; slip: string };

// `slip`: why the option after the right one (the preview's wrong pick) is tempting.
export const POOL: PoolItem[] = [
  { prompt: 'Which nerve pierces pectoralis minor?', choices: ['Lateral pectoral nerve', 'Medial pectoral nerve', 'Long thoracic nerve', 'Thoracodorsal nerve'], correctIndex: 1, explanation: 'The medial pectoral nerve passes through pectoralis minor to reach pectoralis major.', page: 52, slip: 'The long thoracic nerve also runs on the chest wall, so it feels close by.' },
  { prompt: 'Pectoralis major is inserted into the…', choices: ['Medial lip of the bicipital groove', 'Floor of the bicipital groove', 'Lateral lip of the bicipital groove', 'Lesser tubercle'], correctIndex: 2, explanation: 'Its tendon is inserted into the lateral lip of the intertubercular (bicipital) groove.', page: 51, slip: 'Subscapularis goes to the lesser tubercle, right beside the groove.' },
  { prompt: 'Pectoralis minor arises from which ribs?', choices: ['1st to 3rd', '3rd to 5th', '5th to 7th', '2nd to 6th'], correctIndex: 1, explanation: 'It arises from the 3rd, 4th and 5th ribs near their costal cartilages.', page: 52, slip: 'Serratus anterior starts lower down, so the rib numbers blur together.' },
  { prompt: 'Which nerve supplies serratus anterior?', choices: ['Thoracodorsal nerve', 'Long thoracic nerve', 'Dorsal scapular nerve', 'Suprascapular nerve'], correctIndex: 1, explanation: 'The long thoracic nerve (C5, C6, C7) supplies serratus anterior.', page: 54, slip: 'The dorsal scapular nerve supplies the rhomboids, right next to it on the scapula.' },
  { prompt: 'The nerve to subclavius comes from the…', choices: ['Upper trunk', 'Middle trunk', 'Lateral cord', 'Medial cord'], correctIndex: 0, explanation: 'The nerve to subclavius (C5, C6) is a branch of the upper trunk.', page: 53, slip: 'The middle trunk gives no named branches, which makes it sound safe.' },
  { prompt: 'The clavipectoral fascia is pierced by all EXCEPT the…', choices: ['Cephalic vein', 'Thoracoacromial artery', 'Lateral pectoral nerve', 'Medial pectoral nerve'], correctIndex: 3, explanation: 'The medial pectoral nerve pierces pectoralis minor, not the clavipectoral fascia.', page: 53, slip: 'The cephalic vein does pierce it, and an EXCEPT question flips that around.' },
  { prompt: 'Pectoralis major is supplied by the…', choices: ['Lateral pectoral nerve only', 'Medial pectoral nerve only', 'Medial and lateral pectoral nerves', 'Long thoracic nerve'], correctIndex: 2, explanation: 'Both pectoral nerves supply pectoralis major.', page: 51, slip: 'The long thoracic nerve runs close by, but it only supplies serratus anterior.' },
  { prompt: 'The breast lies mostly over which muscle?', choices: ['Pectoralis major', 'Pectoralis minor', 'Serratus anterior', 'External oblique'], correctIndex: 0, explanation: 'About two-thirds of the breast lies on the deep fascia over pectoralis major.', page: 47, slip: 'Pectoralis minor lies under the breast too, but deeper, behind pectoralis major.' },
  { prompt: 'Which artery comes from the second part of the axillary artery?', choices: ['Superior thoracic', 'Thoracoacromial', 'Subscapular', 'Anterior circumflex humeral'], correctIndex: 1, explanation: 'The second part gives the thoracoacromial and lateral thoracic arteries.', page: 57, slip: 'The subscapular is the biggest branch, but it comes from the third part.' },
  { prompt: 'Pectoralis minor divides the axillary artery into how many parts?', choices: ['Two', 'Three', 'Four', 'Five'], correctIndex: 1, explanation: 'Above, behind and below the muscle: three parts.', page: 56, slip: 'Counting the edges of the muscle gives four; the parts are above, behind and below.' },
];

/** BD Chaurasia as the preview's books list has it (dev/packFixtures). */
const BOOK: Book = {
  id: 'book-anat',
  subjectId: 'sub-anat',
  subjectName: 'Anatomy',
  title: 'BD Chaurasia Vol 1',
  kind: 'textbook',
  pageCount: 360,
  pagesRead: 360,
  status: 'ready',
  source: 'pdf',
  chapterCount: 11,
} as Book;

export function resultFromQuery(): { score: number; total: number; prev: number | null } | null {
  const search = (globalThis as { location?: { search?: string } }).location?.search;
  const params = search ? new URLSearchParams(search) : null;
  const v = params?.get('result');
  const m = v ? /^(\d+)\/(\d+)$/.exec(v) : null;
  if (!m) return null;
  const total = Math.min(POOL.length, Math.max(1, +m[2]));
  const p = params?.get('prev');
  const prev = p && /^\d+$/.test(p) ? Math.min(total, +p) : null;
  return { score: Math.min(total, +m[1]), total, prev };
}

export function ResultPreview({ score, total, prev }: { score: number; total: number; prev: number | null }) {
  const insets = useSafeAreaInsets();
  const [run, setRun] = useState(0);
  const [fixing, setFixing] = useState(false);
  const [glance, setGlance] = useState<number | null>(null);
  // The misses spread through the test, not all at the end.
  const wrong = new Set(Array.from({ length: total - score }, (_, i) => Math.floor(((i + 0.5) * total) / (total - score))));
  const all: ReviewItem[] = POOL.slice(0, total).map(({ slip, ...q }, i) => {
    const picked = wrong.has(i) ? (q.correctIndex + 1) % q.choices.length : q.correctIndex;
    return {
      ...q,
      picked,
      source: `BD Chaurasia Vol 1 · p. ${q.page}`,
      slips: q.choices.map((_, c) => (c === (q.correctIndex + 1) % q.choices.length ? slip : '')),
      bookId: BOOK.id,
    };
  });
  // The fix round: only the missed ones, each answered right this time.
  const items = fixing ? all.filter((_, i) => wrong.has(i)).map((r) => ({ ...r, picked: r.correctIndex })) : all;
  const shownScore = fixing ? items.length : score;
  const restart = () => {
    setFixing(false);
    setRun((r) => r + 1);
  };
  let best = 0;
  let now = 0;
  for (const r of items) {
    now = r.picked === r.correctIndex ? now + 1 : 0;
    best = Math.max(best, now);
  }
  return (
    <View style={{ flex: 1 }} key={`${run}-${fixing}`}>
      <QuizResult
        topInset={insets.top}
        bottomInset={insets.bottom}
        title={fixing ? 'Pectoral region · Missed ones' : 'Pectoral region · Medium'}
        total={items.length}
        score={shownScore}
        bestStreak={best}
        timedOut={false}
        durationMs={fixing ? 74000 : 312000}
        quizId={null}
        previous={!fixing && prev !== null ? { score: prev, total } : null}
        onAgain={restart}
        onDone={restart}
        onFix={fixing ? undefined : () => setFixing(true)}
      >
        <TestReview items={items} revision={null} revisedDay={null} onOpenPage={(_, page) => setGlance(page)} />
      </QuizResult>
      {glance !== null ? (
        <View style={StyleSheet.absoluteFill}>
          <ReaderView
            topInset={insets.top}
            bottomInset={insets.bottom}
            book={BOOK}
            startAt={glance}
            onBack={() => setGlance(null)}
            onMakeQuestions={() => setGlance(null)}
          />
        </View>
      ) : null}
    </View>
  );
}
