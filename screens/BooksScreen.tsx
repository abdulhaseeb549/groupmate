import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AddBook } from '../components/books/AddBook';
import { BooksHome } from '../components/books/BooksHome';
import { BookView } from '../components/books/BookView';
import { ChapterPage, ChapterTab } from '../components/books/ChapterPage';
import { chapterStatus, ChapterStatus } from '../components/books/chapterStatus';
import { SyllabusFlow } from '../components/books/SyllabusFlow';
import { SyllabusPage } from '../components/books/SyllabusPage';
import { ReaderView } from '../components/books/reader/ReaderView';
import { PdfReaderHost } from '../components/study/PdfReaderHost';
import { Spinner } from '../components/study/ui';
import { useAuth } from '../state/AuthProvider';
import { bookQuestions, bookReading, CHAPTER_PAGES, missingPages, readMissing, useReadRuns } from '../state/bookPages';
import { Book, BookChapter, booksApi, ChapterLearned } from '../state/books';
import { ChapterNext } from '../state/chapterPath';
import { readingApi, ReadingSpot } from '../state/bookReading';
import { useNavigation } from '../state/NavigationProvider';
import { openedPdf } from '../state/openedPdf';
import { PackRoute } from '../state/packRoutes';
import { ChapterRevision, loadBookRevisions, markRevised, RevisionDay } from '../state/revision';
import { OutlineSubject, Subject, SubjectProgress, syllabusApi } from '../state/syllabus';
import { colors } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { bookFiles } from '../utils/bookFiles';
import { pickStudyPdf } from '../utils/pdfPicker';
import { pickStudyPhotos, takeStudyPhoto } from '../utils/studyPhotos';

/**
 * Books and syllabus (boards BBooks, LBook, LRevise, FSyllabus, and Add a
 * book), drawn over the tabs while `packRoute` is one of them. Playing a
 * chapter not learned yet hands over to PackScreen with a new pack on it; a
 * learned chapter opens its own page (Notes, Revise, MCQs, Written).
 */

type View_ =
  | { name: 'books' }
  | { name: 'book'; bookId: string }
  | { name: 'chapter'; bookId: string; chapterId: string; tab?: ChapterTab }
  /** `from`: the book or chapter it was opened from, where back returns. */
  | { name: 'reader'; bookId: string; from?: View_ }
  /** `from`: where back returns (the Syllabus page). */
  | { name: 'syllabus'; from?: View_ }
  | { name: 'mySyllabus' }
  | { name: 'addBook' };

export function BooksScreen({ route }: { route: PackRoute }) {
  const insets = useSafeAreaInsets();
  const { closePack, openPack, makeBookQuestions } = useNavigation();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const start: View_ =
    route.name === 'book' || route.name === 'reader'
      ? { name: route.name, bookId: route.bookId }
      : route.name === 'chapter'
        ? { name: 'chapter', bookId: route.bookId, chapterId: route.chapterId, tab: route.tab }
        : route.name === 'syllabus' || route.name === 'addBook' || route.name === 'mySyllabus'
        ? { name: route.name }
        : { name: 'books' };
  const [view, setView] = useState<View_>(start);
  /** A PDF opened with CapBuddy from another app, for Add a book: taken once, on open. */
  const [openedFile] = useState(() => (route.name === 'addBook' && route.opened ? (openedPdf.get()?.pdf ?? null) : null));
  useEffect(() => {
    if (openedFile) openedPdf.clear();
  }, [openedFile]);
  /** Open page from a test's review: the reader over the chapter page, which keeps its result. */
  const [glance, setGlance] = useState<{ bookId: string; page: number } | null>(null);

  const [books, setBooks] = useState<Book[] | null>(null);
  const [progress, setProgress] = useState<SubjectProgress[] | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [spots, setSpots] = useState<Record<string, ReadingSpot>>({});
  // The Syllabus page: subjects, units and topics (read when it opens).
  const [outline, setOutline] = useState<OutlineSubject[] | null>(null);
  const [outlineError, setOutlineError] = useState<string | null>(null);

  const [chapters, setChapters] = useState<BookChapter[] | null>(null);
  // Per chapter id: when it was learned, and its revision road (kept on this phone).
  const [learned, setLearned] = useState<Record<string, ChapterLearned> | null>(null);
  const [revisions, setRevisions] = useState<Record<string, ChapterRevision>>({});
  // Per chapter id: the next pages of one that has been started.
  const [nexts, setNexts] = useState<Record<string, ChapterNext>>({});
  const [finding, setFinding] = useState(false);
  const [making, setMaking] = useState(false);
  const runs = useReadRuns();
  const [bookError, setBookError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const subjectOrder = useMemo(() => subjects.map((x) => x.id), [subjects]);

  async function load() {
    const [b, p, sub, read] = await Promise.all([
      booksApi.list(),
      syllabusApi.progress(),
      syllabusApi.subjects(),
      readingApi.all(),
    ]);
    setSpots(read);
    if (b.ok) setBooks(b.data);
    else {
      setBooks((x) => x ?? []);
      setError(b.error);
    }
    setProgress(p.ok ? p.data : []);
    if (sub.ok) setSubjects(sub.data);
    if (b.ok && p.ok) setError(null);
    return b.ok ? b.data : null;
  }

  useEffect(() => {
    void load();
  }, []);

  const openId = view.name === 'book' || view.name === 'chapter' || view.name === 'reader' ? view.bookId : null;
  const book = openId ? books?.find((b) => b.id === openId) ?? null : null;

  async function loadOutline() {
    const out = await syllabusApi.outline();
    if (out.ok) {
      setOutline(out.data);
      setOutlineError(null);
    } else {
      setOutline((o) => o ?? []);
      setOutlineError(out.error);
    }
  }

  useEffect(() => {
    if (view.name === 'mySyllabus') void loadOutline();
  }, [view.name]);

  /** A unit ticked (or unticked) by hand: shown at once, put back if saving fails. */
  async function setUnitDone(unitId: string, done: boolean) {
    const before = outline;
    const stamp = done ? new Date().toISOString() : null;
    setOutline((o) => o?.map((x) => ({ ...x, units: x.units.map((u) => (u.id === unitId ? { ...u, doneAt: stamp } : u)) })) ?? o);
    const out = await syllabusApi.setUnitDone(unitId, done);
    if (!out.ok) {
      setOutline(before);
      setOutlineError(out.error);
      return;
    }
    void load();
  }

  // Back from the reader: the shelf shows the new spot.
  useEffect(() => {
    if (view.name === 'books') void readingApi.all().then(setSpots);
  }, [view.name]);

  async function loadChapters(target: Book, autoFind: boolean) {
    setChapters(null);
    setLearned(null);
    setBookError(null);
    const out = await booksApi.chapters(target);
    if (!out.ok) {
      setChapters([]);
      setLearned({});
      setBookError(out.error);
      return;
    }
    setChapters(out.data);
    void loadLearned(target, out.data);
    // A ready book with no chapters yet: find them once, straight away.
    if (autoFind && out.data.length === 0 && target.status === 'ready' && target.pageCount >= CHAPTER_PAGES) void findChapters(target);
  }

  /** Which chapters were learned (or are part-way) and where their revisions stand. */
  async function loadLearned(target: Book, list: BookChapter[]) {
    const out = await booksApi.chapterPlaces(target, list);
    // Can't reach the packs: a chapter whose unit is done still counts, on its done day.
    const map: Record<string, ChapterLearned> = out.ok
      ? out.data.learned
      : Object.fromEntries(list.filter((c) => c.doneOn).map((c) => [c.id, { packId: null, learnedOn: c.doneOn as string }]));
    const days = Object.fromEntries(Object.entries(map).map(([id, l]) => [id, l.learnedOn]));
    setRevisions(await loadBookRevisions(userId, target.id, days));
    setNexts(out.ok ? out.data.next : {});
    setLearned(map);
  }

  async function findChapters(target: Book) {
    setFinding(true);
    setBookError(null);
    const out = await booksApi.findChapters(target.id);
    setFinding(false);
    if (!out.ok) {
      setBookError(out.error);
      setChapters((c) => c ?? []);
      return;
    }
    void load();
    await loadChapters(target, false);
  }

  // A book's reading just ended: its new page count, and its chapters if it is the one on screen.
  const wasRunning = useRef<string[]>([]);
  useEffect(() => {
    const now = [...runs].filter(([, r]) => r.running).map(([id]) => id);
    const ended = wasRunning.current.filter((id) => !now.includes(id));
    wasRunning.current = now;
    if (ended.length === 0) return;
    const shown = view.name === 'book' && ended.includes(view.bookId) && (chapters?.length ?? 0) === 0 ? view.bookId : null;
    void load().then((list) => {
      const target = shown ? list?.find((b) => b.id === shown) : null;
      if (target?.status === 'ready' && target.pageCount >= CHAPTER_PAGES) void findChapters(target);
    });
    // Only when a reading starts or ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs]);

  /** New photos (or the PDF) for the pages still missing, kept on this phone, then read. */
  async function newPages(target: Book, from: 'camera' | 'gallery') {
    setBookError(null);
    if (target.source === 'pdf') {
      const { pdf, error: e } = await pickStudyPdf();
      if (e) return setBookError(e);
      if (!pdf) return;
      const kept = pdf.uri ? await bookFiles.savePdf(target.id, pdf.uri) : false;
      pdf.source.close?.();
      if (!kept) return setBookError("Couldn't keep that PDF on this phone. Try again.");
    } else {
      const missing = await missingPages(target);
      if (!missing.ok) return setBookError(missing.error);
      const picked =
        from === 'camera'
          ? await takeStudyPhoto().then((r) => ({ photos: r.photo ? [r.photo] : [], error: r.error }))
          : await pickStudyPhotos(Math.max(1, Math.min(60, missing.data.length)));
      if (picked.error) return setBookError(picked.error);
      if (picked.photos.length === 0) return;
      for (let i = 0; i < Math.min(picked.photos.length, missing.data.length); i++) {
        if (!(await bookFiles.savePhotos(target.id, [picked.photos[i]], missing.data[i]))) {
          return setBookError("Couldn't keep those photos on this phone. Try again.");
        }
      }
    }
    void readMissing(target);
  }

  /** Questions on a book with no chapters to pick from. */
  async function questionsOnBook(target: Book) {
    if (making) return;
    setMaking(true);
    setBookError(null);
    const out = await bookQuestions(target);
    setMaking(false);
    if (!out.ok) return setBookError(out.error);
    makeBookQuestions({ label: target.title, material: out.data.material, count: out.data.count, focus: null });
  }

  const chapterBookId = view.name === 'book' || view.name === 'chapter' ? view.bookId : null;
  useEffect(() => {
    if (chapterBookId && book) void loadChapters(book, true);
    // A book id only: reload when the open book changes (not between the book and its chapters).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterBookId, book?.id]);

  const statuses = useMemo<Record<string, ChapterStatus> | null>(() => {
    if (!chapters || !learned) return null;
    return Object.fromEntries(chapters.map((c) => [c.id, chapterStatus(c, learned[c.id], revisions[c.id], nexts[c.id])]));
  }, [chapters, learned, revisions]);

  // A book opened straight from a route before the list came in: fetch it on its own.
  useEffect(() => {
    if ((view.name !== 'book' && view.name !== 'chapter' && view.name !== 'reader') || books === null || book) return;
    void booksApi.get(view.bookId).then((out) => {
      if (out.ok) setBooks((list) => [...(list ?? []), out.data]);
      else setView({ name: 'books' });
    });
  }, [view, books, book]);

  /** Back to the shelf (a chapter to its book, the reader to where it was opened), or out when this is where the screen was opened. */
  function back() {
    if (view.name === 'chapter') setView({ name: 'book', bookId: view.bookId });
    else if ((view.name === 'reader' || view.name === 'syllabus') && view.from) setView(view.from);
    else if (view.name === 'books' || view.name === start.name) closePack();
    else setView({ name: 'books' });
  }

  /** A pack on a chapter's next pages (PackScreen); closing it comes back here. */
  function play(target: Book, c: BookChapter, back: PackRoute) {
    openPack({
      name: 'pack',
      topics: [{ title: c.title, subjectId: target.subjectId, unitId: c.unitId, bookId: target.id, chapterId: c.id }],
      back,
    });
  }

  const revised = useCallback(
    async (bookId: string, chapterId: string, learnedOn: string, day: RevisionDay) => {
      const r = await markRevised(userId, bookId, chapterId, learnedOn, day);
      setRevisions((all) => ({ ...all, [chapterId]: r }));
    },
    [userId]
  );

  async function removeBook() {
    if (!book) return;
    setDeleting(true);
    const out = await booksApi.remove(book.id);
    setDeleting(false);
    setConfirmDelete(false);
    if (!out.ok) {
      setBookError(out.error);
      return;
    }
    setBooks((list) => (list ?? []).filter((b) => b.id !== book.id));
    // Its copy on the phone and its reading spot go with it.
    void bookFiles.remove(book.id);
    void readingApi.forget(book.id);
    setView({ name: 'books' });
  }

  // The reader and the chapter page handle back themselves (sheets, quizzes, then out).
  useHardwareBackHandler(back, !finding && !glance && view.name !== 'reader' && view.name !== 'chapter');

  const top = insets.top;
  const bottom = insets.bottom;
  const glanceBook = glance ? books?.find((b) => b.id === glance.bookId) ?? null : null;
  const readingPdf = !!books?.some((b) => b.source === 'pdf' && runs.get(b.id)?.running);

  return (
    <View style={s.screen}>
      <StatusBar style="dark" />
      {view.name === 'books' ? (
        <BooksHome
          topInset={top}
          bottomInset={bottom}
          books={books}
          progress={progress}
          subjectOrder={subjectOrder}
          error={error}
          spots={spots}
          onBack={closePack}
          onAddBook={() => setView({ name: 'addBook' })}
          onOpenBook={(b) => setView({ name: 'book', bookId: b.id })}
          onRead={(b) => setView({ name: 'reader', bookId: b.id, from: { name: 'books' } })}
          onSyllabus={() => setView({ name: 'syllabus' })}
          onMySyllabus={() => setView({ name: 'mySyllabus' })}
        />
      ) : view.name === 'book' && book ? (
        <BookView
          topInset={top}
          bottomInset={bottom}
          book={book}
          chapters={chapters}
          statuses={statuses}
          finding={finding}
          reading={bookReading(book, runs.get(book.id))}
          making={making}
          error={bookError}
          onBack={back}
          onMore={() => setConfirmDelete(true)}
          onFindChapters={() => void findChapters(book)}
          onPlay={(c) => play(book, c, { name: 'book', bookId: book.id })}
          onOpenChapter={(c, tab) => setView({ name: 'chapter', bookId: book.id, chapterId: c.id, tab })}
          onRead={() => setView({ name: 'reader', bookId: book.id, from: { name: 'book', bookId: book.id } })}
          onReadAgain={() => {
            setBookError(null);
            void readMissing(book);
          }}
          onNewPages={(from) => void newPages(book, from)}
          onMakeQuestions={() => void questionsOnBook(book)}
        />
      ) : view.name === 'chapter' && book ? (
        (() => {
          const c = chapters?.find((x) => x.id === view.chapterId) ?? null;
          if (!c || !statuses) return <ChapterWait />;
          const l = learned?.[c.id] ?? null;
          return (
            <ChapterPage
              key={c.id}
              topInset={top}
              bottomInset={bottom}
              book={book}
              chapter={c}
              learned={l}
              revision={revisions[c.id] ?? null}
              tab={view.tab}
              onBack={back}
              onPlay={() => play(book, c, { name: 'chapter', bookId: book.id, chapterId: c.id })}
              onRead={() => setView({ name: 'reader', bookId: book.id, from: view })}
              onRevised={(day) => (l ? revised(book.id, c.id, l.learnedOn, day) : Promise.resolve())}
              onOpenPage={(bookId, page) => setGlance({ bookId, page })}
              canOpenBook={(id) => !!books?.some((b) => b.id === id)}
              covered={!!glance}
            />
          );
        })()
      ) : view.name === 'reader' && book ? (
        <ReaderView
          topInset={top}
          bottomInset={bottom}
          book={book}
          onBack={back}
          onMakeQuestions={makeBookQuestions}
        />
      ) : view.name === 'mySyllabus' ? (
        <SyllabusPage
          topInset={top}
          bottomInset={bottom}
          outline={outline}
          error={outlineError}
          books={books ?? []}
          subjectOrder={subjectOrder}
          onBack={back}
          onChange={() => setView({ name: 'syllabus', from: { name: 'mySyllabus' } })}
          onLearned={() => openPack({ name: 'learned', back: { name: 'mySyllabus' } })}
          onOpenPage={(bookId, page) => setGlance({ bookId, page })}
          onSetDone={(unitId, done) => void setUnitDone(unitId, done)}
        />
      ) : view.name === 'syllabus' ? (
        <SyllabusFlow
          topInset={top}
          bottomInset={bottom}
          books={books ?? []}
          onBack={back}
          onSaved={() => {
            void load();
            setView(view.from ?? { name: 'books' });
          }}
        />
      ) : view.name === 'addBook' ? (
        <AddBook
          topInset={top}
          bottomInset={bottom}
          subjects={subjects}
          subjectOrder={subjectOrder}
          file={openedFile}
          onBack={back}
          onDone={async (bookId) => {
            await load();
            setView({ name: 'book', bookId });
          }}
        />
      ) : null}

      {glanceBook && glance ? (
        <View style={StyleSheet.absoluteFill}>
          <ReaderView
            key={`${glance.bookId}:${glance.page}`}
            topInset={top}
            bottomInset={bottom}
            book={glanceBook}
            startAt={glance.page}
            onBack={() => setGlance(null)}
            onMakeQuestions={makeBookQuestions}
          />
        </View>
      ) : null}

      {/* The on-phone PDF reader, while a PDF may be read. */}
      {view.name === 'syllabus' || view.name === 'addBook' || readingPdf ? <PdfReaderHost /> : null}

      <ConfirmDialog
        visible={confirmDelete}
        title="Remove this book?"
        message={book ? `"${book.title}" and its pages will be gone for good.` : undefined}
        confirmLabel={deleting ? 'One moment…' : 'Remove'}
        destructive
        onConfirm={removeBook}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}

/** The chapter page while its book's chapters come in. */
function ChapterWait() {
  return (
    <View style={s.wait}>
      <Spinner light={false} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  wait: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
