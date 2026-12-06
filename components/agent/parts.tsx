import { ReactNode, useEffect, useRef, useState } from 'react';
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
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { SHEEN, Sheen } from '../home/Sheen';
import { colors, look } from '../../theme';

/**
 * Shared pieces for the study agent's screens (boards AHome, AAsk, AChange,
 * AExamAdd, AExamPlan, AExam). Sizes and colours are the boards'; weights
 * follow the owner's rule (5 Dec): Cabinet only for one hero per screen,
 * 600 for section leads, key numbers and the primary button, 500 for rows
 * and chips, 400 for times and captions.
 */

export const F = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
  display: 'CabinetGrotesk-Bold',
} as const;

/** Board colours with no token in theme/colors.ts. */
export const tint = {
  strike: '#ABA7B6',
  chevron: '#ABA7B6',
  rowIcon: '#F4F2F8',
  miniGrey: '#F4F2F8',
  daysBg: '#F7F6FA',
  iconInk: '#5A5FD6',
  emptyBar: '#C9C4D6',
  gone: '#CFCBD8',
} as const;

/** The `.a-card`: white, 24 radius, soft lift and a hairline. */
export const card: ViewStyle = {
  backgroundColor: colors.surface,
  borderRadius: 24,
  boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
};

/** Unit colours in order (boards AExamPlan legend): lavender, mint, butter, blush, sky, then again. */
export const UNIT_TONES = [
  { bg: look.lavender, ink: look.lavenderInk },
  { bg: look.mintPale, ink: look.mintInk },
  { bg: look.butter, ink: look.butterInk },
  { bg: look.blush, ink: look.blushInk },
  { bg: look.sky, ink: look.skyInk },
] as const;

export function unitTone(index: number) {
  return UNIT_TONES[(Math.max(1, index) - 1) % UNIT_TONES.length];
}

const SPARKLE = 'M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z';

export function Sparkle({ size = 18, color = look.sun }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={SPARKLE} fill={color} />
    </Svg>
  );
}

/** The agent's mark: the yellow sparkle on a navy rounded square. */
export function AgentMark({ size = 30, radius = 11, icon = 16 }: { size?: number; radius?: number; icon?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' }}>
      <Sheen fill={SHEEN.navy} radius={radius} />
      <Sparkle size={icon} />
    </View>
  );
}

const PATHS = {
  back: 'M14.5 5.5 8 12l6.5 6.5',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'm5.5 12.5 4 4 9-9',
  arrow: 'M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5',
  chevron: 'm9.5 5.5 6.5 6.5-6.5 6.5',
  book: 'M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13',
  pen: 'M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5zM14.5 6.5l3 3',
  file: 'M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5zM14.5 3.5v5h5',
  database: 'M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8M19 6c0 1.55-3.13 2.8-7 2.8S5 7.55 5 6s3.13-2.8 7-2.8 7 1.25 7 2.8z',
  up: 'M12 19V5.5M6 11.5l6-6 6 6',
  flag: 'M5.5 20.5v-16M5.5 4.5h11l-2 4 2 4h-11',
  calendar: 'M6.5 5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4.5 9.5h15M8.5 3v4M15.5 3v4',
  plus: 'M12 5.5v13M5.5 12h13',
} as const;

export type GlyphName = keyof typeof PATHS | 'target' | 'more' | 'camera';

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
        <Circle cx={5.5} cy={12} r={1.7} fill={color} />
        <Circle cx={12} cy={12} r={1.7} fill={color} />
        <Circle cx={18.5} cy={12} r={1.7} fill={color} />
      </Svg>
    );
  }
  if (name === 'camera') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
        <Circle cx={12} cy={13} r={3.4} stroke={color} strokeWidth={strokeWidth} />
      </Svg>
    );
  }
  if (name === 'target') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={strokeWidth} />
        <Circle cx={12} cy={12} r={4.2} stroke={color} strokeWidth={strokeWidth} />
        <Circle cx={12} cy={12} r={0.6} fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={PATHS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Session kind → the row icon (AExamPlan: questions = book, written = pen, review = target). */
export function kindGlyph(kind: string): GlyphName {
  if (kind === 'written') return 'pen';
  if (kind === 'review') return 'target';
  if (kind === 'mock') return 'file';
  return 'book';
}

/** `.circle-btn.white-btn` (or a translucent one on colour). */
export function CircleButton({
  label,
  onPress,
  children,
  onColour,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
  onColour?: boolean;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={onColour ? styles.circleOnColour : styles.circleWhite}
    >
      {children}
    </PressScale>
  );
}

/** `.a-dtile`: a weekday / month over a day number. */
export function DateTile({
  top,
  day,
  bg,
  ink,
  size = 42,
  daySize = 16,
}: {
  top: string;
  day: string | number;
  bg: string;
  ink: string;
  size?: number;
  daySize?: number;
}) {
  return (
    <View style={[styles.dtile, { width: size, height: size, backgroundColor: bg }]}>
      <Text style={[styles.dtileTop, { color: ink }]}>{top}</Text>
      <Text style={[styles.dtileDay, { color: ink, fontSize: daySize, lineHeight: daySize + 2 }]}>{day}</Text>
    </View>
  );
}

/** The struck-out old value, an arrow, the new one ("Fri → Sun", "8:00 → 9:15 PM"). */
export function FromTo({ from, to, style }: { from: string; to: string | null; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.fromTo, style]} accessible accessibilityLabel={to ? `from ${from} to ${to}` : `${from}, skipped`}>
      <Text style={styles.from}>{from}</Text>
      <Glyph name="arrow" size={13} color={colors.muted} strokeWidth={2.4} />
      <Text style={styles.to}>{to ?? 'Skipped'}</Text>
    </View>
  );
}

/** `.a-mini`: the 40-high small pill buttons on cards. */
export function MiniButton({
  label,
  onPress,
  tone = 'grey',
  busy,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  tone?: 'grey' | 'purple';
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const purple = tone === 'purple';
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      containerStyle={style}
      style={[styles.mini, { backgroundColor: purple ? colors.purpleSoft : tint.miniGrey }, disabled && styles.dim]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={purple ? colors.purple : colors.muted} />
      ) : (
        <Text style={[styles.miniText, { color: purple ? colors.purple : colors.ink }]}>{label}</Text>
      )}
    </PressScale>
  );
}

/** `.a-btn2` with a 500 label (the 600 label is the primary button's alone). */
export function SecondButton({
  label,
  onPress,
  busy,
  disabled,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={({ pressed }) => [styles.btn2, pressed && styles.pressed, disabled && styles.dim]}
    >
      {busy ? <ActivityIndicator size="small" color={colors.purple} /> : <Text style={styles.btn2Text}>{label}</Text>}
    </Pressable>
  );
}

/** `.a-lab`: the muted label over a block, with an optional right side. */
export function Label({ children, right, onRight, first }: { children: string; right?: string; onRight?: () => void; first?: boolean }) {
  return (
    <View style={[styles.lab, first && { marginTop: 0 }]}>
      <Text style={styles.labText} accessibilityRole="header">
        {children}
      </Text>
      {right ? (
        onRight ? (
          <Pressable onPress={onRight} accessibilityRole="button" hitSlop={10}>
            <Text style={[styles.labRight, { color: colors.purple }]}>{right}</Text>
          </Pressable>
        ) : (
          <Text style={styles.labRight}>{right}</Text>
        )
      ) : null}
    </View>
  );
}

const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

/** `.a-seg`: the #F1EFF5 track with a sliding white pill (500 labels). */
export function Seg<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; spoken?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: index, duration: reduce ? 0 : 260, easing: EASE, useNativeDriver: true }).start();
  }, [index, reduce, x]);
  const n = options.length;
  const item = width > 0 ? (width - 8 - 2 * (n - 1)) / n : 0;
  return (
    <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel={label} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {item > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segThumb,
            {
              width: item,
              transform: [
                {
                  translateX: x.interpolate({
                    inputRange: [0, Math.max(1, n - 1)],
                    outputRange: [0, Math.max(1, n - 1) * (item + 2)],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.spoken ?? o.label}
            accessibilityState={{ checked: on, selected: on }}
            style={styles.segOption}
          >
            <Text style={[styles.segText, on && { color: colors.ink }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A soft red note for a failed call, in the student's words from the server. */
export function ErrorLine({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[styles.error, style]} accessibilityRole="alert">
      {text}
    </Text>
  );
}

export const styles = StyleSheet.create({
  circleWhite: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 18px rgba(28,22,51,0.08), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  circleOnColour: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dtile: {
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dtileTop: {
    fontFamily: F.medium,
    fontSize: 9.5,
    lineHeight: 11,
    letterSpacing: 0.3,
  },
  dtileDay: {
    fontFamily: F.medium,
    marginTop: 1,
  },
  fromTo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  from: {
    fontFamily: F.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: tint.strike,
    textDecorationLine: 'line-through',
  },
  to: {
    fontFamily: F.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.ink,
  },
  mini: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
  },
  miniText: {
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 19,
  },
  btn2: {
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  btn2Text: {
    fontFamily: F.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.purple,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  dim: {
    opacity: 0.45,
  },
  lab: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 22,
    marginHorizontal: 2,
    marginBottom: 10,
  },
  labText: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  labRight: {
    fontFamily: F.regular,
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
  segThumb: {
    position: 'absolute',
    top: 4,
    left: 4,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: '0 4px 10px rgba(28,22,51,0.1)',
  },
  segOption: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: {
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  error: {
    fontFamily: F.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.redText,
  },
});
