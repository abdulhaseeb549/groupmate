import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet } from 'react-native';
import { useReduceMotion } from '../home/homeMotion';
import { colors } from '../../theme';

type Props = {
  visible: boolean;
  /** Android back and the system dismiss gesture. */
  onRequestClose: () => void;
  children: ReactNode;
};

// The boards' `rise`: cubic-bezier(.2,.8,.3,1).
const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

/**
 * A whole-screen page over the app (Activity, Add a deadline): fades up
 * 16px on the way in and back down on the way out, and stays mounted
 * through its exit so the caller can just flip `visible`. Still, with no
 * movement, when the phone asks for reduced motion.
 */
export function PageModal({ visible, onRequestClose, children }: Props) {
  const reduce = useReduceMotion();
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reduce) {
        progress.setValue(1);
        return;
      }
      progress.setValue(0);
      Animated.timing(progress, { toValue: 1, duration: 300, easing: EASE, useNativeDriver: true }).start();
    } else if (mounted) {
      if (reduce) {
        setMounted(false);
        return;
      }
      Animated.timing(progress, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(
        ({ finished }) => finished && setMounted(false)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onRequestClose}>
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.page,
          {
            opacity: progress,
            transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          },
        ]}
      >
        {children}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
