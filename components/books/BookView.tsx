import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { PressScale, Rise } from '../home/homeMotion';
import { Book, BookChapter } from '../../state/books';
import { shortDate } from '../../state/studyCall';
import { colors, look } from '../../theme';
import { card, CircleButton, ErrorNote, font, PlayMark, PrimaryButton, Spinner, tint } from '../study/ui';
import { art, BookCover, coverArt, DoneTick, RowLine, TintSpinner } from './bookArt';

/**
 * Board FBook: one book. A lavender header with its cover tilted beside the
 * title, then the chapters in a card: done ones tick, the rest play (a pack
 * on that chapter), and chapters outside the syllabus are faded.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  book: Book;
  chapters: BookChapter[] | null;
  /** Finding the chapters right now. */
  finding: boolean;
  error: string | null;
  /** Minutes a pack takes (the play rows' "25 min"). */
  packMinutes: number;
  onBack: () => void;
  onMore: () => void;
  onFindChapters: () => void;
  onPlay: (chapter: BookChapter) => void;
};

export function BookView({
  topInset,
  bottomInset,
  book,
  chapters,
  finding,
  error,
  packMinutes,
  onBack,
  onMore,
  onFindChapters,
  onPlay,
}: Props) {
  const inSyllabus = (chapters ?? []).filter((c) => c.unitId);
  const done = inSyllabus.filter((c) => c.doneOn).length;
  const reading = book.status === 'reading';

  return (
    <View style={s.flex}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 30 }} showsVerticalScrollIndicator={false}>
        <View style={[s.head, { paddingTop: topInset + 20 }]}>
          <View style={art.topb}>
            <CircleButton onPress={onBack} label="Back" glyph="back" />
            <CircleButton onPress={onMore} label="More" glyph="more" />
          </View>
          <View style={s.headRow}>
            <BookCover
              tone={{ bg: look.periwinkle, ink: '#FFFFFF' }}
              art={coverArt(book.subjectName ?? book.title)}
              height={136}
              glyphSize={60}
              style={s.cover}
            >
              <Text style={s.coverTitle} numberOfLines={3}>
                {book.title}
              </Text>
            </BookCover>
            <View style={s.headText}>
              <Text style={s.title} accessibilityRole="header" numberOfLines={3}>
                {book.title}
              </Text>
              <Text style={s.count}>
                {reading
                  ? `Page ${book.pagesRead} of ${book.pageCount}`
                  : inSyllabus.length > 0
                    ? `${done} of ${inSyllabus.length} chapters done`
                    : `${book.pageCount} pages`}
              </Text>
            </View>
          </View>
        </View>

        <View style={s.sheet}>
          {error ? <ErrorNote text={error} style={{ marginBottom: 14 }} /> : null}
          {chapters === null || finding ? (
            <View style={s.center}>
              {finding ? <TintSpinner size={22} color={look.periwinkle} /> : <Spinner light={false} />}
              {finding ? <Text style={s.findingText}>Finding chapters</Text> : null}
            </View>
          ) : chapters.length === 0 ? (
            <View style={s.empty}>
              {reading ? (
                <View style={s.center}>
                  <TintSpinner size={22} color={look.periwinkle} />
                  <Text style={s.findingText}>
                    Reading · {book.pagesRead} of {book.pageCount}
                  </Text>
                </View>
              ) : (
                <PrimaryButton label="Find chapters" onPress={onFindChapters} />
              )}
            </View>
          ) : (
            <Rise>
              <View style={[card, s.list]}>
                {chapters.map((c, i) => (
                  <ChapterRow key={c.id} chapter={c} first={i === 0} minutes={packMinutes} onPlay={() => onPlay(c)} />
                ))}
              </View>
            </Rise>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function ChapterRow({
  chapter,
  first,
  minutes,
  onPlay,
}: {
  chapter: BookChapter;
  first: boolean;
  minutes: number;
  onPlay: () => void;
}) {
  const no = String(chapter.position).padStart(2, '0');
  const out = !chapter.unitId;
  const sub = chapter.doneOn
    ? `Unit ${chapter.unitNo ?? ''} · done ${shortDate(chapter.doneOn)}`
    : `Unit ${chapter.unitNo ?? ''} · ${minutes} min`;
  return (
    <View style={[art.row, out && { opacity: 0.5 }]}>
      {first ? null : <RowLine />}
      <Text style={s.no}>{no}</Text>
      <View style={s.rowText}>
        <Text style={art.rowTitle} numberOfLines={2}>
          {chapter.title}
        </Text>
        {out ? null : <Text style={art.sub}>{sub}</Text>}
      </View>
      {out ? (
        <Text style={s.outText}>Not in syllabus</Text>
      ) : chapter.doneOn ? (
        <DoneTick />
      ) : (
        <PressScale
          onPress={onPlay}
          accessibilityRole="button"
          accessibilityLabel={`Make a pack on ${chapter.title}`}
          to={0.92}
          style={s.play}
        >
          <PlayMark size={14} color={look.navy} />
        </PressScale>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  head: {
    backgroundColor: look.lavender,
    paddingHorizontal: 20,
    paddingBottom: 54,
    overflow: 'hidden',
  },
  headRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 16, marginTop: 16 },
  cover: {
    width: 104,
    paddingTop: 10,
    paddingRight: 10,
    paddingBottom: 10,
    paddingLeft: 18,
    transform: [{ rotate: '-4deg' }],
  },
  coverTitle: { fontFamily: font.medium, fontSize: 12, lineHeight: 14, color: '#FFFFFF' },
  headText: { flex: 1, gap: 4, paddingBottom: 4 },
  title: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 29,
    letterSpacing: -0.6,
    color: look.navy,
  },
  count: { fontFamily: font.medium, fontSize: 13.5, lineHeight: 18, color: look.lavenderInk },
  sheet: {
    marginTop: -30,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 18,
    paddingHorizontal: 20,
  },
  list: { overflow: 'hidden' },
  no: {
    width: 42,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 20,
    color: look.periwinkle,
    fontVariant: ['tabular-nums'],
  },
  rowText: { flex: 1, minWidth: 0, gap: 1, paddingVertical: 10 },
  outText: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: tint.rank },
  play: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 36, gap: 12 },
  findingText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.muted },
  empty: { paddingTop: 8 },
});
