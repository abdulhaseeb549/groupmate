import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, NAV_HEIGHT, NavTab, navBottom } from '../components/BottomNav';
import { FocusSetup } from '../components/focus/timer/FocusSetup';
import { StatusScrim } from '../components/StatusScrim';
import { colors } from '../theme';

type Props = {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
};

/**
 * The Focus tab (board TFocus2): the focus set-up, Start, and this week's
 * focus. The running session (TimerRun, TimerDone, the pill) still opens
 * over everything from FocusTimerLayer, as before.
 */
export function FocusTab({ activeTab, onSelectTab }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={s.page}>
      <StatusBar style="dark" />
      <FocusSetup topInset={insets.top} bottomPad={navBottom(insets.bottom) + NAV_HEIGHT + 24} />
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />
      <BottomNav active={activeTab} onSelect={onSelectTab} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
});
