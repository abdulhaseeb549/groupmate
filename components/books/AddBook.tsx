import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { PressScale, Rise } from '../home/homeMotion';
import { booksApi, BookKind, PHOTO_PAGES_PER_CALL } from '../../state/books';
import { Subject } from '../../state/syllabus';
import { colors, look } from '../../theme';
import { bookFiles } from '../../utils/bookFiles';
import { pickStudyPdf, PickedStudyPdf } from '../../utils/pdfPicker';
import { pdfReader, readerErrorText } from '../../utils/pdfReader/reader';
import { pickStudyPhotos } from '../../utils/studyPhotos';
import { stripPdf } from '../study/QuizSetup';
import { card, CircleButton, ErrorNote, font, Glyph, Label, Seg } from '../study/ui';
import { Art, ArtName, art, RowLine, TintSpinner, toneFor } from './bookArt';
import { StatusScrim } from '../StatusScrim';

/**
 * Add a book (no board of its own; built from FSyllabus's pieces). A PDF with
 * a text layer is read on the phone and saved page by page at no AI cost;
 * scans and photos go to `read-study` six pages at a time. Then the chapters
 * are found and the book opens.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  subjects: Subject[];
  subjectOrder: string[];
  onBack: () => void;
  /** The book is saved (whole, or as far as today's limit allowed). */
  onDone: (bookId: string) => void;
  /** Optional (the MBBS setup's shelf): the subject picked to start with; absent = the first subject. */
  initialSubjectId?: string | null;
  /** Optional: the kind picked to start with; absent = Textbook. */
  initialKind?: BookKind;
  /** Optional: open the PDF or photo picker straight away (LBooks' "Upload a PDF", "Snap your notes"). */
  start?: 'pdf' | 'photos';
  /** Optional: a PDF opened with CapBuddy from another app; its tile uses it instead of the picker. */
  file?: PickedStudyPdf | null;
};

/** Text pages read per reader call, and photos per gallery pick. */
const TEXT_CHUNK = 25;
const MAX_PHOTOS = 60;

type Progress = { done: number; total: number; stage: 'reading' | 'chapters' };

export function AddBook({
  topInset,
  bottomInset,
  subjects,
  subjectOrder,
  onBack,
  onDone,
  initialSubjectId,
  initialKind,
  start,
  file,
}: Props) {
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<string | null>(
    initialSubjectId !== undefined ? initialSubjectId : subjects[0]?.id ?? null
  );
  const [kind, setKind] = useState<BookKind>(initialKind ?? 'textbook');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null;

  /** Finds the chapters, then opens the book. A failure here still opens it (it can try again there). */
  async function finish(bookId: string) {
    setProgress((p) => (p ? { ...p, stage: 'chapters' } : p));
    await booksApi.findChapters(bookId);
    setProgress(null);
    onDone(bookId);
  }

  async function fromPdf(given?: PickedStudyPdf) {
    setError(null);
    const { pdf, error: e } = given ? { pdf: given, error: null } : await pickStudyPdf();
    if (e) return setError(e);
    if (!pdf) return;
    setProgress({ done: 0, total: 0, stage: 'reading' });
    let bookId: string | null = null;
    try {
      const info = await pdfReader.open(pdf.source);
      const created = await booksApi.create({
        title: title.trim() || stripPdf(pdf.name),
        subjectId,
        kind,
        pageCount: info.pages,
        source: 'pdf',
      });
      if (!created.ok) {
        setError(created.error);
        setProgress(null);
        return;
      }
      bookId = created.data.id;
      // The reader reads the PDF from this phone: keep a copy (the server keeps only the text).
      if (pdf.uri) await bookFiles.savePdf(bookId, pdf.uri);
      const total = Math.min(info.pages, 3000);
      setProgress({ done: 0, total, stage: 'reading' });

      if (!info.scanned) {
        for (let from = 1; from <= total; from += TEXT_CHUNK) {
          const to = Math.min(total, from + TEXT_CHUNK - 1);
          const out = await pdfReader.extract(from, to, { maxScans: 0, maxFigures: 0 });
          const got = new Map(out.pages.map((p) => [p.n, p.text]));
          const pages = Array.from({ length: to - from + 1 }, (_, i) => ({ n: from + i, text: got.get(from + i) ?? '' }));
          const saved = await booksApi.savePageTexts(bookId, pages);
          if (!saved.ok) throw new Error(saved.error);
          setProgress({ done: to, total, stage: 'reading' });
        }
      } else {
        // Scans: pictures of six pages a call, until the book is in or today's limit stops it.
        for (let from = 1; from <= total; from += PHOTO_PAGES_PER_CALL) {
          const to = Math.min(total, from + PHOTO_PAGES_PER_CALL - 1);
          const out = await pdfReader.extract(from, to, { maxScans: PHOTO_PAGES_PER_CALL, maxFigures: 0 });
          const read = await booksApi.readPhotos(bookId, out.scans.map((sc) => ({ page: sc.page, data: sc.data })));
          if (!read.ok) {
            setError(read.error);
            break;
          }
          setProgress({ done: to, total, stage: 'reading' });
        }
      }
      pdfReader.close();
      await finish(bookId);
    } catch (err) {
      pdfReader.close();
      setProgress(null);
      setError(err instanceof Error && !('code' in err) ? err.message : readerErrorText(err));
      if (bookId) onDone(bookId);
    }
  }

  async function fromPhotos() {
    setError(null);
    const { photos, error: e } = await pickStudyPhotos(MAX_PHOTOS);
    if (e) return setError(e);
    if (photos.length === 0) return;
    setProgress({ done: 0, total: photos.length, stage: 'reading' });
    const created = await booksApi.create({
      title: title.trim() || 'My book',
      subjectId,
      kind,
      pageCount: photos.length,
      source: 'photos',
    });
    if (!created.ok) {
      setError(created.error);
      setProgress(null);
      return;
    }
    const bookId = created.data.id;
    // The reader shows these photos: keep them on this phone (the server keeps only the text).
    await bookFiles.savePhotos(bookId, photos);
    for (let i = 0; i < photos.length; i += PHOTO_PAGES_PER_CALL) {
      const batch = photos.slice(i, i + PHOTO_PAGES_PER_CALL).map((p, k) => ({ page: i + k + 1, data: p.base64 }));
      const read = await booksApi.readPhotos(bookId, batch);
      if (!read.ok) {
        setError(read.error);
        break;
      }
      setProgress({ done: Math.min(photos.length, i + PHOTO_PAGES_PER_CALL), total: photos.length, stage: 'reading' });
    }
    await finish(bookId);
  }

  // Opened to start from a PDF or photos: the picker once, straight away.
  const started = useRef(false);
  useEffect(() => {
    if (!start || started.current) return;
    started.current = true;
    void (start === 'pdf' ? fromPdf() : fromPhotos());
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const options: { art: ArtName; label: string; onPress: () => void; bg: string; ink: string }[] = [
    {
      art: 'file',
      label: file ? stripPdf(file.name) : 'Pick a PDF',
      onPress: () => void fromPdf(file ?? undefined),
      bg: look.lavender,
      ink: look.lavenderInk,
    },
    { art: 'image', label: 'From your photos', onPress: fromPhotos, bg: look.sky, ink: look.skyInk },
  ];

  return (
    <>
    <KeyboardAvoider style={s.flex}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topInset + 20, paddingHorizontal: 20, paddingBottom: bottomInset + 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={art.topb}>
          <CircleButton onPress={onBack} label="Back" glyph="back" disabled={busy} />
        </View>
        <Text style={[art.title, { marginTop: 12 }]} accessibilityRole="header">
          Add a book
        </Text>

        {error ? <ErrorNote text={error} style={{ marginTop: 16 }} /> : null}

        {busy ? (
          <Rise>
            <View style={s.navy}>
              <View style={s.navyIcon}>
                <TintSpinner size={22} color={look.sun} />
              </View>
              <View style={s.navyText}>
                <Text style={[art.eyebrow, { color: look.sun }]}>
                  {progress.stage === 'chapters' ? 'FINDING CHAPTERS' : 'READING'}
                </Text>
                <Text style={s.navyBig}>
                  {progress.total > 0 ? `Page ${progress.done} of ${progress.total}` : 'Opening'}
                </Text>
                {progress.total > 0 ? (
                  <View style={s.bar}>
                    <View style={[s.barFill, { width: `${Math.round((progress.done / progress.total) * 100)}%` }]} />
                  </View>
                ) : null}
              </View>
            </View>
          </Rise>
        ) : (
          <Rise>
            <Label first={false}>Name</Label>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Engineering Maths"
              placeholderTextColor={look.soft}
              style={s.field}
              maxLength={200}
              accessibilityLabel="Book name"
            />

            {subjects.length > 0 ? (
              <>
                <Label>Subject</Label>
                <View style={s.chips}>
                  {subjects.map((sub) => {
                    const on = sub.id === subjectId;
                    const tone = toneFor(sub.id, subjectOrder);
                    return (
                      <Pressable
                        key={sub.id}
                        onPress={() => setSubjectId(on ? null : sub.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        style={[s.pick, { backgroundColor: on ? tone.bg : look.field }]}
                      >
                        {on ? <Glyph name="check" size={13} color={tone.ink} strokeWidth={3} /> : null}
                        <Text style={[s.pickText, { color: on ? tone.ink : look.soft }]}>{sub.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            <Label>Kind</Label>
            <Seg
              value={kind}
              onChange={setKind}
              label="Kind of book"
              options={[
                { value: 'textbook', label: 'Textbook' },
                { value: 'notes', label: 'Notes' },
                { value: 'question_bank', label: 'Questions' },
              ]}
            />

            <View style={[card, s.options]}>
              {options.map((o, i) => (
                <PressScale key={o.label} onPress={o.onPress} accessibilityRole="button" to={0.98}>
                  <View style={art.row}>
                    {i === 0 ? null : <RowLine />}
                    <View style={[s.optIcon, { backgroundColor: o.bg }]}>
                      <Art name={o.art} size={21} color={o.ink} />
                    </View>
                    <Text style={[art.rowTitle, s.flex]}>{o.label}</Text>
                    <Glyph name="chevronRight" size={16} color="#ABA7B6" strokeWidth={2.2} />
                  </View>
                </PressScale>
              ))}
            </View>
          </Rise>
        )}
      </ScrollView>
    </KeyboardAvoider>
    {/* Behind the clock: nothing scrolls under the battery and time. */}
    <StatusScrim />
    </>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  navy: {
    marginTop: 16,
    minHeight: 96,
    borderRadius: 24,
    backgroundColor: look.navy,
    paddingLeft: 14,
    paddingRight: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  navyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navyText: { flex: 1, gap: 2 },
  navyBig: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: '#FFFFFF' },
  bar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', marginTop: 8, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: look.sun },
  field: {
    height: 52,
    borderRadius: 16,
    backgroundColor: look.field,
    paddingHorizontal: 16,
    fontFamily: font.medium,
    fontSize: 15,
    color: colors.ink,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  options: { overflow: 'hidden', marginTop: 24 },
  optIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

