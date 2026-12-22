import { supabase } from '../lib/supabase';
import { chapterPlace, ChapterNext, partDays } from './chapterPath';
import { callFn, fail, localIso, query, Result } from './studyCall';
import type { PackTopic } from './studyPack';

/**
 * The student's own books (migration 0032). A PDF with a text layer is read
 * on the phone and its pages saved straight into `book_pages`; scans and
 * photos go through `read-study` `pages`, six at a time. Once the pages are
 * in, `read-study` `chapters` finds the chapters, saved as `book_chapters`.
 *
 * A book's text belongs to its publisher: it stays in the uploader's own
 * rows and is never shared.
 */

export type BookKind = 'textbook' | 'notes' | 'question_bank' | 'other';
export type BookState = 'reading' | 'ready' | 'failed';

export type Book = {
  id: string;
  subjectId: string | null;
  subjectName: string | null;
  title: string;
  kind: BookKind;
  pageCount: number;
  pagesRead: number;
  status: BookState;
  source: 'pdf' | 'photos';
  chapterCount: number;
};

export type BookChapter = {
  id: string;
  position: number;
  title: string;
  pageFrom: number | null;
  pageTo: number | null;
  unitId: string | null;
  /** 1-based place of its unit in the subject's syllabus. */
  unitNo: number | null;
  /** The day its unit was finished (done, or every topic learned); outside the syllabus, the day a pack on it was finished. */
  doneOn: string | null;
};

/**
 * When a chapter was learned (board LBook): its first finished pack, found
 * by the chapter's unit, its title, or its pages in the book. A chapter whose
 * unit was ticked off with no pack has `packId` null and its done day.
 */
export type ChapterLearned = {
  packId: string | null;
  learnedOn: string;
  /** A chapter gone through over several days: every day's pack, in order (its notes). */
  packIds?: string[];
};

/** Where the chapters of a book stand, per chapter id: learned, and what comes next in a started one. */
export type ChapterPlaces = { learned: Record<string, ChapterLearned>; next: Record<string, ChapterNext> };

/** The chapter to go on with today: its topic for `start`, and its next pages. */
export type NextUp = { topic: PackTopic; from: number; to: number };

function sameTitle(a: unknown, b: string): boolean {
  return typeof a === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();
}

export type FoundChapters = {
  chapters: { position: number; title: string; pageFrom: number | null; pageTo: number | null; unitId: string | null }[];
  unplaced: string[];
  note: string | null;
};

/** Pages a `pages` call takes, and the most text one page row holds. */
export const PHOTO_PAGES_PER_CALL = 6;
const PAGE_TEXT_LIMIT = 15_000;
/** A chapter left alone this long isn't offered as today's any more. */
const NEXT_UP_DAYS = 30;

function toBook(r: any): Book {
  const chapters = Array.isArray(r.book_chapters) ? r.book_chapters[0]?.count ?? 0 : 0;
  return {
    id: r.id,
    subjectId: r.subject_id ?? null,
    subjectName: r.subjects?.name ?? null,
    title: r.title,
    kind: r.kind ?? 'textbook',
    pageCount: r.page_count ?? 0,
    pagesRead: r.pages_read ?? 0,
    status: r.status ?? 'reading',
    source: r.source ?? 'pdf',
    chapterCount: chapters,
  };
}

const BOOK_COLUMNS =
  'id, subject_id, title, kind, page_count, pages_read, status, source, created_at, subjects(name), book_chapters(count)';

export const booksApi = {
  async list(): Promise<Result<Book[]>> {
    const out = await query<any[]>(() => supabase.from('books').select(BOOK_COLUMNS).order('created_at'));
    if (!out.ok) return out;
    return { ok: true, data: (out.data ?? []).map(toBook) };
  },

  async get(id: string): Promise<Result<Book>> {
    const out = await query<any>(() => supabase.from('books').select(BOOK_COLUMNS).eq('id', id).single());
    if (!out.ok) return out;
    return { ok: true, data: toBook(out.data) };
  },

  async create(input: {
    title: string;
    subjectId: string | null;
    kind: BookKind;
    pageCount: number;
    source: 'pdf' | 'photos';
  }): Promise<Result<Book>> {
    const out = await query<any>(() =>
      supabase
        .from('books')
        .insert({
          title: input.title.slice(0, 200),
          subject_id: input.subjectId,
          kind: input.kind,
          page_count: Math.max(1, Math.min(3000, input.pageCount)),
          source: input.source,
        })
        .select(BOOK_COLUMNS)
        .single()
    );
    if (!out.ok) {
      // The books_limit trigger: 40 books a student.
      if (/limit|40/i.test(out.error)) return fail('You have 40 books already. Remove one to add another.', 'input');
      return out;
    }
    return { ok: true, data: toBook(out.data) };
  },

  /** Text read on the phone from a PDF's text layer: no AI, no cap. */
  async savePageTexts(bookId: string, pages: { n: number; text: string }[]): Promise<Result<number>> {
    // Blank pages are saved too: the book is "ready" once every page is in.
    const rows = pages.map((p) => ({ book_id: bookId, page_no: p.n, text: p.text.slice(0, PAGE_TEXT_LIMIT), read_by: 'text' }));
    if (rows.length === 0) return { ok: true, data: 0 };
    const out = await query(() => supabase.from('book_pages').upsert(rows, { onConflict: 'book_id,page_no' }));
    if (!out.ok) return out;
    return { ok: true, data: rows.length };
  },

  /** The page numbers whose text is saved. */
  async readPageNos(bookId: string, pageCount: number): Promise<Result<number[]>> {
    const have: number[] = [];
    for (let from = 0; from < pageCount; from += 1000) {
      const out = await query<{ page_no: number }[]>(() =>
        supabase.from('book_pages').select('page_no').eq('book_id', bookId).order('page_no').range(from, from + 999)
      );
      if (!out.ok) return out;
      have.push(...(out.data ?? []).map((r) => r.page_no));
      if ((out.data ?? []).length < 1000) break;
    }
    return { ok: true, data: have };
  },

  /** Scanned pages or photos (JPEG base64), at most PHOTO_PAGES_PER_CALL. Counts against 150 pages a day. */
  async readPhotos(
    bookId: string,
    pages: { page: number; data: string }[]
  ): Promise<Result<{ saved: number[]; missed: number[]; pagesRead: number; status: BookState }>> {
    const out = await callFn<{ saved: number[]; missed: number[]; book: { pages_read: number; page_count: number; status: BookState } }>(
      'read-study',
      { action: 'pages', bookId, pages: pages.slice(0, PHOTO_PAGES_PER_CALL) }
    );
    if (!out.ok) return out;
    return {
      ok: true,
      data: {
        saved: out.data.saved ?? [],
        missed: out.data.missed ?? [],
        pagesRead: out.data.book?.pages_read ?? 0,
        status: out.data.book?.status ?? 'reading',
      },
    };
  },

  /** Asks `read-study` for the chapters, then saves them in place of any found before. */
  async findChapters(bookId: string): Promise<Result<FoundChapters>> {
    const out = await callFn<FoundChapters>('read-study', { action: 'chapters', bookId });
    if (!out.ok) return out;
    const chapters = Array.isArray(out.data.chapters) ? out.data.chapters : [];
    const del = await query(() => supabase.from('book_chapters').delete().eq('book_id', bookId));
    if (!del.ok) return del;
    if (chapters.length > 0) {
      const ins = await query(() =>
        supabase.from('book_chapters').insert(
          chapters.map((c, i) => ({
            book_id: bookId,
            position: c.position ?? i + 1,
            title: c.title,
            page_from: c.pageFrom,
            page_to: c.pageTo,
            unit_id: c.unitId,
          }))
        )
      );
      if (!ins.ok) return ins;
    }
    return { ok: true, data: { chapters, unplaced: out.data.unplaced ?? [], note: out.data.note ?? null } };
  },

  async chapters(book: Pick<Book, 'id' | 'subjectId'>): Promise<Result<BookChapter[]>> {
    const rows = await query<any[]>(() =>
      supabase
        .from('book_chapters')
        .select('id, position, title, page_from, page_to, unit_id')
        .eq('book_id', book.id)
        .order('position')
    );
    if (!rows.ok) return rows;
    const unitIds = [...new Set((rows.data ?? []).map((r) => r.unit_id).filter(Boolean))] as string[];
    let units: any[] = [];
    if (unitIds.length > 0) {
      const u = await query<any[]>(() => {
        const q = supabase.from('syllabus_units').select('id, subject_id, position, done_at, syllabus_topics(learned_on)');
        return book.subjectId ? q.eq('subject_id', book.subjectId).order('position') : q.in('id', unitIds).order('position');
      });
      if (!u.ok) return u;
      units = u.data ?? [];
    }
    const byId = new Map(units.map((u, i) => [u.id as string, { u, no: i + 1 }]));
    // A chapter outside the syllabus has no unit to finish: it is done once a
    // finished pack was made from it (the play row's topic is the chapter title)
    // or read its pages.
    let packs: { done: string; titles: Set<string>; pages: number[] }[] = [];
    if ((rows.data ?? []).some((r) => !r.unit_id)) {
      const p = await query<any[]>(() =>
        supabase.from('daily_packs').select('id, topics, sources, done_at').not('done_at', 'is', null).order('done_at', { ascending: false }).limit(500)
      );
      if (p.ok) {
        // One day of a chapter isn't the chapter: `chapterPlaces` counts those.
        packs = (p.data ?? []).filter((r) => partDays(r).length === 0).map((r) => ({
          done: String(r.done_at).slice(0, 10),
          titles: new Set((Array.isArray(r.topics) ? r.topics : []).map((t: any) => String(t?.title ?? '').trim().toLowerCase())),
          pages: (Array.isArray(r.sources) ? r.sources : [])
            .filter((s: any) => s?.kind === 'book' && s.bookId === book.id && Array.isArray(s.pages))
            .flatMap((s: any) => s.pages as number[]),
        }));
      }
    }
    return {
      ok: true,
      data: (rows.data ?? []).map((r) => {
        const hit = r.unit_id ? byId.get(r.unit_id) : undefined;
        let doneOn: string | null = null;
        if (hit) {
          const topics: { learned_on: string | null }[] = hit.u.syllabus_topics ?? [];
          const allLearned = topics.length > 0 && topics.every((t) => !!t.learned_on);
          if (hit.u.done_at) doneOn = String(hit.u.done_at).slice(0, 10);
          else if (allLearned) doneOn = topics.map((t) => t.learned_on as string).sort().pop() ?? null;
        } else if (!r.unit_id) {
          const title = String(r.title ?? '').trim().toLowerCase();
          const from = r.page_from ?? null;
          const to = r.page_to ?? from;
          const pack = packs.find(
            (k) => k.titles.has(title) || (from != null && k.pages.some((n) => n >= from && n <= (to ?? from)))
          );
          doneOn = pack ? pack.done : null;
        }
        return {
          id: r.id,
          position: r.position,
          title: r.title,
          pageFrom: r.page_from ?? null,
          pageTo: r.page_to ?? null,
          unitId: r.unit_id ?? null,
          unitNo: hit ? hit.no : null,
          doneOn,
        };
      }),
    };
  },

  /**
   * Read only: where each chapter stands. A chapter gone through day by day
   * (state/chapterPath) is learned once its last pages are; before that it has
   * its next pages. Older packs took the whole chapter at once: the first
   * finished one on it counts (the same match as `chapters` above: its unit,
   * its title, or its pages). Chapters with no such pack but a done day get
   * that day.
   */
  async chapterPlaces(book: Pick<Book, 'id' | 'subjectId'>, chapters: BookChapter[]): Promise<Result<ChapterPlaces>> {
    const out: Record<string, ChapterLearned> = {};
    const next: Record<string, ChapterNext> = {};
    if (chapters.length === 0) return { ok: true, data: { learned: out, next } };
    const p = await query<any[]>(() =>
      supabase
        .from('daily_packs')
        .select('id, pack_on, created_at, status, title, topics, sources, done_at, mcq_total')
        .neq('status', 'failed')
        .order('pack_on', { ascending: false })
        .limit(500)
    );
    if (!p.ok) return p;
    const rows = (p.data ?? []).reverse();
    const days = rows.flatMap(partDays).filter((d) => d.bookId === book.id);
    const today = localIso();
    const packs = rows.filter((r) => r.done_at && partDays(r).length === 0).map((r) => ({
      id: String(r.id),
      on: String(r.pack_on ?? r.done_at).slice(0, 10),
      title: r.title,
      topics: (Array.isArray(r.topics) ? r.topics : []) as any[],
      book: (Array.isArray(r.sources) ? r.sources : []).filter((s: any) => s?.kind === 'book' && s.bookId === book.id) as any[],
    }));
    // A unit shared by two chapters of the book can't say which one was learned.
    const unitUse = new Map<string, number>();
    for (const c of chapters) if (c.unitId) unitUse.set(c.unitId, (unitUse.get(c.unitId) ?? 0) + 1);
    for (const c of chapters) {
      const unit = c.unitId && unitUse.get(c.unitId) === 1 ? c.unitId : null;
      const from = c.pageFrom;
      const to = c.pageTo ?? from;
      const hit = packs.find(
        (k) =>
          sameTitle(k.title, c.title) ||
          k.topics.some((t) => (unit && t?.unitId === unit) || sameTitle(t?.title, c.title)) ||
          k.book.some(
            (s) =>
              sameTitle(s.chapter, c.title) ||
              (from != null && Array.isArray(s.pages) && s.pages.some((n: number) => n >= from && n <= (to ?? from)))
          )
      );
      const place = chapterPlace(days, c.pageFrom, c.pageTo, today);
      if (place.next) next[c.id] = place.next;
      const learned = place.learned;
      if (learned) {
        // Learned before from an older pack: that day stays, so its revisions do too.
        const on = hit && hit.on < learned.on ? hit.on : learned.on;
        out[c.id] = { packId: learned.packIds[learned.packIds.length - 1], learnedOn: on, packIds: learned.packIds };
      } else if (hit) out[c.id] = { packId: hit.id, learnedOn: hit.on };
      else if (c.doneOn) out[c.id] = { packId: null, learnedOn: c.doneOn };
    }
    return { ok: true, data: { learned: out, next } };
  },

  /** The chapter the student is part-way through, the one studied last first; null when there is none. */
  async nextUp(): Promise<Result<NextUp | null>> {
    const since = localIso(new Date(Date.now() - NEXT_UP_DAYS * 86_400_000));
    const p = await query<any[]>(() =>
      supabase
        .from('daily_packs')
        .select('id, pack_on, created_at, status, sources, done_at, mcq_total')
        .neq('status', 'failed')
        .gte('pack_on', since)
        .order('pack_on', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100)
    );
    if (!p.ok) return p;
    const days = (p.data ?? []).flatMap(partDays);
    if (days.length === 0) return { ok: true, data: null };
    const books = [...new Set(days.map((d) => d.bookId))].slice(0, 5);
    const c = await query<any[]>(() =>
      supabase.from('book_chapters').select('id, book_id, title, page_from, page_to, unit_id, books!inner(subject_id)').in('book_id', books)
    );
    if (!c.ok) return c;
    const today = localIso();
    const seen = new Set<string>();
    for (const d of days) {
      const ch = (c.data ?? []).find((r) => r.book_id === d.bookId && r.page_from != null && d.part.from >= r.page_from && d.part.to <= (r.page_to ?? r.page_from));
      if (!ch || seen.has(ch.id)) continue;
      seen.add(ch.id);
      const next = chapterPlace(days.filter((x) => x.bookId === d.bookId), ch.page_from, ch.page_to, today).next;
      if (!next) continue;
      const own = Array.isArray(ch.books) ? ch.books[0] : ch.books;
      return {
        ok: true,
        data: {
          topic: { title: ch.title, subjectId: own?.subject_id ?? null, unitId: ch.unit_id ?? null, bookId: ch.book_id, chapterId: ch.id },
          from: next.from,
          to: next.to,
        },
      };
    }
    return { ok: true, data: null };
  },

  /** The text read from pages `from`..`to` when the book was added (the reader's questions on a photo book). */
  async pageTexts(bookId: string, from: number, to: number): Promise<Result<{ n: number; text: string }[]>> {
    const out = await query<any[]>(() =>
      supabase.from('book_pages').select('page_no, text').eq('book_id', bookId).gte('page_no', from).lte('page_no', to).order('page_no')
    );
    if (!out.ok) return out;
    return { ok: true, data: (out.data ?? []).map((r) => ({ n: r.page_no as number, text: String(r.text ?? '') })) };
  },

  async remove(bookId: string): Promise<Result<null>> {
    const out = await query(() => supabase.from('books').delete().eq('id', bookId));
    if (!out.ok) return out;
    return { ok: true, data: null };
  },
};
