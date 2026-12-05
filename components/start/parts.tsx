import { ReactNode } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { PressScale } from '../home/homeMotion';
import { font } from '../intro/parts';
import { Icon } from '../Icon';
import { Member } from '../../data/member';
import { colors, gradients, look } from '../../theme';

/**
 * Pieces for the start boards (NNewProject, NBrief, NInvite, NJoin, NEmpty).
 * Values are the mockups' own: .a-btn, .a-btn2, .a-lab, .a-card, .face,
 * .circle-btn, .fadeB.
 */

export { font };

/** Board colours with no theme token (theme/colors.ts is not edited for these). */
export const startTint = {
  // PDF tile: pale coral with a coral mark.
  pdfBg: '#FFF0EF',
  pdfInk: '#E95B57',
  // Photo tile: butter with an amber mark.
  photoInk: '#C98A00',
  // Code card shadow and the "Invite" eyebrow on the sun card.
  sunShadow: 'rgba(240,170,30,0.28)',
} as const;

export type StartGlyphName =
  | 'close'
  | 'back'
  | 'file'
  | 'camera'
  | 'check'
  | 'copy'
  | 'share'
  | 'arrow'
  | 'next'
  | 'team';

/** The boards' 24-grid line icons: round caps and joins, no fill. */
export function StartGlyph({
  name,
  size = 20,
  color = colors.ink,
  strokeWidth = 1.9,
}: {
  name: StartGlyphName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const s = {
    fill: 'none',
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  let body: ReactNode;
  switch (name) {
    case 'close':
      body = <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" {...s} />;
      break;
    case 'back':
      body = <Path d="M14.5 5.5 8 12l6.5 6.5" {...s} />;
      break;
    case 'file':
      body = (
        <>
          <Path d="M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5z" {...s} />
          <Path d="M14.5 3.5v5h5" {...s} />
        </>
      );
      break;
    case 'camera':
      body = (
        <>
          <Path
            d="M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"
            {...s}
          />
          <Circle cx={12} cy={13} r={3.4} {...s} />
        </>
      );
      break;
    case 'check':
      body = <Path d="m5.5 12.5 4 4 9-9" {...s} />;
      break;
    case 'copy':
      body = (
        <>
          <Rect x={8.5} y={8.5} width={11} height={11} rx={2.5} {...s} />
          <Path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" {...s} />
        </>
      );
      break;
    case 'share':
      body = <Path d="M12 15V4.5M7.5 8.5 12 4l4.5 4.5M5.5 13v4.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V13" {...s} />;
      break;
    case 'arrow':
      body = <Path d="M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5" {...s} />;
      break;
    case 'next':
      body = <Path d="m9.5 5.5 6.5 6.5-6.5 6.5" {...s} />;
      break;
    case 'team':
      body = (
        <>
          <Circle cx={9} cy={8.5} r={3.2} {...s} />
          <Path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" {...s} />
          <Circle cx={16.6} cy={9.6} r={2.6} {...s} />
          <Path d="M15.6 14.6c2.6-.3 4.6 1.3 5 4.4" {...s} />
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
 * .circle-btn: 44 round. "white" is .white-btn (on the cream page);
 * "glass" is the 16% white one on a periwinkle hero.
 */
export function CircleButton({
  icon,
  label,
  onPress,
  disabled,
  tone = 'white',
}: {
  icon: 'close' | 'back';
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'white' | 'glass';
}) {
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={4}
      style={[styles.circle, tone === 'white' ? styles.circleWhite : styles.circleGlass]}
    >
      <StartGlyph name={icon} size={20} strokeWidth={2.2} color={tone === 'white' ? colors.ink : '#FFFFFF'} />
    </PressScale>
  );
}

/**
 * .a-btn: the 56-high purple pill (a top-to-bottom gradient with a hairline
 * of light along its top), 16/600 white label, with an optional mark either
 * side. Loading swaps the trailing mark for a spinner.
 */
export function ActionButton({
  label,
  onPress,
  leading,
  trailing,
  disabled,
  loading,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const inactive = !!disabled || !!loading;
  return (
    <PressScale
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: !!loading }}
      containerStyle={style}
      style={[styles.pill, disabled && !loading ? styles.pillDisabled : styles.pillShadow]}
    >
      <LinearGradient colors={gradients.purpleDeep} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.pillFill}>
        <View style={styles.sheen} pointerEvents="none" />
        {loading ? null : leading}
        <Text style={styles.pillLabel} numberOfLines={1}>
          {label}
        </Text>
        {loading ? <ActivityIndicator color="#FFFFFF" size="small" /> : trailing}
      </LinearGradient>
    </PressScale>
  );
}

/** .a-btn2: the lavender 56-high pill beside the main one ("Start over"). */
export function SoftButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={styles.soft}
    >
      <Text style={styles.softLabel}>{label}</Text>
    </PressScale>
  );
}

/** .a-lab: the 13/600 grey label over a block, with an optional note at the right. */
export function BlockLabel({ children, note, style }: { children: string; note?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.lab, style]}>
      <Text style={styles.labText} accessibilityRole="header">
        {children}
      </Text>
      {note ? <Text style={styles.labText}>{note}</Text> : null}
    </View>
  );
}

/** The green tick line: "You check the plan before anything changes". */
export function TickNote({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.tick, style]}>
      <StartGlyph name="check" size={13} strokeWidth={3} color={look.mintInk} />
      <Text style={styles.tickText}>{children}</Text>
    </View>
  );
}

/** A coral note for a failed read, build, join or new code. */
export function ErrorNote({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.error, style]} accessibilityLiveRegion="polite">
      <Icon name="exclamation" size={16} color={colors.redText} strokeWidth={2.4} />
      <Text style={styles.errorText}>{children}</Text>
    </View>
  );
}

/** .face, stacked: round initials, each 7 over the last, ringed in the surface colour. */
export function FaceStack({
  members,
  size = 34,
  ring = '#FFFFFF',
  max = 4,
}: {
  members: Member[];
  size?: number;
  ring?: string;
  max?: number;
}) {
  const shown = members.slice(0, max);
  const extra = members.length - shown.length;
  const face = { width: size, height: size, borderRadius: size / 2, borderColor: ring };
  const text = { fontSize: size >= 34 ? 12 : 11, lineHeight: size >= 34 ? 16 : 14 };
  return (
    <View style={styles.faces} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shown.map((m, i) => (
        <View key={m.id} style={[styles.face, face, { backgroundColor: m.bg }, i > 0 && styles.faceOverlap]}>
          <Text style={[styles.faceText, text, { color: m.fg }]}>{m.initials}</Text>
        </View>
      ))}
      {extra > 0 ? (
        <View style={[styles.face, face, styles.faceOverlap, { backgroundColor: look.field }]}>
          <Text style={[styles.faceText, text, { color: colors.muted }]}>+{extra}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** .fadeB: the cream fade at the foot of a page, so content scrolls away under the buttons. */
export function BottomFade({ height = 120 }: { height?: number }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[colors.bg, 'rgba(250,249,247,0.92)', 'rgba(250,249,247,0)']}
      locations={[0, 0.4, 1]}
      start={{ x: 0.5, y: 1 }}
      end={{ x: 0.5, y: 0 }}
      style={[styles.fade, { height }]}
    />
  );
}

/** .a-h: the page title, Cabinet Grotesk 800 34/37. */
export const startType = StyleSheet.create({
  h1: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 37,
    letterSpacing: -1.1,
    color: colors.ink,
  },
  // .a-sub
  sub: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
});

/** .a-card: white, 24 round, a soft shadow and a hairline ring. */
export const startCard: ViewStyle = {
  backgroundColor: '#FFFFFF',
  borderRadius: 24,
  boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
};

const styles = StyleSheet.create({
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleWhite: {
    backgroundColor: '#FFFFFF',
    boxShadow: '0 6px 18px rgba(28,22,51,0.08), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  circleGlass: {
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  pill: {
    height: 56,
    borderRadius: 28,
  },
  pillShadow: {
    boxShadow: '0 12px 24px rgba(88,54,214,0.3)',
  },
  pillDisabled: {
    opacity: 0.45,
  },
  pillFill: {
    flex: 1,
    borderRadius: 28,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  // inset 0 1px 0 rgba(255,255,255,.35): a 1px line of light along the top curve.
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
  pillLabel: {
    flexShrink: 1,
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: '#FFFFFF',
  },
  soft: {
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  softLabel: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.purple,
  },
  // margin: 22px 2px 10px
  lab: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 22,
    marginBottom: 10,
    marginHorizontal: 2,
  },
  labText: {
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  tick: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tickText: {
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: look.mintInk,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.redSoft,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  errorText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.redText,
  },
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  face: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceOverlap: {
    marginLeft: -7,
  },
  faceText: {
    fontFamily: font.semiBold,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
