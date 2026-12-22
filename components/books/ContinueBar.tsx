import { StyleSheet, Text, View } from 'react-native';
import { PressScale } from '../home/homeMotion';
import { colors, look } from '../../theme';
import { font, PlayMark } from '../study/ui';

/**
 * The white bar with the gold play button (board LBook): "Continue", then
 * the chapter and its next pages. On a book's page, and on "What you learned
 * today" while a chapter is part-way. A long chapter name is cut before the
 * pages are.
 */
export function ContinueBar({
  title,
  name,
  end,
  label,
  onPress,
  disabled,
}: {
  /** "Continue", "Revise today". */
  title: string;
  /** The chapter. */
  name: string;
  /** "p. 7–12", "day 3". */
  end: string;
  /** What a screen reader says. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <PressScale onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={s.bar}>
      <View style={s.text}>
        <Text style={s.title}>{title}</Text>
        <View style={s.line}>
          <Text style={[s.sub, s.name]} numberOfLines={1}>
            {name}
          </Text>
          {end ? (
            <Text style={[s.sub, s.end]} numberOfLines={1}>
              {`· ${end}`}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={s.gold}>
        <PlayMark size={14} color={look.navy} />
      </View>
    </PressScale>
  );
}

const s = StyleSheet.create({
  bar: {
    height: 64,
    paddingLeft: 18,
    paddingRight: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 14px 30px rgba(36,34,90,0.16), 0 0 0 0.5px rgba(17,17,17,0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  text: { flex: 1, minWidth: 0, gap: 1 },
  line: { flexDirection: 'row', gap: 4 },
  title: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  sub: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  name: { flexShrink: 1 },
  end: { flexShrink: 0 },
  gold: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 14px rgba(255,170,30,0.35)',
  },
});
