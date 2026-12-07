import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GradientButton } from '../GradientButton';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { PressScale, Rise, useReduceMotion } from '../home/homeMotion';
import { Glyph, GlyphName, Sparkle } from '../settings/glyphs';
import { PageModal } from '../settings/PageModal';
import { font, PageTitle, TopBar } from '../settings/parts';
import { DeadlineReview } from './DeadlineReview';
import { blankDraft, DeadlineSource, DraftDeadline, parseDeadlines } from '../../state/deadlines';
import { useNavigation } from '../../state/NavigationProvider';
import { getDeadlinePhoto } from '../../utils/deadlinePhoto';
import { colors, look } from '../../theme';
import { StatusScrim } from '../StatusScrim';

type Step = 'menu' | 'paste' | 'type' | 'reading' | 'review' | 'closed';

/**
 * "+" → Add a deadline (board NAddDeadline) → paste / photo / screenshot /
 * type → AI reads it (parse-deadline) → Found N deadlines (board
 * NReviewDeadlines) → save.
 *
 * Mounted once at the app shell and opened through NavigationProvider, so
 * the "+" menu on any tab, and later the Android share sheet, can start it.
 * One whole-screen page; each step fades up in place.
 */
export function AddDeadlineFlow() {
  const { addDeadlineOpen, closeAddDeadline } = useNavigation();
  const [step, setStep] = useState<Step>('closed');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftDeadline[]>([]);
  const [source, setSource] = useState<DeadlineSource>('pasted');
  const [sourceText, setSourceText] = useState<string | null>(null);

  // While the page fades out after closing, keep showing the step it closed on.
  const shown = useRef<Exclude<Step, 'closed'>>('menu');
  if (step !== 'closed') shown.current = step;

  useEffect(() => {
    if (addDeadlineOpen) {
      setStep('menu');
      setText('');
      setError(null);
      setDrafts([]);
      setSourceText(null);
    }
  }, [addDeadlineOpen]);

  function close() {
    setStep('closed');
    closeAddDeadline();
  }

  async function openPaste() {
    setError(null);
    setSource('pasted');
    // A student who copied the message in WhatsApp should not have to paste it.
    try {
      const clip = await Clipboard.getStringAsync();
      if (clip && clip.trim().length >= 8 && clip.length <= 4000) setText(clip.trim());
    } catch {
      // Clipboard access is a nicety; the box still works.
    }
    setStep('paste');
  }

  function openType() {
    setError(null);
    setSource('typed');
    setText('');
    setStep('type');
  }

  async function read(input: { text?: string; image?: { base64: string; mimeType?: string } }, back: Step) {
    setError(null);
    setStep('reading');
    const { deadlines, error: err } = await parseDeadlines(input);
    if (err || !deadlines) {
      setError(err ?? 'Could not read that. Try again.');
      setStep(back);
      return;
    }
    setSourceText(input.text ?? null);
    setDrafts(deadlines.length > 0 ? deadlines : [blankDraft()]);
    setStep('review');
  }

  async function fromPhoto(from: 'camera' | 'gallery') {
    setError(null);
    setSource('photo');
    const { photo, error: err } = await getDeadlinePhoto(from);
    if (err) {
      setError(err);
      return;
    }
    if (!photo) return; // cancelled
    await read({ image: photo }, 'menu');
  }

  function backToInput() {
    setStep(source === 'photo' ? 'menu' : source === 'typed' ? 'type' : 'paste');
  }

  /** Android back: one step at a time, closing from the first page. */
  function goBack() {
    if (step === 'menu') close();
    else if (step === 'paste' || step === 'type') {
      setError(null);
      setStep('menu');
    } else if (step === 'review') backToInput();
    // While reading, back does nothing: the answer is on its way.
  }

  const current = shown.current;

  return (
    <PageModal visible={addDeadlineOpen && step !== 'closed'} onRequestClose={goBack}>
      {current === 'review' ? (
        <DeadlineReview
          drafts={drafts}
          onChange={setDrafts}
          source={source}
          sourceText={sourceText}
          onBack={backToInput}
          onSaved={close}
        />
      ) : current === 'reading' ? (
        <Reading />
      ) : current === 'menu' ? (
        <Menu onClose={close} onPaste={openPaste} onType={openType} onPhoto={fromPhoto} error={error} />
      ) : (
        <TextStep
          key={current}
          typed={current === 'type'}
          text={text}
          onChange={setText}
          error={error}
          onBack={() => {
            setError(null);
            setStep('menu');
          }}
          onSubmit={() => read({ text: text.trim() }, current)}
        />
      )}
    </PageModal>
  );
}

type Tile = {
  glyph: GlyphName;
  bg: string;
  ink: string;
  title: string;
  sub: string;
  onPress: () => void;
  /** The white "Type it" tile carries a shadow and a grey icon box. */
  plain?: boolean;
};

function Menu({
  onClose,
  onPaste,
  onType,
  onPhoto,
  error,
}: {
  onClose: () => void;
  onPaste: () => void;
  onType: () => void;
  onPhoto: (from: 'camera' | 'gallery') => void;
  error: string | null;
}) {
  const insets = useSafeAreaInsets();
  const tiles: Tile[] = [
    { glyph: 'paste', bg: look.lavender, ink: look.lavenderInk, title: 'Paste', sub: 'WhatsApp, email', onPress: onPaste },
    { glyph: 'camera', bg: look.butter, ink: look.butterInk, title: 'Photo', sub: 'Notice board', onPress: () => onPhoto('camera') },
    { glyph: 'picture', bg: look.mintPale, ink: look.mintInk, title: 'Screenshot', sub: 'From gallery', onPress: () => onPhoto('gallery') },
    { glyph: 'typeT', bg: '#FFFFFF', ink: colors.ink, title: 'Type it', sub: 'Name and date', onPress: onType, plain: true },
  ];

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.pad, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }]}
        showsVerticalScrollIndicator={false}
      >
        <TopBar glyph="close" label="Close" onBack={onClose} />
        <Rise>
          <PageTitle style={styles.titleGap}>Add a deadline</PageTitle>
          <Text style={styles.sub}>Any message or photo. The dates get picked out.</Text>

          <View style={styles.grid}>
            {tiles.map((t) => (
              <PressScale
                key={t.title}
                onPress={t.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${t.title}. ${t.sub}`}
                containerStyle={styles.tileCell}
                style={[styles.tile, { backgroundColor: t.bg }, t.plain && styles.tilePlain]}
              >
                <View style={[styles.tileIcon, t.plain && styles.tileIconPlain]}>
                  <Glyph name={t.glyph} size={21.12} color={t.ink} />
                </View>
                <View style={styles.tileWords}>
                  <Text style={[styles.tileTitle, { color: t.ink }]}>{t.title}</Text>
                  <Text style={[styles.tileSub, { color: t.ink }]}>{t.sub}</Text>
                </View>
              </PressScale>
            ))}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.tip} accessible accessibilityLabel="Faster, from WhatsApp: hold the message, Share, GroupMate">
            <Text style={styles.tipEyebrow}>FASTER, FROM WHATSAPP</Text>
            <View style={styles.tipRow}>
              <TipChip label="Hold the message" />
              <Glyph name="arrow" size={14} color="rgba(255,255,255,0.6)" strokeWidth={2.4} />
              <TipChip label="Share" />
              <Glyph name="arrow" size={14} color="rgba(255,255,255,0.6)" strokeWidth={2.4} />
              <TipChip label="GroupMate" />
            </View>
          </View>
        </Rise>
      </ScrollView>
      <StatusScrim />
    </>
  );
}

function TipChip({ label }: { label: string }) {
  return (
    <View style={styles.tipChip}>
      <Text style={styles.tipChipText}>{label}</Text>
    </View>
  );
}

function TextStep({
  typed,
  text,
  onChange,
  error,
  onBack,
  onSubmit,
}: {
  typed: boolean;
  text: string;
  onChange: (t: string) => void;
  error: string | null;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  const ready = text.trim().length >= 3;
  return (
    <KeyboardAvoider style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.pad, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TopBar onBack={onBack} />
        <Rise>
          <PageTitle style={styles.titleGap}>{typed ? 'Type it' : 'Paste a message'}</PageTitle>
          <TextInput
            value={text}
            onChangeText={onChange}
            multiline
            autoFocus={typed || text.length === 0}
            placeholder={typed ? 'DBMS assignment 3, Friday 5 pm' : 'Paste the message here'}
            placeholderTextColor={look.soft}
            selectionColor={colors.purple}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[styles.area, focused && styles.areaFocus]}
            textAlignVertical="top"
            maxLength={4000}
            accessibilityLabel={typed ? 'Deadline' : 'Message'}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <GradientButton label="Find the dates" onPress={onSubmit} disabled={!ready} style={styles.find} />
        </Rise>
      </ScrollView>
      <StatusScrim />
    </KeyboardAvoider>
  );
}

/** While parse-deadline reads: the boards' sun sparkle on navy, breathing slowly. */
function Reading() {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduce) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, pulse]);

  return (
    <View style={[styles.reading, { paddingBottom: insets.bottom + 40 }]} accessible accessibilityLabel="Reading it. Picking out the dates.">
      <View style={styles.readingTile}>
        <Animated.View style={{ transform: [{ scale: pulse }] }}>
          <Sparkle size={30} color={look.sun} />
        </Animated.View>
      </View>
      <Text style={styles.readingTitle}>Reading it</Text>
      <Text style={styles.readingSub}>Picking out the dates.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pad: {
    paddingHorizontal: 20,
  },
  titleGap: {
    marginTop: 12,
  },
  // .a-sub: 14/19, 500, muted, 4 under the title.
  sub: {
    marginTop: 4,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  grid: {
    marginTop: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  // Two columns with a 12 gap.
  tileCell: {
    width: '47.9%',
    flexGrow: 1,
  },
  tile: {
    height: 132,
    borderRadius: 26,
    padding: 14,
    justifyContent: 'space-between',
  },
  tilePlain: {
    boxShadow: '0 8px 20px rgba(28,22,51,0.05), 0 0 0 0.5px rgba(17,17,17,0.07)',
  },
  tileIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileIconPlain: {
    backgroundColor: look.field,
  },
  tileWords: {
    gap: 1,
  },
  tileTitle: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
  },
  tileSub: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    opacity: 0.75,
  },
  error: {
    marginTop: 12,
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.redText,
  },
  tip: {
    marginTop: 16,
    borderRadius: 24,
    backgroundColor: look.navy,
    padding: 16,
  },
  tipEyebrow: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    color: look.sun,
  },
  tipRow: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  tipChip: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
  },
  tipChipText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: '#FFFFFF',
  },
  // .n-ta: #F1EFF5, radius 20, 14 16, 15.5/22.
  area: {
    marginTop: 18,
    minHeight: 160,
    maxHeight: 280,
    borderRadius: 20,
    backgroundColor: look.field,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: font.medium,
    fontSize: 15.5,
    lineHeight: 22,
    color: colors.ink,
    outlineWidth: 0,
  },
  areaFocus: {
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 2px #6C4CE8, 0 10px 22px rgba(108,76,232,0.14)',
  },
  find: {
    marginTop: 16,
  },
  reading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 20,
  },
  readingTile: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  readingTitle: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  readingSub: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
});
