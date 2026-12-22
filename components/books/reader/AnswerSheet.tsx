import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { PressScale, useReduceMotion } from '../../home/homeMotion';
import { colors, gradients, look } from '../../../theme';
import { ErrorNote, font, Glyph, Sparkle } from '../../study/ui';

/**
 * Board KAnswer: the answer sheet over the page. A navy sparkle and what
 * was asked ("Explain"), the "From p. 184" chip, the selected sentence in
 * quotes, 3 to 5 numbered points, then "Give an example" and "Make 3 MCQs",
 * and the Ask more box. Every answer comes from that one page
 * (study-agent `ask` with `context`).
 *
 * No microphone in the Ask more box: speaking would need a new permission.
 */

export type SheetRequest = {
  mode: 'explain' | 'ask' | 'page';
  page: number;
  selection: string | null;
  /** A new number opens the sheet afresh. */
  key: number;
};

type Asker = (question: string) => Promise<{ points: string[] | null; error: string | null }>;

type Label = 'Explain' | 'Ask' | 'Example';

const EXPLAIN = 'Explain this in simple words.';
const EXPLAIN_PAGE = 'Explain this page in simple words.';
const EXAMPLE = 'Give an example.';
const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

export function AnswerSheet({
  request,
  bottomInset,
  ask,
  onMakeMcqs,
  mcqBusy,
  onClose,
}: {
  request: SheetRequest | null;
  bottomInset: number;
  ask: Asker;
  onMakeMcqs: () => void;
  mcqBusy: boolean;
  onClose: () => void;
}) {
  const { height } = useWindowDimensions();
  const reduce = useReduceMotion();
  const rise = useRef(new Animated.Value(0)).current;
  const input = useRef<TextInput>(null);
  const run = useRef(0);

  const [label, setLabel] = useState<Label>('Explain');
  const [quote, setQuote] = useState<string | null>(null);
  const [points, setPoints] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  async function answer(nextLabel: Label, question: string, nextQuote: string | null) {
    const id = ++run.current;
    setLabel(nextLabel);
    setQuote(nextQuote);
    setPoints(null);
    setError(null);
    setLoading(true);
    const out = await ask(question);
    if (id !== run.current) return;
    setLoading(false);
    if (out.points) setPoints(out.points);
    else setError(out.error ?? 'No answer came back. Try again.');
  }

  useEffect(() => {
    if (!request) return;
    run.current++;
    setDraft('');
    setPoints(null);
    setError(null);
    setLoading(false);
    if (request.mode === 'explain') void answer('Explain', EXPLAIN, request.selection);
    else {
      setLabel('Ask');
      setQuote(request.selection);
      if (request.mode === 'ask') setTimeout(() => input.current?.focus(), 350);
    }
    rise.setValue(reduce ? 1 : 0);
    if (!reduce) Animated.timing(rise, { toValue: 1, duration: 450, easing: EASE, useNativeDriver: true }).start();
    // A new request only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.key]);

  if (!request) return null;

  function send() {
    const q = draft.trim();
    if (loading) return;
    if (q.length < 2) {
      input.current?.focus();
      return;
    }
    setDraft('');
    void answer('Ask', q, q);
  }

  const answered = points !== null;
  // After an answer: an example of it. Before one: explain what was picked.
  const firstChip = answered
    ? { label: 'Give an example', onPress: () => void answer('Example', EXAMPLE, quote) }
    : request.selection
      ? { label: 'Explain this', onPress: () => void answer('Explain', EXPLAIN, request.selection) }
      : { label: 'Explain this page', onPress: () => void answer('Explain', EXPLAIN_PAGE, null) };
  const showChips = !loading || answered || request.mode !== 'explain';

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior="padding" style={s.avoid} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          style={[
            s.sheet,
            { paddingBottom: 22 + bottomInset },
            {
              opacity: rise,
              transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }],
            },
          ]}
        >
          <View style={s.grab} />
          <View style={s.head}>
            <View style={s.spark}>
              <Sparkle size={15} />
            </View>
            <Text style={s.label} accessibilityRole="header">
              {label}
            </Text>
            <View style={s.src}>
              <Glyph name="book" size={13} color={colors.muted} strokeWidth={2} />
              <Text style={s.srcText}>From p. {request.page}</Text>
            </View>
          </View>

          <ScrollView style={{ maxHeight: height * 0.46 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {quote ? (
              <Text style={s.quote} numberOfLines={4}>
                “{quote.charAt(0).toUpperCase() + quote.slice(1)}”
              </Text>
            ) : null}

            {loading ? (
              <View style={s.points} accessibilityLabel="Writing the answer">
                {[0.92, 0.78, 0.86].map((w, i) => (
                  <View key={i} style={[s.pt, i > 0 && s.ptGap]}>
                    <View style={[s.num, s.numIdle]} />
                    <View style={[s.bone, { width: `${w * 100}%` }]} />
                  </View>
                ))}
              </View>
            ) : points ? (
              <View style={s.points}>
                {points.map((p, i) => (
                  <View key={i} style={[s.pt, i > 0 && s.ptGap]}>
                    <View style={s.num}>
                      <Text style={s.numText}>{i + 1}</Text>
                    </View>
                    <Text style={s.ptText}>{p}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {error ? <ErrorNote text={error} style={{ marginTop: 16 }} /> : null}
          </ScrollView>

          {showChips ? (
            <View style={s.chips}>
              <PressScale onPress={firstChip.onPress} disabled={loading} accessibilityRole="button" style={[s.chip, loading && s.dim]}>
                <Text style={s.chipText}>{firstChip.label}</Text>
              </PressScale>
              <PressScale
                onPress={onMakeMcqs}
                disabled={mcqBusy}
                accessibilityRole="button"
                accessibilityState={{ busy: mcqBusy }}
                style={[s.chip, mcqBusy && s.dim]}
              >
                <CheckCircle />
                <Text style={s.chipText}>Make 3 questions</Text>
              </PressScale>
            </View>
          ) : null}

          <View style={s.inputRow}>
            <TextInput
              ref={input}
              value={draft}
              onChangeText={setDraft}
              placeholder={answered ? 'Ask more' : 'Ask about this page'}
              placeholderTextColor={look.soft}
              style={s.input}
              maxLength={300}
              returnKeyType="send"
              onSubmitEditing={send}
              accessibilityLabel={answered ? 'Ask more' : 'Ask about this page'}
            />
            <PressScale
              onPress={send}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Send"
              to={0.92}
              style={[s.send, loading && s.sendIdle]}
            >
              <LinearGradient colors={gradients.purpleDeep} style={s.sendFill}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path d="M12 19V5.5M6 11.5l6-6 6 6" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </LinearGradient>
            </PressScale>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

function CheckCircle() {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={8.5} stroke={colors.muted} strokeWidth={2} />
      <Path d="m8.5 12.3 2.4 2.4 4.6-4.9" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const s = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(18,18,40,0.42)' },
  avoid: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingHorizontal: 20,
    boxShadow: '0 -10px 40px rgba(18,18,40,0.18)',
  },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#DAD6E4', alignSelf: 'center', marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  spark: { width: 30, height: 30, borderRadius: 11, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  src: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  srcText: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  quote: { marginTop: 14, fontFamily: font.semiBold, fontSize: 16, lineHeight: 22, color: look.navy },
  points: { marginTop: 16 },
  pt: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  ptGap: { marginTop: 12 },
  num: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -1,
  },
  numIdle: { backgroundColor: look.field },
  numText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.lavenderInk },
  ptText: { flex: 1, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.ink },
  bone: { height: 12, borderRadius: 6, marginTop: 4, backgroundColor: look.field, flexShrink: 1 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 20 },
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1), 0 4px 10px rgba(28,22,51,0.04)',
  },
  dim: { opacity: 0.5 },
  chipText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.ink },
  inputRow: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 18,
    paddingRight: 6,
    marginTop: 14,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1), 0 6px 16px rgba(28,22,51,0.06)',
  },
  input: { flex: 1, minWidth: 0, fontFamily: font.regular, fontSize: 15, color: colors.ink, paddingVertical: 0, height: 52 },
  send: { width: 40, height: 40, borderRadius: 20, boxShadow: '0 6px 12px rgba(88,54,214,0.28)' },
  sendIdle: { opacity: 0.45 },
  sendFill: { flex: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
