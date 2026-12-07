import { ReactNode } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { groupInitials, groupTone } from '../../state/groups';
import { colors, look } from '../../theme';
import { formatShortDate, formatTime } from '../../utils/dates';
import { font, Glyph } from '../study/ui';

/**
 * Pieces the study group screens share (migration 0043): a group's tile,
 * a sheet's head, an action row, and the WhatsApp hand-off.
 */

/** One soft colour per group, picked from its name. */
export const GROUP_TONES = [
  { bg: look.lavender, fg: look.lavenderInk },
  { bg: look.sky, fg: look.skyInk },
  { bg: look.mintPale, fg: look.mintInk },
  { bg: look.butter, fg: look.butterInk },
  { bg: look.blush, fg: look.blushInk },
] as const;

/** The group's initials on its colour, a rounded square. */
export function GroupTile({ name, size = 48 }: { name: string; size?: number }) {
  const tone = groupTone(name, GROUP_TONES);
  return (
    <View
      style={[g.tile, { width: size, height: size, borderRadius: Math.round(size * 0.34), backgroundColor: tone.bg }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[g.tileText, { color: tone.fg, fontSize: size >= 48 ? 16 : 13 }]}>{groupInitials(name)}</Text>
    </View>
  );
}

/** "4:12 PM" today, "Yesterday", else "5 Dec". */
export function listTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(then, now)) return formatTime(then);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(then, yesterday)) return 'Yesterday';
  return formatShortDate(then, now);
}

/** A sheet's title and its close button. */
export function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <View style={g.head}>
      <Text style={g.h2} accessibilityRole="header" numberOfLines={2}>
        {title}
      </Text>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={g.close} hitSlop={4}>
        <Glyph name="close" size={18} color={colors.ink} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

/** One row of a menu: an icon square, the words, and coral when it removes something. */
export function ActionRow({
  icon,
  label,
  onPress,
  danger,
  first,
  right,
  disabled,
}: {
  icon: ReactNode;
  label: string;
  onPress: () => void;
  danger?: boolean;
  first?: boolean;
  right?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [g.row, !first && g.rule, pressed && g.pressed]}
    >
      <View style={[g.rowIcon, danger && g.rowIconDanger]}>{icon}</View>
      <Text style={[g.rowText, danger && g.rowTextDanger]} numberOfLines={1}>
        {label}
      </Text>
      {right}
    </Pressable>
  );
}

/** A circle with a slash: Block. */
export function BlockMark({ size = 18, color = colors.redText }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={2} />
      <Path d="M6 6l12 12" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/** A bell with a slash: the group is muted. */
export function BellOffMark({ size = 16, color = colors.faint }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityLabel="Muted">
      <Path d="M18 8.5a6 6 0 0 0-9.6-4.8M6.2 7.2A6 6 0 0 0 6 8.5c0 5-2.5 6.5-2.5 6.5H15M13.7 19a2 2 0 0 1-3.4 0" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M18.3 13.5c.5 1 1.2 1.5 1.2 1.5M4 4l16 16" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/** A bell: notifications on. */
export function BellMark({ size = 18, color = look.lavenderInk }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M18 8.5a6 6 0 1 0-12 0c0 5-2.5 6.5-2.5 6.5h17S18 13.5 18 8.5zM13.7 19a2 2 0 0 1-3.4 0" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** A flag: Report. */
export function ReportMark({ size = 18, color = colors.redText }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5.5 21V3.8M5.5 4.5h11.8l-2.5 4 2.5 4H5.5z" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** WhatsApp straight away when it's on the phone, else the phone's own share sheet. */
export async function sendOnWhatsApp(message: string): Promise<void> {
  try {
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`);
  } catch {
    try {
      await Share.share({ message });
    } catch {
      // The share sheet was closed: nothing to do.
    }
  }
}

export const g = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: font.medium, letterSpacing: 0.2 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  h2: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(21,21,26,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    marginHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  row: {
    minHeight: 56,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rule: { borderTopWidth: 0.5, borderTopColor: look.hairline },
  pressed: { backgroundColor: colors.surfaceMuted },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconDanger: { backgroundColor: colors.redSoft },
  rowText: { flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowTextDanger: { color: colors.redText },
  lab: {
    marginTop: 18,
    marginHorizontal: 22,
    marginBottom: 10,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  field: {
    marginHorizontal: 20,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    boxShadow: 'inset 0 0 0 1px #E6E3EE',
    paddingHorizontal: 18,
    fontFamily: font.regular,
    fontSize: 16,
    color: colors.ink,
  },
  error: { marginHorizontal: 20, marginTop: 14 },
  actions: { paddingTop: 22, paddingHorizontal: 20, gap: 12 },
  whatsapp: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    boxShadow: 'inset 0 0 0 1px #E6E3EE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  whatsappText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
});
