import { QuizSummary } from '../../state/studyQuiz';
import { formatMarks, SECONDS_PER_MARK, WrittenSummary } from '../../state/writtenQuiz';
import { look } from '../../theme';

/**
 * Board RStudy shows "chapters": the MCQ quiz, the written answers and the
 * points to remember made from the same material, together. The app stores
 * them as separate rows, so a chapter is put together here on the phone:
 * an MCQ quiz carries its own notes, and quizzes with the same title (a
 * written set and its ": missed" practice included) share one chapter.
 * Nothing is stored; this is only how the list is drawn.
 */

export type ChapterPart =
  | { kind: 'notes'; quiz: QuizSummary }
  | { kind: 'mcq'; quiz: QuizSummary }
  | { kind: 'written'; written: WrittenSummary };

/** One colour per chapter (RStudy: lavender, blush, butter), kept by its title. */
export type ChapterTint = { card: string; icon: string; deco: string };

const TINTS: ChapterTint[] = [
  { card: look.lavender, icon: '#5A5FD8', deco: '#3B3FB8' },
  { card: look.blush, icon: '#C2457A', deco: '#A3305F' },
  { card: look.butter, icon: '#9A6400', deco: '#9A6400' },
  { card: look.mintPale, icon: look.mintInk, deco: look.mintInk },
  { card: look.sky, icon: look.skyInk, deco: look.skyInk },
];

export type Chapter = {
  key: string;
  title: string;
  mcq: QuizSummary[];
  written: WrittenSummary[];
  /** The MCQ quiz whose points to remember the chapter shows. */
  notesFrom: QuizSummary | null;
  tint: ChapterTint;
  /** Every quiz in it is a friend's (joined with a code). */
  friends: boolean;
};

export type ChapterFilter = 'all' | 'mcq' | 'written' | 'notes';

/** What a chapter can hold; each has its own colour and icon (kindLook). */
export type ChapterKind = 'mcq' | 'written' | 'notes';

const MISSED = /:\s*missed$/i;

export function chapterKey(title: string): string {
  return title.trim().replace(MISSED, '').replace(/\s+/g, ' ').toLowerCase();
}

function tintFor(key: string): ChapterTint {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length];
}

/**
 * Quizzes first, then written-only chapters (the rows carry no dates to
 * interleave them by). Chapters made or opened this session (`recent`,
 * newest first) move to the top.
 */
export function buildChapters(quizzes: QuizSummary[], written: WrittenSummary[], recent: string[]): Chapter[] {
  const map = new Map<string, Chapter>();
  function get(title: string): Chapter {
    const key = chapterKey(title);
    let ch = map.get(key);
    if (!ch) {
      ch = {
        key,
        title: title.trim().replace(MISSED, '') || title,
        mcq: [],
        written: [],
        notesFrom: null,
        tint: tintFor(key),
        friends: true,
      };
      map.set(key, ch);
    }
    return ch;
  }
  for (const q of quizzes) {
    const ch = get(q.title);
    ch.mcq.push(q);
    if (!q.joined) ch.friends = false;
    if (!ch.notesFrom && q.noteCount > 0) ch.notesFrom = q;
  }
  for (const w of written) {
    const ch = get(w.title);
    ch.written.push(w);
    ch.friends = false;
  }
  const all = [...map.values()];
  const rank = (c: Chapter) => {
    const i = recent.indexOf(c.key);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  return all
    .map((c, i) => ({ c, i }))
    .sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i)
    .map(({ c }) => c);
}

export function matchesFilter(ch: Chapter, filter: ChapterFilter): boolean {
  if (filter === 'mcq') return ch.mcq.length > 0;
  if (filter === 'written') return ch.written.length > 0;
  if (filter === 'notes') return ch.notesFrom !== null;
  return true;
}

/** "MCQ · Written · Notes" */
export function kindsLine(ch: Chapter): string {
  const parts: string[] = [];
  if (ch.friends) parts.push("Friend's");
  if (ch.mcq.length) parts.push('MCQ');
  if (ch.written.length) parts.push('Written');
  if (ch.notesFrom) parts.push('Notes');
  return parts.join(' · ');
}

/** The kinds a chapter holds, in the list's order: MCQ, Written, Notes. */
export function chapterKinds(ch: Chapter): ChapterKind[] {
  const kinds: ChapterKind[] = [];
  if (ch.mcq.length) kinds.push('mcq');
  if (ch.written.length) kinds.push('written');
  if (ch.notesFrom) kinds.push('notes');
  return kinds;
}

/**
 * The card's score: the first MCQ tried, else the first written set tried.
 * `only` keeps to one kind (the list filtered to MCQ or Written).
 */
export function chapterBest(ch: Chapter, only?: 'mcq' | 'written'): { got: number; outOf: number; label: string } | null {
  if (only !== 'written') {
    const q = ch.mcq.find((x) => x.bestScore != null);
    if (q && q.bestScore != null) return { got: q.bestScore, outOf: q.questionCount, label: `${q.bestScore}/${q.questionCount}` };
  }
  if (only !== 'mcq') {
    const w = ch.written.find((x) => x.bestMarks != null);
    if (w && w.bestMarks != null) {
      return { got: w.bestMarks, outOf: w.totalMarks, label: `${formatMarks(w.bestMarks)}/${w.totalMarks}` };
    }
  }
  return null;
}

export function chapterParts(ch: Chapter): ChapterPart[] {
  const parts: ChapterPart[] = [];
  if (ch.notesFrom) parts.push({ kind: 'notes', quiz: ch.notesFrom });
  for (const q of ch.mcq) parts.push({ kind: 'mcq', quiz: q });
  for (const w of ch.written) parts.push({ kind: 'written', written: w });
  return parts;
}

export function partKey(p: ChapterPart): string {
  return p.kind === 'written' ? `w-${p.written.id}` : `${p.kind}-${p.quiz.id}`;
}

/** Tried at least once (notes keep no record, so they never count as done). */
export function partDone(p: ChapterPart): boolean {
  if (p.kind === 'mcq') return p.quiz.bestScore != null;
  if (p.kind === 'written') return p.written.bestMarks != null;
  return false;
}

function partShare(p: ChapterPart): number {
  if (p.kind === 'mcq') return p.quiz.questionCount > 0 ? (p.quiz.bestScore ?? 0) / p.quiz.questionCount : 1;
  if (p.kind === 'written') return p.written.totalMarks > 0 ? (p.written.bestMarks ?? 0) / p.written.totalMarks : 1;
  return 1;
}

/** What "Continue" opens: the first quiz not tried yet, else the one with the lowest best. */
export function nextPart(parts: ChapterPart[]): ChapterPart | null {
  const quizzes = parts.filter((p) => p.kind !== 'notes');
  const fresh = quizzes.find((p) => !partDone(p));
  if (fresh) return fresh;
  if (quizzes.length === 0) return parts[0] ?? null;
  return quizzes.reduce((low, p) => (partShare(p) < partShare(low) ? p : low), quizzes[0]);
}

/** The row's title and the grey line under it. */
export function partText(p: ChapterPart, ch: Chapter): { title: string; sub: string } {
  if (p.kind === 'notes') {
    const n = p.quiz.noteCount;
    return { title: 'Points to remember', sub: `${n} ${n === 1 ? 'card' : 'cards'}` };
  }
  if (p.kind === 'mcq') {
    const q = p.quiz;
    const many = ch.mcq.length > 1;
    const level = q.difficulty.charAt(0).toUpperCase() + q.difficulty.slice(1);
    const title = q.joined ? "Friend's MCQ quiz" : many ? `MCQ quiz · ${level}` : 'MCQ quiz';
    const tail = q.bestScore != null ? `best ${q.bestScore}/${q.questionCount}` : level;
    return { title, sub: `${q.questionCount} questions · ${tail}` };
  }
  const w = p.written;
  const minutes = Math.max(1, Math.round((w.totalMarks * SECONDS_PER_MARK) / 60));
  const title = MISSED.test(w.title.trim()) ? 'Practise what I missed' : 'Written answers';
  const tail = w.bestMarks != null ? `best ${formatMarks(w.bestMarks)}/${w.totalMarks}` : `about ${minutes} min`;
  return { title, sub: `${w.questionCount} questions · ${tail}` };
}
