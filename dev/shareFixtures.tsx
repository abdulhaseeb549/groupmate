import { useEffect, useRef } from 'react';
import { useNavigation } from '../state/NavigationProvider';
import { SharedSet, sharedSetDevOverrides, ShareTarget } from '../state/sharedSets';
import { ExtractedQuestion, LeaderRow } from '../state/studyQuiz';
import { PREVIEW_USER_ID } from './previewFixtures';
import { POOL } from './resultPreview';

/**
 * Sets shared with the class (migration 0042) for the preview: the boards'
 * story. MBBS first year, Batch B (62). Ayesha shared Pectoral region (14
 * took it, best 9/10); Rohan shared Blood groups (31 took it, you came 2nd).
 * ?shared=pectoral|blood opens one; ?tab=study shows "From your class";
 * ?shared=none hides them; ?classes=none is the sheet with no class.
 * Your go is kept in memory and goes on the ranking. Preview only.
 */

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = <T,>(data: T) => ({ ok: true as const, data });
const param = (key: string): string | null => {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get(key) : null;
  } catch {
    return null;
  }
};

const TARGETS: ShareTarget[] = [
  {
    kind: 'class',
    spaceId: 'space-batch-b',
    name: 'Batch B',
    members: 62,
    faces: [
      { initials: 'RM', bg: '#ECEBFF', fg: '#3F44B8' },
      { initials: 'FA', bg: '#EAF8F2', fg: '#147A52' },
      { initials: 'KS', bg: '#E1EEFF', fg: '#2B5FB0' },
    ],
  },
  { kind: 'class', spaceId: 'space-mbbs-1', name: 'MBBS 1st year', members: 148, faces: [] },
  {
    kind: 'group',
    spaceId: 'grp-anatomy',
    name: 'Anatomy squad',
    members: 6,
    faces: [
      { initials: 'AK', bg: '#EAF8F2', fg: '#147A52' },
      { initials: 'BA', bg: '#FDE6EF', fg: '#A33461' },
    ],
  },
];

const PEOPLE: [string, string, string, string][] = [
  ['Fatima Ansari', 'FA', '#EAF8F2', '#147A52'],
  ['Kabir Shah', 'KS', '#E1EEFF', '#2B5FB0'],
  ['Meera Rao', 'MR', '#FDE6EF', '#A33461'],
  ['Ayesha Khan', 'AK', '#FFF1CC', '#8A6A00'],
  ['Rohan Mehta', 'RM', '#ECEBFF', '#3F44B8'],
  ['Arjun Pillai', 'AP', '#F1EFF5', '#4A4757'],
  ['Zara Qureshi', 'ZQ', '#FFE8D9', '#A8501A'],
  ['Imran Sayed', 'IS', '#EAF8F2', '#147A52'],
  ['Priya Nair', 'PN', '#FDE6EF', '#A33461'],
  ['Dev Joshi', 'DJ', '#E1EEFF', '#2B5FB0'],
  ['Sana Iqbal', 'SI', '#FFF1CC', '#8A6A00'],
  ['Kunal Das', 'KD', '#ECEBFF', '#3F44B8'],
  ['Nikhil Rane', 'NR', '#F1EFF5', '#4A4757'],
  ['Anya Gupta', 'AG', '#FFE8D9', '#A8501A'],
  ['Rahul Verma', 'RV', '#EAF8F2', '#147A52'],
  ['Nisha Kulkarni', 'NK', '#E1EEFF', '#2B5FB0'],
  ['Omar Siddiqui', 'OS', '#FDE6EF', '#A33461'],
  ['Tanvi Desai', 'TD', '#FFF1CC', '#8A6A00'],
  ['Vikram Singh', 'VS', '#ECEBFF', '#3F44B8'],
  ['Hina Shaikh', 'HS', '#F1EFF5', '#4A4757'],
  ['Aditya Bose', 'AB', '#FFE8D9', '#A8501A'],
  ['Ritu Malhotra', 'RM', '#EAF8F2', '#147A52'],
  ['Faizan Ali', 'FA', '#E1EEFF', '#2B5FB0'],
  ['Sneha Patil', 'SP', '#FDE6EF', '#A33461'],
  ['Yash Thakur', 'YT', '#FFF1CC', '#8A6A00'],
  ['Mariam Begum', 'MB', '#ECEBFF', '#3F44B8'],
  ['Karan Gill', 'KG', '#F1EFF5', '#4A4757'],
  ['Pooja Menon', 'PM', '#FFE8D9', '#A8501A'],
  ['Irfan Lone', 'IL', '#EAF8F2', '#147A52'],
  ['Divya Reddy', 'DR', '#E1EEFF', '#2B5FB0'],
];

// First tries: [person, score, m:ss, tries]. Ayesha's 7 in 5:12 is the result she shared from.
const PECTORAL: [number, number, string, number][] = [
  [0, 9, '4:05', 1],
  [1, 9, '5:30', 1],
  [2, 8, '4:20', 1],
  [3, 7, '5:12', 1],
  [4, 7, '6:02', 2],
  [5, 6, '5:50', 1],
  [6, 6, '6:40', 1],
  [7, 6, '7:05', 1],
  [8, 5, '5:35', 1],
  [9, 5, '6:10', 3],
  [10, 5, '7:22', 1],
  [11, 4, '6:48', 1],
  [12, 4, '7:30', 1],
  [13, 3, '7:58', 1],
];

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const ms = (t: string) => {
  const [m, s] = t.split(':').map(Number);
  return (m * 60 + s) * 1000;
};

/** Your first try on a set, once you've played it in the preview. */
const mine: Record<string, { score: number; total: number; durationMs: number; tries: number }> = {
  'shared-blood': { score: 9, total: 10, durationMs: ms('4:12'), tries: 1 },
};

function board(quizId: string): LeaderRow[] {
  const base =
    quizId === 'shared-blood'
      ? // Thirty took it: one 10/10, then you (9 in 4:12), then the rest.
        Array.from({ length: 30 }, (_, i) => [i, i === 0 ? 10 : Math.max(2, 9 - Math.floor(i / 3)), clock(270 + i * 13), 1] as [number, number, string, number])
      : PECTORAL;
  const rows = base.map(([who, score, t, tries]) => {
    const [name, initials, bg, fg] = PEOPLE[who];
    return { userId: `p-${quizId}-${who}-${t}`, name, initials, avatarBg: bg, avatarFg: fg, score, total: 10, durationMs: ms(t), attempts: tries, rank: 0, isMe: false };
  });
  const me = mine[quizId];
  if (me) {
    rows.push({ userId: PREVIEW_USER_ID, name: 'Sk Rahman', initials: 'SK', avatarBg: '#EDE7FF', avatarFg: '#6D4AFF', score: me.score, total: me.total, durationMs: me.durationMs, attempts: me.tries, rank: 0, isMe: true });
  }
  rows.sort((a, b) => b.score - a.score || a.durationMs - b.durationMs);
  let rank = 0;
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    if (!prev || prev.score !== r.score || prev.durationMs !== r.durationMs) rank = i + 1;
    r.rank = rank;
  });
  return rows;
}

function setOf(quizId: string): SharedSet {
  const rows = board(quizId);
  const me = rows.find((r) => r.isMe);
  const blood = quizId === 'shared-blood';
  return {
    quizId,
    title: blood ? 'Blood groups' : 'Pectoral region',
    subject: blood ? 'Physiology' : 'Anatomy',
    difficulty: 'medium',
    questionCount: 10,
    sharerId: blood ? 'p-rohan' : 'p-ayesha',
    sharerName: blood ? 'Rohan Mehta' : 'Ayesha Khan',
    spaceId: 'space-batch-b',
    spaceName: 'Batch B',
    spaceSize: 62,
    sharedAt: new Date(Date.now() - (blood ? 26 : 2) * 3600_000).toISOString(),
    took: rows.length,
    best: rows.length ? Math.max(...rows.map((r) => r.score)) : null,
    myScore: me?.score ?? null,
    myRank: me?.rank ?? null,
    mine: false,
  };
}

/** The boards' ten Pectoral questions (3 Remember, 4 Understand, 3 Apply), each wrong option's slip on the option after the right one. */
const LEVELS = ['remember', 'remember', 'remember', 'understand', 'understand', 'understand', 'understand', 'apply', 'apply', 'apply'] as const;
const QUESTIONS: ExtractedQuestion[] = POOL.map((q, i) => {
  const slips = q.choices.map((_, k) => (k === (q.correctIndex + 1) % q.choices.length ? q.slip : ''));
  const sourceLabel = `Anatomy · p. ${q.page}`;
  return {
    id: `shared-q${i + 1}`,
    prompt: q.prompt,
    choices: q.choices,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    kind: 'single',
    level: LEVELS[i] ?? null,
    detail: { slips, sourceLabel },
    sourceLabel,
  };
});

let installed = false;

export function installShareFixtures() {
  if (installed) return;
  installed = true;
  sharedSetDevOverrides.targets = async () => {
    await wait(300);
    return ok(param('classes') === 'none' ? [] : TARGETS);
  };
  sharedSetDevOverrides.list = async () => {
    await wait(300);
    return ok(param('shared') === 'none' ? [] : [setOf('shared-pectoral'), setOf('shared-blood')]);
  };
  sharedSetDevOverrides.open = async (quizId) => {
    await wait(400);
    return ok(setOf(quizId));
  };
  sharedSetDevOverrides.share = async () => {
    await wait(900);
    return ok({ quizId: 'shared-mine', code: 'K7QP3M' });
  };
  sharedSetDevOverrides.ranking = async (quizId) => {
    await wait(350);
    return board(quizId);
  };
  sharedSetDevOverrides.questions = async () => {
    await wait(500);
    return QUESTIONS;
  };
  sharedSetDevOverrides.attempt = (quizId, score, total, durationMs) => {
    const had = mine[quizId];
    mine[quizId] = had ? { ...had, tries: had.tries + 1 } : { score, total, durationMs, tries: 1 };
  };
}

/** ?shared=pectoral|blood on web: opens that set, inside the preview's NavigationProvider. */
export function SharePreviewStart() {
  const { openPack } = useNavigation();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const which = param('shared');
    if (which === 'pectoral' || which === 'blood') openPack({ name: 'sharedSet', quizId: `shared-${which}` });
  }, [openPack]);
  return null;
}
