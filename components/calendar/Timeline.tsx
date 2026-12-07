import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { classArt, EXAM_TONE, font, Glyph, GlyphName, ink, PlayMark, Tone, TONES } from './parts';
import { CheckPill } from './CheckPill';
import { CalItem, clock, meridiem, minutesOf, span, SubjectRow } from '../../state/calendar';
import { subjectForCourse, Todo } from '../../state/todos';
import { colors, look } from '../../theme';

export type TimelineHandlers = {
  onClass: (item: CalItem) => void;
  onSession: (item: CalItem) => void;
  onExam: (item: CalItem) => void;
  onTask: (item: CalItem) => void;
  onToggleDeadline: (item: CalItem) => void;
};

type Props = TimelineHandlers & {
  items: CalItem[];
  /** The student's own to-dos on this day (board PlanDay). */
  todos?: Todo[];
  /** For a row's subject name and dot. */
  subjects?: SubjectRow[];
  /** The day shown, "YYYY-MM-DD". */
  date: string;
  today: string;
  /** Minutes after midnight, now. */
  nowMin: number;
  toneFor: (subjectId: string | null) => Tone;
  onToggleTodo?: (todo: Todo) => void;
  onOpenTodo?: (todo: Todo) => void;
};

type Entry =
  | { type: 'item'; item: CalItem; anytime?: boolean; quiet?: boolean }
  | { type: 'todo'; todo: Todo; anytime?: boolean; quiet?: boolean }
  | { type: 'gap'; key: string; label: string; minutes: number };

const EXAM_KIND: Record<string, string> = {
  test: 'Test',
  midsem: 'Mid-sem',
  endsem: 'End-sem',
  practical: 'Practical',
  viva: 'Viva',
  quiz: 'Quiz',
};

/** Break and lunch chips go between back-to-back classes with a gap. */
function withGaps(entries: Entry[]): Entry[] {
  const out: Entry[] = [];
  entries.forEach((e, i) => {
    const prev = entries[i - 1];
    if (prev && prev.type === 'item' && e.type === 'item' && prev.item.kind === 'class' && e.item.kind === 'class') {
      const end = minutesOf(prev.item.endsAt);
      const start = minutesOf(e.item.startsAt);
      if (end !== null && start !== null && start - end >= 15) {
        const lunch = end >= 12 * 60 && end < 14 * 60 && start - end >= 40;
        out.push({ type: 'gap', key: `gap-${e.item.id}`, label: lunch ? 'Lunch' : 'Break', minutes: start - end });
      }
    }
    out.push(e);
  });
  return out;
}

/**
 * The day in order (board PlanDay): "Anytime" first (to-dos and deadlines
 * with no time), then everything with a time by its time, a to-do after a
 * class that starts with it; things with no time at all (project tasks) last.
 */
function dayEntries(items: CalItem[], todos: Todo[]): Entry[] {
  const untimedDeadline = (i: CalItem) => i.kind === 'deadline' && !i.startsAt;
  const anytime: Entry[] = [
    ...todos.filter((t) => !t.dueAt).map((todo): Entry => ({ type: 'todo', todo })),
    ...items.filter(untimedDeadline).map((item): Entry => ({ type: 'item', item })),
  ];
  // One "Anytime" and one dot for the group, on its first row.
  anytime.forEach((e, i) => {
    if (e.type !== 'gap') anytime[i] = i === 0 ? { ...e, anytime: true } : { ...e, quiet: true };
  });
  const timed = [
    ...items.filter((i) => !untimedDeadline(i)).map((item, n) => ({ e: { type: 'item', item } as Entry, at: minutesOf(item.startsAt) ?? 24 * 60 + 1, n })),
    ...todos.filter((t) => !!t.dueAt).map((todo, n) => ({ e: { type: 'todo', todo } as Entry, at: minutesOf(todo.dueAt) ?? 0, n: 10_000 + n })),
  ]
    .sort((a, b) => a.at - b.at || a.n - b.n)
    .map((x) => x.e);
  return [...anytime, ...withGaps(timed)];
}

/** The big faded drawing in a card's corner: a class shows its subject. */
function artFor(item: CalItem): GlyphName {
  if (item.kind === 'exam') return 'examDoc';
  if (item.kind === 'task') return 'people';
  return classArt(item.title, item.detail);
}

/**
 * Board RCalendar's day: a rail with a dot per item, times on the left, and
 * a card for each class, session, exam and project task. Deadlines and the
 * student's own to-dos (board PlanDay) are pills ticked off right on the
 * rail; the ones with no time lead, under "Anytime".
 */
export function Timeline({ items, todos = [], subjects = [], date, today, nowMin, toneFor, onToggleTodo, onOpenTodo, ...on }: Props) {
  const entries = dayEntries(items, todos);
  const subjectName = (id: string | null) => (id ? (subjects.find((s) => s.id === id)?.name ?? null) : null);
  return (
    <View style={styles.tl}>
      <View style={styles.rail} pointerEvents="none" />
      {entries.map((e) =>
        e.type === 'gap' ? (
          <View key={e.key} style={[styles.ev, styles.brk]}>
            <View style={styles.tm} />
            <View style={styles.ln} />
            <View style={styles.chipw}>
              <View style={styles.chip}>
                <Glyph name="cup" size={15} color={look.soft} />
                <Text style={styles.chipText}>
                  {e.label} · {span(e.minutes)}
                </Text>
              </View>
            </View>
          </View>
        ) : e.type === 'todo' ? (
          <TodoRow
            key={`todo-${e.todo.id}`}
            todo={e.todo}
            anytime={!!e.anytime}
            quiet={!!e.quiet}
            past={date < today || (date === today && !!e.todo.dueAt && (minutesOf(e.todo.dueAt) ?? 0) < nowMin)}
            subject={subjectName(e.todo.subjectId)}
            dot={e.todo.subjectId ? toneFor(e.todo.subjectId).art : null}
            onToggle={() => onToggleTodo?.(e.todo)}
            onOpen={() => onOpenTodo?.(e.todo)}
          />
        ) : e.item.kind === 'deadline' ? (
          <DeadlineRow
            key={`deadline-${e.item.id}`}
            item={e.item}
            date={date}
            today={today}
            anytime={!!e.anytime}
            quiet={!!e.quiet}
            dot={dotForCourse(e.item.detail, subjects, toneFor)}
            onToggle={() => on.onToggleDeadline(e.item)}
          />
        ) : (
          <Event key={`${e.item.kind}-${e.item.id}-${e.item.startsAt ?? ''}`} item={e.item} date={date} today={today} nowMin={nowMin} toneFor={toneFor} {...on} />
        )
      )}
    </View>
  );
}

function Event({ item, date, today, nowMin, toneFor, ...on }: Omit<Props, 'items'> & { item: CalItem }) {
  const start = minutesOf(item.startsAt);
  const end = minutesOf(item.endsAt) ?? (start !== null ? start + 60 : null);
  const isPast = date < today || (date === today && end !== null && end <= nowMin);
  const isNow = date === today && start !== null && end !== null && start <= nowMin && nowMin < end;
  const done = item.status === 'done';

  const dot =
    item.kind === 'exam'
      ? styles.dotExam
      : item.kind === 'session'
        ? styles.dotStudy
        : isNow
          ? styles.dotNow
          : isPast
            ? styles.dotPast
            : null;

  const tone = item.kind === 'exam' ? EXAM_TONE : item.kind === 'task' ? TONES[5] : toneFor(item.subjectId);
  const timeColor = item.kind === 'exam' ? colors.redText : isPast ? colors.faint : colors.ink;

  return (
    <View style={[styles.ev]}>
      <View style={styles.tm}>
        {start !== null ? (
          <Text style={[styles.tmB, { color: timeColor }]}>
            {clock(item.startsAt)}
            <Text style={styles.tmSmall}>{meridiem(item.startsAt)}</Text>
          </Text>
        ) : null}
        {item.endsAt ? <Text style={styles.tmEnd}>{clock(item.endsAt)}</Text> : null}
      </View>
      <View style={styles.ln}>
        <View style={[styles.dot, dot]}>{isNow && item.kind === 'class' ? <NowPulse /> : null}</View>
      </View>
      {item.kind === 'session' ? (
        <SessionCard item={item} faded={isPast || done} done={done} onPress={() => on.onSession(item)} />
      ) : (
        <Card item={item} tone={tone} faded={isPast && item.kind !== 'exam'} isNow={isNow} onPress={() => (item.kind === 'class' ? on.onClass(item) : item.kind === 'exam' ? on.onExam(item) : on.onTask(item))} />
      )}
    </View>
  );
}

function Card({ item, tone, faded, isNow, onPress }: { item: CalItem; tone: Tone; faded: boolean; isNow: boolean; onPress: () => void }) {
  const isClass = item.kind === 'class';
  const name = item.kind === 'task' ? item.detail ?? item.title : item.title;
  const title = isClass && item.detail === 'lab' && !/lab/i.test(name) ? `${name} lab` : name;
  const sub =
    item.kind === 'task'
      ? item.title
      : item.kind === 'exam'
        ? EXAM_KIND[item.detail ?? ''] ?? null
        : isClass && item.detail === 'tutorial'
          ? 'Tutorial'
          : null;
  const titleColor = item.kind === 'exam' ? ink.examTitle : tone.ink;
  const subColor = item.kind === 'exam' ? ink.examSub : tone.sub;

  let badge = null;
  if (item.kind === 'exam') {
    badge = (
      <View style={styles.examb}>
        <Text style={styles.exambText}>Exam</Text>
      </View>
    );
  } else if (isClass && item.status === 'present') {
    badge = (
      <View style={styles.doneb}>
        <Glyph name="check" size={14} color="#fff" strokeWidth={3} />
      </View>
    );
  } else if (isClass && (item.status === 'absent' || item.status === 'cancelled')) {
    badge = (
      <View style={styles.markb}>
        <Text style={styles.markbText}>{item.status === 'absent' ? 'Missed' : 'Cancelled'}</Text>
      </View>
    );
  } else if (isNow && isClass) {
    badge = (
      <View style={styles.nowb}>
        <Blink />
        <Text style={styles.nowbText}>Now</Text>
      </View>
    );
  } else {
    badge = (
      <View style={styles.more}>
        <Glyph name="more" size={18} color={subColor} />
      </View>
    );
  }

  const spoken = [title, sub, item.startsAt ? `${clock(item.startsAt)} ${meridiem(item.startsAt)}` : null, item.place].filter(Boolean).join(', ');

  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={item.kind === 'exam' ? `Exam: ${spoken}` : spoken}
      containerStyle={styles.cardWrap}
      style={[styles.card, { backgroundColor: tone.bg }, faded && styles.faded]}
    >
      <View style={styles.big} pointerEvents="none">
        <Glyph name={artFor(item)} size={76} color={tone.art} strokeWidth={1.5} />
      </View>
      <View style={styles.ctop}>
        <Text style={[styles.ttl, { color: titleColor }]} numberOfLines={1}>
          {title}
        </Text>
        {badge}
      </View>
      {sub ? (
        <Text style={[styles.sub, { color: subColor }]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
      {item.place ? (
        <View style={styles.ft}>
          <View style={styles.fi}>
            <Glyph name="pin" size={13} color={subColor} />
          </View>
          <Text style={[styles.ftText, { color: subColor }]} numberOfLines={1}>
            {item.place}
          </Text>
        </View>
      ) : null}
    </PressScale>
  );
}

function SessionCard({ item, faded, done, onPress }: { item: CalItem; faded: boolean; done: boolean; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Study session, ${item.title}${done ? ', done' : '. Start'}`}
      containerStyle={styles.cardWrap}
      style={[styles.card, styles.stud, faded && styles.faded]}
    >
      <View style={styles.ctop}>
        <Text style={[styles.ttl, { color: '#fff' }]} numberOfLines={1}>
          Study session
        </Text>
      </View>
      <Text style={[styles.sub, { color: 'rgba(255,255,255,0.82)' }]} numberOfLines={2}>
        {item.title}
      </Text>
      <View style={styles.playb}>{done ? <Glyph name="check" size={18} color={look.navy} strokeWidth={2.6} /> : <PlayMark size={14} />}</View>
    </PressScale>
  );
}

/** A deadline's course → its subject's colour, when the course names one of the student's subjects. */
function dotForCourse(course: string | null, subjects: SubjectRow[], toneFor: (id: string | null) => Tone): string | null {
  const id = subjectForCourse(course, subjects);
  return id ? toneFor(id).art : null;
}

/** The left column: "Anytime" on the first untimed row, else the time. */
function TimeCell({ anytime, time, color }: { anytime: boolean; time: string | null; color: string }) {
  return (
    <View style={styles.tm}>
      {anytime ? (
        <Text style={styles.any}>Anytime</Text>
      ) : time ? (
        <Text style={[styles.tmB, { color }]}>
          {clock(time)}
          <Text style={styles.tmSmall}>{meridiem(time)}</Text>
        </Text>
      ) : null}
    </View>
  );
}

function DeadlineRow({
  item,
  date,
  today,
  anytime,
  quiet,
  dot,
  onToggle,
}: {
  item: CalItem;
  date: string;
  today: string;
  anytime: boolean;
  quiet: boolean;
  dot: string | null;
  onToggle: () => void;
}) {
  const done = item.status === 'done';
  const urgent = date <= today;
  return (
    <View style={styles.ev}>
      <TimeCell anytime={anytime} time={item.startsAt} color={done ? colors.faint : urgent ? colors.redText : colors.yellowText} />
      <View style={styles.ln}>{quiet ? null : <View style={[styles.dot, done ? styles.dotDone : styles.dotDue]} />}</View>
      <CheckPill title={item.title} done={done} meta={item.detail} dot={dot} due={urgent ? 'urgent' : 'ahead'} onToggle={onToggle} />
    </View>
  );
}

function TodoRow({
  todo,
  anytime,
  quiet,
  past,
  subject,
  dot,
  onToggle,
  onOpen,
}: {
  todo: Todo;
  anytime: boolean;
  quiet: boolean;
  past: boolean;
  subject: string | null;
  dot: string | null;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const done = !!todo.doneAt;
  return (
    <View style={styles.ev}>
      <TimeCell anytime={anytime} time={todo.dueAt} color={past || done ? colors.faint : colors.ink} />
      <View style={styles.ln}>{quiet ? null : <View style={[styles.dot, done && todo.dueAt ? styles.dotDone : null]} />}</View>
      <CheckPill title={todo.title} done={done} meta={subject} dot={subject ? dot : null} onToggle={onToggle} onOpen={onOpen} />
    </View>
  );
}

/** The ring that pulses out of the "now" dot (2.4s). */
function NowPulse() {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduce, v]);
  if (reduce) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.pulse,
        {
          opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.9, 0, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1.45, 1.45] }) }],
        },
      ]}
    />
  );
}

/** The green dot in "Now" (1.6s blink). */
function Blink() {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.35, duration: 800, useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, v]);
  return <Animated.View style={[styles.nowDot, { opacity: v }]} />;
}

const styles = StyleSheet.create({
  tl: {
    gap: 14,
  },
  rail: {
    position: 'absolute',
    left: 74,
    top: 10,
    bottom: 30,
    width: 1.5,
    borderRadius: 1,
    backgroundColor: ink.rail,
  },
  ev: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  brk: {
    alignItems: 'center',
  },
  tm: {
    width: 66,
    gap: 2,
    paddingTop: 2,
  },
  tmB: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  any: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  tmSmall: {
    fontFamily: font.medium,
    fontSize: 10,
    opacity: 0.6,
  },
  tmEnd: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 16,
    color: look.soft,
    fontVariant: ['tabular-nums'],
  },
  ln: {
    width: 20,
  },
  dot: {
    position: 'absolute',
    left: 4,
    top: 6,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: colors.bg,
    borderWidth: 2,
    borderColor: ink.ring,
  },
  dotPast: {
    backgroundColor: ink.ring,
    borderWidth: 0,
  },
  dotNow: {
    left: 2,
    top: 4,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: look.navy,
    borderWidth: 0,
    boxShadow: `0 0 0 4px ${colors.bg}`,
  },
  dotDue: {
    borderColor: colors.red,
  },
  dotDone: {
    backgroundColor: colors.green,
    borderWidth: 0,
  },
  dotStudy: {
    backgroundColor: look.periwinkle,
    borderWidth: 0,
  },
  dotExam: {
    left: 2,
    top: 4,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: colors.red,
    borderWidth: 0,
    boxShadow: `0 0 0 4px ${colors.bg}`,
  },
  pulse: {
    position: 'absolute',
    left: -4,
    top: -4,
    right: -4,
    bottom: -4,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(30,34,87,0.35)',
  },
  cardWrap: {
    flex: 1,
    minWidth: 0,
  },
  card: {
    minHeight: 108,
    borderRadius: 24,
    paddingTop: 14,
    paddingBottom: 14,
    paddingLeft: 16,
    paddingRight: 14,
    overflow: 'hidden',
  },
  faded: {
    opacity: 0.55,
  },
  big: {
    position: 'absolute',
    right: -10,
    bottom: -14,
    opacity: 0.42,
  },
  ctop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 26,
  },
  ttl: {
    flex: 1,
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
  },
  more: {
    width: 44,
    height: 44,
    marginVertical: -10,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.75,
  },
  sub: {
    marginTop: 3,
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 18,
  },
  ft: {
    marginTop: 'auto',
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  fi: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ftText: {
    flexShrink: 1,
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 16,
  },
  nowb: {
    height: 24,
    paddingLeft: 8,
    paddingRight: 9,
    borderRadius: 12,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    boxShadow: '0 4px 10px rgba(20,122,82,0.12)',
  },
  nowDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.green,
  },
  nowbText: {
    fontFamily: font.medium,
    fontSize: 11.5,
    lineHeight: 15,
    color: look.mintInk,
  },
  doneb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markb: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.7)',
    justifyContent: 'center',
  },
  markbText: {
    fontFamily: font.medium,
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.muted,
  },
  examb: {
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.red,
    justifyContent: 'center',
  },
  exambText: {
    fontFamily: font.medium,
    fontSize: 11.5,
    lineHeight: 15,
    color: '#fff',
  },
  stud: {
    backgroundColor: look.periwinkle,
    boxShadow: '0 14px 26px rgba(116,121,238,0.26)',
    paddingRight: 72,
    justifyContent: 'center',
  },
  playb: {
    position: 'absolute',
    right: 14,
    top: '50%',
    marginTop: -23,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 16px rgba(30,34,87,0.18)',
  },
  chipw: {
    flex: 1,
    alignItems: 'center',
  },
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: ink.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
});
