import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePop } from '../home/homeMotion';
import { font, Glyph, ink } from './parts';
import { colors } from '../../theme';

type Props = {
  title: string;
  done: boolean;
  /** "Anatomy", "Physiology · 5 PM"; null for none. */
  meta: string | null;
  /** The subject's colour before the meta; null for none. */
  dot: string | null;
  /** A deadline's "Due" tag: coral on the day or late, yellow ahead. */
  due?: 'urgent' | 'ahead' | null;
  onToggle: () => void;
  /** Set: the circle ticks and the rest opens this (a to-do). Unset: the whole pill ticks (a deadline). */
  onOpen?: () => void;
};

/**
 * Boards PlanDay / PlanWeek: the white pill for a to-do or a deadline, a
 * round tick, the title, and the subject under it with its colour dot.
 * A ticked one goes green and its title is struck through.
 */
export function CheckPill({ title, done, meta, dot, due, onToggle, onOpen }: Props) {
  const { scale, pop } = usePop();
  const tick = () => {
    if (!done) pop();
    onToggle();
  };
  const circle = (
    <View style={styles.ck}>
      <Animated.View style={[styles.ckI, done && styles.ckOn, { transform: [{ scale }] }]}>
        {done ? <Glyph name="check" size={14} color="#fff" strokeWidth={3} /> : null}
      </Animated.View>
    </View>
  );
  const words = (
    <>
      <View style={styles.text}>
        <Text style={[styles.title, done && styles.titleDone]} numberOfLines={1}>
          {title}
        </Text>
        {meta ? (
          <View style={styles.metaRow}>
            {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
            <Text style={styles.meta} numberOfLines={1}>
              {meta}
            </Text>
          </View>
        ) : null}
      </View>
      {due && !done ? (
        <View style={[styles.tag, { backgroundColor: due === 'urgent' ? colors.redSoft : colors.yellowSoft }]}>
          <Glyph name="flag" size={12} color={due === 'urgent' ? colors.redText : colors.yellowText} strokeWidth={2.2} />
          <Text style={[styles.tagText, { color: due === 'urgent' ? colors.redText : colors.yellowText }]}>Due</Text>
        </View>
      ) : null}
    </>
  );

  if (!onOpen) {
    return (
      <Pressable
        onPress={tick}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`Mark done: ${title}${meta ? `, ${meta}` : ''}${due && !done ? ', due' : ''}`}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      >
        {circle}
        {words}
      </Pressable>
    );
  }
  return (
    <View style={styles.pill}>
      <Pressable
        onPress={tick}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`Mark done: ${title}`}
        hitSlop={4}
      >
        {circle}
      </Pressable>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${title}${meta ? `, ${meta}` : ''}${done ? ', done' : ''}`}
        accessibilityHint="Opens it to change or delete"
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}
      >
        {words}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: '0 8px 20px rgba(28,22,51,0.05), 0 0 0 0.5px rgba(17,17,17,0.07)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 4,
    paddingRight: 10,
  },
  open: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pressed: {
    opacity: 0.7,
  },
  ck: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ckI: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.75,
    borderColor: ink.ring,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ckOn: {
    backgroundColor: colors.green,
    borderWidth: 0,
  },
  text: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 9,
    paddingLeft: 4,
    gap: 2,
  },
  title: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  titleDone: {
    color: colors.faint,
    textDecorationLine: 'line-through',
    textDecorationColor: ink.ring,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  tag: {
    marginLeft: 6,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tagText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
  },
});
