import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors, gradients, look, type } from '../../theme';

/**
 * Pieces shared by the welcome slides and the sign-in screens (agentbuild3.py:
 * slide, auth_top, b_signin, b_signup). Values are the mockup's own.
 */

/** Manrope by weight, and Cabinet Grotesk 800 for headlines. Manrope 800 isn't bundled; 700 stands in. */
export const font = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  display: type.hero.fontFamily,
} as const;

/** Colours the mockups use that the theme doesn't name. */
export const tint = {
  // Empty strength bar, the "or" rules, idle slide dots.
  track: '#E4E1EC',
  rule: '#DDD9E6',
  dotIdle: '#D9D5E3',
  // "Maths test" mini card on slide 1.
  testInk: '#B8332E',
  // "12 MCQs" label on slide 2.
  mcqInk: '#5A5FD6',
  marksBar: '#F6D5E2',
} as const;

export type GlyphName =
  | 'mail'
  | 'user'
  | 'lock'
  | 'eye'
  | 'eyeOff'
  | 'arrow'
  | 'bell'
  | 'sigma'
  | 'play'
  | 'chat'
  | 'game'
  | 'ticket';

/** The mockups' 24-grid line icons (cb.ico): round caps and joins, no fill. */
export function Glyph({
  name,
  size = 20,
  color = look.soft,
  strokeWidth = 1.9,
}: {
  name: GlyphName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const stroke = {
    fill: 'none',
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  let body: ReactNode;
  switch (name) {
    case 'mail':
      body = (
        <>
          <Rect x={3.5} y={5.5} width={17} height={13} rx={3} {...stroke} />
          <Path d="m4.5 7.5 7.5 5.5 7.5-5.5" {...stroke} />
        </>
      );
      break;
    case 'user':
      body = (
        <>
          <Circle cx={12} cy={8.5} r={3.6} {...stroke} />
          <Path d="M5 19.5c.8-3.4 3.5-5.2 7-5.2s6.2 1.8 7 5.2" {...stroke} />
        </>
      );
      break;
    case 'lock':
      body = (
        <>
          <Rect x={5} y={10.5} width={14} height={10} rx={3} {...stroke} />
          <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" {...stroke} />
        </>
      );
      break;
    case 'eye':
    case 'eyeOff':
      body = (
        <>
          <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" {...stroke} />
          <Circle cx={12} cy={12} r={2.8} {...stroke} />
          {name === 'eyeOff' ? <Path d="M4.5 4.5l15 15" {...stroke} /> : null}
        </>
      );
      break;
    case 'arrow':
      body = <Path d="M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5" {...stroke} />;
      break;
    case 'bell':
      body = <Path d="M18 8.5a6 6 0 1 0-12 0c0 5-2.5 6.5-2.5 6.5h17S18 13.5 18 8.5zM13.7 19a2 2 0 0 1-3.4 0" {...stroke} />;
      break;
    case 'sigma':
      body = <Path d="M17 5H7l6 7-6 7h10" {...stroke} />;
      break;
    case 'play':
      body = (
        <>
          <Rect x={3.5} y={5.5} width={17} height={13} rx={4} {...stroke} />
          <Path d="M10.5 9.5v5l4.2-2.5z" {...stroke} />
        </>
      );
      break;
    case 'chat':
      body = (
        <Path
          d="M4.5 6A2.5 2.5 0 0 1 7 3.5h10A2.5 2.5 0 0 1 19.5 6v6a2.5 2.5 0 0 1-2.5 2.5h-6.5L7 18v-3.5a2.5 2.5 0 0 1-2.5-2.5z"
          {...stroke}
        />
      );
      break;
    case 'game':
      body = (
        <>
          <Rect x={3} y={7.5} width={18} height={10} rx={5} {...stroke} />
          <Path d="M8 11v3M6.5 12.5h3M15.5 11.5h.01M17.5 13.5h.01" {...stroke} />
        </>
      );
      break;
    case 'ticket':
      body = (
        <>
          <Path
            d="M3.5 8A1.5 1.5 0 0 1 5 6.5h14A1.5 1.5 0 0 1 20.5 8v2.2a1.8 1.8 0 0 0 0 3.6V16a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16v-2.2a1.8 1.8 0 0 0 0-3.6z"
            {...stroke}
          />
          <Path d="M14.5 7v1.5M14.5 11.25v1.5M14.5 15.5V17" {...stroke} />
        </>
      );
      break;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}

/**
 * .a-btn: the 56-high purple pill (top-to-bottom gradient, a white hairline
 * of light along its top edge), 16/600 white label, arrow after it.
 */
export function PillButton({
  label,
  onPress,
  disabled,
  loading,
  arrow = true,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  arrow?: boolean;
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
        pill.shell,
        disabled ? pill.disabled : pill.shadow,
        pressed && !inactive && pill.pressed,
        style,
      ]}
    >
      <LinearGradient colors={gradients.purpleDeep} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={pill.fill}>
        <View style={pill.sheen} pointerEvents="none" />
        <Text style={pill.label}>{label}</Text>
        {loading ? (
          <ActivityIndicator color={colors.onInk} size="small" />
        ) : arrow ? (
          <Glyph name="arrow" size={20} color="#FFFFFF" strokeWidth={2.4} />
        ) : null}
      </LinearGradient>
    </Pressable>
  );
}

/** hb2.ring: a small progress ring with its percent in the middle (the "Ready 62%" card). */
export function MiniRing({
  size = 34,
  pct = 62,
  width = 5,
  stroke = look.periwinkle,
  track = look.lavender,
  labelSize = 9,
  labelColor = look.navy,
}: {
  size?: number;
  pct?: number;
  width?: number;
  stroke?: string;
  track?: string;
  labelSize?: number;
  labelColor?: string;
}) {
  const r = (size - width) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={width} />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth={width}
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - pct / 100)}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, pill.center]}>
        <Text style={{ fontFamily: font.display, fontSize: labelSize, lineHeight: labelSize + 2, color: labelColor }}>
          {pct}%
        </Text>
      </View>
    </View>
  );
}

/** .e-mini: the floating 18-radius cards in the slide and sign-in art. */
export const miniCard: ViewStyle = {
  position: 'absolute',
  borderRadius: 18,
  paddingVertical: 10,
  paddingHorizontal: 12,
  boxShadow: '0 14px 26px rgba(20,21,47,0.18)',
};

const pill = StyleSheet.create({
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
  },
  // inset 0 1px 0 rgba(255,255,255,.35): a 1px line of light that follows the top curve.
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
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
