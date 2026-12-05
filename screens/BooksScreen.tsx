import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AddBook } from '../components/books/AddBook';
import { BooksHome } from '../components/books/BooksHome';
import { BookView } from '../components/books/BookView';
import { SyllabusFlow } from '../components/books/SyllabusFlow';
import { PdfReaderHost } from '../components/study/PdfReaderHost';
import { Book, BookChapter, booksApi } from '../state/books';
import { useNavigation } from '../state/NavigationProvider';
import { PackRoute } from '../state/packRoutes';
import { Subject, SubjectProgress, syllabusApi } from '../state/syllabus';
import { colors } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';

/**
 * Books and syllabus (boards BBooks, FBook, FSyllabus, and Add a book),
 * drawn over the tabs while `packRoute` is one of them. The play button on
 * a chapter hands over to PackScreen with a new pack on that chapter.
 */

type View_ = { name: 'books' } | { name: 'book'; bookId: string } | { name: 'syllabus' } | { name: 'addBook' };

/** A pack's length with the default 12 MCQs and 2 written: 5 + 12 + 2 × 4. */
const PACK_MINUTES = 25;

export function BooksScreen({ route }: { route: PackRoute }) {
  const insets = useSafeAreaInsets();
  const { closePack, openPack } = useNavigation();
  const start: View_ =
    route.name === 'book' ? { name: 'book', bookId: route.bookId } : route.name === 'syllabus' || route.name === 'addBook' ? { name: route.name } : { name: 'books' };
  const [view, setView] = useState<View_>(start);

  const [books, setBooks] = useState<Book[] | null>(null);
  const [progress, setProgress] = useState<SubjectProgress[] | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [chapters, setChapters] = useState<BookChapter[] | null>(null);
  const [finding, setFinding] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const subjectOrder = useMemo(() => subjects.map((x) => x.id), [subjects]);

  async function load() {
    const [b, p, sub] = await Promise.all([booksApi.list(), syllabusApi.progress(), syllabusApi.subjects()]);
    if (b.ok) setBooks(b.data);
    else {
      setBooks((x) => x ?? []);
      setError(b.error);
    }
    setProgress(p.ok ? p.data : []);
    if (sub.ok) setSubjects(sub.data);
    if (b.ok && p.ok) setError(null);
  }

  useEffect(() => {
    void load();
  }, []);

  const book = view.name === 'book' ? books?.find((b) => b.id === view.bookId) ?? null : null;

  async function loadChapters(target: Book, autoFind: boolean) {
    setChapters(null);
    setBookError(null);
    const out = await booksApi.chapters(target);
    if (!out.ok) {
      setChapters([]);
      setBookError(out.error);
      return;
    }
    setChapters(out.data);
    // A ready book with no chapters yet: find them once, straight away.
    if (autoFind && out.data.length === 0 && target.status === 'ready') void findChapters(target);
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

  useEffect(() => {
    if (view.name === 'book' && book) void loadChapters(book, true);
    // A book id only: reload when the open book changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.name === 'book' ? view.bookId : null, book?.id]);

  // A book opened straight from a route before the list came in: fetch it on its own.
  useEffect(() => {
    if (view.name !== 'book' || books === null || book) return;
    void booksApi.get(view.bookId).then((out) => {
      if (out.ok) setBooks((list) => [...(list ?? []), out.data]);
      else setView({ name: 'books' });
    });
  }, [view, books, book]);

  /** Back to the shelf, or out when this is where the screen was opened. */
  function back() {
    if (view.name === 'books' || view.name === start.name) closePack();
    else setView({ name: 'books' });
  }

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
    setView({ name: 'books' });
  }

  useHardwareBackHandler(back, !finding);

  const top = insets.top;
  const bottom = insets.bottom;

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
          onBack={closePack}
          onAddBook={() => setView({ name: 'addBook' })}
          onOpenBook={(b) => setView({ name: 'book', bookId: b.id })}
          onSyllabus={() => setView({ name: 'syllabus' })}
          onLearned={() => openPack({ name: 'learned', back: { name: 'books' } })}
        />
      ) : view.name === 'book' && book ? (
        <BookView
          topInset={top}
          bottomInset={bottom}
          book={book}
          chapters={chapters}
          finding={finding}
          error={bookError}
          packMinutes={PACK_MINUTES}
          onBack={back}
          onMore={() => setConfirmDelete(true)}
          onFindChapters={() => void findChapters(book)}
          onPlay={(c) =>
            openPack({
              name: 'pack',
              topics: [{ title: c.title, subjectId: book.subjectId, unitId: c.unitId }],
              back: { name: 'book', bookId: book.id },
            })
          }
        />
      ) : view.name === 'syllabus' ? (
        <SyllabusFlow
          topInset={top}
          bottomInset={bottom}
          books={books ?? []}
          onBack={back}
          onSaved={() => {
            void load();
            setView({ name: 'books' });
          }}
        />
      ) : view.name === 'addBook' ? (
        <AddBook
          topInset={top}
          bottomInset={bottom}
          subjects={subjects}
          subjectOrder={subjectOrder}
          onBack={back}
          onDone={async (bookId) => {
            await load();
            setView({ name: 'book', bookId });
          }}
        />
      ) : null}

      {/* The on-phone PDF reader, while a PDF may be read. */}
      {view.name === 'syllabus' || view.name === 'addBook' ? <PdfReaderHost /> : null}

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

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
