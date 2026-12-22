import { Book, BookChapter, ChapterLearned } from '../../state/books';
import { ChapterNext } from '../../state/chapterPath';
import { mbbsTone, nmcSubjectCode } from '../../state/mbbs';
import { ChapterRevision } from '../../state/revision';
import { shortDate } from '../../state/studyCall';
import { look } from '../../theme';

/**
 * Where a chapter of a book stands (boards LBook, LRevise): learned or not,
 * learned today, a revision due today, or revised; part-way through it, the
 * day that comes next ("Day 2 of 3").
 */

export type ChapterStatus = {
  /** due: a revision is due · fresh: learned today · learned: learned, nothing due · open: not learned yet. */
  kind: 'due' | 'fresh' | 'learned' | 'open';
  learned: ChapterLearned | null;
  revision: ChapterRevision | null;
  /** Part-way through it: the next day's pages. */
  next: ChapterNext | null;
  /** "p. 45–58 · Revise today" */
  meta: string;
};

/** "p. 412–440", or "p. 412" for one page; "" when the pages aren't known. */
export function pagesLabel(from: number | null, to: number | null): string {
  if (!from) return '';
  return to && to > from ? `p. ${from}–${to}` : `p. ${from}`;
}

export function chapterStatus(
  c: BookChapter,
  learned: ChapterLearned | null | undefined,
  revision: ChapterRevision | null | undefined,
  going?: ChapterNext | null
): ChapterStatus {
  const where = pagesLabel(c.pageFrom, c.pageTo) || (c.unitNo ? `Unit ${c.unitNo}` : '');
  const join = (state: string | null) => [where, state].filter(Boolean).join(' · ');
  const next = going ?? null;
  if (!learned) return { kind: 'open', learned: null, revision: null, next, meta: join(next && next.of > 1 ? `Day ${next.no} of ${next.of}` : null) };
  const r = revision ?? null;
  if (r?.due) return { kind: 'due', learned, revision: r, next, meta: join('Revise today') };
  if (r?.learnedToday) return { kind: 'fresh', learned, revision: r, next, meta: join('Learned today') };
  return {
    kind: 'learned',
    learned,
    revision: r,
    next,
    meta: join(r && r.doneCount > 0 ? 'Revised' : `Learned ${shortDate(learned.learnedOn)}`),
  };
}

/** "BD Chaurasia Vol 1" → name "BD Chaurasia", volume "Vol 1". */
export function splitVolume(title: string): { name: string; volume: string | null } {
  const m = title.match(/^(.*?)[\s,·-]*\b(vol(?:ume)?\.?\s*(\d+|[ivx]+))\b(.*)$/i);
  if (!m || !m[1].trim()) return { name: title, volume: null };
  const rest = m[4].replace(/^[\s,·:-]+/, '').trim();
  return { name: [m[1].trim(), rest].filter(Boolean).join(' '), volume: `Vol ${m[3].toUpperCase()}` };
}

/** The book's colours: its MBBS subject's (Anatomy pink…), else lavender. */
export function bookTone(book: Pick<Book, 'subjectName'>): { strong: string; pale: string; ink: string } {
  return mbbsTone({ name: book.subjectName }) ?? { strong: look.periwinkle, pale: look.lavender, ink: look.lavenderInk };
}

export function bookSubjectCode(book: Pick<Book, 'subjectName'>): string | null {
  return nmcSubjectCode({ name: book.subjectName });
}
