import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { PressScale, usePop } from './homeMotion';
import { LineIcon, LineIconName } from './homeArt';
import { DayEntry } from './dayPlan';
import { formatClock, formatDay } from '../../state/deadlines';
import { colors, look } from '../../theme';

/**
 * Board TToday3 "Due soon": the picked day's things as separate white rows.
 * The tinted square at the start of a row is its tick: tap it and it turns
 * mint with a check, the title strikes through, and the row stays where it
 * is. A day that has passed is read-only. Tapping the rest of a task row
 * opens the task.
 */

const MANROPE = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
};
// Board values with no token (homebuild3 `due()` and `pill()`).
const CORAL = { bg: '#FFE9E7', fg: colors.redText };
const AMBER = { bg: look.butter, fg: colors.yellowText };
const LAV = { bg: look.lavender, fg: '#5A5FD6' };
const SKY = { bg: look.sky, fg: look.skyInk };
const PILL = {
  coral: { bg: '#FFE9E7', fg: colors.redText },
  amber: { bg: look.butter, fg: look.sunInk },
  grey: { bg: 'rgba(21,21,26,0.05)', fg: colors.muted },
} as const;
const DONE_LINE = '#C9C4D6';
const HILL_PALE = '#BFE9D3';
const HILL = '#5CCB97';
const SUN = '#FFC94A';

type Props = {
  title: string;
  /** "2 things", "All done", "Free day"; empty to leave out. */
  count: string;
  entries: DayEntry[];
  /** A day already gone: no ticking, no adding. */
  past: boolean;
  today: Date;
  emptyTitle: string;
  emptySub: string | null;
  onTick: (entry: DayEntry) => void;
  onOpenTask: (id: string) => void;
  onAdd: () => void;
};

export function DueSoonList({ title, count, entries, past, today, emptyTitle, emptySub, onTick, onOpenTask, onAdd }: Props) {
  return (
    <View>
      <View style={styles.lab}>
        <Text style={styles.h2} accessibilityRole="header">
          {title}
        </Text>
        {count ? <Text style={styles.cnt}>{count}</Text> : null}
      </View>

      {entries.length === 0 ? (
        <View style={styles.empty}>
          <SunAndHills />
          <View style={styles.emptyText}>
            <Text style={styles.title}>{emptyTitle}</Text>
            {emptySub ? (
              <Text style={styles.meta} numberOfLines={2}>
                {emptySub}
              </Text>
            ) : null}
          </View>
          {past ? null : (
            <PressScale onPress={onAdd} accessibilityRole="button" accessibilityLabel="Add a deadline" style={styles.add}>
              <LineIcon name="plus" size={16} color={colors.purple} strokeWidth={2.4} />
              <Text style={styles.addText}>Add</Text>
            </PressScale>
          )}
        </View>
      ) : (
        <View style={styles.rows}>
          {entries.map((entry) => (
            <Row
              key={entry.key}
              entry={entry}
              locked={past || entry.done}
              today={today}
              onTick={() => onTick(entry)}
              onOpen={entry.source === 'task' ? () => onOpenTask(entry.id) : undefined}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function kindLook(entry: DayEntry): { icon: LineIconName; tone: { bg: string; fg: string } } {
  if (entry.source === 'task') return { icon: 'team', tone: LAV };
  switch (entry.kind) {
    case 'lab':
      return { icon: 'paper', tone: CORAL };
    case 'test':
      return { icon: 'flag', tone: CORAL };
    case 'viva':
      return { icon: 'mic', tone: CORAL };
    case 'assignment':
      return { icon: 'note', tone: AMBER };
    case 'presentation':
      return { icon: 'slides', tone: SKY };
    default:
      return { icon: 'note', tone: LAV };
  }
}

/** "Overdue" / "Today" coral, "Tomorrow" amber, "Mon" grey. Nothing once done. */
function whenPill(entry: DayEntry, today: Date): { label: string; tone: keyof typeof PILL } | null {
  if (entry.done) return null;
  if (entry.days < 0) return { label: 'Overdue', tone: 'coral' };
  if (entry.days === 0) return { label: 'Today', tone: 'coral' };
  if (entry.days === 1) return { label: 'Tomorrow', tone: 'amber' };
  return { label: formatDay(entry.dueOn, today), tone: 'grey' };
}

/** "Anatomy · 11:59 PM"; without a time, the kind ("Anatomy · Lab"); a task, its project. */
function metaLine(entry: DayEntry): string {
  if (entry.source === 'task') return entry.meta;
  if (!entry.dueTime) return entry.meta;
  const time = formatClock(entry.dueTime);
  return entry.course ? `${entry.course} · ${time}` : time;
}

function Row({
  entry,
  locked,
  today,
  onTick,
  onOpen,
}: {
  entry: DayEntry;
  locked: boolean;
  today: Date;
  onTick: () => void;
  onOpen?: () => void;
}) {
  const { icon, tone } = kindLook(entry);
  const pill = whenPill(entry, today);
  const meta = metaLine(entry);
  const { scale, pop } = usePop();
  const wasDone = useRef(entry.done);
  // Pop when the tick lands, not on first paint of a row that was already done.
  useEffect(() => {
    if (entry.done && !wasDone.current) pop();
    wasDone.current = entry.done;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.done]);

  const square = (
    <Animated.View style={[styles.sq, { backgroundColor: entry.done ? colors.green : tone.bg, transform: [{ scale }] }]}>
      {entry.done ? (
        <LineIcon name="tick" size={20} color="#fff" strokeWidth={3} />
      ) : (
        <LineIcon name={icon} size={20} color={tone.fg} strokeWidth={2} />
      )}
    </Animated.View>
  );

  const words = (
    <>
      <View style={styles.text}>
        <Text style={[styles.title, entry.done && styles.titleDone]} numberOfLines={2}>
          {entry.title}
        </Text>
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      {pill ? (
        <View style={[styles.pill, { backgroundColor: PILL[pill.tone].bg }]}>
          <Text style={[styles.pillText, { color: PILL[pill.tone].fg }]}>{pill.label}</Text>
        </View>
      ) : null}
    </>
  );

  const spoken = `${entry.title}${meta ? `, ${meta}` : ''}${pill ? `, ${pill.label}` : ''}`;
  return (
    <View style={styles.row}>
      {locked ? (
        <View
          accessible
          accessibilityRole="checkbox"
          accessibilityState={{ checked: entry.done, disabled: true }}
          accessibilityLabel={entry.title}
        >
          {square}
        </View>
      ) : (
        <PressScale
          onPress={onTick}
          to={0.9}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: false }}
          accessibilityLabel={`Mark done: ${entry.title}`}
          hitSlop={6}
        >
          {square}
        </PressScale>
      )}
      {onOpen ? (
        <PressScale
          onPress={onOpen}
          to={0.98}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint="Opens the task"
          containerStyle={styles.restWrap}
          style={styles.rest}
        >
          {words}
        </PressScale>
      ) : (
        <View style={[styles.restWrap, styles.rest]} accessible accessibilityLabel={spoken}>
          {words}
        </View>
      )}
    </View>
  );
}

/** The board's empty-day drawing. */
function SunAndHills() {
  return (
    <Svg width={52} height={44} viewBox="0 0 64 52">
      <Circle cx={46} cy={14} r={9} fill={SUN} />
      <Path d="M4 48c10-12 22-18 34-18s18 6 22 18z" fill={HILL_PALE} />
      <Path d="M14 48c6-7 14-10 22-10s14 3 18 10z" fill={HILL} />
      <Path d="M22 20q0 4 4 4q-4 0-4 4q0-4-4-4q4 0 4-4z" fill={look.periwinkle} />
    </Svg>
  );
}

const CARD = {
  borderRadius: 22,
  backgroundColor: colors.surface,
  boxShadow: '0 8px 20px rgba(28,22,51,0.05), 0 0 0 0.5px rgba(17,17,17,0.05)',
} as const;

const styles = StyleSheet.create({
  // tabbuild2 `.v-lab`: 26 above, 10 below, 2 in.
  lab: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 26,
    marginHorizontal: 2,
    marginBottom: 10,
  },
  h2: {
    fontFamily: MANROPE.medium,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
  },
  cnt: {
    fontFamily: MANROPE.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  rows: {
    gap: 10,
  },
  row: {
    ...CARD,
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
  },
  sq: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restWrap: {
    flex: 1,
    alignSelf: 'stretch',
  },
  rest: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 14,
    paddingVertical: 12,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: MANROPE.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  titleDone: {
    color: colors.muted,
    textDecorationLine: 'line-through',
    textDecorationColor: DONE_LINE,
  },
  meta: {
    fontFamily: MANROPE.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  pill: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    justifyContent: 'center',
    flexShrink: 0,
  },
  pillText: {
    fontFamily: MANROPE.medium,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    ...CARD,
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 6,
  },
  emptyText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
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
});
