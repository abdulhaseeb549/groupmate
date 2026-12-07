import { StyleSheet, Text, View } from 'react-native';
import { PressScale } from '../home/homeMotion';
import { ShareTarget } from '../../state/sharedSets';
import { colors } from '../../theme';
import { card, font, Glyph } from '../study/ui';
import { FaceStack } from './shareParts';

/**
 * Board ShareResult: at the top of your result's sheet, "Share with your
 * class" with three classmates' faces and the class, or "Share with
 * friends" when you're in no class. The whole card is the button; the
 * purple circle marks it as one.
 */
export function ShareClassCard({ targets, onPress }: { targets: ShareTarget[] | null; onPress: () => void }) {
  const first = targets?.[0] ?? null;
  const title = first ? (first.kind === 'group' ? 'Share with your group' : 'Share with your class') : 'Share with friends';
  const size = first
    ? first.kind === 'group'
      ? `${first.members} ${first.members === 1 ? 'person' : 'people'}`
      : `${first.members} ${first.members === 1 ? 'student' : 'students'}`
    : '';
  const sub = first
    ? targets!.length > 1
      ? `${first.name} and ${targets!.length - 1} more`
      : `${first.name} · ${size}`
    : 'Send a link on WhatsApp';
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}: ${sub}`} containerStyle={c.wrap} style={[card, c.card]}>
      {first && first.faces.length > 0 ? (
        <FaceStack faces={first.faces} />
      ) : (
        <View style={c.users}>
          <Glyph name="users" size={19} color={colors.purple} strokeWidth={1.9} />
        </View>
      )}
      <View style={c.text}>
        <Text style={c.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={c.sub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View style={c.circle}>
        <Glyph name="share" size={18} color={colors.purple} strokeWidth={2.1} />
      </View>
    </PressScale>
  );
}

const c = StyleSheet.create({
  wrap: { marginBottom: 26 },
  card: {
    minHeight: 72,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  users: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  sub: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: colors.muted },
  circle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
