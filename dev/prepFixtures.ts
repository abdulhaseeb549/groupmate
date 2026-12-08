import { Mistake, mistakesDevOverrides } from '../state/mistakes';
import { reportsDevOverrides } from '../state/reports';
import { Trick, tricksDevOverrides } from '../state/tricks';
import { mistakeTricksDevOverrides } from '../state/mistakeTricks';
import { mistakeRewordsDevOverrides } from '../state/mistakeRewords';
import { ExtractedQuestion } from '../state/studyQuiz';

/**
 * Today's prep fakes for DEV_PREVIEW (boards PrepParts, PrepTrick,
 * PrepStudy, PrepMistakes, PrepReport): the Mistakes notebook, the tricks
 * and reports kept in memory. Installed by dev/PreviewGate; nothing here
 * runs in a release build. `?mistakes=none` / `?tricks=none` show them empty.
 * Mistakes come back in new words (NEW_LINES); `?reword=none`: as they were
 * (still shuffled).
 */

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const query = (key: string) => {
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  return new URLSearchParams(search).get(key);
};
const daysAgo = (n: number, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

function q(id: string, prompt: string, choices: string[], correctIndex: number, explanation: string, sourceLabel: string, subjectId: string): ExtractedQuestion {
  return { id, prompt, choices, correctIndex, explanation, sourceLabel, subjectId, kind: 'single' };
}

const MISTAKES: Mistake[] = [
  {
    question: q(
      'mk-1',
      'Which branch comes from the second part of the axillary artery?',
      ['Superior thoracic artery', 'Subscapular artery', 'Lateral thoracic artery', 'Anterior circumflex humeral artery'],
      2,
      'The second part, behind pectoralis minor, gives the thoraco-acromial and lateral thoracic arteries.',
      'BD Chaurasia Vol 1 · p. 61',
      'sub-anat'
    ),
    misses: 3,
    rightSince: 0,
    missedAt: daysAgo(0, 8),
    picked: 1,
    subject: 'Anatomy',
    topic: 'Axilla',
  },
  {
    question: q(
      'mk-2',
      'A red blood cell lives for about…',
      ['30 days', '60 days', '120 days', '1 year'],
      2,
      'Red cells live about 120 days; then the spleen takes them out.',
      'Guyton · Red blood cells',
      'sub-physio'
    ),
    misses: 1,
    rightSince: 1,
    missedAt: daysAgo(0, 7),
    picked: 1,
    subject: 'Physiology',
    topic: 'Blood',
  },
  {
    question: q(
      'mk-3',
      'Pectoralis major is inserted into the…',
      ['Lesser tubercle', 'Medial lip of the bicipital groove', 'Lateral lip of the bicipital groove', 'Coracoid process'],
      2,
      'Its tendon goes into the lateral lip of the intertubercular (bicipital) groove.',
      'BD Chaurasia Vol 1 · p. 51',
      'sub-anat'
    ),
    misses: 2,
    rightSince: 0,
    missedAt: daysAgo(4, 18),
    picked: 0,
    subject: 'Anatomy',
    topic: 'Pectoral region',
  },
  {
    question: q(
      'mk-4',
      'Which enzyme is the rate-limiting step of glycolysis?',
      ['Hexokinase', 'Phosphofructokinase-1', 'Pyruvate kinase', 'Aldolase'],
      1,
      'PFK-1 turns fructose-6-phosphate into fructose-1,6-bisphosphate and sets the pace.',
      'Lippincott · p. 99',
      'sub-biochem'
    ),
    misses: 1,
    rightSince: 0,
    missedAt: daysAgo(1, 20),
    // Saved before the app kept the option picked: only the right answer shows.
    picked: null,
    subject: 'Biochemistry',
    topic: 'Glycolysis',
  },
  {
    question: q(
      'mk-5',
      'The brachial plexus is formed by the ventral rami of…',
      ['C4 to C8', 'C5 to T1', 'C6 to T2', 'C3 to C7'],
      1,
      'Roots C5, C6, C7, C8 and T1.',
      'BD Chaurasia Vol 1 · p. 66',
      'sub-anat'
    ),
    misses: 1,
    rightSince: 0,
    missedAt: daysAgo(1, 19),
    picked: 3,
    subject: 'Anatomy',
    topic: 'Brachial plexus',
  },
];

const TRICKS: Trick[] = [
  {
    heading: 'The five parts of the brachial plexus, in order',
    phrase: 'Randy Travis Drinks Cold Beer',
    letters: [
      { letter: 'R', word: 'Roots', detail: '' },
      { letter: 'T', word: 'Trunks', detail: '' },
      { letter: 'D', word: 'Divisions', detail: '' },
      { letter: 'C', word: 'Cords', detail: '' },
      { letter: 'B', word: 'Branches', detail: '' },
    ],
    source: 'BD Chaurasia Vol 1 · p. 66',
    cues: null,
  },
  {
    heading: 'Branches of the axillary artery, part by part',
    phrase: 'Screw The Lawyer Save A Patient',
    letters: [
      { letter: 'S', word: 'Superior thoracic', detail: 'Part 1' },
      { letter: 'T', word: 'Thoraco-acromial', detail: 'Part 2' },
      { letter: 'L', word: 'Lateral thoracic', detail: 'Part 2' },
      { letter: 'S', word: 'Subscapular', detail: 'Part 3' },
      { letter: 'A', word: 'Anterior circumflex humeral', detail: 'Part 3' },
      { letter: 'P', word: 'Posterior circumflex humeral', detail: 'Part 3' },
    ],
    source: 'BD Chaurasia Vol 1 · p. 61',
    cues: null,
  },
];

/** Made for a mistake (mk-3, missed twice): a picture line, not first letters. */
const MISTAKE_TRICK: Trick = {
  heading: 'Where pectoralis major inserts',
  phrase: 'The lady lies between two majors: Teres inside, Pectoralis outside',
  letters: [
    { letter: 'L', word: 'Latissimus dorsi', detail: 'the floor' },
    { letter: 'T', word: 'Teres major', detail: 'medial lip' },
    { letter: 'P', word: 'Pectoralis major', detail: 'lateral lip' },
  ],
  source: 'BD Chaurasia Vol 1 · p. 51',
  cues: ['lady', 'Teres inside', 'Pectoralis outside'],
  questionId: 'mk-3',
};

/** What "New trick" brings back for it. */
const MISTAKE_TRICK_AGAIN: Trick = {
  heading: 'Where pectoralis major inserts',
  phrase: 'Pec major plays outside on the lateral lip, while teres major stays inside',
  letters: [
    { letter: 'P', word: 'Pectoralis major', detail: 'lateral lip' },
    { letter: 'T', word: 'Teres major', detail: 'medial lip' },
  ],
  source: 'BD Chaurasia Vol 1 · p. 51',
  cues: ['Pec major plays outside', 'teres major stays inside'],
  questionId: 'mk-3',
};

/** What mistake-reword would have written for the notebook's mistakes (only the question line changes). */
const NEW_LINES = new Map([
  ['mk-1', 'The second part of the axillary artery gives off which branch?'],
  ['mk-2', 'About how long does a red blood cell survive?'],
  ['mk-3', 'Where does the tendon of pectoralis major attach?'],
  ['mk-4', 'Glycolysis is paced by one enzyme. Which one?'],
]);

let installed = false;

export function installPrepFixtures() {
  if (installed) return;
  installed = true;
  const reported = new Set<string>();
  mistakesDevOverrides.load = async () => {
    await wait(300);
    if (query('mistakes') === 'none') return [];
    return MISTAKES.filter((m) => !m.question.id || !reported.has(m.question.id));
  };
  tricksDevOverrides.load = async () => {
    await wait(250);
    if (query('tricks') === 'none') return [];
    // `?tricks=mistake`: the trick made for a mistake comes first, as newest.
    return query('tricks') === 'mistake' ? [MISTAKE_TRICK, ...TRICKS] : TRICKS;
  };
  mistakeTricksDevOverrides.make = async () => 0;
  mistakeRewordsDevOverrides.make = async () => 0;
  mistakeRewordsDevOverrides.lines = async () => {
    await wait(150);
    return query('reword') === 'none' ? new Map() : NEW_LINES;
  };
  // `&again=none`: no clearer one; `&again=fail`: it fails.
  mistakeTricksDevOverrides.again = async () => {
    await wait(1200);
    if (query('again') === 'fail') throw new Error('fail');
    return query('again') === 'none' ? null : MISTAKE_TRICK_AGAIN;
  };
  reportsDevOverrides.ids = async () => new Set(reported);
  reportsDevOverrides.send = async (id) => {
    await wait(500);
    reported.add(id);
  };
}
