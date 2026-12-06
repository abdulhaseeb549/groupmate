import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CreateMenu } from './CreateMenu';
import { Icon, IconName } from './Icon';
import { useNavigation } from '../state/NavigationProvider';
import { colors, gradients, layout } from '../theme';

/**
 * The pages the tab area can show. Projects and Chat have no item of their
 * own on the bar: they are pages under Study (Study → Group work), so the
 * bar lights Study while they are open.
 */
export type NavTab = 'home' | 'projects' | 'chat' | 'study' | 'focus';

/** The bar's height (board TToday2's white bar). Screens pad their scroll by navBottom(inset) + NAV_HEIGHT + 24. */
export const NAV_HEIGHT = layout.navHeight;

/** Distance from the screen's bottom edge to the nav bar. Shared with CreateMenu so the × sits exactly where the + was. */
export function navBottom(insetBottom: number) {
  return Math.max(insetBottom, 12) + 10;
}

/** Dev preview only (dev/PreviewGate, `?plus=1`): the next bar to mount opens with its + menu showing. */
export const navDevOverrides = { openCreate: false };

type Item = 'home' | 'study' | 'ask' | 'focus';

const ITEMS: Record<Item, { label: string; icon: IconName }> = {
  home: { label: 'Today', icon: 'sun' },
  study: { label: 'Study', icon: 'book' },
  ask: { label: 'Ask', icon: 'ask' },
  focus: { label: 'Focus', icon: 'stopwatch' },
};

// Board values with no token.
const ACTIVE_FILL = '#E9E3FF';

/** Which item lights up: the pages under Study light Study. */
function litItem(active: NavTab): Item {
  if (active === 'projects' || active === 'chat') return 'study';
  return active;
}

function BarItem({
  item,
  on,
  badge,
  isTab,
  onPress,
}: {
  item: Item;
  on: boolean;
  /** Unread dot on the icon (Study, for a chat message you haven't opened). */
  badge?: boolean;
  /** Ask opens a screen rather than switching page, so it's a button, not a tab. */
  isTab: boolean;
  onPress: () => void;
}) {
  const { label, icon } = ITEMS[item];
  const tint = on ? colors.purple : colors.muted;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={isTab ? 'tab' : 'button'}
      aria-selected={isTab ? on : undefined}
      accessibilityLabel={badge ? `${label}, new messages` : label}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View>
        <Icon name={icon} size={24} color={tint} fill={on ? ACTIVE_FILL : 'none'} strokeWidth={on ? 2 : 1.8} />
        {badge ? <View style={styles.badge} /> : null}
      </View>
      <Text numberOfLines={1} style={[styles.label, on && styles.labelOn]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The white bar itself (board TToday2): Today · Study · [centre] · Ask · Focus.
 * BottomNav puts the purple + in the centre; the open + menu draws this same
 * bar over its scrim with the dark × there instead.
 */
export function NavBar({
  active,
  onSelect,
  chatUnread = false,
  centre,
  onLeave,
}: {
  active: NavTab;
  onSelect: (tab: NavTab) => void;
  chatUnread?: boolean;
  centre: ReactNode;
  /** Called before any item navigates (the open + menu closes itself). */
  onLeave?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { openAgent } = useNavigation();
  const lit = litItem(active);

  function go(tab: NavTab) {
    onLeave?.();
    onSelect(tab);
  }

  return (
    <View style={[styles.bar, { bottom: navBottom(insets.bottom) }]} accessibilityRole="tablist">
      <BarItem item="home" on={lit === 'home'} isTab onPress={() => go('home')} />
      <BarItem item="study" on={lit === 'study'} isTab badge={chatUnread} onPress={() => go('study')} />
      <View style={styles.centre}>{centre}</View>
      <BarItem
        item="ask"
        on={false}
        isTab={false}
        onPress={() => {
          onLeave?.();
          openAgent({ name: 'ask' });
        }}
      />
      <BarItem item="focus" on={lit === 'focus'} isTab onPress={() => go('focus')} />
    </View>
  );
}

/**
 * The bottom bar every tab screen renders for itself, as a sibling of its
 * scrolling content so the content slides beneath it.
 */
export function BottomNav({
  active,
  onSelect,
  chatUnread = false,
}: {
  active: NavTab;
  onSelect: (tab: NavTab) => void;
  /** Kept for the screens that still pass it; Invite now lives in Study → Group work, not the + menu. */
  canInvite?: boolean;
  /** Unread dot on Study (Chat lives under it), so a direct message is noticed from anywhere. */
  chatUnread?: boolean;
}) {
  const [createOpen, setCreateOpen] = useState(() => __DEV__ && navDevOverrides.openCreate);

  return (
    <>
      <NavBar
        active={active}
        onSelect={onSelect}
        chatUnread={chatUnread}
        centre={
          <Pressable
            onPress={() => setCreateOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Create"
            style={({ pressed }) => [styles.plus, pressed && styles.plusPressed]}
          >
            <LinearGradient
              colors={gradients.purpleDeep}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.plusFace}
            >
              <Icon name="plus" size={24} color="#FFFFFF" strokeWidth={2.2} />
            </LinearGradient>
          </Pressable>
        }
      />
      <CreateMenu
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        active={active}
        onSelect={onSelect}
        chatUnread={chatUnread}
      />
    </>
  );
}

const styles = StyleSheet.create({
  // .v-nav: a solid white pill, five columns (1fr 1fr 66px 1fr 1fr).
  bar: {
    position: 'absolute',
    left: layout.navSideMargin,
    right: layout.navSideMargin,
    height: layout.navHeight,
    borderRadius: layout.navHeight / 2,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    boxShadow: '0 16px 36px rgba(40,36,96,0.14), 0 2px 6px rgba(40,36,96,0.05), 0 0 0 0.5px rgba(17,17,17,0.05)',
  },
  // .v-tab
  item: {
    flex: 1,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 20,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontFamily: 'InclusiveSans_500Medium',
    fontSize: 12,
    lineHeight: 15,
    color: colors.muted,
  },
  labelOn: {
    fontFamily: 'InclusiveSans_600SemiBold',
    color: colors.purple,
  },
  // Ringed in white so the dot stays legible where it overlaps the icon's strokes.
  badge: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.red,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  centre: {
    width: 66,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // .v-plus: 56, the purple gradient and its glow.
  plus: {
    width: layout.createButtonSize,
    height: layout.createButtonSize,
    borderRadius: layout.createButtonSize / 2,
    boxShadow: '0 10px 22px rgba(88,54,214,0.34)',
  },
  plusPressed: {
    transform: [{ scale: 0.94 }],
  },
  plusFace: {
    flex: 1,
    borderRadius: layout.createButtonSize / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35)',
  },
});
