import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrickDeck } from '../components/pack/TrickDeck';
import { CircleButton, ErrorNote, font } from '../components/study/ui';
import { useNavigation } from '../state/NavigationProvider';
import { loadTricks, Trick } from '../state/tricks';
import { colors } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';

/**
 * The Study tab's Tricks tile (board PrepStudy): every memory trick the
 * student's notes have made, one card at a time (TrickDeck, board PrepTrick).
 */
export function TricksScreen() {
  const insets = useSafeAreaInsets();
  const { closePack } = useNavigation();
  const [tricks, setTricks] = useState<Trick[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    void loadTricks().then((out) => {
      if (!alive.current) return;
      if (out.ok) setTricks(out.data);
      else {
        setError(out.error);
        setTricks([]);
      }
    });
    return () => {
      alive.current = false;
    };
  }, []);

  useHardwareBackHandler(closePack, true);

  if (tricks && tricks.length > 0) {
    return <TrickDeck tricks={tricks} topInset={insets.top} bottomInset={insets.bottom} onClose={closePack} onDone={closePack} />;
  }

  return (
    <View style={[s.flex, { paddingTop: insets.top + 16 }]}>
      <StatusBar style="dark" />
      <View style={s.top}>
        <CircleButton onPress={closePack} label="Close" glyph="close" />
      </View>
      <Text style={s.h1} accessibilityRole="header">
        Tricks
      </Text>
      {tricks === null ? (
        <ActivityIndicator color={colors.purple} style={s.loading} />
      ) : error ? (
        <ErrorNote text={error} style={s.gap} />
      ) : (
        <Text style={s.none}>No tricks yet</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 },
  top: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  h1: { marginTop: 12, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: colors.ink },
  loading: { marginTop: 40 },
  gap: { marginTop: 16 },
  none: { marginTop: 32, textAlign: 'center', fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
});
