import { ReactNode } from 'react';
import { Image, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Icon } from '../Icon';
import { Priority, Task } from '../../data/tasks';
import { colors, look } from '../../theme';

/**
 * Shared pieces for the new-look Projects tab and task screens (boards
 * NProjects, NSwitcher, NTask, NTaskForm). Values are the boards' own.
 */

export const font = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  display: 'CabinetGrotesk-Extrabold',
} as const;

/** Board colours with no token in theme/colors.ts. */
export const ink = {
  // .ck i / "?" ring
  ring: '#C9C4D6',
  // Close button and soft circle fills.
  softBtn: '#EFEDF3',
  // n-grab
  grab: '#DAD6E4',
  // n-scrim
  scrim: 'rgba(18,18,40,0.42)',
  // "What to write" body text on butter.
  butterBody: '#3A2C00',
  // .b-num / chevrons
  chevron: '#ABA7B6',
  secondaryBtn: '#F0ECFF',
} as const;

/** .a-card: white, 24 radius, soft drop + hairline. */
export const card: ViewStyle = {
  backgroundColor: colors.surface,
  borderRadius: 24,
  boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
};

/** .white-btn circle: 44, white, small shadow. */
export const whiteCircle: ViewStyle = {
  width: 44,
  height: 44,
  borderRadius: 22,
  backgroundColor: colors.surface,
  alignItems: 'center',
  justifyContent: 'center',
  boxShadow: '0 6px 18px rgba(28,22,51,0.08), 0 0 0 0.5px rgba(17,17,17,0.06)',
};

/** A task's colour family: the date tile on the Timeline and the header on the task page. */
export type Tone = {
  bg: string;
  ink: string;
  /** Big title on the task page's header. */
  title: string;
  /** Outline numbers. */
  accent: string;
};

const TONES: Record<'blush' | 'butter' | 'lavender' | 'mint', Tone> = {
  blush: { bg: look.blush, ink: look.blushInk, title: '#7A1F47', accent: '#E07AA3' },
  butter: { bg: look.butter, ink: look.butterInk, title: '#4D3900', accent: '#D29B14' },
  lavender: { bg: look.lavender, ink: look.lavenderInk, title: '#2B2F8A', accent: '#8E92F2' },
  mint: { bg: look.mintPale, ink: look.mintInk, title: '#0E5A3C', accent: '#4FBF8F' },
};

const PRIORITY_TONE: Record<Priority, Tone> = {
  high: TONES.blush,
  medium: TONES.butter,
  low: TONES.lavender,
};

/** Done work is mint; open work takes its priority's colour. */
export function toneFor(task: Pick<Task, 'status' | 'priority'>): Tone {
  return task.status === 'completed' ? TONES.mint : PRIORITY_TONE[task.priority];
}

/** .face: a round initials badge (or the member's photo, when there is one). */
export function Face({
  initials,
  bg,
  fg,
  size,
  ring,
  avatarUrl,
  style,
}: {
  initials: string;
  bg: string;
  fg: string;
  size: number;
  /** A 2px border in the colour behind it, for overlapping rows. */
  ring?: string;
  avatarUrl?: string | null;
  style?: StyleProp<ViewStyle>;
}) {
  const fontSize = size <= 26 ? 9 : size <= 28 ? 10 : size <= 30 ? 11 : size <= 40 ? 14 : 16;
  return (
    <View
      style={[
        styles.face,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          borderWidth: ring ? 2 : 0,
          borderColor: ring,
        },
        style,
      ]}
    >
      {avatarUrl ? (
        <Image source={{ uri: avatarUrl }} style={{ width: size, height: size }} resizeMode="cover" />
      ) : (
        <Text style={[styles.faceText, { color: fg, fontSize, lineHeight: fontSize + 4 }]}>{initials}</Text>
      )}
    </View>
  );
}

/** The "?" circle that stands in for nobody. */
export function NobodyFace({ size = 44, selected }: { size?: number; selected?: boolean }) {
  return (
    <View
      style={[
        styles.nobody,
        { width: size, height: size, borderRadius: size / 2 },
        selected ? styles.nobodyOn : null,
      ]}
    >
      <Text style={styles.nobodyText}>?</Text>
    </View>
  );
}

/** .a-lab: the 13/600 muted label above a block. */
export function Label({ children, style, right }: { children: ReactNode; style?: StyleProp<ViewStyle>; right?: ReactNode }) {
  return (
    <View style={[styles.lab, style]}>
      <Text style={styles.labText} accessibilityRole="header">
        {children}
      </Text>
      {right}
    </View>
  );
}

/** A full-width row of the board's soft red error box. */
export function ErrorNote({ text, style }: { text: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.error, style]} accessibilityRole="alert">
      <Icon name="exclamation" size={18} color={colors.redText} strokeWidth={2.2} />
      <Text style={styles.errorText}>{text}</Text>
    </View>
  );
}

/** .circle-btn on a pale surface (close buttons). */
export function SoftCircle({
  label,
  onPress,
  children,
  style,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.soft, pressed && styles.pressed, style]}
    >
      {children}
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  face: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  faceText: {
    fontFamily: font.semiBold,
  },
  nobody: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: ink.ring,
  },
  // The board's box-shadow 0 0 0 2.5px navy: a ring drawn outside the circle.
  nobodyOn: {
    borderWidth: 0,
    boxShadow: `0 0 0 2.5px ${look.navy}`,
  },
  nobodyText: {
    fontFamily: font.bold,
    fontSize: 15,
    lineHeight: 20,
    color: look.soft,
  },
  lab: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 22,
    marginHorizontal: 2,
    marginBottom: 10,
  },
  labText: {
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.redSoft,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  errorText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.redText,
  },
  soft: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ink.softBtn,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
