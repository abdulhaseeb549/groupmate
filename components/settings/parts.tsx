import { ReactNode, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { Glyph, GlyphName } from './glyphs';
import { Switch } from '../calendar/parts';
import { colors, look } from '../../theme';

/**
 * Shared pieces for the phase-1f screens (Settings, Activity, Add a
 * deadline, Found deadlines). Every size and colour is the boards' CSS:
 * .a-topb, .circle-btn.white-btn, .a-h, .a-card, .f-row, .a-tv.
 */

export const font = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
  display: 'CabinetGrotesk-Bold',
} as const;

/** Board greys with no token. */
export const grey = {
  chevron: '#ABA7B6',
  time: '#8E8A99',
  button: '#F4F2F8',
  hint: '#F7F6FA',
  pressed: 'rgba(21,21,26,0.04)',
} as const;

/** .circle-btn.white-btn: 44 round, white, a soft lift and a hairline ring. */
export function CircleButton({
  glyph,
  label,
  onPress,
  tone = 'white',
}: {
  glyph: GlyphName;
  label: string;
  onPress: () => void;
  tone?: 'white' | 'grey';
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={[styles.circle, tone === 'white' ? styles.circleWhite : styles.circleGrey]}
    >
      <Glyph name={glyph} size={tone === 'white' ? 20 : 17} color={tone === 'white' ? colors.ink : colors.muted} strokeWidth={tone === 'white' ? 2.2 : 1.9} />
    </PressScale>
  );
}

/** .a-topb: the 44-high bar — a round button on the left, an optional middle, an optional right. */
export function TopBar({
  glyph = 'back',
  label = 'Back',
  onBack,
  title,
  center,
  right,
}: {
  glyph?: GlyphName;
  label?: string;
  onBack: () => void;
  /** .a-tbt: 15/600, centred. */
  title?: string;
  center?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <View style={styles.topBar}>
      <CircleButton glyph={glyph} label={label} onPress={onBack} />
      <View style={styles.topMid} pointerEvents="box-none">
        {title ? (
          <Text style={styles.topTitle} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
        ) : (
          center
        )}
      </View>
      {right ?? <View style={styles.topSpacer} />}
    </View>
  );
}

/** .a-h: Cabinet Grotesk 800, 34/37, -1.1. */
export function PageTitle({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={styles.h1} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

/**
 * .a-card holding a list: white, 24 radius, a soft shadow and a hairline
 * ring. The shadow sits on an outer view so the inner one can clip its rows.
 */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, style]}>
      <View style={styles.cardClip}>{children}</View>
    </View>
  );
}

/** The .5px line between .f-row rows, from 66 in to 14 short of the edge. */
export function RowDivider({ left = 66 }: { left?: number }) {
  return <View style={[styles.divider, { left }]} />;
}

type RowProps = {
  glyph: GlyphName;
  /** The 40px tile's pale fill and its icon stroke. */
  tile: string;
  ink: string;
  label: string;
  /** .a-tv: the quiet value before the chevron ("On", "v 1.0"). */
  value?: string;
  onPress: () => void;
  danger?: boolean;
  first?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
};

/** .f-row: 64 high, a 40 tile (radius 13), 15/500 label, value, chevron. */
export function ListRow({ glyph, tile, ink, label, value, onPress, danger, first, disabled, accessibilityHint }: RowProps) {
  return (
    <View>
      {first ? null : <RowDivider />}
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={value ? `${label}, ${value}` : label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: !!disabled }}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <View style={[styles.tile, { backgroundColor: tile }]}>
          <Glyph name={glyph} size={19.2} color={ink} />
        </View>
        <Text style={[styles.rowLabel, danger && styles.rowDanger]} numberOfLines={1}>
          {label}
        </Text>
        <View style={styles.rowEnd}>
          {value ? <Text style={styles.rowValue}>{value}</Text> : null}
          {danger ? null : <Glyph name="chevron" size={16} color={grey.chevron} strokeWidth={2.2} />}
        </View>
      </Pressable>
    </View>
  );
}

/** A .f-row whose end is an on/off switch instead of a chevron; the whole row flips it. */
export function SwitchRow({
  glyph,
  tile,
  ink,
  label,
  value,
  onChange,
  first,
}: {
  glyph: GlyphName;
  tile: string;
  ink: string;
  label: string;
  /** Null while loading: the switch waits, so it never shows the wrong state. */
  value: boolean | null;
  onChange: (next: boolean) => void;
  first?: boolean;
}) {
  return (
    <View>
      {first ? null : <RowDivider />}
      <Pressable
        onPress={() => value !== null && onChange(!value)}
        accessible={false}
        style={({ pressed }) => [styles.row, pressed && value !== null && styles.rowPressed]}
      >
        <View style={[styles.tile, { backgroundColor: tile }]}>
          <Glyph name={glyph} size={19.2} color={ink} />
        </View>
        <Text style={styles.rowLabel} numberOfLines={1}>
          {label}
        </Text>
        <View style={[styles.rowEnd, value === null && styles.switchWaiting]}>
          <Switch value={value ?? false} onChange={(next) => value !== null && onChange(next)} label={label} />
        </View>
      </Pressable>
    </View>
  );
}

type SoftFieldProps = TextInputProps & {
  glyph: GlyphName;
  /** Read-only: no focus ring, muted text. */
  locked?: boolean;
};

/**
 * The sign-in screen's .e-f field: 60 high, #F1EFF5, radius 20, a grey icon.
 * While typing it turns white inside a 2px purple ring.
 */
export function SoftField({ glyph, locked, onFocus, onBlur, style, ...input }: SoftFieldProps) {
  const reduce = useReduceMotion();
  const focus = useRef(new Animated.Value(0)).current;

  function fadeTo(value: number) {
    if (reduce) {
      focus.setValue(value);
      return;
    }
    Animated.timing(focus, { toValue: value, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }

  return (
    <View style={styles.field}>
      <Animated.View pointerEvents="none" style={[styles.fieldFocus, { opacity: focus }]} />
      <Glyph name={glyph} size={20} color={look.soft} />
      <TextInput
        placeholderTextColor={look.soft}
        selectionColor={colors.purple}
        editable={!locked}
        {...input}
        onFocus={(e) => {
          if (!locked) fadeTo(1);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          fadeTo(0);
          onBlur?.(e);
        }}
        style={[styles.input, locked && styles.inputLocked, style]}
      />
      {locked ? <Glyph name="lock" size={16} color={look.soft} /> : null}
    </View>
  );
}

/** A one-line result under a form: mint when it worked, coral when it didn't. */
export function Notice({ tone, children }: { tone: 'good' | 'bad'; children: ReactNode }) {
  const good = tone === 'good';
  return (
    <View style={[styles.notice, { backgroundColor: good ? colors.mint : colors.redSoft }]} accessibilityLiveRegion="polite">
      <Text style={[styles.noticeText, { color: good ? colors.mintText : colors.redText }]}>{children}</Text>
    </View>
  );
}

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
  circleGrey: {
    backgroundColor: grey.button,
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topMid: {
    position: 'absolute',
    left: 56,
    right: 56,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  topSpacer: {
    width: 44,
  },
  h1: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  cardClip: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  divider: {
    position: 'absolute',
    right: 14,
    top: 0,
    height: 0.5,
    backgroundColor: look.hairline,
    zIndex: 1,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  rowPressed: {
    backgroundColor: grey.pressed,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  // Log out is the one row in a colour (#C4403B, 600), as drawn.
  rowDanger: {
    fontFamily: font.medium,
    color: colors.redText,
  },
  rowEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchWaiting: {
    opacity: 0.4,
  },
  rowValue: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  field: {
    height: 60,
    borderRadius: 20,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 16,
  },
  fieldFocus: {
    position: 'absolute',
    // Behind the icon and the text: on web a positioned layer would paint over them.
    zIndex: -1,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 2px #6C4CE8, 0 10px 22px rgba(108,76,232,0.14)',
  },
  input: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    fontFamily: font.medium,
    fontSize: 16,
    color: colors.ink,
    paddingVertical: 0,
    outlineWidth: 0,
  },
  inputLocked: {
    color: colors.muted,
  },
  notice: {
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  noticeText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
  },
});
