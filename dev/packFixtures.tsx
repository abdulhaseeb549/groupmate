import { useEffect, useRef } from 'react';
import { Book, BookChapter, booksApi } from '../state/books';
import { ChapterNext } from '../state/chapterPath';
import { useNavigation } from '../state/NavigationProvider';
import type { PackRoute } from '../state/packRoutes';
import { localIso } from '../state/studyCall';
import { Pack, packApi, PackQuiz, PackWritten, thisWeek } from '../state/studyPack';
import { istIso, PathPackRow, streakApi } from '../state/studyStreak';
import { ExtractedQuestion } from '../state/studyQuiz';
import { OutlineSubject, Subject, SubjectProgress, syllabusApi, TodaysClass } from '../state/syllabus';
import { nmcSubject } from '../state/mbbs';
import { saveRevisionRecord } from '../state/revision';
import { PREVIEW_USER_ID } from './previewFixtures';
import { installReaderFixtures, PREVIEW_BIO_ID, PREVIEW_CHEM_ID } from './readerFixtures';
import { installLearnedFixtures } from './learnedFixtures';
import { vivaApi } from '../state/viva';
import { PREVIEW_MARKS, PREVIEW_TURNS, PREVIEW_VIVA } from './vivaPreview';

/**
 * Fake books, syllabus and today's pack for DEV_PREVIEW (boards FSyllabus,
 * BBooks, FBook, BLearned, BPack, FNotes, BQuestion, FWritten, FDone).
 * Installed by dev/PreviewGate; nothing here runs in a release build. Pick
 * a screen on web with `?pack=books|book|chapter|syllabus|addBook|learned|pack|notes|done|reader|readerPhoto|readerMissing`,
 * or set PREVIEW_PACK_SCREEN below on a phone.
 */
export const PREVIEW_PACK_SCREEN: string | null = null;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = <T,>(data: T) => ({ ok: true as const, data });

// First-year MBBS subjects (the Study tab's My subjects, board TStudy2), then the older engineering ones other fakes use.
const SUBJECTS: Subject[] = [
  { id: 'sub-anat', name: 'Anatomy', code: 'AN', position: 0 },
  { id: 'sub-physio', name: 'Physiology', code: 'PY', position: 0 },
  { id: 'sub-biochem', name: 'Biochemistry', code: 'BC', position: 0 },
  { id: 'sub-maths', name: 'Maths', code: 'MA201', position: 1 },
  { id: 'sub-dbms', name: 'DBMS', code: 'CS302', position: 2 },
  { id: 'sub-phy', name: 'Physics', code: 'PH101', position: 3 },
  { id: 'sub-eng', name: 'English', code: 'EN101', position: 4 },
  { id: 'sub-chem', name: 'Chemistry', code: 'CH101', position: 5 },
  { id: 'sub-bio', name: 'Biology', code: 'BI101', position: 6 },
];

const BOOKS: Book[] = [
  { id: 'book-anat', subjectId: 'sub-anat', subjectName: 'Anatomy', title: 'BD Chaurasia Vol 1', kind: 'textbook', pageCount: 360, pagesRead: 360, status: 'ready', source: 'pdf', chapterCount: 11 },
  { id: 'book-physio', subjectId: 'sub-physio', subjectName: 'Physiology', title: 'Guyton and Hall', kind: 'textbook', pageCount: 1150, pagesRead: 1150, status: 'ready', source: 'pdf', chapterCount: 10 },
  { id: 'book-biochem', subjectId: 'sub-biochem', subjectName: 'Biochemistry', title: 'Lippincott', kind: 'textbook', pageCount: 560, pagesRead: 560, status: 'ready', source: 'pdf', chapterCount: 7 },
  // The reader boards (KBooks): a PDF read up to p. 184 and a photo book.
  { id: PREVIEW_CHEM_ID, subjectId: 'sub-chem', subjectName: 'Chemistry', title: 'Chemistry Class 11', kind: 'textbook', pageCount: 280, pagesRead: 280, status: 'ready', source: 'pdf', chapterCount: 14 },
  { id: PREVIEW_BIO_ID, subjectId: 'sub-bio', subjectName: 'Biology', title: 'Biology Class 11', kind: 'textbook', pageCount: 48, pagesRead: 48, status: 'ready', source: 'photos', chapterCount: 3 },
  // A book still being read (no chapters yet), and photographed class notes.
  { id: 'book-reading', subjectId: 'sub-biochem', subjectName: 'Biochemistry', title: 'Satyanarayana', kind: 'textbook', pageCount: 280, pagesRead: 184, status: 'reading', source: 'pdf', chapterCount: 0 },
  { id: 'book-phy', subjectId: 'sub-anat', subjectName: 'Anatomy', title: 'Anatomy class notes', kind: 'notes', pageCount: 36, pagesRead: 36, status: 'ready', source: 'photos', chapterCount: 4 },
];

// The NMC first-year syllabus (state/mbbs): units = NMC topics, topics = their points.
const nmcCounts = (code: string) => {
  const s = nmcSubject(code);
  return { units: s?.topics.length ?? 0, topics: s?.topics.reduce((n, t) => n + t.points.length, 0) ?? 0 };
};
const PROGRESS: SubjectProgress[] = [
  { subjectId: 'sub-anat', name: 'Anatomy', code: 'AN', ...nmcCounts('AN'), unitsDone: 3, topicsLearned: 17, bookStatus: 'book' },
  { subjectId: 'sub-physio', name: 'Physiology', code: 'PY', ...nmcCounts('PY'), unitsDone: 2, topicsLearned: 14, bookStatus: 'book' },
  { subjectId: 'sub-biochem', name: 'Biochemistry', code: 'BC', ...nmcCounts('BC'), unitsDone: 3, topicsLearned: 16, bookStatus: 'book' },
];

// The Syllabus page (?pack=mySyllabus): Class 11 Biology and Chemistry, like his own test account.
// [unit title, done by hand, [topic title, learned, first page, last page]]
type FakeUnit = [string, boolean, [string, boolean, number, number][]];
const OUTLINE_UNITS: Record<string, FakeUnit[]> = {
  'sub-bio': [
    ['Body Fluids and Circulation', false, [
      ['Blood', true, 30, 31], ['Lymph (tissue fluid)', true, 32, 32], ['Circulatory pathways', true, 32, 33],
      ['Double circulation', true, 34, 34], ['Regulation of cardiac activity', true, 35, 35],
    ]],
    ['Locomotion and Movement', false, [
      ['Types of movement', true, 2, 2], ['Muscle', true, 3, 6], ['Skeletal system', false, 7, 10],
      ['Joints', false, 11, 11], ['Disorders of muscular and skeletal system', false, 12, 12],
    ]],
    ['Breathing and Exchange of Gases', false, [
      ['Respiratory organs', false, 14, 15], ['Mechanism of breathing', false, 16, 18],
      ['Exchange of gases', false, 19, 20], ['Transport of gases', false, 21, 22],
    ]],
    ['Neural Control and Coordination', false, [
      ['Neural system', false, 38, 38], ['Neuron as structural and functional unit', false, 39, 42],
      ['Central neural system', false, 43, 46],
    ]],
    ['Chemical Coordination and Integration', false, [
      ['Endocrine glands and hormones', false, 0, 0], ['Mechanism of hormone action', false, 0, 0],
    ]],
  ],
  'sub-chem': [
    ['Some Basic Concepts of Chemistry', false, [
      ['Mole concept and molar masses', true, 12, 15], ['Percentage composition', true, 16, 17],
      ['Stoichiometry', true, 18, 22],
    ]],
    ['Structure of Atom', true, [
      ['Atomic models', false, 30, 36], ['Quantum mechanical model', false, 44, 52],
    ]],
    ['Classification of Elements and Periodicity', false, [
      ['Modern periodic law', true, 76, 78], ['Periodic trends', false, 84, 92],
      ['Electronegativity', false, 92, 94],
    ]],
    ['Chemical Bonding and Molecular Structure', false, [
      ['Ionic or electrovalent bond', false, 104, 106], ['VSEPR theory', false, 112, 116],
      ['Hybridisation', false, 120, 124], ['Hydrogen bonding', false, 132, 133],
    ]],
    ['Thermodynamics', false, [['First law of thermodynamics', false, 150, 154], ['Enthalpy', false, 156, 162]]],
  ],
};
const OUTLINE_BOOKS: Record<string, string> = { 'sub-bio': PREVIEW_BIO_ID, 'sub-chem': PREVIEW_CHEM_ID };
let outlineFake: OutlineSubject[] = [
  { id: 'sub-bio', name: 'Biology', code: 'BI101' },
  { id: 'sub-chem', name: 'Chemistry', code: 'CH101' },
].map((x) => ({
  ...x,
  units: OUTLINE_UNITS[x.id].map(([title, byHand, topics], ui) => ({
    id: `${x.id}-u${ui}`,
    title,
    doneAt: byHand ? `${daysAgoIso(9)}T10:00:00Z` : null,
    topics: topics.map(([t, learned, from, to], ti) => ({
      id: `${x.id}-u${ui}-t${ti}`,
      title: t,
      learnedOn: learned ? daysAgoIso(ti + 2) : null,
      bookId: from > 0 ? OUTLINE_BOOKS[x.id] : null,
      pageFrom: from > 0 ? from : null,
      pageTo: from > 0 ? to : null,
    })),
  })),
}));

function daysAgoIso(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localIso(d);
}

const MATHS_CHAPTERS = ['Limits and continuity', 'Derivatives', 'Integration by parts', 'Definite integrals', 'Series', 'Vectors'];

/** YYYY-MM-DD `n` days before today (the preview runs on the real date). */
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localIso(d);
};

// [title, first page, last page, NMC unit no. (state/mbbs) or null]
type FakeChapter = [string, number, number, number | null];

/** BD Chaurasia Vol 1 as on board LBook; units are NMC's Anatomy topics (AN 8 "Features of individual bones (upper limb)" …). */
const MBBS_CHAPTERS: Record<string, FakeChapter[]> = {
  'book-anat': [
    ['Introduction to upper limb', 1, 12, null],
    ['Bones of upper limb', 13, 44, 8],
    ['Pectoral region', 45, 58, 9],
    ['Axilla', 59, 74, 10],
    ['Back', 75, 84, null],
    ['Scapular region', 85, 96, null],
    ['Cutaneous nerves, veins and lymphatics', 97, 106, null],
    ['Arm', 107, 118, 11],
    ['Forearm', 119, 140, 12],
    ['Hand', 141, 162, null],
    ['Joints of upper limb', 163, 180, null],
  ],
  'book-physio': [
    ['General physiology', 1, 60, 1],
    ['Blood', 61, 140, 2],
    ['Nerve and muscle', 141, 210, 3],
    ['Digestion', 211, 300, 4],
    ['Heart and circulation', 301, 420, 5],
    ['Respiration', 421, 500, 6],
    ['Kidney', 501, 570, 7],
    ['Endocrine glands', 571, 650, 8],
    ['Reproduction', 651, 720, 9],
    ['Nervous system', 721, 880, 10],
  ],
  'book-biochem': [
    ['Proteins', 1, 70, null],
    ['Enzymes', 71, 130, null],
    ['Bioenergetics', 131, 180, null],
    ['Carbohydrate metabolism', 181, 280, null],
    ['Lipid metabolism', 281, 370, null],
    ['Nucleotides', 371, 430, null],
    ['Vitamins', 431, 520, null],
  ],
};

const UNIT_PREFIX: Record<string, string> = { 'book-anat': 'an', 'book-physio': 'py', 'book-biochem': 'bc' };

function chaptersFor(bookId: string): BookChapter[] {
  const rows: FakeChapter[] =
    MBBS_CHAPTERS[bookId] ?? ['Upper limb', 'Lower limb', 'Thorax', 'Head and neck'].map((t, i): FakeChapter => [t, 1 + i * 9, 9 + i * 9, null]);
  const learned = LEARNED[bookId] ?? {};
  return rows.map(([title, from, to, unit], i) => {
    const id = `${bookId}-c${i + 1}`;
    return {
      id,
      position: i + 1,
      title,
      pageFrom: from,
      pageTo: to,
      unitId: unit ? `${UNIT_PREFIX[bookId] ?? 'x'}-u${unit}` : null,
      unitNo: unit,
      doneOn: learned[id] ? daysAgo(learned[id].ago) : null,
    };
  });
}

/** The chapters with a finished pack: which pack, and how many days ago. */
const LEARNED: Record<string, Record<string, { pack: string; ago: number }>> = {
  'book-anat': {
    'book-anat-c1': { pack: 'pack-anat-1', ago: 22 },
    'book-anat-c2': { pack: 'pack-anat-2', ago: 10 },
    // Learned 3 days ago, so its day-3 stop falls today (day N = learned + N, as on LRevise).
    'book-anat-c3': { pack: 'pack-anat-pectoral', ago: 3 },
    'book-anat-c4': { pack: 'pack-anat-axilla', ago: 0 },
  },
  'book-physio': {
    'book-physio-c1': { pack: 'pack-py-1', ago: 12 },
    'book-physio-c2': { pack: 'pack-py-2', ago: 5 },
  },
};

/** Chapters started and not finished: the next day's pages (state/chapterPath). */
const PART_WAY: Record<string, ChapterNext> = {
  'book-anat-c5': { no: 2, of: 2, from: 80, to: 84, lastOn: daysAgo(1) },
  'book-anat-c7': { no: 3, of: 4, from: 101, to: 103, lastOn: daysAgo(6) },
};

/** `?rev=done`: the pectoral region's day-3 revision already done (nothing due). */
function revDone(): boolean {
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  return new URLSearchParams(search).get('rev') === 'done';
}

/** The revisions kept on the phone (state/revision), written fresh on every preview load. */
function seedRevisions() {
  const all = (ago: number, days: number[]) => Object.fromEntries(days.map((d) => [String(d), daysAgo(ago - d)]));
  void saveRevisionRecord(PREVIEW_USER_ID, 'book-anat', 'book-anat-c1', { learnedOn: daysAgo(22), done: all(22, [1, 3, 7, 21]) });
  void saveRevisionRecord(PREVIEW_USER_ID, 'book-anat', 'book-anat-c2', { learnedOn: daysAgo(10), done: all(10, [1, 3, 7]) });
  void saveRevisionRecord(PREVIEW_USER_ID, 'book-anat', 'book-anat-c3', {
    learnedOn: daysAgo(3),
    done: all(3, revDone() ? [1, 3] : [1]),
  });
  void saveRevisionRecord(PREVIEW_USER_ID, 'book-anat', 'book-anat-c4', { learnedOn: daysAgo(0), done: {} });
  void saveRevisionRecord(PREVIEW_USER_ID, 'book-physio', 'book-physio-c1', { learnedOn: daysAgo(12), done: all(12, [1, 3, 7]) });
  void saveRevisionRecord(PREVIEW_USER_ID, 'book-physio', 'book-physio-c2', { learnedOn: daysAgo(5), done: all(5, [1, 3]) });
}

/** A finished pack on a learned chapter (board LRevise reads its notes, sources and MCQs). */
function chapterPack(id: string): Pack | null {
  for (const [bookId, chapters] of Object.entries(LEARNED)) {
    for (const [chapterId, l] of Object.entries(chapters)) {
      if (l.pack !== id) continue;
      const book = BOOKS.find((b) => b.id === bookId)!;
      const c = chaptersFor(bookId).find((x) => x.id === chapterId)!;
      const pages = Array.from({ length: (c.pageTo ?? c.pageFrom ?? 1) - (c.pageFrom ?? 1) + 1 }, (_, i) => (c.pageFrom ?? 1) + i);
      const pectoral = id === 'pack-anat-pectoral';
      return {
        ...PACK,
        id,
        packOn: daysAgo(l.ago),
        title: c.title,
        topics: [{ title: c.title, subjectId: book.subjectId, unitId: c.unitId }],
        notes: pectoral ? PECTORAL_NOTES : genericNotes(book.subjectName ?? '', c.title, book.title, c.pageFrom ?? 1),
        sources: [
          ...(pectoral || l.ago === 0 ? [{ kind: 'notebook' as const, pages: 2 }] : []),
          { kind: 'book', bookId, title: book.title, subject: book.subjectName, chapter: c.title, pages },
        ],
        mcqCount: null,
        writtenCount: null,
        vivaCount: null,
        quizId: `quiz-${id}`,
        writtenQuizId: pectoral ? `written-${id}` : null,
        vivaQuizId: null,
        notesDoneAt: `${daysAgo(l.ago)}T14:00:00.000Z`,
        // The anatomy packs' MCQ set is the 5 ANAT_QUESTIONS.
        mcqScore: bookId === 'book-anat' ? (pectoral ? 4 : 5) : 10,
        mcqTotal: bookId === 'book-anat' ? 5 : 12,
        writtenMarks: null,
        writtenTotal: null,
        minutesSpent: 24,
        doneAt: `${daysAgo(l.ago)}T14:30:00.000Z`,
      };
    }
  }
  return null;
}

const PECTORAL_NOTES: Pack['notes'] = [
  {
    eyebrow: 'Anatomy',
    heading: 'Pectoralis major',
    formula: null,
    points: ['Pectoralis major has two heads, clavicular and sternocostal. Its nerves are the lateral and medial pectoral.'],
    source: { kind: 'book', bookId: 'book-anat', bookTitle: 'BD Chaurasia', page: 47, label: 'BD Chaurasia · p. 47' },
  },
  {
    eyebrow: 'Anatomy',
    heading: 'The breast',
    formula: null,
    points: [
      'The breast lies in the superficial fascia, from the 2nd to the 6th rib.',
      "About 75% of the breast's lymph drains to the axillary nodes.",
    ],
    source: { kind: 'notebook', page: 1, label: 'From your notebook, page 1' },
  },
  {
    eyebrow: 'Anatomy',
    heading: 'Clavipectoral fascia',
    formula: null,
    points: [
      'The clavipectoral fascia is pierced by the cephalic vein, the thoraco-acromial artery, the lateral pectoral nerve and lymphatics.',
      'It splits to enclose the subclavius and the pectoralis minor.',
    ],
    source: { kind: 'book', bookId: 'book-anat', bookTitle: 'BD Chaurasia', page: 52, label: 'BD Chaurasia · p. 52' },
  },
  {
    eyebrow: 'Anatomy',
    heading: 'Serratus anterior',
    formula: null,
    points: ['Long thoracic nerve: injury gives a winged scapula.', 'It pulls the scapula forward in punching.'],
    source: { kind: 'notebook', page: 2, label: 'From your notebook, page 2' },
  },
  {
    eyebrow: 'Anatomy',
    heading: 'Pectoralis major at work',
    formula: null,
    points: [
      'It adducts and medially rotates the arm; the clavicular head also flexes it.',
      'Breast cancer can tether the skin through the ligaments of Cooper: peau d’orange.',
    ],
    source: { kind: 'book', bookId: 'book-anat', bookTitle: 'BD Chaurasia', page: 48, label: 'BD Chaurasia · p. 48' },
  },
];

function genericNotes(subject: string, title: string, bookTitle: string, page: number): Pack['notes'] {
  return [
    {
      eyebrow: subject,
      heading: title,
      formula: null,
      points: [`The main parts of ${title.toLowerCase()}, in the order the book gives them.`, 'Its blood and nerve supply.', 'What it does, and what goes wrong when it is injured.'],
      source: { kind: 'book', bookId: null, bookTitle, page, label: `${bookTitle} · p. ${page}` },
    },
  ];
}

const ANAT_QUESTIONS: ExtractedQuestion[] = [
  ['Which nerve supplies the clavicular head of pectoralis major?', ['Lateral pectoral nerve', 'Long thoracic nerve', 'Thoracodorsal nerve', 'Axillary nerve'], 0, 'The lateral pectoral nerve supplies the clavicular head; both pectoral nerves reach the sternocostal head.'],
  ['The breast lies over which ribs?', ['1st to 4th', '2nd to 6th', '4th to 8th', '6th to 10th'], 1, 'It spans the 2nd to the 6th rib in the superficial fascia.'],
  ['Most of the lymph from the breast drains to the', ['Parasternal nodes', 'Axillary nodes', 'Supraclavicular nodes', 'Opposite breast'], 1, 'About 75% goes to the axillary nodes.'],
  ['Which structure does NOT pierce the clavipectoral fascia?', ['Cephalic vein', 'Thoraco-acromial artery', 'Medial pectoral nerve', 'Lateral pectoral nerve'], 2, 'The medial pectoral nerve pierces pectoralis minor instead.'],
  ['A winged scapula follows injury to the', ['Axillary nerve', 'Long thoracic nerve', 'Suprascapular nerve', 'Dorsal scapular nerve'], 1, 'The long thoracic nerve supplies serratus anterior.'],
].map(([prompt, choices, correctIndex, explanation], i) => ({
  id: `aq${i + 1}`,
  prompt: prompt as string,
  choices: choices as string[],
  correctIndex: correctIndex as number,
  explanation: explanation as string,
  kind: 'single' as const,
  level: 'remember' as const,
  detail: { slips: [], sourceLabel: 'BD Chaurasia · p. 45–58' },
  sourceLabel: 'BD Chaurasia · p. 45–58',
  subjectId: 'sub-anat',
  unitId: 'an-u9',
  topicId: null,
}));

const ANAT_WRITTEN: PackWritten = {
  id: 'written-pack-anat-pectoral',
  title: 'Written',
  totalMarks: 5,
  quiz: {
    title: 'Written',
    questions: [
      {
        kind: 'medium',
        marks: 5,
        prompt: 'Describe the clavipectoral fascia and the structures that pierce it.',
        scheme: [
          { point: 'Its attachments, from the clavicle to the axillary fascia', marks: 2 },
          { point: 'It encloses subclavius and pectoralis minor', marks: 1 },
          { point: 'Names the four structures that pierce it', marks: 2 },
        ],
        modelAnswer: 'The clavipectoral fascia stretches from the clavicle to the axillary fascia, splitting around subclavius and pectoralis minor…',
        source: { bookId: 'book-anat', page: 52, label: 'BD Chaurasia · p. 52' },
      },
    ],
  },
};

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
      kind: 'trick',
      eyebrow: 'Maths',
      heading: 'Which part to call u',
      phrase: 'LIATE',
      letters: [
        { letter: 'L', word: 'Logarithms', detail: '' },
        { letter: 'I', word: 'Inverse trig', detail: '' },
        { letter: 'A', word: 'Algebra', detail: '' },
        { letter: 'T', word: 'Trig', detail: '' },
        { letter: 'E', word: 'Exponentials', detail: '' },
      ],
      formula: null,
      points: ['LIATE', 'L: Logarithms', 'I: Inverse trig', 'A: Algebra', 'T: Trig', 'E: Exponentials'],
      source: { kind: 'notebook', page: 2, label: 'From your notebook, page 2' },
    },
    {
      kind: 'question',
      eyebrow: 'Maths',
      heading: 'In ∫ x·eˣ dx, which part is u?',
      answer: 'u = x',
      explain: 'Algebra comes before exponentials in LIATE, so dv = eˣ dx.',
      formula: null,
      points: ['Answer: u = x', 'Algebra comes before exponentials in LIATE, so dv = eˣ dx.'],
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
  vivaCount: 3,
  quizId: 'preview-quiz',
  writtenQuizId: 'preview-written',
  vivaQuizId: 'preview-viva',
  notesDoneAt: null,
  mcqScore: null,
  mcqTotal: null,
  writtenMarks: null,
  writtenTotal: null,
  vivaMarks: null,
  vivaTotal: null,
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

/** Photo books that stopped being read (22 Dec): one page not read, and 2 of 6. */
const STUCK_BOOKS: Book[] = queryParam('stuck')
  ? [
      { id: 'book-one', subjectId: 'sub-physio', subjectName: 'Physiology', title: 'My book', kind: 'notes', pageCount: 1, pagesRead: 0, status: 'reading', source: 'photos', chapterCount: 0 },
      { id: 'book-some', subjectId: 'sub-physio', subjectName: 'Physiology', title: 'Class notes', kind: 'notes', pageCount: 6, pagesRead: 4, status: 'reading', source: 'photos', chapterCount: 0 },
    ]
  : [];

function queryParam(name: string): string | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get(name) : null;
  } catch {
    return null;
  }
}

let installed = false;

export function installPackFixtures() {
  if (installed) return;
  installed = true;
  installReaderFixtures();
  let books = [...BOOKS, ...STUCK_BOOKS];
  // Which pages of each book are in; Try again on a stuck book fails once, then works (?stuck=… says how).
  const pagesIn = new Map<string, Set<number>>(books.map((b) => [b.id, new Set(Array.from({ length: b.pagesRead }, (_, i) => i + 1))]));
  const pageIn = (id: string, pages: number[]) => {
    const set = pagesIn.get(id) ?? new Set<number>();
    pages.forEach((n) => set.add(n));
    pagesIn.set(id, set);
    books = books.map((b) => (b.id === id ? { ...b, pagesRead: set.size, status: set.size >= b.pageCount ? 'ready' : b.status } : b));
  };
  let failsLeft = 1;
  const stuck = queryParam('stuck');
  booksApi.readPageNos = async (id) => {
    await wait(150);
    return ok([...(pagesIn.get(id) ?? [])]);
  };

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
    return ok(book.id === 'book-reading' || STUCK_BOOKS.some((b) => b.id === book.id) ? [] : chaptersFor(book.id));
  };
  booksApi.chapterPlaces = async (book) => {
    await wait(150);
    const learned = LEARNED[book.id] ?? {};
    return ok({
      learned: Object.fromEntries(Object.entries(learned).map(([id, l]) => [id, { packId: l.pack, learnedOn: daysAgo(l.ago) }])),
      next: book.id === 'book-anat' ? PART_WAY : {},
    });
  };
  // "Continue" on What you learned today; `&next=none`: no chapter part-way.
  booksApi.nextUp = async () => {
    await wait(150);
    if (queryParam('next') === 'none') return ok(null);
    const id = queryParam('next') === 'long' ? 'book-anat-c7' : 'book-anat-c5';
    const c = chaptersFor('book-anat').find((x) => x.id === id)!;
    const n = PART_WAY[id];
    return ok({ topic: { title: c.title, subjectId: 'sub-anat', unitId: c.unitId, bookId: 'book-anat', chapterId: id }, from: n.from, to: n.to });
  };
  seedRevisions();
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
  booksApi.savePageTexts = async (id, pages) => {
    await wait(300);
    pageIn(id, pages.map((p) => p.n));
    return ok(pages.length);
  };
  booksApi.readPhotos = async (id, pages) => {
    await wait(900);
    if (stuck && failsLeft > 0) {
      failsLeft -= 1;
      if (stuck === 'cap') return { ok: false, error: "That's today's 150 pages. Try again tomorrow.", code: 'cap' };
      if (stuck === 'offline') return { ok: false, error: 'No internet.', code: 'offline' };
      return { ok: false, error: "Couldn't read those pages.", code: 'unreadable' };
    }
    pageIn(id, pages.map((p) => p.page));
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
  syllabusApi.outline = async () => {
    await wait(250);
    return ok(outlineFake);
  };
  syllabusApi.setUnitDone = async (unitId, done) => {
    await wait(300);
    const stamp = done ? new Date().toISOString() : null;
    outlineFake = outlineFake.map((x) => ({ ...x, units: x.units.map((u) => (u.id === unitId ? { ...u, doneAt: stamp } : u)) }));
    return ok(null);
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
  packApi.get = async (id) => {
    await wait(200);
    return ok(chapterPack(id) ?? pack ?? PACK);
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
    // A chapter: the pack is one day of it.
    const chapterId = input.topics?.[0]?.chapterId;
    const c = chapterId ? chaptersFor('book-anat').find((x) => x.id === chapterId) : null;
    if (c) {
      const n = PART_WAY[c.id] ?? { no: 1, of: 1, from: c.pageFrom ?? 1, to: c.pageTo ?? 1 };
      const pages = Array.from({ length: n.to - n.from + 1 }, (_, i) => n.from + i);
      const part = { no: n.no, of: n.of, from: n.from, to: n.to, next: null, round: 1 };
      pack.sources = [{ kind: 'book', bookId: 'book-anat', title: 'BD Chaurasia Vol 1', subject: 'Anatomy', chapter: `ch. ${c.position}`, pages, chapterId: c.id, part }];
    }
    return ok(pack);
  };
  packApi.mcq = async (packId) => {
    if (packId.startsWith('pack-anat')) {
      await wait(600);
      return ok({ id: `quiz-${packId}`, title: 'MCQs', questions: ANAT_QUESTIONS });
    }
    await wait(2500);
    return ok(QUIZ);
  };
  packApi.practice = async (topics, count, difficulty) => {
    await wait(1200);
    if (topics[0]?.subjectId === 'sub-anat') {
      // The five sample questions over and over, to the size asked, each at
      // the level the difficulty asks for most.
      const n = count ?? 4;
      const level = difficulty === 'hard' ? 'apply' : difficulty === 'easy' ? 'remember' : null;
      const questions = Array.from({ length: n }, (_, i) => {
        const q = ANAT_QUESTIONS[i % ANAT_QUESTIONS.length];
        return { ...q, id: q.id ? `${q.id}-${i}` : q.id, level: level ?? q.level };
      });
      return ok({ id: 'preview-practice-anat', title: topics[0].title, questions });
    }
    return ok({ ...QUIZ, id: 'preview-practice', title: topics[0]?.title ?? 'Practice', questions: QUESTIONS.slice(0, 2) });
  };
  packApi.written = async (packId) => {
    if (packId.startsWith('pack-anat')) {
      await wait(600);
      return ok(ANAT_WRITTEN);
    }
    await wait(3500);
    return ok(WRITTEN);
  };
  packApi.recordAnswers = async () => {
    await wait(200);
    return ok(null);
  };
  packApi.recordAnswer = async (id, chosen) => {
    await wait(400);
    const q = [...QUESTIONS, ...ANAT_QUESTIONS].find((x) => x.id === id || (!!x.id && id.startsWith(`${x.id}-`)));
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
        vivaMarks: patch.viva_marks ?? pack.vivaMarks,
        vivaTotal: patch.viva_total ?? pack.vivaTotal,
        minutesSpent: patch.minutes_spent ?? pack.minutesSpent,
        doneAt: patch.done_at ?? pack.doneAt,
      };
    }
    return ok(null);
  };
  // The viva call (?viva=… draws its screens; here the set, a follow-up and the marks).
  vivaApi.forPack = async () => {
    await wait(900);
    return ok(PREVIEW_VIVA);
  };
  vivaApi.follow = async (q) => {
    await wait(700);
    const i = PREVIEW_VIVA.questions.findIndex((x) => x.prompt === q.prompt);
    return PREVIEW_TURNS[i]?.followUp ?? '';
  };
  vivaApi.mark = async (q) => {
    await wait(1400);
    const i = PREVIEW_VIVA.questions.findIndex((x) => x.prompt === q.prompt);
    return ok(PREVIEW_MARKS[Math.max(0, i)]);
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
  // BLearned (board LLearned): MBBS classes, pages and what reading them finds; ?learned=none|reading|found|unreadable|failed.
  installLearnedFixtures();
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
    case 'mySyllabus':
    case 'addBook':
    case 'learned':
    case 'tricks':
      return { name };
    case 'book':
      // `&stuck=one|some|cap|offline`: a photo book whose reading stopped.
      return { name: 'book', bookId: queryParam('stuck') ? (queryParam('stuck') === 'one' ? 'book-one' : 'book-some') : 'book-anat' };
    case 'chapter': {
      // `&tab=notes|revise|mcq|written` (unknown tabs are ignored by PreviewGate), `&rev=done`: nothing due.
      const tab = new URLSearchParams((globalThis as { location?: { search?: string } }).location?.search ?? '').get('tab');
      const known = tab === 'notes' || tab === 'revise' || tab === 'mcq' || tab === 'written' ? tab : undefined;
      return { name: 'chapter', bookId: 'book-anat', chapterId: 'book-anat-c3', tab: known };
    }
    case 'reader':
      return { name: 'reader', bookId: PREVIEW_CHEM_ID };
    case 'readerPhoto':
      return { name: 'reader', bookId: PREVIEW_BIO_ID };
    case 'readerMissing':
      // A book added before files were kept on the phone: "Pick the PDF again".
      return { name: 'reader', bookId: 'book-biochem' };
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
