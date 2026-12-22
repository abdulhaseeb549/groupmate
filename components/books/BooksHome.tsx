import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { PressScale, Rise } from '../home/homeMotion';
import { bookReading, useReadRuns } from '../../state/bookPages';
import { Book } from '../../state/books';
import { lastRead, ReadingSpot } from '../../state/bookReading';
import { SubjectProgress } from '../../state/syllabus';
import { colors, gradients, look } from '../../theme';
import { card, CircleButton, ErrorNote, font, Glyph, Spinner } from '../study/ui';
import { Art, art, BookCover, coverArt, PlusButton, Ring, TintSpinner, toneFor } from './bookArt';
import { StatusScrim } from '../StatusScrim';

/**
 * Board BBooks: "Your books". The periwinkle syllabus card (units done, as
 * a ring), then a two-column shelf of covers: a book being read shows its
 * page count filling, and the last tile adds a book.
 *
 * Board KBooks (6 Dec, the reader): "Continue reading" for the book read
 * last, over the syllabus card, and a Read pill under every cover. The cover
 * still opens the book's chapters; Read opens the reader.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  books: Book[] | null;
  progress: SubjectProgress[] | null;
  /** Subject ids in syllabus order, so a subject keeps its colour everywhere. */
  subjectOrder: string[];
  error: string | null;
  /** Where the student is in each book (state/bookReading). */
  spots: Record<string, ReadingSpot>;
  onBack: () => void;
  onAddBook: () => void;
  onOpenBook: (book: Book) => void;
  onRead: (book: Book) => void;
  /** Add the syllabus (none yet) or change it. */
  onSyllabus: () => void;
  /** The Syllabus page. */
  onMySyllabus: () => void;
};

export function BooksHome({
  topInset,
  bottomInset,
  books,
  progress,
  subjectOrder,
  error,
  spots,
  onBack,
  onAddBook,
  onOpenBook,
  onRead,
  onSyllabus,
  onMySyllabus,
}: Props) {
  const last = books ? lastRead(spots, books.map((b) => b.id)) : null;
  const lastBook = last ? books?.find((b) => b.id === last.bookId) ?? null : null;

  const units = (progress ?? []).reduce((n, p) => n + p.units, 0);
  const unitsDone = (progress ?? []).reduce((n, p) => n + p.unitsDone, 0);
  const hasSyllabus = units > 0;
  const topics = (progress ?? []).reduce((n, p) => n + p.topics, 0);
  const learned = (progress ?? []).reduce((n, p) => n + p.topicsLearned, 0);
  // The same % as the Syllabus tiles on Home and Study and the Syllabus page: topics learned.
  const pct = topics > 0 ? Math.round((learned / topics) * 100) : units > 0 ? Math.round((unitsDone / units) * 100) : 0;

  return (
    <>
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

      {lastBook && last ? (
        <Rise delay={30}>
          <ContinueStrip book={lastBook} spot={last.spot} order={subjectOrder} onPress={() => onRead(lastBook)} />
        </Rise>
      ) : null}

      <Rise delay={60}>
        <PressScale
          onPress={hasSyllabus ? onMySyllabus : onSyllabus}
          accessibilityRole="button"
          accessibilityLabel={
            hasSyllabus ? `Syllabus, ${unitsDone} of ${units} units done` : 'Add your syllabus'
          }
          containerStyle={{ marginTop: lastBook ? 12 : 16 }}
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
                <BookTile book={b} order={subjectOrder} spot={spots[b.id] ?? null} onPress={() => onOpenBook(b)} onRead={() => onRead(b)} />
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
                <View style={s.foot}>
                  <Text style={art.sub}>PDF or photos</Text>
                </View>
              </PressScale>
            </Rise>
          </>
        )}
      </View>
    </ScrollView>
    {/* Behind the clock: nothing scrolls under the battery and time. */}
    <StatusScrim />
    </>
  );
}

/** KBooks' "Continue reading" card: a small cover, the title, how far in, and Read. */
function ContinueStrip({ book, spot, order, onPress }: { book: Book; spot: ReadingSpot; order: string[]; onPress: () => void }) {
  const tone = toneFor(book.subjectId, order);
  const total = Math.max(1, spot.total || book.pageCount);
  const at = Math.min(spot.page, total);
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Continue reading ${book.title}, page ${at} of ${total}`}
      containerStyle={{ marginTop: 16 }}
      style={s.strip}
    >
      <View style={[s.mini, { backgroundColor: tone.bg }]}>
        <View style={s.miniSpine} />
        <View style={{ left: 3 }}>
          <Art name={coverArt(book.subjectName ?? book.title)} size={22} color={tone.ink} strokeWidth={1.8} />
        </View>
      </View>
      <View style={s.stripText}>
        <Text style={s.stripEyebrow}>Continue reading</Text>
        <Text style={s.stripTitle} numberOfLines={1}>
          {book.title}
        </Text>
        <View style={s.stripRow}>
          <View style={s.track}>
            <View style={[s.trackFill, { width: `${Math.round((at / total) * 100)}%` }]} />
          </View>
          <Text style={[art.sub, s.tabular]}>
            p. {at} of {total}
          </Text>
        </View>
      </View>
      <View style={s.go}>
        <LinearGradient colors={gradients.purpleDeep} style={s.goFill}>
          <Text style={s.goText}>Read</Text>
        </LinearGradient>
      </View>
    </PressScale>
  );
}

function BookTile({
  book,
  order,
  spot,
  onPress,
  onRead,
}: {
  book: Book;
  order: string[];
  spot: ReadingSpot | null;
  onPress: () => void;
  onRead: () => void;
}) {
  const tone = toneFor(book.subjectId, order);
  const state = bookReading(book, useReadRuns().get(book.id));
  const reading = state.kind === 'running';
  const failed = state.kind === 'stopped';
  const photos = book.source === 'photos';
  const meta = reading
    ? `Page ${state.done} of ${state.total}`
    : failed
      ? state.missing === state.total
        ? "Couldn't read it"
        : `${state.missing} ${state.missing === 1 ? 'page' : 'pages'} not read`
      : spot
        ? `p. ${Math.min(spot.page, spot.total)} of ${spot.total}`
        : photos
          ? `${book.pageCount} ${book.pageCount === 1 ? 'photo' : 'photos'}`
          : book.chapterCount > 0
            ? `${book.chapterCount} chapters`
            : `${book.pageCount} pages`;
  return (
    <View>
      <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${book.title}, ${meta}`}>
        <BookCover tone={tone} art={coverArt(book.subjectName ?? book.title)} height={148} glyphSize={88}>
          {photos && !reading ? (
            <View style={s.tag}>
              <Art name="camera" size={13} color={tone.ink} strokeWidth={2} />
              <Text style={[s.tagText, { color: tone.ink }]}>Photos</Text>
            </View>
          ) : null}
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
                  { backgroundColor: tone.ink, width: `${Math.round((state.done / Math.max(1, state.total)) * 100)}%` },
                ]}
              />
            </View>
          ) : null}
        </BookCover>
      </PressScale>
      <View style={s.foot}>
        <Text style={[art.sub, s.footMeta, failed && { color: colors.redText }]} numberOfLines={1}>
          {meta}
        </Text>
        <PressScale
          onPress={onRead}
          accessibilityRole="button"
          accessibilityLabel={`Read ${book.title}`}
          hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
          style={s.readPill}
        >
          <Text style={s.readText}>Read</Text>
        </PressScale>
      </View>
    </View>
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
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 8,
    paddingLeft: 2,
    minHeight: 36,
  },
  footMeta: { flexShrink: 1 },
  readPill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.purple },
  tag: {
    alignSelf: 'flex-start',
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.7)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 8,
  },
  tagText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  strip: {
    ...card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  mini: {
    width: 46,
    height: 62,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    boxShadow: '0 6px 12px rgba(28,22,51,0.1)',
  },
  miniSpine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 10, backgroundColor: 'rgba(0,0,0,0.10)' },
  stripText: { flex: 1, minWidth: 0, gap: 3 },
  stripEyebrow: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  stripTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 20, color: colors.ink },
  stripRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: look.hairline, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 2, backgroundColor: look.navy },
  tabular: { fontVariant: ['tabular-nums'] },
  go: { height: 44, borderRadius: 22, boxShadow: '0 8px 16px rgba(88,54,214,0.28)' },
  goFill: { flex: 1, borderRadius: 22, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  goText: { fontFamily: font.semiBold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  addCover: {
    height: 148,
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
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.purple },
});
