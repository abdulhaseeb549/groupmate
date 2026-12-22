import { useSyncExternalStore } from 'react';
import { bookFiles } from '../utils/bookFiles';
import { pdfReader, ReaderInfo, ReadScan } from '../utils/pdfReader/reader';
import { shrinkPhoto } from '../utils/photoShrink';
import { Book, booksApi, PHOTO_PAGES_PER_CALL } from './books';
import { fail, Result } from './studyCall';
import type { StudyMaterial } from './studyQuiz';

/**
 * Getting a book's pages read (22 Dec). A book used to say "Reading" for as
 * long as one of its pages had no text, even when nothing was reading it:
 * after a photo that couldn't be read, a lost connection, or the day's 150
 * photo pages. Reading now happens in one place, kept outside the screens, so
 * the book's page and the shelf know whether a book is being read this
 * moment, or stopped, and why. Try again sends only the pages still missing,
 * from the photos or the PDF kept on this phone.
 */

export type ReadStop =
  /** A page was looked at and couldn't be read. */
  | 'unreadable'
  /** Today's photo pages are used up (read-study: 150 a day). */
  | 'cap'
  | 'offline'
  /** This phone has no copy of the photos or the PDF. */
  | 'no_copy'
  | 'other';

export type ReadRun = {
  running: boolean;
  /** Pages in, of the whole book. */
  done: number;
  total: number;
  /** Why it stopped with pages still missing; null while running and once every page is in. */
  stop: ReadStop | null;
};

/** `read-study` needs this many pages before it can split a book into chapters. */
export const CHAPTER_PAGES = 3;
/** Text pages read per reader call. */
const TEXT_CHUNK = 25;
/** Most pages of a book one set of questions is made from, and most photos in it. */
const QUESTION_PAGES = 120;
const QUESTION_PHOTOS = 8;
/** Less text than this on a page is a page of pictures: its photo is sent instead. */
const THIN_PAGE = 40;

type BookRef = Pick<Book, 'id' | 'source' | 'pageCount' | 'pagesRead'>;

/* ------------------------------------------------------------------ */
/* What is being read right now                                        */
/* ------------------------------------------------------------------ */

let runs: ReadonlyMap<string, ReadRun> = new Map();
const watchers = new Set<() => void>();

function setRun(bookId: string, run: ReadRun) {
  const next = new Map(runs);
  next.set(bookId, run);
  runs = next;
  watchers.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
  };
}

/** Every book read since the app opened, by id. */
export function useReadRuns(): ReadonlyMap<string, ReadRun> {
  const now = () => runs;
  return useSyncExternalStore(subscribe, now, now);
}

export type BookReading =
  | { kind: 'ready' }
  | { kind: 'running'; done: number; total: number }
  /** Nothing is reading it and pages are missing. `stop` is null when it stopped before the app was last opened. */
  | { kind: 'stopped'; total: number; missing: number; stop: ReadStop | null };

/** Where a book's reading stands. The saved row alone can't tell "being read" from "stopped". */
export function bookReading(book: Pick<Book, 'pageCount' | 'pagesRead' | 'status'>, run: ReadRun | undefined): BookReading {
  if (run?.running) return { kind: 'running', done: run.done, total: run.total };
  const done = Math.max(book.pagesRead, run?.done ?? 0);
  if (book.status === 'ready' || done >= book.pageCount) return { kind: 'ready' };
  return { kind: 'stopped', total: book.pageCount, missing: book.pageCount - done, stop: run?.stop ?? null };
}

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

/** The page numbers with no text saved yet. */
export async function missingPages(book: BookRef): Promise<Result<number[]>> {
  const out = await booksApi.readPageNos(book.id, book.pageCount);
  if (!out.ok) return out;
  const have = new Set(out.data);
  return { ok: true, data: Array.from({ length: book.pageCount }, (_, i) => i + 1).filter((n) => !have.has(n)) };
}

function stopFor(code: string): ReadStop {
  if (code === 'cap' || code === 'unreadable') return code;
  return code === 'offline' || code === 'timeout' ? 'offline' : 'other';
}

/** Counts pages in as they land, so every screen shows the same number. */
function counter(book: BookRef, start: number) {
  let done = start;
  setRun(book.id, { running: true, done, total: book.pageCount, stop: null });
  return {
    add(n: number) {
      done = Math.min(book.pageCount, done + n);
      setRun(book.id, { running: true, done, total: book.pageCount, stop: null });
    },
    end(stop: ReadStop | null): ReadStop | null {
      const left = done < book.pageCount;
      const why = left ? stop ?? 'unreadable' : null;
      setRun(book.id, { running: false, done, total: book.pageCount, stop: why });
      return why;
    },
  };
}

type Counter = ReturnType<typeof counter>;

/** Photos (or scanned pages) to `read-study`, a few a call. A page it can't read doesn't stop the others. */
async function sendPhotos(
  bookId: string,
  pages: { page: number; load: () => Promise<string | null> }[],
  count: Counter
): Promise<ReadStop | null> {
  let stop: ReadStop | null = null;
  for (let i = 0; i < pages.length; i += PHOTO_PAGES_PER_CALL) {
    const batch: { page: number; data: string }[] = [];
    for (const p of pages.slice(i, i + PHOTO_PAGES_PER_CALL)) {
      const photo = await p.load();
      if (photo) batch.push({ page: p.page, data: (await shrinkPhoto(photo)) ?? photo });
      else stop = stop ?? 'no_copy';
    }
    if (batch.length === 0) continue;
    const read = await booksApi.readPhotos(bookId, batch);
    if (read.ok) {
      count.add(read.data.saved.length);
      if (read.data.missed.length > 0) stop = 'unreadable';
    } else {
      stop = stopFor(read.code);
      if (stop !== 'unreadable') return stop;
    }
  }
  return stop;
}

/** Page numbers in runs of neighbours, at most `size` long. */
function stretches(pages: number[], size: number): [number, number][] {
  const out: [number, number][] = [];
  for (const n of pages) {
    const last = out[out.length - 1];
    if (last && n === last[1] + 1 && n - last[0] < size) last[1] = n;
    else out.push([n, n]);
  }
  return out;
}

/** The PDF open in the reader: its text is read on the phone, its scanned pages on the server. */
async function sendPdf(bookId: string, info: ReaderInfo, pages: number[], count: Counter): Promise<ReadStop | null> {
  let stop: ReadStop | null = null;
  const inFile = pages.filter((n) => n <= info.pages);
  for (const [from, to] of stretches(inFile, info.scanned ? PHOTO_PAGES_PER_CALL : TEXT_CHUNK)) {
    const out = await pdfReader.extract(from, to, { maxScans: info.scanned ? PHOTO_PAGES_PER_CALL : 0, maxFigures: 0 });
    const got = new Map(out.pages.map((p) => [p.n, p.text]));
    // A page with no text in a text PDF is a blank one: it counts as read.
    const texts = info.scanned
      ? out.pages
      : Array.from({ length: to - from + 1 }, (_, i) => ({ n: from + i, text: got.get(from + i) ?? '' }));
    if (texts.length > 0) {
      const saved = await booksApi.savePageTexts(bookId, texts);
      if (!saved.ok) return stopFor(saved.code);
      count.add(texts.length);
    }
    if (info.scanned && out.scans.length > 0) {
      const why = await sendPhotos(bookId, out.scans.map((sc) => ({ page: sc.page, load: async () => sc.data })), count);
      if (why) stop = why;
      if (why && why !== 'unreadable') return why;
    }
  }
  return stop;
}

/** A book just added from photos: every page, from the photos picked. */
export async function readNewPhotos(book: BookRef, photos: { base64: string }[]): Promise<ReadStop | null> {
  const count = counter(book, 0);
  const pages = photos.map((p, i) => ({ page: i + 1, load: async () => p.base64 }));
  return count.end(await sendPhotos(book.id, pages, count).catch((): ReadStop => 'other'));
}

/** A book just added from the PDF now open in the reader. The reader is closed after. */
export async function readOpenPdf(book: BookRef, info: ReaderInfo): Promise<ReadStop | null> {
  const count = counter(book, 0);
  const pages = Array.from({ length: book.pageCount }, (_, i) => i + 1);
  const stop = await sendPdf(book.id, info, pages, count).catch((): ReadStop => 'other');
  pdfReader.close();
  return count.end(stop);
}

/** Try again: only the pages still missing, from the copy on this phone. */
export async function readMissing(book: BookRef): Promise<ReadStop | null> {
  if (runs.get(book.id)?.running) return null;
  setRun(book.id, { running: true, done: book.pagesRead, total: book.pageCount, stop: null });
  const missing = await missingPages(book);
  const count = counter(book, missing.ok ? book.pageCount - missing.data.length : book.pagesRead);
  if (!missing.ok) return count.end(stopFor(missing.code));
  if (missing.data.length === 0) return count.end(null);
  if (book.source === 'photos') {
    const pages = missing.data.map((n) => ({ page: n, load: () => bookFiles.photo(book.id, n) }));
    return count.end(await sendPhotos(book.id, pages, count).catch((): ReadStop => 'other'));
  }
  const file = await bookFiles.open(book.id, 'pdf', book.pageCount);
  if (file?.kind !== 'pdf') return count.end('no_copy');
  try {
    const info = await pdfReader.open(file.source);
    return count.end(await sendPdf(book.id, info, missing.data, count));
  } catch {
    return count.end('other');
  } finally {
    pdfReader.close();
  }
}

/* ------------------------------------------------------------------ */
/* Questions on the whole of a short book                              */
/* ------------------------------------------------------------------ */

/**
 * Questions straight from a book's pages, for a book with no chapters to pick
 * from (a page or two of notes). A page not read yet goes as its photo, so
 * the student gets their questions either way.
 */
export async function bookQuestions(book: BookRef): Promise<Result<{ material: StudyMaterial; count: number }>> {
  const to = Math.min(book.pageCount, QUESTION_PAGES);
  const texts = await booksApi.pageTexts(book.id, 1, to);
  if (!texts.ok) return texts;
  const pages = texts.data.filter((p) => p.text.trim().length >= THIN_PAGE);
  const have = new Set(pages.map((p) => p.n));
  const scans: ReadScan[] = [];
  if (book.source === 'photos') {
    for (let n = 1; n <= to && scans.length < QUESTION_PHOTOS; n++) {
      if (have.has(n)) continue;
      const photo = await bookFiles.photo(book.id, n);
      const small = photo ? await shrinkPhoto(photo) : null;
      if (small) scans.push({ page: n, data: small });
    }
  }
  const letters = pages.reduce((n, p) => n + p.text.trim().length, 0);
  if (scans.length === 0 && letters < 120) return fail("There isn't enough on these pages to make questions from.", 'no_material');
  const units = pages.length + scans.length;
  return {
    ok: true,
    data: { material: { from: 1, to, pages, scans, figures: [] }, count: units === 1 ? 5 : units <= 3 ? 10 : 15 },
  };
}
