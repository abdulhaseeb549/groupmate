import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../home/homeMotion';
import { ink } from './look';
import { colors } from '../../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  accessibilityLabel?: string;
};

// The boards' e-sheet curve, cubic-bezier(.2,.8,.3,1).
const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

/**
 * The new-look bottom sheet (boards' .n-sheet): warm #FAF9F7, 32 radius, a
 * 40×5 grab bar, and a navy-tinted scrim. Same mechanics as the shared
 * Sheet: the scrim fades while the sheet rises, the top edge can be dragged
 * down to close, and it stays mounted through its exit so the parent can
 * just flip `visible` off. Hugs its content up to just under the status bar.
 */
export function LookSheet({ visible, onClose, children, accessibilityLabel }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduce = useReduceMotion();
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: reduce ? 0 : 500,
        easing: EASE,
        useNativeDriver: true,
      }).start();
    } else if (mounted) {
      Animated.timing(progress, {
        toValue: 0,
        duration: reduce ? 0 : 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => finished && setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 110 || g.vy > 1.1) onCloseRef.current();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
    })
  ).current;

  if (!mounted) return null;

  const top = Math.max(insets.top, 24) + 20;
  // The board's e-sheet: 60px up and in. A drag adds to it.
  const translateY = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height * 0.35, 0] }), drag);

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[styles.scrim, { opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.sheet,
          { maxHeight: height - top, opacity: progress, transform: [{ translateY }] },
        ]}
      >
        <View {...pan.panHandlers} style={styles.grabZone}>
          <View style={styles.grab} />
        </View>
        {children}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: ink.scrim,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    boxShadow: '0 -10px 40px rgba(18,18,40,0.18)',
    overflow: 'hidden',
  },
  // 10 above the bar and 12 below it, as on the board; tall enough to grab.
  grabZone: {
    paddingTop: 10,
    paddingBottom: 12,
    alignItems: 'center',
  },
  grab: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: ink.grab,
  },
});
