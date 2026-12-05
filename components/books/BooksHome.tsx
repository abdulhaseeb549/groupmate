import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { PressScale, Rise } from '../home/homeMotion';
import { Book } from '../../state/books';
import { SubjectProgress } from '../../state/syllabus';
import { colors, look } from '../../theme';
import { CircleButton, ErrorNote, font, Glyph, Spinner } from '../study/ui';
import { Art, art, BookCover, coverArt, PlusButton, Ring, TintSpinner, toneFor } from './bookArt';

/**
 * Board BBooks: "Your books". The periwinkle syllabus card (units done, as
 * a ring), then a two-column shelf of covers: a book being read shows its
 * page count filling, and the last tile adds a book.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  books: Book[] | null;
  progress: SubjectProgress[] | null;
  /** Subject ids in syllabus order, so a subject keeps its colour everywhere. */
  subjectOrder: string[];
  error: string | null;
  onBack: () => void;
  onAddBook: () => void;
  onOpenBook: (book: Book) => void;
  onSyllabus: () => void;
  onLearned: () => void;
};

export function BooksHome({
  topInset,
  bottomInset,
  books,
  progress,
  subjectOrder,
  error,
  onBack,
  onAddBook,
  onOpenBook,
  onSyllabus,
  onLearned,
}: Props) {
  const units = (progress ?? []).reduce((n, p) => n + p.units, 0);
  const unitsDone = (progress ?? []).reduce((n, p) => n + p.unitsDone, 0);
  const hasSyllabus = units > 0;
  const pct = units > 0 ? Math.round((unitsDone / units) * 100) : 0;

  return (
    <ScrollView
      style={s.flex}
      contentContainerStyle={{ paddingTop: topInset + 20, paddingBottom: bottomInset + 40, paddingHorizontal: 20 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={art.topb}>
        <CircleButton onPress={onBack} label="Back" glyph="back" />
        <PlusButton onPress={onAddBook} label="Add a book" />
      </View>
      <Text style={[art.title, { marginTop: 12 }]} accessibilityRole="header">
        Your books
      </Text>

      {error ? <ErrorNote text={error} style={{ marginTop: 16 }} /> : null}

      <Rise delay={60}>
        <PressScale
          onPress={hasSyllabus ? onLearned : onSyllabus}
          accessibilityRole="button"
          accessibilityLabel={
            hasSyllabus ? `Syllabus, ${unitsDone} of ${units} units done. What did you learn today?` : 'Add your syllabus'
          }
          containerStyle={{ marginTop: 16 }}
          style={s.syllabus}
        >
          <View style={s.syllabusRings} pointerEvents="none">
            <Svg width={170} height={170} viewBox="0 0 170 170">
              <Circle cx={85} cy={85} r={83} fill="#fff" opacity={0.08} />
              <Circle cx={85} cy={85} r={50} fill="#fff" opacity={0.07} />
            </Svg>
          </View>
          {progress === null ? (
            <View style={s.ringBox}>
              <Spinner size={30} />
            </View>
          ) : hasSyllabus ? (
            <Ring progress={pct / 100}>
              <Text style={s.ringText}>{pct}%</Text>
            </Ring>
          ) : (
            <View style={[s.ringBox, s.ringEmpty]}>
              <Art name="file" size={24} color={look.sun} />
            </View>
          )}
          <View style={s.syllabusText}>
            <Text style={[art.eyebrow, { color: 'rgba(255,255,255,0.85)' }]}>SYLLABUS</Text>
            <Text style={s.syllabusBig} numberOfLines={1}>
              {hasSyllabus ? `${unitsDone} of ${units} units done` : progress === null ? ' ' : 'Add your syllabus'}
            </Text>
          </View>
          <Glyph name="chevronRight" size={18} color="rgba(255,255,255,0.7)" strokeWidth={2.2} />
        </PressScale>
      </Rise>

      {hasSyllabus ? (
        <PressScale onPress={onSyllabus} accessibilityRole="button" containerStyle={s.redoWrap} style={s.redo}>
          <Text style={s.redoText}>Change syllabus</Text>
        </PressScale>
      ) : null}

      <View style={s.grid}>
        {books === null ? (
          <View style={s.loading}>
            <Spinner light={false} />
          </View>
        ) : (
          <>
            {books.map((b, i) => (
              <Rise key={b.id} delay={100 + i * 40} style={s.cell}>
                <BookTile book={b} order={subjectOrder} onPress={() => onOpenBook(b)} />
              </Rise>
            ))}
            <Rise delay={100 + books.length * 40} style={s.cell}>
              <PressScale onPress={onAddBook} accessibilityRole="button" accessibilityLabel="Add a book, PDF or photos">
                <View style={s.addCover}>
                  <View style={s.addCircle}>
                    <Art name="plus" size={22} color={colors.purple} strokeWidth={2.4} />
                  </View>
                  <Text style={s.addText}>Add a book</Text>
                </View>
                <Text style={[art.sub, s.meta]}>PDF or photos</Text>
              </PressScale>
            </Rise>
          </>
        )}
      </View>
    </ScrollView>
  );
}

function BookTile({ book, order, onPress }: { book: Book; order: string[]; onPress: () => void }) {
  const tone = toneFor(book.subjectId, order);
  const reading = book.status === 'reading';
  const failed = book.status === 'failed';
  const meta = reading
    ? `Page ${book.pagesRead} of ${book.pageCount}`
    : failed
      ? "Couldn't read it"
      : book.chapterCount > 0
        ? `${book.chapterCount} chapters · ${book.pageCount} pages`
        : `${book.pageCount} pages`;
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${book.title}, ${meta}`}>
      <BookCover tone={tone} art={coverArt(book.subjectName ?? book.title)}>
        {reading ? (
          <View style={s.readingRow}>
            <TintSpinner color={tone.ink} />
            <Text style={[s.readingText, { color: tone.ink }]}>READING</Text>
          </View>
        ) : null}
        <Text style={[s.coverTitle, { color: tone.ink }]} numberOfLines={3}>
          {book.title}
        </Text>
        {reading ? (
          <View style={s.bar}>
            <View
              style={[
                s.barFill,
                { backgroundColor: tone.ink, width: `${Math.round((book.pagesRead / Math.max(1, book.pageCount)) * 100)}%` },
              ]}
            />
          </View>
        ) : null}
      </BookCover>
      <Text style={[art.sub, s.meta, failed && { color: colors.redText }]} numberOfLines={1}>
        {meta}
      </Text>
    </PressScale>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  syllabus: {
    minHeight: 96,
    borderRadius: 26,
    backgroundColor: look.periwinkle,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    overflow: 'hidden',
    boxShadow: '0 14px 26px rgba(116,121,238,0.26)',
  },
  syllabusRings: { position: 'absolute', right: -60, top: -70 },
  ringBox: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  ringEmpty: { borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)' },
  ringText: { fontFamily: font.medium, fontSize: 15, lineHeight: 19, color: '#FFFFFF' },
  syllabusText: { flex: 1, gap: 2 },
  syllabusBig: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: '#FFFFFF',
  },
  redoWrap: { alignSelf: 'flex-end', marginTop: 8 },
  redo: { paddingHorizontal: 6, paddingVertical: 6 },
  redoText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.purple },
  grid: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 18,
  },
  cell: { width: '47.5%', flexGrow: 1, maxWidth: '48.2%' },
  loading: { width: '100%', paddingVertical: 40, alignItems: 'center' },
  coverTitle: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 19,
    letterSpacing: -0.2,
  },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  readingText: { fontFamily: font.medium, fontSize: 11.5, lineHeight: 15, letterSpacing: 0.4 },
  bar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.8)',
    marginTop: 10,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 3 },
  meta: { marginTop: 8, paddingLeft: 2 },
  addCover: {
    height: 176,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    borderWidth: 1.5,
    borderColor: '#D9D5E3',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 14,
  },
  addCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.purple },
});
