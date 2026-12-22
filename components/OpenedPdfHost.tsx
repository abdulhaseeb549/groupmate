import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale } from './home/homeMotion';
import { PdfPages } from './books/reader/PdfPages';
import { PdfPagesHandle } from './books/reader/viewerHost';
import { useNavigation } from '../state/NavigationProvider';
import { openedPdf, useOpenedPdf } from '../state/openedPdf';
import { isOpenedFileLink, PickedStudyPdf, studyPdfFromLink } from '../utils/pdfPicker';
import { colors, gradients } from '../theme';
import { ErrorNote, font, Glyph, PrimaryButton, Sparkle } from './study/ui';

/** Links already taken in this run of the app (a cold-start link is read again on every mount). */
const handled = new Set<string>();

const TOP_BAR = 56;
/** 8 + buttons 48 + 18. */
const BOTTOM_BAR = 74;

/**
 * "Open with" CapBuddy (his 9 Dec ask): a PDF opened from Files, WhatsApp
 * or Downloads shows here in the book reader's look, with "Add to my books"
 * and "Make MCQs" under it. Adding it makes it a book, where Ask, Explain
 * and Make questions all work. Signed-in only: mounted by
 * PushNotificationRegistrar. Over everything, as a Modal.
 */
export function OpenedPdfHost() {
  const opened = useOpenedPdf();
  const { setActiveTab, openPack, closePack } = useNavigation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const take = async (url: string | null) => {
      if (!isOpenedFileLink(url) || handled.has(url)) return;
      handled.add(url);
      setError(null);
      setBusy(true);
      const out = await studyPdfFromLink(url);
      if (!alive) return;
      setBusy(false);
      if (out.pdf) openedPdf.open(out.pdf);
      else if (out.error) setError(out.error);
    };
    void Linking.getInitialURL().then(take);
    const subscription = Linking.addEventListener('url', ({ url }) => void take(url));
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  const reading = opened && opened.goingTo === null ? opened.pdf : null;

  function close() {
    setError(null);
    openedPdf.clear();
  }

  return (
    <Modal visible={busy || !!error || !!reading} animationType="slide" onRequestClose={close} statusBarTranslucent>
      {reading ? (
        <OpenedPdfReader
          pdf={reading}
          onClose={close}
          onAddBook={() => {
            openedPdf.handTo('book');
            openPack({ name: 'addBook', opened: true });
          }}
          onMakeMcqs={() => {
            openedPdf.handTo('study');
            closePack();
            setActiveTab('study');
          }}
        />
      ) : (
        <View style={s.center}>
          <StatusBar style="dark" />
          {error ? (
            <>
              <ErrorNote text={error} />
              <PrimaryButton label="Close" onPress={close} style={s.closeBtn} />
            </>
          ) : (
            <ActivityIndicator color={colors.purple} />
          )}
        </View>
      )}
    </Modal>
  );
}

function OpenedPdfReader({
  pdf,
  onClose,
  onAddBook,
  onMakeMcqs,
}: {
  pdf: PickedStudyPdf;
  onClose: () => void;
  onAddBook: () => void;
  onMakeMcqs: () => void;
}) {
  const insets = useSafeAreaInsets();
  const ref = useRef<PdfPagesHandle>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [shown, setShown] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [viewKey, setViewKey] = useState(0);

  const topH = insets.top + TOP_BAR;
  const bottomH = insets.bottom + BOTTOM_BAR;
  const title = pdf.name.replace(/\.pdf$/i, '');

  return (
    <View style={s.screen}>
      <StatusBar style="dark" />
      {failure ? (
        <View style={[s.center, { paddingTop: topH, paddingBottom: bottomH }]}>
          <Text style={s.failTitle}>{failure}</Text>
          <PrimaryButton
            label="Try again"
            onPress={() => {
              setFailure(null);
              setShown(false);
              setViewKey((k) => k + 1);
            }}
            style={s.closeBtn}
          />
        </View>
      ) : (
        <PdfPages
          key={viewKey}
          ref={ref}
          source={pdf.source}
          startPage={1}
          topPad={topH + 8}
          bottomPad={bottomH + 8}
          onOpened={setTotal}
          onShown={() => setShown(true)}
          onPage={setPage}
          onTap={() => undefined}
          onSelection={() => undefined}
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
      )}

      {!shown && !failure ? (
        <View style={s.loading} pointerEvents="none">
          <ActivityIndicator color={colors.purple} />
        </View>
      ) : null}

      <View style={[s.top, { height: topH, paddingTop: insets.top }]}>
        <PressScale onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={4} to={0.92} style={s.back}>
          <Glyph name="back" size={22} color={colors.ink} strokeWidth={2.2} />
        </PressScale>
        <Text style={s.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {total > 0 ? (
          <Text style={s.pg} accessibilityLabel={`Page ${page} of ${total}`}>
            p. {page} / {total}
          </Text>
        ) : null}
      </View>

      <View style={[s.bottom, { paddingBottom: 18 + insets.bottom }]}>
        <PressScale onPress={onMakeMcqs} accessibilityRole="button" containerStyle={s.half} style={s.second}>
          <Sparkle size={15} />
          <Text style={s.secondText}>Make questions</Text>
        </PressScale>
        <PressScale onPress={onAddBook} accessibilityRole="button" containerStyle={s.half} style={s.main}>
          <LinearGradient colors={gradients.purpleDeep} style={s.mainFill}>
            <Glyph name="book" size={17} color="#FFFFFF" strokeWidth={2} />
            <Text style={s.mainText}>Add to my books</Text>
          </LinearGradient>
        </PressScale>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#E9E7E2' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, backgroundColor: colors.bg },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  closeBtn: { marginTop: 16, alignSelf: 'stretch' },
  failTitle: { fontFamily: font.medium, fontSize: 16, lineHeight: 22, color: colors.ink, textAlign: 'center' },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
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
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(250,249,247,0.98)',
    boxShadow: '0 -0.5px 0 rgba(17,17,17,0.08)',
  },
  half: { flex: 1 },
  second: {
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 1px rgba(17,17,17,0.1)',
  },
  secondText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  main: { height: 48, borderRadius: 24, boxShadow: '0 10px 20px rgba(88,54,214,0.26)' },
  mainFill: { flex: 1, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  mainText: { fontFamily: font.semiBold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
});
