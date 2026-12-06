import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { PressScale } from '../home/homeMotion';
import { look } from '../../theme';

/**
 * Shared pieces of the alarm and focus screens (boards BAlarm, BFocus,
 * BBlocked, FFocusSet). Type follows the owner's size rule (5 Dec): one
 * Cabinet Bold title or hero number per screen (hero ≤ 40, title 24-26),
 * cards 16/600, rows 15/500, body 14, meta 12-13/400, nothing else over 18.
 */

export const font = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
  display: 'CabinetGrotesk-Bold',
} as const;

/** Board colours with no token. */
export const night = {
  glowAlarm: '#34377A',
  glowFocus: '#2C2F6B',
  mint: '#7BE0B0',
  coral: '#E95B57',
  coralPale: '#FFF0EF',
  amber: '#9A6400',
} as const;

const ICONS = {
  bell: 'M18 8.5a6 6 0 1 0-12 0c0 5-2.5 6.5-2.5 6.5h17S18 13.5 18 8.5zM13.7 19a2 2 0 0 1-3.4 0',
  lock: 'M8 10.5h8a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
  phone: 'M6.5 4.5h2.6l1.4 3.6-1.9 1.3a10 10 0 0 0 6 6l1.3-1.9 3.6 1.4v2.6a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.7a2 2 0 0 1 2-2.2z',
  arrow: 'M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5',
  check: 'm5.5 12.5 4 4 9-9',
  pause: 'M9 6.5v11M15 6.5v11',
  play: 'M8 5.5v13l10.5-6.5z',
  pin: 'M9 4.5h6M10 4.5v5.2L7 13.5h10l-3-3.8V4.5M12 13.5v6',
  moon: 'M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z',
  clock: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7.5V12l3 2',
  minus: 'M6.5 12h11',
  plus: 'M12 6.5v11M6.5 12h11',
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color, strokeWidth = 2 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={ICONS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The night page: #14152F with a soft blue glow (`radial-gradient(90% 60% at 50% y, glow, #14152F 75%)`). */
export function NightBackdrop({ glow, y = 0.32 }: { glow?: string; y?: number }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          {/* r 60 stretched 1.5× wide = the board's 90% × 60% ellipse. */}
          <RadialGradient
            id="g"
            cx="50"
            cy={y * 100}
            r="60"
            gradientUnits="userSpaceOnUse"
            gradientTransform={`translate(50 ${y * 100}) scale(1.5 1) translate(-50 ${-y * 100})`}
          >
            <Stop offset="0" stopColor={glow ?? look.night} />
            <Stop offset="0.75" stopColor={look.night} />
            <Stop offset="1" stopColor={look.night} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={look.night} />
        {glow ? <Rect x="0" y="0" width="100" height="100" fill="url(#g)" /> : null}
      </Svg>
    </View>
  );
}

/** The sun-yellow main button of the night pages, with an arrow. */
export function SunButton({
  label,
  onPress,
  height = 60,
  arrow = true,
  glow,
  style,
}: {
  label: string;
  onPress: () => void;
  height?: number;
  arrow?: boolean;
  glow?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      containerStyle={[{ alignSelf: 'stretch' }, style]}
      style={[s.sun, { height, borderRadius: height / 2 }, glow && s.sunGlow]}
    >
      <Text style={s.sunText}>{label}</Text>
      {arrow ? <Icon name="arrow" size={20} color={look.navy} strokeWidth={2.4} /> : null}
    </PressScale>
  );
}

/** A quiet text button under the main one ("In 10 minutes", "End early"). */
export function QuietButton({
  label,
  onPress,
  onLongPress,
  accessibilityHint,
  dim = 0.6,
}: {
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityHint?: string;
  dim?: number;
}) {
  return (
    <PressScale
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={700}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityActions={onLongPress ? [{ name: 'activate' }] : undefined}
      onAccessibilityAction={onLongPress ? () => onLongPress() : undefined}
      style={s.quiet}
    >
      <Text style={[s.quietText, { color: `rgba(255,255,255,${dim})` }]}>{label}</Text>
    </PressScale>
  );
}

/** A white-on-night chip (`.a-chip` on BAlarm and BFocus). */
export function NightChip({ children, bg, fg, height = 28, leading }: { children: ReactNode; bg: string; fg: string; height?: number; leading?: ReactNode }) {
  return (
    <View style={[s.chip, { backgroundColor: bg, height, borderRadius: height / 2 }]}>
      {leading}
      <Text style={[s.chipText, { color: fg }]} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

/** The 18px lock badge on an app tile (BFocus). */
export function LockBadge() {
  return (
    <View style={s.badge}>
      <Icon name="lock" size={11} color={look.sun} strokeWidth={2.4} />
    </View>
  );
}

const s = StyleSheet.create({
  sun: {
    backgroundColor: look.sun,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  sunGlow: { boxShadow: '0 16px 30px rgba(255,205,77,0.3)' },
  sunText: { fontFamily: font.semiBold, fontSize: 17, lineHeight: 22, color: look.navy },
  quiet: { height: 48, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  quietText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  chip: { paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipText: { fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: look.night,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
