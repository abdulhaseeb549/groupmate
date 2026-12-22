import { useRef } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NAV_HEIGHT, NavBar, NavTab, navBottom } from './BottomNav';
import { Icon } from './Icon';
import { useNavigation } from '../state/NavigationProvider';
import { colors, layout } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** The page under the menu: the bar drawn over the scrim lights the same item. */
  active: NavTab;
  onSelect: (tab: NavTab) => void;
  chatUnread?: boolean;
};

/** A tile's tone (board TPlus2): gradient top, gradient bottom, icon ink. */
type Tone = readonly [string, string, string];

// Board tones (askbuild.py), no tokens for these.
const BUTTER: Tone = ['#FFF6DA', '#FFF1CC', '#9A6400'];
const CORAL: Tone = ['#FFEFEC', '#FFE9E7', '#C4403B'];
const LAV: Tone = ['#F0F0FF', '#ECEBFF', '#5A5FD6'];
const SKY: Tone = ['#E8F2FF', '#E1EEFF', '#2B5FB0'];
const MINT: Tone = ['#E6F8EF', '#DDF3E8', '#147A52'];

// Line icons in a 24 grid (calbuild / agentbuild paths; circles and rects written as paths).
const P_CAMERA =
  'M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2zM15.4 13a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0z';
const P_FLAG = 'M6 21V4.5M6 4.5h11l-2.2 4 2.2 4H6';
const P_CAL = 'M7 5.5h10a3 3 0 0 1 3 3V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8.5a3 3 0 0 1 3-3zM4 10h16M8.5 3.5v4M15.5 3.5v4';
const P_BOOK =
  'M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13';
const P_LIST =
  'M7.6 7a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM7.6 12a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM7.6 17a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM10.5 7h9M10.5 12h9M10.5 17h9';

// Android (6 Dec): driven from the native side, the open animation inside this
// Modal could stop a few frames in, leaving the menu small and see-through over
// the page. Driven from JS, its last frame always lands.
const NATIVE = Platform.OS !== 'android';

function Tile({
  label,
  tone,
  path,
  wide,
  onPress,
}: {
  label: string;
  tone: Tone;
  path: string;
  wide?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, wide ? styles.tileWide : styles.tileSquare, pressed && styles.pressed]}
    >
      <LinearGradient colors={[tone[0], tone[1]]} style={StyleSheet.absoluteFill} />
      <View style={styles.chip}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
          <Path d={path} stroke={tone[2]} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The bar's "+" opens this (board TPlus2): a white panel of five tiles over
 * the dimmed, blurred page — Snap your notes across the top, then Add an exam,
 * Add a deadline, Add a book and Make a quiz. The bar stays crisp on top and
 * its "+" turns into a dark "×" in the same spot to close it.
 */
export function CreateMenu({ visible, onClose, active, onSelect, chatUnread }: Props) {
  const insets = useSafeAreaInsets();
  const { openAgent, openPack, openAddDeadline, goToNewQuiz } = useNavigation();
  const scale = useRef(new Animated.Value(0.9)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  // Runs once the Modal is on screen, so there is something to animate.
  function handleShow() {
    scale.setValue(0.9);
    opacity.setValue(0);
    Animated.parallel([
      Animated.timing(scale, {
        toValue: 1,
        duration: 280,
        easing: Easing.bezier(0.2, 0.8, 0.3, 1),
        useNativeDriver: NATIVE,
      }),
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: NATIVE }),
    ]).start();
  }

  function handleClose() {
    Animated.parallel([
      Animated.timing(scale, { toValue: 0.9, duration: 140, useNativeDriver: NATIVE }),
      Animated.timing(opacity, { toValue: 0, duration: 140, useNativeDriver: NATIVE }),
    ]).start(() => onClose());
  }

  /** Closes at once (no fade) and then does the thing, so the next screen isn't drawn under a fading panel. */
  function pick(action: () => void) {
    return () => {
      onClose();
      action();
    };
  }

  const barBottom = navBottom(insets.bottom);

  return (
    <Modal visible={visible} transparent animationType="none" onShow={handleShow} onRequestClose={handleClose}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={handleClose}
        accessibilityLabel="Close menu"
        accessibilityRole="button"
      >
        <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
          <BlurView intensity={14} tint="light" style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, styles.dim]} />
        </Animated.View>
      </Pressable>

      <Animated.View
        // Fades as one piece: the white pane's shadow never shows through it.
        needsOffscreenAlphaCompositing
        renderToHardwareTextureAndroid
        style={[styles.panelWrap, { bottom: barBottom + NAV_HEIGHT + 12, opacity, transform: [{ scale }] }]}
      >
        <View accessibilityRole="menu" accessibilityLabel="Create" style={styles.panel}>
          <Tile label="Snap your notes" tone={BUTTER} path={P_CAMERA} wide onPress={pick(() => openPack({ name: 'learned' }))} />
          <View style={styles.row}>
            <Tile label="Add an exam" tone={CORAL} path={P_FLAG} onPress={pick(() => openAgent({ name: 'examAdd' }))} />
            <Tile label="Add a deadline" tone={LAV} path={P_CAL} onPress={pick(openAddDeadline)} />
          </View>
          <View style={styles.row}>
            <Tile label="Add a book" tone={SKY} path={P_BOOK} onPress={pick(() => openPack({ name: 'addBook' }))} />
            <Tile label="Make questions" tone={MINT} path={P_LIST} onPress={pick(goToNewQuiz)} />
          </View>
        </View>
      </Animated.View>

      {/* The same bar as underneath, kept crisp over the scrim; its "+" is now the "×". */}
      <NavBar
        active={active}
        onSelect={onSelect}
        chatUnread={chatUnread}
        onLeave={onClose}
        centre={
          <Pressable
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
          >
            <Icon name="close" size={24} color="#FFFFFF" strokeWidth={2.2} />
          </Pressable>
        }
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  // .t-scrim
  dim: {
    backgroundColor: 'rgba(250,249,247,0.5)',
  },
  // .v-pm: grows from its bottom middle, over the +.
  panelWrap: {
    position: 'absolute',
    left: layout.navSideMargin,
    right: layout.navSideMargin,
    transformOrigin: 'center bottom',
  },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: 30,
    padding: 12,
    gap: 10,
    boxShadow: '0 24px 50px rgba(28,22,51,0.18), 0 0 0 0.5px rgba(17,17,17,0.05)',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  // .v-pt
  tile: {
    borderRadius: 22,
    padding: 12,
    overflow: 'hidden',
  },
  tileSquare: {
    flex: 1,
    height: 100,
    justifyContent: 'space-between',
  },
  // .v-pt.wide
  tileWide: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  chip: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: 'InclusiveSans_500Medium',
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  // .v-plus.x
  close: {
    width: layout.createButtonSize,
    height: layout.createButtonSize,
    borderRadius: layout.createButtonSize / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 10px 22px rgba(21,21,26,0.3)',
  },
  closePressed: {
    transform: [{ scale: 0.94 }],
  },
});
