import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { holdSplash } from '../state/splash';
import { colors } from '../theme';

/**
 * "Still loading." Draws nothing itself: while it is mounted it holds up the
 * one loading screen at the root (SplashHost: the cap landing on the cards),
 * which sits over everything. See state/splash.
 */
export function LoadingScreen() {
  useEffect(() => holdSplash(), []);
  return <View style={styles.screen} accessibilityLabel="Loading" accessibilityRole="progressbar" />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
