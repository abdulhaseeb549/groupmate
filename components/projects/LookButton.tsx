import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { font, ink } from './look';
import { colors, gradients, look } from '../../theme';

/**
 * .a-btn: the 56-high purple pill (top-to-bottom gradient, a hairline of
 * light along its top), 16/600 white label, with an optional icon before
 * it. The one primary action on a screen or sheet.
 */
export function LookButton({
  label,
  onPress,
  disabled,
  loading,
  leading,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  leading?: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [
        styles.shell,
        disabled ? styles.disabled : styles.shadow,
        pressed && !inactive && styles.pressed,
        style,
      ]}
    >
      <LinearGradient colors={gradients.purpleDeep} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.fill}>
        <View style={styles.sheen} pointerEvents="none" />
        {loading ? <ActivityIndicator color={colors.onInk} size="small" /> : leading}
        <Text style={styles.label}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/** .a-btn2: the pale purple pill beside an .a-btn. */
export function LookButton2({
  label,
  onPress,
  children,
  accessibilityLabel,
  disabled,
  style,
}: {
  label?: string;
  onPress: () => void;
  children?: ReactNode;
  accessibilityLabel?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.btn2, pressed && styles.pressed, style]}
    >
      {children}
      {label ? <Text style={styles.btn2Text}>{label}</Text> : null}
    </Pressable>
  );
}

/** The four-point sun sparkle the boards put on AI and "new" actions. */
export function Sparkle({ size = 18, color = look.sun }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z" fill={color} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  shell: {
    height: 56,
    borderRadius: 28,
  },
  shadow: {
    boxShadow: '0 12px 24px rgba(88,54,214,0.3)',
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  fill: {
    flex: 1,
    borderRadius: 28,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  sheen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  label: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.onInk,
  },
  btn2: {
    height: 56,
    borderRadius: 28,
    backgroundColor: ink.secondaryBtn,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 22,
  },
  btn2Text: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.purple,
  },
});
