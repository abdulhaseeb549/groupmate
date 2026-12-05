import { Image, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

/**
 * A member's face for the new-look chat boards (RChats / RTeamChat). Same
 * data as the shared Avatar (initials on the member's own colours, or their
 * photo), but the boards draw it in several shapes and type sizes the
 * shared one doesn't take: round 58px faces, rounded-square 54px tiles in
 * the Direct list, 32px squircles beside bubbles.
 */
type Props = {
  initials: string;
  bg: string;
  fg: string;
  avatarUrl?: string | null;
  size: number;
  /** Corner radius; round by default. */
  radius?: number;
  fontSize: number;
  /** The boards use 600 for round faces and 700 for the square tiles. */
  weight?: '600' | '700';
  /** A ring in the surface colour behind it, for overlapping stacks. */
  borderColor?: string;
  style?: StyleProp<ViewStyle>;
};

const FAMILY = { '600': 'Manrope_600SemiBold', '700': 'Manrope_700Bold' } as const;

export function ChatFace({ initials, bg, fg, avatarUrl, size, radius, fontSize, weight = '600', borderColor, style }: Props) {
  const r = radius ?? size / 2;
  return (
    <View
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: r,
          backgroundColor: bg,
          borderWidth: borderColor ? 2 : 0,
          borderColor: borderColor ?? 'transparent',
        },
        style,
      ]}
    >
      {avatarUrl ? (
        <Image source={{ uri: avatarUrl }} style={{ width: size, height: size, borderRadius: r }} resizeMode="cover" />
      ) : (
        <Text style={{ fontFamily: FAMILY[weight], fontSize, lineHeight: Math.round(fontSize * 1.3), color: fg }}>{initials}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
