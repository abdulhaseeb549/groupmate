import { ReactNode, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { colors, gradients, look } from '../../theme';

/**
 * The Study screens' new-look pieces (boards RStudy, RChapter, NQuiz,
 * NMaking, NQuizResult, FWritten, NMarked). Local to Study on purpose: the
 * shared Button / Segmented / Sheet stay as they are for the rest of the app.
 */

export const font = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
  display: 'CabinetGrotesk-Bold',
  displayBold: 'CabinetGrotesk-Bold',
} as const;

/** Board colours with no token of their own. */
export const tint = {
  /** Chevrons, rank numbers, the "·" in rows. */
  rank: '#ABA7B6',
  /** The progress fill on the written and quiz players. */
  pink: '#E07AA3',
  /** Model-answer and chapter icon stroke. */
  iconInk: '#5A5FD6',
  /** The gold of the chapter's play button. */
  gold: '#FFC94A',
  /** The count after "Your chapters". */
  count: '#BDB9CB',
} as const;

/** `.a-card`: white, 24 radius, soft lift and a hairline. */
export const card: ViewStyle = {
  backgroundColor: '#FFFFFF',
  borderRadius: 24,
  boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
};

/* ------------------------------------------------------------------ */
/* Glyphs: the boards' own stroke icons, on a 24 grid                  */
/* ------------------------------------------------------------------ */

const PATHS = {
  upload: 'M12 15.5V4.5M7.5 9 12 4.5 16.5 9M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15',
  arrowUpRight: 'M7 17 17 7M9 7h8v8',
  arrowUp: 'M12 18V6.5M7 11.5 12 6.5l5 5',
  back: 'M14.5 6 8.5 12l6 6',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'm5.5 12.5 4 4 9-9',
  lock: 'M7.5 10.5h9a2 2 0 0 1 2 2v5.5a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-5.5a2 2 0 0 1 2-2zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
  sparkles: 'M12 3.5l1.8 4.9 4.9 1.8-4.9 1.8L12 16.9l-1.8-4.9-4.9-1.8 4.9-1.8zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  file: 'M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5zM14.5 3.5v5h5',
  camera:
    'M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2zM15.4 13a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0z',
  text: 'M5.5 7V5.5h13V7M12 5.5v13M9.5 18.5h5',
  clock: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7.5V12l3 2',
  book: 'M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13',
  doc: 'M6.5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM8.5 8.5h7M8.5 12h7M8.5 15.5h4',
  chevronRight: 'm9.5 5.5 6.5 6.5-6.5 6.5',
  arrowRight: 'M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5',
  pen: 'M15.5 5.5l3 3L9 18H6v-3zM13.5 7.5l3 3',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 19.5c.6-3 3-4.8 6-4.8s5.4 1.8 6 4.8M16 4.6a3.4 3.4 0 0 1 0 6.3M18.2 14.9c1.5.7 2.5 2.4 2.8 4.6',
  trophy: 'M8 4.5h8v5a4 4 0 0 1-8 0zM8 6.5H5.5a2.5 2.5 0 0 0 2.6 3.5M16 6.5h2.5a2.5 2.5 0 0 1-2.6 3.5M12 13.5v3M8.5 19.5h7M10 16.5h4v3h-4z',
  trash: 'M5 7h14M10 4.5h4M7 7l.8 11.2A1.9 1.9 0 0 0 9.7 20h4.6a1.9 1.9 0 0 0 1.9-1.8L17 7M10.3 10.5v6M13.7 10.5v6',
  share: 'M12 15V4M8 8l4-4 4 4M6 12.5v5A2.5 2.5 0 0 0 8.5 20h7a2.5 2.5 0 0 0 2.5-2.5v-5',
  flag: 'M6 21V4.5M6 4.5h12l-2.6 4.25L18 13H6',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4',
  more: '',
} as const;

export type GlyphName = keyof typeof PATHS;

export function Glyph({
  name,
  size = 20,
  color = colors.ink,
  strokeWidth = 2,
}: {
  name: GlyphName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  if (name === 'more') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Circle cx={5.5} cy={12} r={1.8} fill={color} />
        <Circle cx={12} cy={12} r={1.8} fill={color} />
        <Circle cx={18.5} cy={12} r={1.8} fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={PATHS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The boards' filled play triangle. */
export function PlayMark({ size = 16, color = look.navy }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill={color} />
    </Svg>
  );
}

/** The four-point star the boards scatter (and put on "Make 10 questions"). */
export function Sparkle({ size = 18, color = look.sun }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z" fill={color} />
    </Svg>
  );
}

/** NQuizResult's two-tone flame, for "4 in a row". */
export function Flame({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12.5 2.5c.6 3.3-1 5-2.6 6.6C8.3 10.7 7 12.2 7 14.6a5 5 0 0 0 10 0c0-1.7-.7-3-1.6-4.1.1 1.4-.4 2.4-1.4 2.9.5-3.7-.4-8.3-1.5-10.9z"
        fill="#FF8A3D"
      />
      <Path
        d="M12 21.2a3 3 0 0 1-3-3c0-1.6 1.3-2.4 2.1-3.4.3 1.1 1 1.6 1.7 1.8.2-.8.2-1.6 0-2.4 1.3 1 2.2 2.3 2.2 4a3 3 0 0 1-3 3z"
        fill="#FFC94A"
      />
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

/** `.a-btn`: the one glossy action, 56 tall, a pill (RChapter's `.btn` uses radius 18). */
export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
  leading,
  trailing,
  radius = 28,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  radius?: number;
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
      style={[ui.btnShell, { borderRadius: radius }, disabled ? ui.btnDisabled : ui.btnShadow]}
    >
      <LinearGradient
        colors={gradients.purpleDeep}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[ui.btnFill, { borderRadius: radius }]}
      >
        <View
          pointerEvents="none"
          style={[ui.btnSheen, { height: radius, borderTopLeftRadius: radius, borderTopRightRadius: radius }]}
        />
        {loading ? <ActivityIndicator color="#FFFFFF" size="small" /> : leading}
        <Text style={ui.btnLabel} numberOfLines={1}>
          {label}
        </Text>
        {loading ? null : trailing}
      </LinearGradient>
    </PressScale>
  );
}

/** `.a-btn2`: the pale purple partner beside a PrimaryButton (Again, Skip, Previous). */
export function SoftButton({
  label,
  onPress,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      containerStyle={style}
      style={[ui.soft, disabled && ui.softDisabled]}
    >
      <Text style={ui.softLabel} numberOfLines={1}>
        {label}
      </Text>
    </PressScale>
  );
}

/**
 * A 44 round header button. `white` sits on the page (close on NQuiz and
 * FWritten), `onColor` on a periwinkle hero (NMaking, NQuizResult, RChapter).
 */
export function CircleButton({
  onPress,
  label,
  glyph,
  tone = 'white',
  disabled,
}: {
  onPress: () => void;
  label: string;
  glyph: GlyphName;
  tone?: 'white' | 'onColor';
  disabled?: boolean;
}) {
  const white = tone === 'white';
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      to={0.94}
      style={[ui.circle, white ? ui.circleWhite : ui.circleOnColor]}
    >
      <Glyph name={glyph} size={20} color={white ? colors.ink : '#FFFFFF'} strokeWidth={2.2} />
    </PressScale>
  );
}

/* ------------------------------------------------------------------ */
/* Form pieces                                                         */
/* ------------------------------------------------------------------ */

/** `.a-lab`: a quiet 13/600 label over a control, with an optional right side. */
export function Label({ children, right, first }: { children: string; right?: ReactNode; first?: boolean }) {
  return (
    <View style={[ui.lab, first && { marginTop: 0 }]}>
      <Text style={ui.labText} accessibilityRole="header">
        {children}
      </Text>
      {right}
    </View>
  );
}

/** `.a-seg`: a grey track with white pills; one choice. */
export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <View style={ui.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            style={[ui.segItem, on && ui.segOn]}
          >
            <Text style={[ui.segText, on && ui.segTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** `.a-chip`: 28 tall, 12/600. */
export function Chip({
  label,
  bg,
  fg,
  leading,
  height = 28,
  style,
  textStyle,
}: {
  label: string;
  bg: string;
  fg: string;
  leading?: ReactNode;
  height?: number;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={[ui.chip, { backgroundColor: bg, height, borderRadius: height / 2 }, style]}>
      {leading}
      <Text style={[ui.chipText, { color: fg }, textStyle]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function ErrorNote({ text, style }: { text: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[ui.error, style]} accessibilityRole="alert">
      <Text style={ui.errorText}>{text}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Players: the top bar's progress                                     */
/* ------------------------------------------------------------------ */

/** FWritten / NMarked: an 8px bar with the pink fill and "1 / 2" after it. */
export function ProgressLine({
  progress,
  label,
  accessibilityLabel,
  color,
}: {
  /** 0..1 */
  progress: number;
  label: string;
  accessibilityLabel: string;
  /** The fill; pink by default (BQuestion uses periwinkle). */
  color?: string;
}) {
  const reduce = useReduceMotion();
  const width = useRef(new Animated.Value(progress)).current;
  useEffect(() => {
    if (reduce) {
      width.setValue(progress);
      return;
    }
    Animated.timing(width, {
      toValue: progress,
      duration: 360,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress, reduce, width]);
  return (
    <View style={ui.progRow}>
      <View style={ui.progTrack} accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel}>
        <Animated.View
          style={[
            ui.progFill,
            color ? { backgroundColor: color } : null,
            { width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
          ]}
        />
      </View>
      <Text style={ui.progLabel}>{label}</Text>
    </View>
  );
}

/** FWritten's white timer chip: clock and "6:20". Amber under 20 s, coral under 10 s. */
export function TimerChip({ seconds, accessibilityLabel }: { seconds: number; accessibilityLabel: string }) {
  const s = Math.max(0, seconds);
  const tone = s <= 10 ? 'red' : s <= 20 ? 'amber' : 'plain';
  const fg = tone === 'red' ? colors.redText : tone === 'amber' ? colors.yellowText : colors.ink;
  const iconColor = tone === 'red' ? colors.redText : tone === 'amber' ? colors.yellowText : colors.muted;
  const bg = tone === 'red' ? colors.redSoft : tone === 'amber' ? colors.yellowSoft : '#FFFFFF';
  const text = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={accessibilityLabel}
      style={[ui.timer, { backgroundColor: bg }, tone === 'plain' && ui.timerRing]}
    >
      <Glyph name="clock" size={14} color={iconColor} strokeWidth={2.2} />
      <Text style={[ui.timerText, { color: fg }]}>{text}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Bottom action zone                                                  */
/* ------------------------------------------------------------------ */

/**
 * `.a-fade` + `.a-bottom`: the page fades out under one row of buttons in the
 * thumb zone. `inline` puts the row in the flow instead, so a keyboard
 * (KeyboardAvoider) lifts it along with the page.
 */
export function BottomBar({
  children,
  bottomInset,
  inline,
}: {
  children: ReactNode;
  bottomInset: number;
  inline?: boolean;
}) {
  if (inline) {
    return <View style={[ui.bottomInline, { paddingBottom: 20 + bottomInset }]}>{children}</View>;
  }
  return (
    <>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', colors.bg, colors.bg]}
        locations={[0, 0.7, 1]}
        style={[ui.fade, { height: 120 + bottomInset }]}
      />
      <View style={[ui.bottom, { bottom: 26 + bottomInset }]}>{children}</View>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Small motion                                                        */
/* ------------------------------------------------------------------ */

/** `.e-tw`: a star that breathes and turns a little, on a loop. Still when motion is reduced. */
export function Twinkle({
  size,
  color,
  delay = 0,
  style,
}: {
  size: number;
  color: string;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) {
      t.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [delay, reduce, t]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        style,
        {
          opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
          transform: [
            { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.15] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) },
          ],
        },
      ]}
    >
      <Sparkle size={size} color={color} />
    </Animated.View>
  );
}

/** `.a-spin`: a white ring turning, for a step still running. */
export function Spinner({ size = 30, light = true }: { size?: number; light?: boolean }) {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // A spinner is the progress itself, so it keeps turning even with reduced motion.
    const loop = Animated.loop(
      Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [turn]);
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2.5,
          borderColor: light ? 'rgba(255,255,255,0.3)' : look.hairline,
          borderTopColor: light ? '#FFFFFF' : colors.purple,
        },
        { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] },
      ]}
    />
  );
}

/** Mint at 80% and up, amber from half, coral below: the same rule everywhere a score shows. */
export function scoreTone(got: number, outOf: number) {
  const share = outOf > 0 ? got / outOf : 0;
  if (share >= 0.8) return { dot: colors.green, bg: look.mintPale, fg: colors.mintText, word: 'Nailed it' };
  if (share >= 0.5) return { dot: colors.amber, bg: colors.yellowSoft, fg: colors.yellowText, word: 'Good effort' };
  return { dot: colors.red, bg: colors.redSoft, fg: colors.redText, word: 'Worth another pass' };
}

const ui = StyleSheet.create({
  btnShell: {
    height: 56,
  },
  btnShadow: {
    boxShadow: '0 12px 24px rgba(88,54,214,0.3)',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnFill: {
    flex: 1,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  // inset 0 1px 0 rgba(255,255,255,.35): one line of light along the top curve.
  btnSheen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  btnLabel: {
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
  softDisabled: {
    opacity: 0.45,
  },
  softLabel: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.purple,
  },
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
  circleOnColor: {
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  lab: {
    marginTop: 22,
    marginBottom: 10,
    marginHorizontal: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 17,
  },
  labText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  seg: {
    flexDirection: 'row',
    backgroundColor: look.field,
    borderRadius: 24,
    padding: 4,
    gap: 2,
  },
  segItem: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segOn: {
    backgroundColor: '#FFFFFF',
    boxShadow: '0 4px 10px rgba(28,22,51,0.1)',
  },
  segText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  segTextOn: {
    color: colors.ink,
  },
  chip: {
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  error: {
    backgroundColor: colors.redSoft,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  errorText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.redText,
  },
  progRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 14,
  },
  progTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: look.hairline,
    overflow: 'hidden',
  },
  progFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: tint.pink,
  },
  progLabel: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  timer: {
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerRing: {
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
  },
  timerText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottomInline: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    gap: 10,
  },
});
