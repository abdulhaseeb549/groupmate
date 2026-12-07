import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../../theme';
import { FocusSetup } from './FocusSetup';
import { StatusScrim } from '../../StatusScrim';

/**
 * The focus set-up over the whole app (route 'start', `openFocusStart()`),
 * for the places that open it outside the Focus tab: the study alarm, the
 * class page… The same light set-up as the tab (board TFocus2), with a close
 * button where the tab has the bottom bar.
 */
export function TimerStart({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[StyleSheet.absoluteFill, s.page]} accessibilityViewIsModal>
      <StatusBar style="dark" />
      <FocusSetup topInset={insets.top} bottomPad={insets.bottom + 32} onClose={onClose} />
      <StatusScrim />
    </View>
  );
}

const s = StyleSheet.create({
  page: { backgroundColor: colors.bg, zIndex: 51, elevation: 51 },
});
