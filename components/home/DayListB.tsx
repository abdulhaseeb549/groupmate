import { ReactNode, useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Icon } from '../Icon';
import { PressScale, usePop } from './homeMotion';
import { SHEEN, Sheen } from './Sheen';
import { DayEntry, entryTag } from './dayPlan';
import { colors, look } from '../../theme';

/**
 * Board RHomeB, under the bento: the picked day's things in one white list.
 * Tick a row to finish it; it stays in place, struck through, and the
 * footer counts it. A day that has passed shows only what was done on it.
 */

const MANROPE = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
};
// Board values with no token.
const CHECK_RING = '#C9C4D6';
const DONE_LINE = '#C9C4D6';
const ROW_PRESSED = '#F7F5FB';
const HILL_PALE = '#BFE9D3';
const HILL = '#5CCB97';
const SUN = '#FFC94A';

const TAG = {
  coral: { bg: colors.redSoft, fg: colors.redText },
  amber: { bg: colors.yellowSoft, fg: colors.yellowText },
  grey: { bg: 'rgba(21,21,26,0.05)', fg: colors.muted },
} as const;

type Props = {
  title: string;
  sub: string;
  entries: DayEntry[];
  /** A day already gone: no ticking, no adding, only what was done. */
  past: boolean;
  /** Title of the empty state ("Nothing due" / "Nothing else due"). */
  emptyTitle: string;
  emptySub: string | null;
  onTick: (entry: DayEntry) => void;
  onAdd: () => void;
};

export function DayListB({ title, sub, entries, past, emptyTitle, emptySub, onTick, onAdd }: Props) {
  const done = entries.filter((e) => e.done).length;
  const allDone = entries.length > 0 && done === entries.length;

  return (
    <View>
      <View style={styles.dh}>
        <Text style={styles.lead} accessibilityRole="header">
          {title}
        </Text>
        {sub ? <Text style={styles.dhSub}>{sub}</Text> : null}
      </View>

      <View style={styles.list}>
        <Sheen fill={SHEEN.card} radius={24} />
        {entries.length === 0 ? (
          <View style={styles.empty}>
            <SunAndHills />
            <View style={styles.emptyText}>
              <Text style={styles.emptyTitle}>{emptyTitle}</Text>
              {emptySub ? <Text style={styles.emptySub}>{emptySub}</Text> : null}
            </View>
          </View>
        ) : (
          entries.map((entry, i) => (
            <Row key={entry.key} entry={entry} first={i === 0} locked={past || entry.done} onTick={() => onTick(entry)} />
          ))
        )}

        {entries.length === 0 && past ? null : (
          <View style={styles.foot}>
            {entries.length === 0 ? (
              <View />
            ) : allDone ? (
              <AllDone />
            ) : (
              <Text style={styles.footCount}>
                {done} of {entries.length} done
              </Text>
            )}
            {past ? null : (
              <PressScale
                onPress={onAdd}
                accessibilityRole="button"
                accessibilityLabel="Add deadline"
                style={styles.add}
              >
                <Icon name="plus" size={16} color={colors.purple} strokeWidth={2.4} />
                <Text style={styles.addText}>Add deadline</Text>
              </PressScale>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

function Row({ entry, first, locked, onTick }: { entry: DayEntry; first: boolean; locked: boolean; onTick: () => void }) {
  const tag = entryTag(entry);
  const { scale, pop } = usePop();
  const wasDone = useRef(entry.done);
  // Pop when the tick lands, not on first paint of a row that was already done.
  useEffect(() => {
    if (entry.done && !wasDone.current) pop();
    wasDone.current = entry.done;
  }, [entry.done]);

  const check = (
    <Animated.View style={[styles.ckI, entry.done && styles.ckOn, { transform: [{ scale }] }]}>
      {entry.done ? <Icon name="tick" size={14} color="#fff" strokeWidth={3} /> : null}
    </Animated.View>
  );

  return (
    <View style={styles.it}>
      {first ? null : <View style={styles.divider} />}
      {locked ? (
        <View
          style={styles.ck}
          accessible
          accessibilityRole="checkbox"
          accessibilityState={{ checked: entry.done, disabled: true }}
          accessibilityLabel={entry.title}
        >
          {check}
        </View>
      ) : (
        <PressScaleCheck label={`Mark done: ${entry.title}`} onPress={onTick}>
          {check}
        </PressScaleCheck>
      )}
      <View style={styles.tx}>
        <Text style={[styles.tt, entry.done && styles.ttDone]} numberOfLines={2}>
          {entry.title}
        </Text>
        <Text style={styles.mt} numberOfLines={1}>
          {entry.meta}
        </Text>
      </View>
      {tag ? (
        <View style={[styles.tag, { backgroundColor: TAG[tag.tone].bg }]}>
          {tag.clock ? <Clock color={TAG[tag.tone].fg} /> : null}
          <Text style={[styles.tagText, { color: TAG[tag.tone].fg }]}>{tag.label}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** The 44px tick target; the row tint while held is the board's `.it:active`. */
function PressScaleCheck({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <PressScale
      onPress={onPress}
      to={0.9}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: false }}
      accessibilityLabel={label}
      android_ripple={{ color: ROW_PRESSED, borderless: true, radius: 22 }}
      style={styles.ck}
    >
      {children}
    </PressScale>
  );
}

function AllDone() {
  return (
    <View style={styles.fa}>
      <View style={styles.faI}>
        <Icon name="tick" size={11} color="#fff" strokeWidth={3} />
      </View>
      <Text style={styles.faText}>All done. Nice work.</Text>
    </View>
  );
}

function Clock({ color }: { color: string }) {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={2.2} />
      <Path d="M12 7.5V12l3 2" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

/** The board's empty-day drawing. */
function SunAndHills() {
  return (
    <Svg width={64} height={52} viewBox="0 0 64 52">
      <Circle cx={46} cy={14} r={9} fill={SUN} />
      <Path d="M4 48c10-12 22-18 34-18s18 6 22 18z" fill={HILL_PALE} />
      <Path d="M14 48c6-7 14-10 22-10s14 3 18 10z" fill={HILL} />
      <Path d="M22 20q0 4 4 4q-4 0-4 4q0-4-4-4q4 0 4-4z" fill={look.periwinkle} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  dh: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 20,
    marginHorizontal: 2,
    marginBottom: 10,
  },
  lead: {
    fontFamily: MANROPE.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  dhSub: {
    fontFamily: MANROPE.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  list: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(17,17,17,0.06)',
    shadowColor: '#1C1633',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
  },
  it: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 66,
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 6,
    paddingRight: 16,
  },
  divider: {
    position: 'absolute',
    left: 58,
    right: 16,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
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
    borderColor: CHECK_RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ckOn: {
    backgroundColor: colors.green,
    borderColor: colors.green,
  },
  tx: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  tt: {
    fontFamily: MANROPE.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  ttDone: {
    color: colors.faint,
    textDecorationLine: 'line-through',
    textDecorationColor: DONE_LINE,
  },
  mt: {
    fontFamily: MANROPE.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  tag: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  tagText: {
    fontFamily: MANROPE.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingLeft: 20,
    paddingRight: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: look.hairline,
  },
  footCount: {
    fontFamily: MANROPE.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  fa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  faI: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faText: {
    fontFamily: MANROPE.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.mintText,
  },
  add: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addText: {
    fontFamily: MANROPE.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.purple,
  },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  emptyText: {
    flex: 1,
    gap: 2,
  },
  emptyTitle: {
    fontFamily: MANROPE.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  emptySub: {
    fontFamily: MANROPE.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
