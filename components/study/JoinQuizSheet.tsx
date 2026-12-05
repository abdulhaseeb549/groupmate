import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet } from '../Sheet';
import { joinQuiz } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
import { font, Glyph, PrimaryButton } from './ui';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Called with the joined quiz's id; the parent opens it. */
  onJoined: (quizId: string) => void;
};

/** A friend sent a 6-letter code: type it, join their quiz, take it. */
export function JoinQuizSheet({ visible, onClose, onJoined }: Props) {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setCode('');
      setError(null);
    }
  }, [visible]);

  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  async function join() {
    if (clean.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    const { quizId, error: err } = await joinQuiz(clean);
    setBusy(false);
    if (!quizId) {
      setError(err);
      return;
    }
    onJoined(quizId);
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingBottom: Math.max(insets.bottom, 0) + 24 }}>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.h2} accessibilityRole="header">
              Join a quiz
            </Text>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.circle} hitSlop={4}>
            <Glyph name="close" size={18} color={colors.ink} strokeWidth={2.2} />
          </Pressable>
        </View>
        <View style={styles.body}>
          <Text style={styles.lab}>Your friend's code</Text>
          <TextInput
            value={clean}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
            maxLength={6}
            placeholder="ABC123"
            placeholderTextColor={look.soft}
            selectionColor={colors.purple}
            style={styles.input}
            accessibilityLabel="Quiz code"
            onSubmitEditing={join}
          />
          {error ? <Text style={[styles.m, styles.error]}>{error}</Text> : null}
          <PrimaryButton label={busy ? 'Joining…' : 'Join'} onPress={join} loading={busy} disabled={clean.length !== 6 || busy} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingHorizontal: 20,
  },
  headText: {
    flex: 1,
  },
  h2: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.7,
    color: colors.ink,
  },
  lab: {
    marginHorizontal: 2,
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  m: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(21,21,26,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 10,
  },
  input: {
    height: 64,
    borderRadius: 20,
    backgroundColor: look.field,
    textAlign: 'center',
    fontFamily: font.display,
    fontSize: 30,
    letterSpacing: 6,
    color: colors.ink,
    marginBottom: 6,
  },
  error: {
    color: colors.redText,
  }
});
