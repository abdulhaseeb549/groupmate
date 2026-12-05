import { ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { font } from './parts';
import { colors, look } from '../../theme';

const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

/**
 * The new-look dialog: a white 28-radius card over a navy scrim, settling
 * from 96% as it fades in. Used by ConfirmDialog and DueDateModal.
 */
export function DialogFrame({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const reduce = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    if (reduce) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 220, easing: EASE, useNativeDriver: true }).start();
  }, [visible, reduce, progress]);

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[styles.scrim, { opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.card,
            { transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] },
          ]}
        >
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

export function DialogTitle({ children }: { children: ReactNode }) {
  return (
    <Text style={styles.title} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function DialogMessage({ children }: { children: ReactNode }) {
  return <Text style={styles.message}>{children}</Text>;
}

/** Two 52-high pill buttons: a soft grey one, and the action (purple, or coral when it destroys something). */
export function DialogButtons({
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  destructive,
  confirmDisabled,
}: {
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  destructive?: boolean;
  confirmDisabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      <PressScale onPress={onCancel} accessibilityRole="button" containerStyle={styles.flex} style={[styles.button, styles.cancel]}>
        <Text style={[styles.buttonText, styles.ink]}>{cancelLabel}</Text>
      </PressScale>
      <PressScale
        onPress={onConfirm}
        disabled={confirmDisabled}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!confirmDisabled }}
        containerStyle={styles.flex}
        style={[
          styles.button,
          destructive ? styles.destructive : styles.confirm,
          confirmDisabled && styles.disabled,
        ]}
      >
        <Text style={[styles.buttonText, destructive ? styles.destructiveText : styles.onPurple]}>{confirmLabel}</Text>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(18,18,40,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingTop: 22,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 8,
    boxShadow: '0 20px 40px rgba(18,18,40,0.18)',
  },
  title: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 27,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  message: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.muted,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  flex: {
    flex: 1,
  },
  button: {
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cancel: {
    backgroundColor: look.field,
  },
  confirm: {
    backgroundColor: colors.purple,
  },
  destructive: {
    backgroundColor: colors.redSoft,
  },
  disabled: {
    opacity: 0.45,
  },
  buttonText: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  ink: {
    color: colors.ink,
  },
  onPurple: {
    color: '#FFFFFF',
  },
  destructiveText: {
    color: colors.redText,
  },
});
