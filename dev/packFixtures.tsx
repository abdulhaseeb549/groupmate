import { useEffect, useRef } from 'react';
import { Book, BookChapter, booksApi } from '../state/books';
import { useNavigation } from '../state/NavigationProvider';
import type { PackRoute } from '../state/packRoutes';
import { localIso } from '../state/studyCall';
import { Pack, packApi, PackQuiz, PackWritten, thisWeek } from '../state/studyPack';
import { istIso, PathPackRow, streakApi } from '../state/studyStreak';
import { ExtractedQuestion } from '../state/studyQuiz';
import { Subject, SubjectProgress, syllabusApi, TodaysClass } from '../state/syllabus';
import { installReaderFixtures, PREVIEW_BIO_ID, PREVIEW_CHEM_ID } from './readerFixtures';

/**
 * Fake books, syllabus and today's pack for DEV_PREVIEW (boards FSyllabus,
 * BBooks, FBook, BLearned, BPack, FNotes, BQuestion, FWritten, FDone).
 * Installed by dev/PreviewGate; nothing here runs in a release build. Pick
 * a screen on web with `?pack=books|book|syllabus|addBook|learned|pack|notes|done|reader|readerPhoto|readerMissing`,
 * or set PREVIEW_PACK_SCREEN below on a phone.
 */
export const PREVIEW_PACK_SCREEN: string | null = null;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = <T,>(data: T) => ({ ok: true as const, data });

// First-year MBBS subjects (the Study tab's My subjects, board TStudy2), then the older engineering ones other fakes use.
const SUBJECTS: Subject[] = [
  { id: 'sub-anat', name: 'Anatomy', code: null, position: 0 },
  { id: 'sub-physio', name: 'Physiology', code: null, position: 0 },
  { id: 'sub-biochem', name: 'Biochemistry', code: null, position: 0 },
  { id: 'sub-maths', name: 'Maths', code: 'MA201', position: 1 },
  { id: 'sub-dbms', name: 'DBMS', code: 'CS302', position: 2 },
  { id: 'sub-phy', name: 'Physics', code: 'PH101', position: 3 },
  { id: 'sub-eng', name: 'English', code: 'EN101', position: 4 },
  { id: 'sub-chem', name: 'Chemistry', code: 'CH101', position: 5 },
  { id: 'sub-bio', name: 'Biology', code: 'BI101', position: 6 },
];

const BOOKS: Book[] = [
  { id: 'book-anat', subjectId: 'sub-anat', subjectName: 'Anatomy', title: 'BD Chaurasia Vol 1', kind: 'textbook', pageCount: 360, pagesRead: 360, status: 'ready', source: 'pdf', chapterCount: 8 },
  { id: 'book-physio', subjectId: 'sub-physio', subjectName: 'Physiology', title: 'Guyton and Hall', kind: 'textbook', pageCount: 1150, pagesRead: 1150, status: 'ready', source: 'pdf', chapterCount: 10 },
  { id: 'book-biochem', subjectId: 'sub-biochem', subjectName: 'Biochemistry', title: 'Lippincott', kind: 'textbook', pageCount: 560, pagesRead: 560, status: 'ready', source: 'pdf', chapterCount: 7 },
  // The reader boards (KBooks): a PDF read up to p. 184 and a photo book.
  { id: PREVIEW_CHEM_ID, subjectId: 'sub-chem', subjectName: 'Chemistry', title: 'Chemistry Class 11', kind: 'textbook', pageCount: 280, pagesRead: 280, status: 'ready', source: 'pdf', chapterCount: 14 },
  { id: PREVIEW_BIO_ID, subjectId: 'sub-bio', subjectName: 'Biology', title: 'Biology Class 11', kind: 'textbook', pageCount: 48, pagesRead: 48, status: 'ready', source: 'photos', chapterCount: 3 },
  { id: 'book-maths', subjectId: 'sub-maths', subjectName: 'Maths', title: 'Engineering Maths II', kind: 'textbook', pageCount: 412, pagesRead: 412, status: 'ready', source: 'pdf', chapterCount: 6 },
  { id: 'book-dbms', subjectId: 'sub-dbms', subjectName: 'DBMS', title: 'Database System Concepts', kind: 'textbook', pageCount: 280, pagesRead: 184, status: 'reading', source: 'pdf', chapterCount: 0 },
  { id: 'book-phy', subjectId: 'sub-phy', subjectName: 'Physics', title: 'Physics notes', kind: 'notes', pageCount: 36, pagesRead: 36, status: 'ready', source: 'photos', chapterCount: 4 },
];

const PROGRESS: SubjectProgress[] = [
  { subjectId: 'sub-anat', name: 'Anatomy', code: null, units: 8, unitsDone: 3, topics: 40, topicsLearned: 17, bookStatus: 'book' },
  { subjectId: 'sub-physio', name: 'Physiology', code: null, units: 10, unitsDone: 2, topics: 48, topicsLearned: 14, bookStatus: 'book' },
  { subjectId: 'sub-biochem', name: 'Biochemistry', code: null, units: 7, unitsDone: 3, topics: 30, topicsLearned: 16, bookStatus: 'book' },
];

const MATHS_CHAPTERS = ['Limits and continuity', 'Derivatives', 'Integration by parts', 'Definite integrals', 'Series', 'Vectors'];

const MBBS_CHAPTERS: Record<string, string[]> = {
  'book-anat': ['Bones of the upper limb', 'Pectoral region', 'Axilla', 'Brachial plexus', 'Back of the arm', 'Front of the forearm', 'Hand', 'Joints of the upper limb'],
  'book-physio': ['Cell physiology', 'Blood', 'Nerve and muscle', 'Cardiac muscle', 'Cardiac cycle', 'ECG', 'Circulation', 'Respiration', 'Kidney', 'Digestion'],
  'book-biochem': ['Proteins', 'Enzymes', 'Bioenergetics', 'Glycolysis', 'TCA cycle', 'Lipids', 'Nucleotides'],
};

function chaptersFor(bookId: string): BookChapter[] {
  const titles = MBBS_CHAPTERS[bookId] ?? (bookId === 'book-maths' ? MATHS_CHAPTERS : ['Motion', 'Forces', 'Work and energy', 'Waves']);
  return titles.map((title, i) => ({
    id: `${bookId}-c${i + 1}`,
    position: i + 1,
    title,
    pageFrom: 1 + i * 60,
    pageTo: 60 + i * 60,
    unitId: i < 5 ? `${bookId}-u${i + 1}` : null,
    unitNo: i < 5 ? i + 1 : null,
    doneOn: i < 2 ? localIso(new Date(Date.now() - (6 - i * 3) * 86_400_000)) : null,
  }));
}

const CLASSES: TodaysClass[] = [
  {
    slotId: 'slot-1',
    subjectId: 'sub-maths',
    subjectName: 'Maths',
    subjectCode: 'MA201',
    startsAt: '09:30:00',
    topics: [
      { topicId: 't-ibp', unitId: 'u3', title: 'Integration by parts' },
      { topicId: 't-sub', unitId: 'u3', title: 'Substitution' },
    ],
  },
  {
    slotId: 'slot-2',
    subjectId: 'sub-dbms',
    subjectName: 'DBMS',
    subjectCode: 'CS302',
    startsAt: '11:15:00',
    topics: [{ topicId: 't-norm', unitId: 'd2', title: 'Normal forms' }],
  },
];

const PACK: Pack = {
  id: 'preview-pack',
  packOn: localIso(),
  title: "Today's pack",
  minutes: 25,
  topics: [
    { title: 'Integration by parts', subjectId: 'sub-maths', unitId: 'u3', topicId: 't-ibp' },
    { title: 'Normal forms', subjectId: 'sub-dbms', unitId: 'd2', topicId: 't-norm' },
  ],
  notes: [
    {
      eyebrow: 'Maths',
      heading: 'Integration\nby parts',
      formula: '∫ u dv = u·v − ∫ v du',
      points: ['Pick u as the part that gets simpler when you differentiate.', 'The second part is always minus.'],
      source: { kind: 'book', bookId: 'book-maths', bookTitle: 'Maths', page: 212, label: 'Maths · p. 212' },
    },
    {
      eyebrow: 'Maths',
      heading: 'LIATE',
      formula: null,
      points: ['Logs, inverse trig, algebra, trig, exponentials.', 'The earlier one in the list is u.'],
      source: { kind: 'notebook', page: 2, label: 'From your notebook, page 2' },
    },
    {
      eyebrow: 'DBMS',
      heading: 'Second normal form',
      formula: null,
      points: ['First normal form, and', 'no column depends on only part of the key.'],
      source: { kind: 'book', bookId: 'book-dbms', bookTitle: 'DBMS', page: 318, label: 'DBMS · p. 318' },
    },
  ],
  sources: [
    { kind: 'notebook', pages: 2 },
    { kind: 'book', bookId: 'book-maths', title: 'Engineering Maths II', subject: 'Maths', chapter: 'Ch. 3', pages: [212] },
    { kind: 'book', bookId: 'book-dbms', title: 'Database System Concepts', subject: 'DBMS', chapter: null, pages: [318] },
  ],
  mcqCount: 4,
  writtenCount: 1,
  quizId: 'preview-quiz',
  writtenQuizId: 'preview-written',
  notesDoneAt: null,
  mcqScore: null,
  mcqTotal: null,
  writtenMarks: null,
  writtenTotal: null,
  minutesSpent: null,
  doneAt: null,
};

const QUESTIONS: ExtractedQuestion[] = [
  {
    id: 'q1',
    prompt: 'In ∫ x·eˣ dx, which part should be u?',
    choices: ['x', 'eˣ', 'x·eˣ', 'dx'],
    correctIndex: 0,
    explanation: 'x gets simpler when differentiated; eˣ does not.',
    kind: 'single',
    level: 'apply',
    detail: { slips: ['', 'eˣ stays eˣ, so nothing gets simpler.', 'u is one part, not the whole.', 'dx goes with dv.'], sourceLabel: 'Maths · p. 212' },
    sourceLabel: 'Maths · p. 212',
    subjectId: 'sub-maths',
    unitId: 'u3',
    topicId: 't-ibp',
  },
  {
    id: 'q2',
    prompt:
      'Assertion (A): ∫ ln x dx can be done by parts.\nReason (R): ln x can be written as ln x · 1.\n\nChoose the right option.',
    choices: ['Both true, R explains A', 'Both true, R does not explain A', 'A true, R false', 'A false, R true'],
    correctIndex: 0,
    explanation: 'Take u = ln x and dv = 1·dx.',
    kind: 'assertion_reason',
    level: 'understand',
    detail: {
      statements: ['∫ ln x dx can be done by parts.', 'ln x can be written as ln x · 1.'],
      slips: ['', 'R is exactly why it works.', 'R is true.', 'A is true.'],
      sourceLabel: 'Your notebook, page 2',
    },
    sourceLabel: 'Your notebook, page 2',
    subjectId: 'sub-maths',
    unitId: 'u3',
    topicId: 't-ibp',
  },
  {
    id: 'q3',
    prompt: 'Match List I with List II.\n\nPick the right match.',
    choices: ['a-ii, b-i, c-iv, d-iii', 'a-i, b-ii, c-iii, d-iv', 'a-iii, b-iv, c-i, d-ii', 'a-ii, b-iii, c-iv, d-i'],
    correctIndex: 0,
    explanation: '1NF: atomic values; 2NF: no partial dependency; 3NF: no transitive; BCNF: every determinant a key.',
    kind: 'match',
    level: 'remember',
    detail: {
      columns: { left: ['1NF', '2NF', '3NF', 'BCNF'], right: ['No partial dependency', 'Atomic values', 'Every determinant is a key', 'No transitive dependency'] },
      slips: ['', 'That swaps 1NF and 2NF.', 'That mixes 3NF and BCNF.', 'Close, but BCNF is about determinants.'],
      sourceLabel: 'DBMS · p. 318',
    },
    sourceLabel: 'DBMS · p. 318',
    subjectId: 'sub-dbms',
    unitId: 'd2',
    topicId: 't-norm',
  },
  {
    id: 'q4',
    prompt: '∫₀¹ x·eˣ dx = ?',
    choices: ['1', 'e', 'e − 1', '0'],
    correctIndex: 0,
    explanation: '[x·eˣ − eˣ] from 0 to 1 = (e − e) − (0 − 1) = 1.',
    kind: 'numerical',
    level: 'apply',
    detail: { numericAnswer: 1, slips: ['', 'Forgot the minus part.', 'Forgot the lower limit.', 'Sign slip at 0.'], sourceLabel: 'Maths · p. 214' },
    sourceLabel: 'Maths · p. 214',
    subjectId: 'sub-maths',
    unitId: 'u3',
    topicId: 't-ibp',
  },
];

const QUIZ: PackQuiz = { id: 'preview-quiz', title: "Today's MCQs", questions: QUESTIONS };

const WRITTEN: PackWritten = {
  id: 'preview-written',
  title: 'Written',
  totalMarks: 5,
  quiz: {
    title: 'Written',
    questions: [
      {
        kind: 'medium',
        marks: 5,
        prompt: 'Explain second normal form with an example table.',
        scheme: [
          { point: 'States 2NF needs 1NF', marks: 1 },
          { point: 'No partial dependency on a composite key', marks: 2 },
          { point: 'A correct example table split into two', marks: 2 },
        ],
        modelAnswer: 'A table is in 2NF when it is in 1NF and no non-key column depends on only part of a composite key…',
        source: { bookId: 'book-dbms', page: 318, label: 'DBMS · p. 318' },
      },
    ],
  },
};

let installed = false;

export function installPackFixtures() {
  if (installed) return;
  installed = true;
  installReaderFixtures();
  let books = [...BOOKS];

  booksApi.list = async () => {
    await wait(300);
    return ok(books);
  };
  booksApi.get = async (id) => {
    await wait(200);
    const b = books.find((x) => x.id === id);
    return b ? ok(b) : { ok: false, error: 'Not in the preview.', code: 'input' };
  };
  booksApi.chapters = async (book) => {
    await wait(300);
    return ok(book.id === 'book-dbms' ? [] : chaptersFor(book.id));
  };
  booksApi.findChapters = async () => {
    await wait(1500);
    return ok({ chapters: [], unplaced: [], note: null });
  };
  booksApi.create = async (input) => {
    await wait(400);
    const b: Book = {
      id: `book-${Date.now()}`,
      subjectId: input.subjectId ?? null,
      subjectName: SUBJECTS.find((x) => x.id === input.subjectId)?.name ?? null,
      title: input.title,
      kind: input.kind,
      pageCount: input.pageCount,
      pagesRead: 0,
      status: 'reading',
      source: input.source,
      chapterCount: 0,
    };
    books = [...books, b];
    return ok(b);
  };
  booksApi.savePageTexts = async (_id, pages) => {
    await wait(300);
    return ok(pages.length);
  };
  booksApi.readPhotos = async (_id, pages) => {
    await wait(900);
    return ok({ saved: pages.map((p) => p.page), missed: [], pagesRead: pages.length, status: 'ready' as const });
  };
  booksApi.remove = async (id) => {
    await wait(300);
    books = books.filter((b) => b.id !== id);
    return ok(null);
  };

  syllabusApi.subjects = async () => {
    await wait(150);
    return ok(SUBJECTS);
  };
  syllabusApi.progress = async () => {
    await wait(250);
    return ok(PROGRESS);
  };
  syllabusApi.todaysClasses = async () => {
    await wait(300);
    return ok(CLASSES);
  };
  syllabusApi.read = async () => {
    await wait(1800);
    return ok({
      subjects: [
        { name: 'Maths', code: 'MA201', existingSubjectId: 'sub-maths', units: MATHS_CHAPTERS.slice(0, 5).map((t) => ({ title: t, topics: [t] })) },
        { name: 'DBMS', code: 'CS302', existingSubjectId: 'sub-dbms', units: [1, 2, 3, 4, 5].map((n) => ({ title: `Unit ${n}`, topics: [] })) },
        { name: 'Chemistry', code: 'CH101', existingSubjectId: null, units: [1, 2, 3, 4].map((n) => ({ title: `Unit ${n}`, topics: [] })) },
      ],
      summary: { subjects: 3, units: 14, topics: 5 },
    });
  };
  syllabusApi.save = async () => {
    await wait(600);
    return ok({ subjects: 3, units: 14, topics: 5 });
  };

  let pack: Pack | null = null;
  packApi.today = async () => {
    await wait(200);
    return ok(pack);
  };
  packApi.get = async () => {
    await wait(200);
    return ok(pack ?? PACK);
  };
  packApi.readNotebook = async () => {
    await wait(1200);
    return ok({ notebookText: 'Integration by parts…', topics: [{ title: 'LIATE rule', subjectId: 'sub-maths' }], readable: true });
  };
  packApi.saveLearned = async () => {
    await wait(300);
    return ok('preview-learned');
  };
  packApi.start = async (input) => {
    await wait(1600);
    pack = { ...PACK, topics: input.topics?.length ? input.topics : PACK.topics };
    return ok(pack);
  };
  packApi.mcq = async () => {
    await wait(2500);
    return ok(QUIZ);
  };
  packApi.practice = async (topics) => {
    await wait(1200);
    return ok({ ...QUIZ, id: 'preview-practice', title: topics[0]?.title ?? 'Practice', questions: QUESTIONS.slice(0, 2) });
  };
  packApi.written = async () => {
    await wait(3500);
    return ok(WRITTEN);
  };
  packApi.recordAnswer = async (id, chosen) => {
    await wait(400);
    const q = QUESTIONS.find((x) => x.id === id);
    const correct = !!q && q.correctIndex === chosen;
    return ok({ correct, correctIndex: q?.correctIndex ?? -1, slip: correct ? null : q?.detail?.slips?.[chosen] ?? null });
  };
  packApi.saveResults = async (_id, patch) => {
    if (pack) {
      pack = {
        ...pack,
        notesDoneAt: patch.notes_done_at ?? pack.notesDoneAt,
        mcqScore: patch.mcq_score ?? pack.mcqScore,
        mcqTotal: patch.mcq_total ?? pack.mcqTotal,
        writtenMarks: patch.written_marks ?? pack.writtenMarks,
        writtenTotal: patch.written_total ?? pack.writtenTotal,
        minutesSpent: patch.minutes_spent ?? pack.minutesSpent,
        doneAt: patch.done_at ?? pack.doneAt,
      };
    }
    return ok(null);
  };
  packApi.weekDone = async () => {
    await wait(200);
    return ok(thisWeek().slice(0, 3));
  };
  // Study path on Home: packs finished on the last three days (a 3-day
  // streak), one a week ago, and today's once the preview makes one.
  // `?path=none` shows a student with no packs yet; `?path=broken` one who
  // missed yesterday.
  streakApi.recent = async () => {
    await wait(200);
    const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
    const mode = new URLSearchParams(search).get('path');
    if (mode === 'none') return ok([]);
    const daysAgo = (n: number) => istIso(Date.now() - n * 86_400_000);
    const at = (n: number) => `${daysAgo(n)}T12:30:00.000Z`;
    const rows: PathPackRow[] = (mode === 'broken' ? [2, 3, 4] : [1, 2, 3, 7]).map((n) => ({ id: `pack-${n}`, pack_on: daysAgo(n), done_at: at(n) }));
    if (mode === 'broken') return ok(rows);
    if (pack) rows.unshift({ id: pack.id, pack_on: localIso(), done_at: pack.doneAt });
    return ok(rows);
  };
  // No focus sessions in the preview (TimerDone ticks today itself after a 25+ min one).
  streakApi.focusDays = async () => ok([]);
}

function startRoute(): PackRoute | null {
  let name: string | null = PREVIEW_PACK_SCREEN;
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    if (search) name = new URLSearchParams(search).get('pack') ?? name;
  } catch {
    // not on web
  }
  switch (name) {
    case 'books':
    case 'syllabus':
    case 'addBook':
    case 'learned':
      return { name };
    case 'book':
      return { name: 'book', bookId: 'book-maths' };
    case 'reader':
      return { name: 'reader', bookId: PREVIEW_CHEM_ID };
    case 'readerPhoto':
      return { name: 'reader', bookId: PREVIEW_BIO_ID };
    case 'readerMissing':
      // A book added before files were kept on the phone: "Pick the PDF again".
      return { name: 'reader', bookId: 'book-maths' };
    case 'pack':
      return { name: 'pack', packId: PACK.id };
    case 'notes':
    case 'done':
      return { name: 'pack', packId: PACK.id, step: name };
    default:
      return null;
  }
}

/** Opens the picked pack screen once, inside the preview's NavigationProvider. */
export function PackPreviewStart() {
  const { openPack } = useNavigation();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const route = startRoute();
    if (route) openPack(route);
  }, [openPack]);
  return null;
}
