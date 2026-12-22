import type { PackTopic } from './studyPack';

/**
 * Books, syllabus, "what did you learn today" and today's pack, opened over
 * the tabs with `useNavigation().openPack(route)` (state/NavigationProvider)
 * and drawn by screens/BooksScreen and screens/PackScreen.
 */
export type PackRoute =
  /** BBooks: the books, and the syllabus card. */
  | { name: 'books' }
  /** FBook: one book's chapters. */
  | { name: 'book'; bookId: string }
  /** LRevise: one learned chapter of a book (Notes, Revise, MCQs, Written). Back returns to the book. */
  | { name: 'chapter'; bookId: string; chapterId: string; tab?: 'notes' | 'revise' | 'mcq' | 'written' }
  /** KReader: the book itself, open where the student left off. */
  | { name: 'reader'; bookId: string }
  /** FSyllabus: add (or redo) the syllabus. */
  | { name: 'syllabus' }
  /** A first-day MBBS, BAMS or BHMS student: the year, then its ready syllabus (CourseSyllabus). */
  | { name: 'courseSyllabus' }
  /** The Syllabus page: subjects, units with ticks, a unit's topics. */
  | { name: 'mySyllabus' }
  /** Add a book from a PDF or photos. `opened`: with the PDF opened from another app (state/openedPdf). */
  | { name: 'addBook'; opened?: boolean }
  /** BLearned: what did you learn today. `back`: where closing returns to. */
  | { name: 'learned'; back?: PackRoute }
  /**
   * BPack: today's pack. With `packId` that pack; with `topics` a new pack
   * on them (a chapter's play button); with neither, today's pack, or
   * BLearned when there is none yet. `step` opens a part straight away.
   */
  | {
      name: 'pack';
      packId?: string;
      topics?: PackTopic[];
      step?: 'notes' | 'mcq' | 'written' | 'done';
      /** Where closing returns to (the book whose chapter was played). */
      back?: PackRoute;
    }
  /** A set shared with your class or by a friend's code (migration 0042): start, play, the ranking. `back`: where closing returns to (a group's chat). */
  | { name: 'sharedSet'; quizId: string; back?: PackRoute }
  /** Study groups (migration 0043). `join`: a code from an invite link, to show before joining. */
  | { name: 'groups'; join?: string }
  /** One study group's chat. */
  | { name: 'group'; groupId: string }
  /** The Study tab's Tricks tile: every memory trick, one card at a time (board PrepTrick). */
  | { name: 'tricks' };

export function isBooksRoute(r: PackRoute): boolean {
  return (
    r.name === 'books' ||
    r.name === 'book' ||
    r.name === 'chapter' ||
    r.name === 'reader' ||
    r.name === 'syllabus' ||
    r.name === 'mySyllabus' ||
    r.name === 'addBook'
  );
}
