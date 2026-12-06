import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { PressScale, useReduceMotion } from '../../home/homeMotion';
import { Book, booksApi } from '../../../state/books';
import { readingApi } from '../../../state/bookReading';
import type { BookQuestionsRequest } from '../../../state/NavigationProvider';
import { askAboutPage } from '../../../state/studyAgent';
import { colors, gradients, look } from '../../../theme';
import { bookFiles, LocalBook } from '../../../utils/bookFiles';
import { useHardwareBackHandler } from '../../../utils/hardwareBack';
import { pickStudyPdf } from '../../../utils/pdfPicker';
import { pickStudyPhotos } from '../../../utils/studyPhotos';
import { ErrorNote, font, Glyph, PrimaryButton, Sparkle } from '../../study/ui';
import { Art } from '../bookArt';
import { AnswerSheet, SheetRequest } from './AnswerSheet';
import { PageSlider } from './PageSlider';
import { PdfPages } from './PdfPages';
import { PhotoPages, PhotoPagesHandle } from './PhotoPages';
import { PageSelection, PdfPagesHandle } from './viewerHost';

/**
 * The book reader (boards KReader, KSelect, KAnswer, KPhoto). The page
 * fills the screen; a slim top bar (back, title, "p. 184 / 280") and a
 * bottom bar (the page slider, "Ask about this page") slide away on a tap.
 * A PDF is drawn by pdf.js from the copy on the phone (utils/bookFiles); a
 * photo book shows its saved photos. Selecting text brings up Explain · Ask ·
 * Make questions. Where the student is gets saved per book (state/bookReading).
 */

type Props = {
  book: Book;
  topInset: number;
  bottomInset: number;
  onBack: () => void;
  onMakeQuestions: (request: BookQuestionsRequest) => void;
  /**
   * Opens at this page (Open page under a missed question). A look, not
   * where they are reading: the saved spot stays as it was.
   */
  startAt?: number;
};

const TOP_BAR = 56;
/** 8 + slider 36 + 4 + button 48 + 18. */
const BOTTOM_BAR = 114;
/** Fewer characters than this on a page and the next page comes too. */
const THIN_PAGE = 400;
const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

export function ReaderView({ book, topInset, bottomInset, onBack, onMakeQuestions, startAt }: Props) {
  const { width: screenW } = useWindowDimensions();
  const reduce = useReduceMotion();
  const [local, setLocal] = useState<LocalBook | null | undefined>(undefined);
  const [startPage, setStartPage] = useState(1);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(Math.max(1, book.pageCount));
  const [preview, setPreview] = useState<number | null>(null);
  const [bars, setBars] = useState(true);
  const [shown, setShown] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [viewKey, setViewKey] = useState(0);
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [selection, setSelection] = useState<PageSelection | null>(null);
  const [menuW, setMenuW] = useState(0);
  const [sheet, setSheet] = useState<SheetRequest | null>(null);
  const [mcqBusy, setMcqBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const pdf = useRef<PdfPagesHandle>(null);
  const photos = useRef<PhotoPagesHandle>(null);
  const sheetRef = useRef<SheetRequest | null>(null);
  sheetRef.current = sheet;
  const sheetKey = useRef(0);
  const pageRef = useRef(1);
  const totalRef = useRef(total);
  totalRef.current = total;
  const barsAnim = useRef(new Animated.Value(1)).current;

  // The book's copy on this phone, and where the student was.
  useEffect(() => {
    let alive = true;
    void Promise.all([bookFiles.open(book.id, book.source, book.pageCount), readingApi.get(book.id)]).then(([file, spot]) => {
      if (!alive) return;
      const start = Math.max(1, startAt ?? spot?.page ?? 1);
      setStartPage(start);
      setPage(start);
      pageRef.current = start;
      if (file?.kind === 'photos') setTotal(file.uris.length);
      setLocal(file);
    });
    return () => {
      alive = false;
    };
    // Opened once per book; a new startAt comes with a new key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, book.source, book.pageCount]);

  // Saved a moment after the page settles, and once more on the way out (not for a look at one page).
  const glance = startAt !== undefined;
  useEffect(() => {
    if (!local || glance) return;
    const t = setTimeout(() => void readingApi.save(book.id, page, totalRef.current), 700);
    return () => clearTimeout(t);
  }, [book.id, page, local, glance]);
  useEffect(() => () => void (glance ? undefined : readingApi.save(book.id, pageRef.current, totalRef.current)), [book.id, glance]);

  useEffect(() => {
    if (reduce) {
      barsAnim.setValue(bars ? 1 : 0);
      return;
    }
    Animated.timing(barsAnim, { toValue: bars ? 1 : 0, duration: 300, easing: EASE, useNativeDriver: true }).start();
  }, [bars, reduce, barsAnim]);

  const onPage = useCallback((n: number) => {
    pageRef.current = n;
    setPage(n);
  }, []);

  function goTo(n: number) {
    const target = Math.min(Math.max(1, n), totalRef.current);
    onPage(target);
    if (local?.kind === 'pdf') pdf.current?.goto(target);
    else photos.current?.goto(target);
  }

  function clearSelection() {
    pdf.current?.clearSelection();
    setSelection(null);
  }

  function openSheet(mode: SheetRequest['mode'], at: number, picked: string | null) {
    sheetKey.current += 1;
    setNote(null);
    setSheet({ mode, page: at, selection: picked, key: sheetKey.current });
  }

  /** One page's text: the PDF's text layer, else what was read in when the book was added. */
  async function textOf(n: number): Promise<string> {
    if (local?.kind === 'pdf') {
      const t = (await pdf.current?.pageText(n)) ?? '';
      if (t.trim().length >= 40) return t;
    }
    const out = await booksApi.pageTexts(book.id, n, n);
    return out.ok ? out.data[0]?.text ?? '' : '';
  }

  const ask = useCallback(
    async (question: string) => {
      const req = sheetRef.current;
      if (!req) return { points: null, error: 'Pick a page first.' };
      // Only the PDF's own text is sent; a photo page is read on the server from its saved text.
      const text = local?.kind === 'pdf' ? (await pdf.current?.pageText(req.page)) ?? '' : '';
      const out = await askAboutPage({ bookId: book.id, page: req.page, text, selection: req.selection }, question);
      return { points: out.points, error: out.error ? out.error.message : null };
    },
    [book.id, local]
  );

  async function makeQuestions(at: number, count: number, focus: string | null) {
    if (mcqBusy) return;
    setMcqBusy(true);
    setNote(null);
    const pages: { n: number; text: string }[] = [];
    const first = await textOf(at);
    if (first.trim()) pages.push({ n: at, text: first });
    if (first.trim().length < THIN_PAGE && at < totalRef.current) {
      const next = await textOf(at + 1);
      if (next.trim()) pages.push({ n: at + 1, text: next });
    }
    setMcqBusy(false);
    const words = pages.reduce((n, p) => n + p.text.trim().length, 0);
    if (pages.length === 0 || words < 120) {
      setNote("There isn't enough text on this page to make questions from.");
      return;
    }
    setSheet(null);
    onMakeQuestions({
      label: `${book.title} · p. ${at}`,
      material: { from: pages[0].n, to: pages[pages.length - 1].n, pages, scans: [], figures: [] },
      count,
      focus,
    });
  }

  function pick(action: 'explain' | 'ask' | 'questions') {
    const sel = selection;
    clearSelection();
    if (!sel) return;
    if (action === 'questions') void makeQuestions(sel.page, 5, sel.text);
    else openSheet(action, sel.page, sel.text);
  }

  async function relink() {
    setLinkError(null);
    if (book.source === 'pdf') {
      const { pdf: picked, error } = await pickStudyPdf();
      if (error) return setLinkError(error);
      if (!picked) return;
      setLinking(true);
      const saved = picked.uri ? await bookFiles.savePdf(book.id, picked.uri) : false;
      picked.source.close?.();
      if (!saved) {
        setLinking(false);
        return setLinkError("Couldn't keep that PDF on this phone. Try again.");
      }
    } else {
      const { photos: picked, error } = await pickStudyPhotos(Math.max(1, Math.min(60, book.pageCount)));
      if (error) return setLinkError(error);
      if (picked.length === 0) return;
      setLinking(true);
      if (!(await bookFiles.savePhotos(book.id, picked))) {
        setLinking(false);
        return setLinkError("Couldn't keep those photos on this phone. Try again.");
      }
    }
    const file = await bookFiles.open(book.id, book.source, book.pageCount);
    setLinking(false);
    setFailure(null);
    setShown(false);
    if (file?.kind === 'photos') setTotal(file.uris.length);
    setLocal(file);
    setViewKey((k) => k + 1);
  }

  useHardwareBackHandler(() => {
    if (sheet) setSheet(null);
    else if (selection) clearSelection();
    else onBack();
  });

  // Free the open file when the reader closes.
  useEffect(() => {
    return () => {
      if (local?.kind === 'pdf') local.source.close?.();
    };
  }, [local]);

  const topH = topInset + TOP_BAR;
  const bottomH = bottomInset + BOTTOM_BAR;
  const topPad = topH + 8;
  const bottomPad = bottomH + 8;
  const shownPage = preview ?? page;
  const ready = !!local && !failure;

  const topBar = (
    <View style={[s.top, { height: topH, paddingTop: topInset }]}>
      <PressScale onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={4} to={0.92} style={s.back}>
        <Glyph name="back" size={22} color={colors.ink} strokeWidth={2.2} />
      </PressScale>
      <Text style={s.title} numberOfLines={1} accessibilityRole="header">
        {book.title}
      </Text>
      {ready ? (
        <Text style={s.pg} accessibilityLabel={`Page ${shownPage} of ${total}`}>
          p. {shownPage} / {total}
        </Text>
      ) : null}
    </View>
  );

  // Not on this phone (or on web): say so, with the way back in.
  if (local === undefined || !bookFiles.supported || local === null) {
    const web = !bookFiles.supported;
    const isPdf = book.source === 'pdf';
    return (
      <View style={s.screen}>
        <StatusBar style="dark" />
        {local === undefined && !web ? (
          <View style={s.center}>
            <ActivityIndicator color={colors.purple} />
          </View>
        ) : (
          <View style={[s.center, { paddingTop: topH, paddingBottom: bottomInset + 24 }]}>
            <View style={s.emptyIcon}>
              {web ? (
                <Glyph name="book" size={26} color={look.lavenderInk} strokeWidth={1.9} />
              ) : (
                <Art name={isPdf ? 'file' : 'image'} size={26} color={look.lavenderInk} />
              )}
            </View>
            <Text style={s.emptyTitle}>
              {web ? 'Open this book on your phone' : isPdf ? "This PDF isn't on this phone" : "These photos aren't on this phone"}
            </Text>
            <Text style={s.emptyBody}>
              {web
                ? 'Books open in the GroupMate app.'
                : isPdf
                  ? 'Pick the same PDF again to read it here.'
                  : 'Pick the same page photos again, in order.'}
            </Text>
            {linkError ? <ErrorNote text={linkError} style={s.emptyError} /> : null}
            {web ? null : (
              <PrimaryButton
                label={isPdf ? 'Pick the PDF again' : 'Pick the photos again'}
                onPress={() => void relink()}
                loading={linking}
                style={s.emptyBtn}
              />
            )}
          </View>
        )}
        <View style={s.topLayer}>{topBar}</View>
      </View>
    );
  }

  const barStyle = (dir: 1 | -1, h: number) => ({
    opacity: barsAnim,
    transform: [{ translateY: barsAnim.interpolate({ inputRange: [0, 1], outputRange: [dir * h, 0] }) }],
  });

  // Explain · Ask · Make questions, above the selected words (below them near the top).
  let menu: { left: number; top: number; arrowX: number; below: boolean } | null = null;
  if (selection && !sheet) {
    const r = selection.rect;
    const w = menuW || 280;
    const cx = r.x + r.w / 2;
    const left = Math.min(Math.max(12, cx - w / 2), screenW - w - 12);
    const above = r.y - 44 - 18;
    const below = above < (bars ? topH : topInset) + 8;
    menu = { left, top: below ? r.y + r.h + 30 : above, arrowX: Math.min(Math.max(16, cx - left - 7), w - 30), below };
  }

  return (
    <View style={s.screen}>
      <StatusBar style="dark" hidden={!bars && Platform.OS !== 'web'} />
      {failure ? (
        <View style={[s.center, { paddingTop: topH }]}>
          <Text style={s.emptyTitle}>{failure}</Text>
          <PrimaryButton
            label="Try again"
            onPress={() => {
              setFailure(null);
              setShown(false);
              setViewKey((k) => k + 1);
            }}
            style={s.emptyBtn}
          />
          {book.source === 'pdf' ? (
            <Pressable onPress={() => void relink()} accessibilityRole="button" style={s.textBtn}>
              <Text style={s.textBtnLabel}>Pick the PDF again</Text>
            </Pressable>
          ) : null}
        </View>
      ) : local.kind === 'pdf' ? (
        <PdfPages
          key={viewKey}
          ref={pdf}
          source={local.source}
          startPage={pageRef.current || startPage}
          topPad={topPad}
          bottomPad={bottomPad}
          onOpened={(n) => setTotal(n)}
          onShown={() => setShown(true)}
          onPage={onPage}
          onTap={() => setBars((b) => !b)}
          onSelection={setSelection}
          onError={(code) =>
            setFailure(
              code === 'password'
                ? 'This PDF is locked with a password.'
                : code === 'broken'
                  ? 'This PDF looks damaged.'
                  : code === 'offline'
                    ? "Couldn't start the reader. Check your internet."
                    : "Couldn't open this PDF."
            )
          }
        />
      ) : (
        <PhotoPages
          key={viewKey}
          ref={photos}
          uris={local.uris}
          startPage={startPage}
          topPad={topPad}
          bottomPad={bottomPad}
          onPage={onPage}
          onTap={() => setBars((b) => !b)}
        />
      )}

      {local.kind === 'pdf' && !shown && !failure ? (
        <View style={s.loading} pointerEvents="none">
          <ActivityIndicator color={colors.purple} />
        </View>
      ) : null}

      {menu ? (
        <View
          style={[s.menu, { left: menu.left, top: menu.top, opacity: menuW ? 1 : 0 }]}
          onLayout={(e) => setMenuW(e.nativeEvent.layout.width)}
          accessibilityRole="menu"
          accessibilityLabel="Selected text"
        >
          <View style={[s.arrow, menu.below ? s.arrowUp : s.arrowDown, { left: menu.arrowX }]} />
          <MenuItem label="Explain" onPress={() => pick('explain')} spark />
          <View style={s.sep} />
          <MenuItem label="Ask" onPress={() => pick('ask')} />
          <View style={s.sep} />
          <MenuItem label="Make questions" onPress={() => pick('questions')} />
        </View>
      ) : null}

      <Animated.View style={[s.topLayer, barStyle(-1, topH)]} pointerEvents={bars ? 'box-none' : 'none'}>
        {topBar}
      </Animated.View>

      <Animated.View
        style={[s.bottom, { paddingBottom: 18 + bottomInset }, barStyle(1, bottomH)]}
        pointerEvents={bars && !failure ? 'auto' : 'none'}
      >
        <PageSlider page={page} total={total} onPreview={setPreview} onCommit={goTo} />
        <PressScale
          onPress={() => {
            clearSelection();
            openSheet('page', pageRef.current, null);
          }}
          accessibilityRole="button"
          containerStyle={{ marginTop: 4 }}
          style={s.ask}
        >
          <LinearGradient colors={gradients.purpleDeep} style={s.askFill}>
            <Sparkle size={16} />
            <Text style={s.askText}>Ask about this page</Text>
          </LinearGradient>
        </PressScale>
      </Animated.View>

      <AnswerSheet
        request={sheet}
        bottomInset={bottomInset}
        ask={ask}
        mcqBusy={mcqBusy}
        onMakeMcqs={() => sheet && void makeQuestions(sheet.page, 3, sheet.selection)}
        onClose={() => setSheet(null)}
      />

      {note ? (
        <Pressable
          onPress={() => setNote(null)}
          style={[s.note, { bottom: (sheet ? 24 : bottomH + 12) + (sheet ? bottomInset : 0) }]}
          accessibilityRole="alert"
        >
          <Text style={s.noteText}>{note}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function MenuItem({ label, onPress, spark }: { label: string; onPress: () => void; spark?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="menuitem" style={({ pressed }) => [s.item, pressed && s.itemPressed]}>
      {spark ? <Sparkle size={14} /> : null}
      <Text style={s.itemText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#E9E7E2' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, backgroundColor: colors.bg },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  topLayer: { position: 'absolute', left: 0, right: 0, top: 0 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 6,
    paddingRight: 16,
    backgroundColor: 'rgba(250,249,247,0.98)',
    boxShadow: '0 0.5px 0 rgba(17,17,17,0.08)',
  },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  pg: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 8,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(250,249,247,0.98)',
    boxShadow: '0 -0.5px 0 rgba(17,17,17,0.08)',
  },
  ask: { height: 48, borderRadius: 24, boxShadow: '0 10px 20px rgba(88,54,214,0.26)' },
  askFill: { flex: 1, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  askText: { fontFamily: font.semiBold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  menu: {
    position: 'absolute',
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: look.navy,
    borderRadius: 16,
    paddingHorizontal: 4,
    boxShadow: '0 12px 28px rgba(20,21,47,0.3)',
  },
  arrow: { position: 'absolute', width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  arrowDown: { bottom: -6, borderTopWidth: 7, borderTopColor: look.navy },
  arrowUp: { top: -6, borderBottomWidth: 7, borderBottomColor: look.navy },
  item: { height: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12 },
  itemPressed: { backgroundColor: 'rgba(255,255,255,0.08)' },
  itemText: { fontFamily: font.medium, fontSize: 14, lineHeight: 18, color: '#FFFFFF' },
  sep: { width: 0.5, height: 20, backgroundColor: 'rgba(255,255,255,0.22)' },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: colors.ink, textAlign: 'center' },
  emptyBody: { marginTop: 6, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' },
  emptyError: { marginTop: 16, alignSelf: 'stretch' },
  emptyBtn: { marginTop: 24, alignSelf: 'stretch' },
  textBtn: { marginTop: 12, paddingVertical: 10, paddingHorizontal: 12 },
  textBtnLabel: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.purple },
  note: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 16,
    backgroundColor: look.night,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  noteText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: '#FFFFFF' },
});
