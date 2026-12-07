import { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { PressScale, usePop } from './homeMotion';
import { LineIcon } from './homeArt';
import { SHEEN, Sheen } from './Sheen';
import { DayEntry } from './dayPlan';
import { formatClock } from '../../state/deadlines';
import { colors, look } from '../../theme';

/**
 * Boards PlanSwipe / PlanSwiped: "To do", the white card beside the yellow
 * one. The picked day's things (today: today's and tomorrow's), soonest
 * first, each with a round tick, its subject and time, and "Due" (today),
 * "Tomorrow" or "Overdue". A ticked row turns green and stays, struck
 * through, until Home is opened again. When more are open than fit, the
 * title gets an arrow and opens the day.
 *
 * His note, 7 Dec ("too simple, flat"): a coloured card like the yellow one,
 * the Study path's lavender with its quiet top-to-bottom gradient and the
 * header's faint circles in the corner; the ticks and the Add button are
 * white on it.
 */

const FONT = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
};
// Board values with no token.
const RING = '#C9C4D6';
// On the lavender: a white groove between rows, a lavender-tinted shadow.
const ROW_LINE = 'rgba(255,255,255,0.92)';
const DONE_INK = '#9D99A6';
const PILL = {
  coral: { bg: '#FFF0EF', fg: colors.redText },
  amber: { bg: look.butter, fg: look.sunInk },
} as const;
const HILL_PALE = '#BFE9D3';
const HILL = '#5CCB97';
const SUN = '#FFC94A';

type Props = {
  /** "To do", "Tomorrow", "Wednesday". */
  title: string;
  /** "3 left", "All done", "Free day"; empty to leave out. */
  count: string;
  /** The rows to draw, already cut to what fits. */
  entries: DayEntry[];
  /** More open than drawn: the title opens the day. */
  more: boolean;
  /** Today's card: rows say Due / Tomorrow / Overdue (another day's title already names the day). */
  isToday: boolean;
  /** A day already gone: no ticking, no adding. */
  past: boolean;
  /** The subject's colour for the dot before a row's subject; null for none. */
  dotFor: (entry: DayEntry) => string | null;
  emptyTitle: string;
  emptySub: string | null;
  onTick: (entry: DayEntry) => void;
  onOpenTask: (id: string) => void;
  /** A to-do of your own: opens it to change or delete. */
  onOpenTodo?: (id: string) => void;
  onAdd: () => void;
  onOpenDay: () => void;
  style?: StyleProp<ViewStyle>;
};

export function TodoCard({
  title,
  count,
  entries,
  more,
  isToday,
  past,
  dotFor,
  emptyTitle,
  emptySub,
  onTick,
  onOpenTask,
  onOpenTodo,
  onAdd,
  onOpenDay,
  style,
}: Props) {
  const heading = (
    <View style={s.titleRow}>
      <Text style={s.h2} accessibilityRole="header">
        {title}
      </Text>
      {count ? <Text style={s.cnt}>{count}</Text> : null}
      {more ? (
        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" style={s.chev}>
          <Path d="m9.5 5.5 6.5 6.5-6.5 6.5" stroke={colors.muted} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
    </View>
  );

  return (
    <View style={[s.card, style]}>
      <Sheen fill={SHEEN.lavender} radius={28} />
      <View style={s.decor} pointerEvents="none">
        <Svg width={190} height={190} viewBox="0 0 190 190" style={s.circles}>
          <Circle cx={95} cy={95} r={93} fill="#FFFFFF" opacity={0.5} />
          <Circle cx={95} cy={95} r={56} fill="#FFFFFF" opacity={0.45} />
        </Svg>
      </View>
      <View style={s.head}>
        {more ? (
          <PressScale
            onPress={onOpenDay}
            accessibilityRole="button"
            accessibilityLabel={`${title}${count ? `, ${count}` : ''}`}
            accessibilityHint="Opens your day"
            hitSlop={{ top: 6, bottom: 6 }}
            style={s.titleBtn}
          >
            {heading}
          </PressScale>
        ) : (
          <View style={s.titleBtn}>{heading}</View>
        )}
        {past ? null : (
          <PressScale onPress={onAdd} accessibilityRole="button" accessibilityLabel="Add a to-do" hitSlop={4} style={s.add}>
            <LineIcon name="plus" size={16} color={colors.purple} strokeWidth={2.4} />
            <Text style={s.addText}>Add</Text>
          </PressScale>
        )}
      </View>

      {entries.length === 0 ? (
        <View style={s.empty}>
          <View style={s.emptyArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <SunAndHills />
          </View>
          <View style={s.text} accessible accessibilityLabel={`${emptyTitle}${emptySub ? `. ${emptySub}` : ''}`}>
            <Text style={s.title} numberOfLines={1}>
              {emptyTitle}
            </Text>
            {emptySub ? (
              <Text style={s.meta} numberOfLines={1}>
                {emptySub}
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        entries.map((entry, i) => (
          <Row
            key={entry.key}
            entry={entry}
            first={i === 0}
            locked={past || entry.done}
            isToday={isToday}
            dot={dotFor(entry)}
            onTick={() => onTick(entry)}
            onOpen={
              entry.source === 'task'
                ? () => onOpenTask(entry.id)
                : entry.source === 'todo' && onOpenTodo
                  ? () => onOpenTodo(entry.id)
                  : undefined
            }
          />
        ))
      )}
    </View>
  );
}

/** Today's card only: "Due" (today) and "Overdue" coral with a flag, "Tomorrow" amber. Nothing once done. */
function rowPill(entry: DayEntry, isToday: boolean): { label: string; tone: keyof typeof PILL; flag: boolean } | null {
  if (!isToday || entry.done) return null;
  if (entry.days < 0) return { label: 'Overdue', tone: 'coral', flag: true };
  // Your own to-do is not "due": only Overdue and Tomorrow.
  if (entry.days === 0) return entry.source === 'todo' ? null : { label: 'Due', tone: 'coral', flag: true };
  if (entry.days === 1) return { label: 'Tomorrow', tone: 'amber', flag: false };
  return null;
}

/** "Anatomy · 11:59 PM"; without a time, the kind ("Anatomy · Lab"); a task, its project. */
function metaLine(entry: DayEntry): string {
  if (entry.source === 'task' || !entry.dueTime) return entry.meta;
  const time = formatClock(entry.dueTime);
  return entry.course ? `${entry.course} · ${time}` : time;
}

function Row({
  entry,
  first,
  locked,
  isToday,
  dot,
  onTick,
  onOpen,
}: {
  entry: DayEntry;
  first: boolean;
  locked: boolean;
  isToday: boolean;
  dot: string | null;
  onTick: () => void;
  onOpen?: () => void;
}) {
  const pill = rowPill(entry, isToday);
  const meta = metaLine(entry);
  const { scale, pop } = usePop();
  const wasDone = useRef(entry.done);
  // Pop when the tick lands, not on first paint of a row that was already done.
  useEffect(() => {
    if (entry.done && !wasDone.current) pop();
    wasDone.current = entry.done;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.done]);

  const ring = (
    <Animated.View style={[s.ring, entry.done && s.ringDone, { transform: [{ scale }] }]}>
      {entry.done ? <LineIcon name="tick" size={14} color="#fff" strokeWidth={3} /> : null}
    </Animated.View>
  );

  const words = (
    <>
      <View style={s.text}>
        <Text style={[s.title, entry.done && s.titleDone]} numberOfLines={1}>
          {entry.title}
        </Text>
        {meta ? (
          <View style={s.metaRow}>
            {dot ? <View style={[s.dot, { backgroundColor: dot }]} /> : null}
            <Text style={s.meta} numberOfLines={1}>
              {meta}
            </Text>
          </View>
        ) : null}
      </View>
      {pill ? (
        <View style={[s.pill, { backgroundColor: PILL[pill.tone].bg }]}>
          {pill.flag ? <LineIcon name="flag" size={12} color={PILL[pill.tone].fg} strokeWidth={2.2} /> : null}
          <Text style={[s.pillText, { color: PILL[pill.tone].fg }]}>{pill.label}</Text>
        </View>
      ) : null}
    </>
  );

  const spoken = `${entry.title}${meta ? `, ${meta}` : ''}${pill ? `, ${pill.label}` : ''}`;
  return (
    <View style={s.row}>
      {first ? null : <View style={s.line} />}
      {locked ? (
        <View
          style={s.tickHit}
          accessible
          accessibilityRole="checkbox"
          accessibilityState={{ checked: entry.done, disabled: true }}
          accessibilityLabel={entry.title}
        >
          {ring}
        </View>
      ) : (
        <PressScale
          onPress={onTick}
          to={0.9}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: false }}
          accessibilityLabel={`Mark done: ${entry.title}`}
          style={s.tickHit}
        >
          {ring}
        </PressScale>
      )}
      {onOpen ? (
        <PressScale
          onPress={onOpen}
          to={0.98}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint="Opens the task"
          containerStyle={s.restWrap}
          style={s.rest}
        >
          {words}
        </PressScale>
      ) : (
        <View style={[s.restWrap, s.rest]} accessible accessibilityLabel={spoken}>
          {words}
        </View>
      )}
    </View>
  );
}

/** The empty day's drawing (Due soon's), sized to the tick column. */
function SunAndHills() {
  return (
    <Svg width={40} height={34} viewBox="0 0 64 52">
      <Circle cx={46} cy={14} r={9} fill={SUN} />
      <Path d="M4 48c10-12 22-18 34-18s18 6 22 18z" fill={HILL_PALE} />
      <Path d="M14 48c6-7 14-10 22-10s14 3 18 10z" fill={HILL} />
      <Path d="M22 20q0 4 4 4q-4 0-4 4q0-4-4-4q4 0 4-4z" fill={look.periwinkle} />
    </Svg>
  );
}

const s = StyleSheet.create({
  // plan-swipe: 28 round, white, 12 / 14 / 10 / 6 inside.
  card: {
    borderRadius: 28,
    backgroundColor: look.lavender,
    paddingTop: 12,
    paddingRight: 14,
    paddingBottom: 10,
    paddingLeft: 6,
    boxShadow: '0 14px 28px rgba(84,80,190,0.14)',
  },
  // The circles stay inside the card's corners; the card itself does not clip (its shadow would go).
  decor: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 28,
    overflow: 'hidden',
  },
  circles: {
    position: 'absolute',
    top: -78,
    right: -62,
  },
  head: {
    height: 44,
    marginBottom: 4,
    paddingLeft: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleBtn: {
    flexShrink: 1,
    minHeight: 32,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  h2: {
    fontFamily: FONT.medium,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
  },
  cnt: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  chev: {
    marginLeft: -4,
    alignSelf: 'center',
  },
  add: {
    height: 36,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    boxShadow: '0 2px 8px rgba(63,68,184,0.10)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addText: {
    fontFamily: FONT.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.purple,
  },
  row: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  // Between rows: a hairline from the words to the card's edge (not under the tick).
  line: {
    position: 'absolute',
    top: 0,
    left: 48,
    right: 0,
    height: 1,
    backgroundColor: ROW_LINE,
  },
  tickHit: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.75,
    borderColor: RING,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringDone: {
    borderWidth: 0,
    backgroundColor: colors.green,
  },
  restWrap: {
    flex: 1,
    alignSelf: 'stretch',
  },
  rest: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontFamily: FONT.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  titleDone: {
    color: DONE_INK,
    textDecorationLine: 'line-through',
    textDecorationColor: RING,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  meta: {
    flexShrink: 1,
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  pill: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  pillText: {
    fontFamily: FONT.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  empty: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  emptyArt: {
    width: 44,
    alignItems: 'center',
  },
});
