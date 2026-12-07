import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet } from '../Sheet';
import { ErrorNote, font, PrimaryButton, SoftButton } from './ui';
import { REPORT_REASONS, reportQuestion, ReportReason } from '../../state/reports';
import { colors, look } from '../../theme';

/**
 * Board PrepReport (his pick 8 Dec): the flag on a question opens this. A
 * reason (one of five), a note if they want, Cancel or Send. A reported
 * question leaves the student's sets, re-tests and Mistakes (state/reports).
 */
export function ReportQuestionSheet({
  visible,
  questionId,
  meta,
  onClose,
  onSent,
}: {
  visible: boolean;
  questionId: string | null;
  /** "Brachial plexus · Question 1". */
  meta: string;
  onClose: () => void;
  onSent: (questionId: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<ReportReason>('wrong');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lift, setLift] = useState(0);

  useEffect(() => {
    if (!visible) return;
    setReason('wrong');
    setNote('');
    setBusy(false);
    setError(null);
  }, [visible, questionId]);

  // The note field stays above the keyboard (the sheet is drawn behind it, edge to edge).
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setLift(e.endCoordinates.height)
    );
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setLift(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  async function send() {
    if (!questionId || busy) return;
    setBusy(true);
    setError(null);
    const out = await reportQuestion(questionId, reason, note);
    setBusy(false);
    if (!out.ok) return setError(out.error);
    onSent(questionId);
    onClose();
  }

  return (
    <Sheet visible={visible} onClose={onClose} background={colors.bg}>
      <View style={[s.body, { paddingBottom: Math.max(insets.bottom, 0) + 24 + Math.max(0, lift - insets.bottom) }]}>
        <Text style={s.title} accessibilityRole="header">
          Report this question
        </Text>
        {meta ? <Text style={s.meta}>{meta}</Text> : null}

        <View style={s.list} accessibilityRole="radiogroup" accessibilityLabel="What's wrong">
          {REPORT_REASONS.map((r, i) => {
            const on = r.key === reason;
            return (
              <Pressable
                key={r.key}
                onPress={() => setReason(r.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [s.row, pressed && s.rowPressed]}
              >
                {i > 0 ? <View style={s.rule} /> : null}
                {on ? (
                  <View style={s.radioOn}>
                    <View style={s.radioDot} />
                  </View>
                ) : (
                  <View style={s.radio} />
                )}
                <Text style={s.rowText}>{r.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Add a note"
          placeholderTextColor="#9A97A8"
          maxLength={300}
          style={s.note}
          accessibilityLabel="Add a note"
          returnKeyType="done"
        />

        {error ? <ErrorNote text={error} style={s.error} /> : null}

        <View style={s.actions}>
          <SoftButton label="Cancel" onPress={onClose} />
          <PrimaryButton label="Send" onPress={() => void send()} loading={busy} disabled={busy || !questionId} style={s.grow} />
        </View>
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 4 },
  title: { fontFamily: font.semiBold, fontSize: 20, lineHeight: 26, color: '#15151A' },
  meta: { marginTop: 4, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
  list: {
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    boxShadow: '0 8px 22px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
    overflow: 'hidden',
  },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  rowPressed: { backgroundColor: '#F7F6FA' },
  rule: { position: 'absolute', left: 52, right: 0, top: 0, height: 1, backgroundColor: '#EFEDF3' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#CFCBDA' },
  radioOn: { width: 22, height: 22, borderRadius: 11, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  rowText: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: '#15151A' },
  note: {
    marginTop: 12,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E3EE',
    paddingHorizontal: 16,
    fontFamily: font.regular,
    fontSize: 16,
    color: colors.ink,
  },
  error: { marginTop: 12 },
  actions: { marginTop: 20, flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
});
