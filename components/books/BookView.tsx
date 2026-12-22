import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { PressScale, Rise } from '../home/homeMotion';
import { BookReading, CHAPTER_PAGES } from '../../state/bookPages';
import { Book, BookChapter } from '../../state/books';
import { colors, look } from '../../theme';
import { BottomBar, CircleButton, ErrorNote, font, Glyph, PlayMark, PrimaryButton, SoftButton, Sparkle, Spinner } from '../study/ui';
import { Art, CoverDrawing, coverMark, PillButton, ReviseIcon, Ring, TintSpinner } from './bookArt';
import { bookSubjectCode, bookTone, ChapterStatus, pagesLabel, splitVolume } from './chapterStatus';

/**
 * Board LBook: one book. The periwinkle header with the book's cover drawn
 * in its subject's colour, its name and "4 of 11 learned"; a white bar over
 * the header's edge with today's revision (or the next chapter to learn);
 * then every chapter with where it stands; "Open the book" at the bottom.
 * A chapter not learned yet plays (a pack on it); a learned one opens its
 * chapter page (board LRevise).
 *
 * A page that couldn't be read says so, with Try again (22 Dec): the wheel
 * turns only while pages are really being read. A book with no chapters (a
 * page or two of notes) makes questions on all of it.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  book: Book;
  chapters: BookChapter[] | null;
  /** Per chapter id; null while it's being worked out. */
  statuses: Record<string, ChapterStatus> | null;
  /** Finding the chapters right now. */
  finding: boolean;
  /** Pages being read, stopped with some missing, or all in. */
  reading: BookReading;
  /** Getting its pages together for questions. */
  making: boolean;
  error: string | null;
  onBack: () => void;
  onMore: () => void;
  onFindChapters: () => void;
  onPlay: (chapter: BookChapter) => void;
  onOpenChapter: (chapter: BookChapter, tab?: 'revise') => void;
  onRead: () => void;
  /** Reads only the pages still missing. */
  onReadAgain: () => void;
  /** Photos (or the PDF) for the pages still missing. */
  onNewPages: (from: 'camera' | 'gallery') => void;
  /** Questions on the whole book. */
  onMakeQuestions: () => void;
};

const HEAD = 300;
const HEAD_GRADIENT = ['#6C80F6', '#7479EE', '#7A70E9'] as const;

export function BookView({
  topInset,
  bottomInset,
  book,
  chapters,
  statuses,
  finding,
  reading,
  making,
  error,
  onBack,
  onMore,
  onFindChapters,
  onPlay,
  onOpenChapter,
  onRead,
  onReadAgain,
  onNewPages,
  onMakeQuestions,
}: Props) {
  const list = chapters ?? [];
  const ready = chapters !== null && statuses !== null && !finding;
  const status = (c: BookChapter) => statuses?.[c.id] ?? null;
  const learnedCount = ready ? list.filter((c) => status(c)?.kind !== 'open').length : 0;
  const running = reading.kind === 'running';
  // No chapters to pick from: the questions come from the whole book.
  const whole = chapters !== null && chapters.length === 0 && !finding && !running;
  const canFind = whole && Math.max(book.pagesRead, reading.kind === 'stopped' ? reading.total - reading.missing : book.pageCount) >= CHAPTER_PAGES;
  const { name, volume } = splitVolume(book.title);
  const tone = bookTone(book);

  // The bar over the header: today's revision first, else the next chapter to learn.
  const due = ready ? list.find((c) => status(c)?.kind === 'due') ?? null : null;
  const next = ready && !due ? list.find((c) => status(c)?.kind === 'open') ?? null : null;
  const dueDay = due ? status(due)?.revision?.due?.day : null;

  const chip = running
    ? `Page ${reading.done} of ${reading.total}`
    : ready && list.length > 0
      ? `${learnedCount} of ${list.length} learned`
      : null;

  return (
    <View style={s.flex}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 120 }} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={[...HEAD_GRADIENT]} locations={[0, 0.62, 1]} style={[s.head, { height: HEAD + topInset }]}>
          <View style={s.headDeco} pointerEvents="none">
            <View style={s.headDecoInner} />
          </View>
          <View style={[s.headArt, { top: topInset + 72 }]} pointerEvents="none">
            <HeadArt />
          </View>
          <Rise style={[s.cover, { top: topInset + 86 }]}>
            <View style={s.coverShadow}>
              <CoverDrawing width={112} tone={tone} mark={coverMark(bookSubjectCode(book))} volume={volume ? volume.toUpperCase() : null} />
            </View>
          </Rise>
          <Rise delay={80} style={[s.headText, { top: topInset + 104 }]}>
            {book.subjectName ? <Text style={s.eyebrow}>{book.subjectName}</Text> : null}
            <Text style={s.title} accessibilityRole="header" numberOfLines={2}>
              {name}
            </Text>
            {volume ? <Text style={s.line}>{volume}</Text> : null}
            {chip ? (
              <View style={s.glass} accessibilityLabel={chip}>
                {running ? (
                  <View style={s.glassSpin}>
                    <TintSpinner size={18} color="#FFFFFF" />
                  </View>
                ) : (
                  <Ring size={26} stroke={3.5} progress={list.length ? learnedCount / list.length : 0} track="rgba(255,255,255,0.28)" />
                )}
                <Text style={s.glassText}>{chip}</Text>
              </View>
            ) : null}
          </Rise>
          <View style={[s.topRow, { top: topInset + 16 }]}>
            <CircleButton onPress={onBack} label="Back" glyph="back" tone="onColor" />
            <CircleButton onPress={onMore} label="More" glyph="more" tone="onColor" />
          </View>
        </LinearGradient>

        {due || next ? (
          <Rise delay={60} style={s.contWrap}>
            <PressScale
              onPress={() => (due ? onOpenChapter(due, 'revise') : next && onPlay(next))}
              accessibilityRole="button"
              accessibilityLabel={
                due ? `Revise today: ${due.title}, day ${dueDay ?? ''}` : `Continue with ${next!.title}`
              }
              style={s.cont}
            >
              <View style={s.flexText}>
                <Text style={s.contTitle}>{due ? 'Revise today' : 'Continue'}</Text>
                <Text style={s.contSub} numberOfLines={1}>
                  {due
                    ? `${due.title} · day ${dueDay ?? ''}`
                    : [next!.title, pagesLabel(next!.pageFrom, next!.pageTo)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <View style={s.gold}>
                <PlayMark size={14} color={look.navy} />
              </View>
            </PressScale>
          </Rise>
        ) : null}

        <View style={[s.sheet, !(due || next) && { marginTop: 24 }]}>
          {error ? <ErrorNote text={error} style={s.error} /> : null}
          {reading.kind === 'stopped' ? (
            <Rise>
              <StoppedCard book={book} reading={reading} onReadAgain={onReadAgain} onNewPages={onNewPages} />
            </Rise>
          ) : null}
          {chapters === null || finding || (chapters.length > 0 && statuses === null) ? (
            <View style={s.center}>
              {finding ? <TintSpinner size={22} color={look.periwinkle} /> : <Spinner light={false} />}
              {finding ? <Text style={s.findingText}>Finding chapters</Text> : null}
            </View>
          ) : chapters.length === 0 ? (
            running ? (
              <View style={s.center}>
                <TintSpinner size={22} color={look.periwinkle} />
                <Text style={s.findingText}>
                  Reading · {reading.done} of {reading.total}
                </Text>
              </View>
            ) : canFind ? (
              <View style={s.empty}>
                <SoftButton label="Find chapters" onPress={onFindChapters} />
              </View>
            ) : null
          ) : (
            <>
              <Rise delay={100}>
                <View style={s.lab}>
                  <Text style={s.h2} accessibilityRole="header">
                    Chapters
                  </Text>
                  <Text style={s.cnt}>
                    {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'}
                  </Text>
                </View>
              </Rise>
              {chapters.map((c, i) => (
                <Rise key={c.id} delay={Math.min(120 + i * 40, 400)}>
                  <ChapterRow
                    chapter={c}
                    status={status(c)}
                    onPress={() => {
                      const st = status(c);
                      if (!st || st.kind === 'open') onPlay(c);
                      else onOpenChapter(c, st.kind === 'due' ? 'revise' : undefined);
                    }}
                  />
                </Rise>
              ))}
            </>
          )}
        </View>
      </ScrollView>

      <BottomBar bottomInset={bottomInset}>
        {whole ? (
          <>
            <SoftButton label="Open the book" onPress={onRead} />
            <PrimaryButton label="Make questions" onPress={onMakeQuestions} loading={making} style={s.grow} />
          </>
        ) : (
          <PillButton
            label="Open the book"
            onPress={onRead}
            leading={<Glyph name="book" size={19} color="#FFFFFF" strokeWidth={2} />}
            style={s.grow}
          />
        )}
      </BottomBar>
    </View>
  );
}

type Stopped = Extract<BookReading, { kind: 'stopped' }>;

/** "Couldn't read this page", "Couldn't read 2 of 6 pages", or what stopped the reading. */
function stoppedWords(book: Book, r: Stopped): { title: string; sub: string | null } {
  const left = r.total === 1 ? null : `${r.missing} of ${r.total} pages left`;
  if (r.stop === 'cap') return { title: "Today's 150 pages are used", sub: left ? `${left} · try tomorrow` : 'Try tomorrow' };
  if (r.stop === 'offline') return { title: 'No internet', sub: left };
  if (r.stop === 'no_copy') return { title: book.source === 'pdf' ? "The PDF isn't on this phone" : "The photos aren't on this phone", sub: left };
  if (r.missing < r.total) return { title: `Couldn't read ${r.missing} of ${r.total} pages`, sub: null };
  return { title: r.total === 1 ? "Couldn't read this page" : "Couldn't read these pages", sub: null };
}

/** Pages are missing and nothing is reading them: what happened, and the way on. */
function StoppedCard({
  book,
  reading,
  onReadAgain,
  onNewPages,
}: {
  book: Book;
  reading: Stopped;
  onReadAgain: () => void;
  onNewPages: (from: 'camera' | 'gallery') => void;
}) {
  const { title, sub } = stoppedWords(book, reading);
  const one = reading.missing === 1;
  const photos = book.source === 'photos';
  return (
    <View style={s.stopped}>
      <View style={s.stoppedTop}>
        <View style={s.stoppedIcon}>
          <Art name={photos ? 'image' : 'file'} size={20} color={colors.redText} strokeWidth={2} />
        </View>
        <View style={s.flexText} accessibilityRole="alert">
          <Text style={s.contTitle}>{title}</Text>
          {sub ? <Text style={s.contSub}>{sub}</Text> : null}
        </View>
      </View>
      <View style={s.stoppedRow}>
        {reading.stop === 'no_copy' ? (
          <SmallPill label={photos ? (one ? 'Pick the photo again' : 'Pick the photos again') : 'Pick the PDF again'} onPress={() => onNewPages('gallery')} />
        ) : (
          <>
            <SmallPill label="Try again" onPress={onReadAgain} />
            {photos && reading.stop !== 'cap' && reading.stop !== 'offline' ? (
              <SmallPill label={one ? 'New photo' : 'New photos'} onPress={() => onNewPages(one ? 'camera' : 'gallery')} />
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

function SmallPill({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" containerStyle={s.grow} style={s.smallPill}>
      <Text style={s.smallPillText} numberOfLines={1}>
        {label}
      </Text>
    </PressScale>
  );
}

function ChapterRow({ chapter, status, onPress }: { chapter: BookChapter; status: ChapterStatus | null; onPress: () => void }) {
  const no = String(chapter.position).padStart(2, '0');
  const kind = status?.kind ?? 'open';
  const now = kind === 'due';
  const meta = status?.meta ?? pagesLabel(chapter.pageFrom, chapter.pageTo);
  const action = kind === 'open' ? 'make a pack on it' : now ? 'revise it' : 'open it';
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${no}, ${chapter.title}${meta ? `, ${meta}` : ''}, ${action}`}
      style={[s.part, now && s.partNow]}
    >
      <Text style={[s.num, now && s.numNow]}>{no}</Text>
      <View style={s.flexText}>
        <Text style={s.ptitle} numberOfLines={2}>
          {chapter.title}
        </Text>
        {meta ? <Text style={s.psub}>{meta}</Text> : null}
      </View>
      <View style={s.go}>
        {kind === 'learned' ? (
          <View style={[s.goDot, { backgroundColor: colors.green }]}>
            <Glyph name="check" size={15} color="#FFFFFF" strokeWidth={3} />
          </View>
        ) : kind === 'due' ? (
          <View style={[s.goDot, { backgroundColor: look.sun }]}>
            <ReviseIcon size={17} color={look.navy} />
          </View>
        ) : kind === 'fresh' ? (
          <View style={[s.goDot, { backgroundColor: look.lavender }]}>
            <Sparkle size={15} color={PERI_INK} />
          </View>
        ) : (
          <View style={[s.goDot, { backgroundColor: 'rgba(21,21,26,0.05)' }]}>
            <Glyph name="chevronRight" size={16} color={CHEVRON} strokeWidth={2.2} />
          </View>
        )}
      </View>
    </PressScale>
  );
}

/** The header's scattered dots, the cover's floor shadow and two sparkles (LBook). */
function HeadArt() {
  return (
    <Svg width={350} height={200} viewBox="0 0 350 200">
      <G fill="#FFFFFF" opacity={0.35}>
        <Circle cx={186} cy={182} r={2.2} />
        <Circle cx={330} cy={40} r={2.2} />
        <Circle cx={150} cy={8} r={1.8} />
      </G>
      <Ellipse cx={72} cy={188} rx={64} ry={5} fill="#4C52C9" opacity={0.45} />
      <Path d="M140 144q0 6 6 6q-6 0-6 6q0-6-6-6q6 0 6-6z" fill="#FFFFFF" />
      <Path d="M318 5q0 5 5 5q-5 0-5 5q0-5-5-5q5 0 5-5z" fill={look.sun} />
    </Svg>
  );
}

/** Board-only colours. */
const PERI_INK = '#5A5FD6';
const CHEVRON = '#9D99A6';

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  flexText: { flex: 1, minWidth: 0, gap: 1 },
  head: {
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  headDeco: {
    position: 'absolute',
    left: -100,
    top: 30,
    width: 330,
    height: 330,
    borderRadius: 165,
    backgroundColor: 'rgba(255,255,255,0.035)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headDecoInner: {
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  headArt: { position: 'absolute', left: 20, width: 350, height: 200 },
  topRow: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cover: {
    position: 'absolute',
    left: 30,
    transform: [{ rotate: '-5deg' }],
  },
  coverShadow: {
    borderTopLeftRadius: 5,
    borderBottomLeftRadius: 5,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    boxShadow: '0 16px 22px rgba(40,36,110,0.32)',
  },
  headText: { position: 'absolute', left: 172, right: 18, gap: 2 },
  eyebrow: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: 'rgba(255,255,255,0.85)' },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.4, color: '#FFFFFF' },
  line: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.92)' },
  glass: {
    marginTop: 12,
    alignSelf: 'flex-start',
    height: 34,
    paddingLeft: 4,
    paddingRight: 12,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  glassSpin: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  glassText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: '#FFFFFF' },
  contWrap: { marginTop: -32, marginHorizontal: 24 },
  cont: {
    height: 64,
    paddingLeft: 18,
    paddingRight: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 14px 30px rgba(36,34,90,0.16), 0 0 0 0.5px rgba(17,17,17,0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  contTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  contSub: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  gold: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 14px rgba(255,170,30,0.35)',
  },
  sheet: { marginTop: 20, marginHorizontal: 14 },
  error: { marginBottom: 14, marginHorizontal: 6 },
  lab: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginBottom: 10,
  },
  h2: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  cnt: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  part: {
    minHeight: 64,
    paddingLeft: 2,
    paddingRight: 10,
    paddingVertical: 8,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  partNow: {
    marginVertical: 4,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 1.5px #7479EE, 0 10px 22px rgba(116,121,238,0.14)',
  },
  num: {
    width: 46,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 17,
    lineHeight: 22,
    color: '#C3C5F7',
    fontVariant: ['tabular-nums'],
  },
  numNow: { color: look.periwinkle },
  ptitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  psub: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  go: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  goDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 36, gap: 12 },
  findingText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.muted },
  empty: { paddingTop: 8, paddingHorizontal: 6 },
  grow: { flex: 1 },
  stopped: {
    marginHorizontal: 6,
    marginBottom: 16,
    padding: 14,
    gap: 12,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 10px 24px rgba(28,22,51,0.07), 0 0 0 0.5px rgba(17,17,17,0.05)',
  },
  stoppedTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stoppedIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stoppedRow: { flexDirection: 'row', gap: 8 },
  smallPill: {
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 14,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPillText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.purple },
});
