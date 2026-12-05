import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { PressScale, useReduceMotion, usePop } from '../home/homeMotion';
import { EXAM_TONE, font, Glyph, GlyphName, ink, PlayMark, Tone, TONES } from './parts';
import { CalItem, clock, meridiem, minutesOf, span } from '../../state/calendar';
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
  /** The day shown, "YYYY-MM-DD". */
  date: string;
  today: string;
  /** Minutes after midnight, now. */
  nowMin: number;
  toneFor: (subjectId: string | null) => Tone;
};

type Entry = { type: 'item'; item: CalItem } | { type: 'gap'; key: string; label: string; minutes: number };

const EXAM_KIND: Record<string, string> = {
  test: 'Test',
  midsem: 'Mid-sem',
  endsem: 'End-sem',
  practical: 'Practical',
  viva: 'Viva',
  quiz: 'Quiz',
};

/** Break and lunch chips go between back-to-back classes with a gap. */
function withGaps(items: CalItem[]): Entry[] {
  const out: Entry[] = [];
  items.forEach((it, i) => {
    const prev = items[i - 1];
    if (prev && prev.kind === 'class' && it.kind === 'class') {
      const end = minutesOf(prev.endsAt);
      const start = minutesOf(it.startsAt);
      if (end !== null && start !== null && start - end >= 15) {
        const lunch = end >= 12 * 60 && end < 14 * 60 && start - end >= 40;
        out.push({ type: 'gap', key: `gap-${it.id}`, label: lunch ? 'Lunch' : 'Break', minutes: start - end });
      }
    }
    out.push({ type: 'item', item: it });
  });
  return out;
}

/** The big faded drawing in a card's corner. */
function artFor(item: CalItem): GlyphName {
  if (item.kind === 'exam') return 'examDoc';
  if (item.kind === 'task') return 'people';
  if (item.detail === 'lab') return 'flask';
  const n = item.title.toLowerCase();
  if (/math|calculus|algebra|statistic/.test(n)) return 'sigma';
  if (/dbms|database|data/.test(n)) return 'database';
  if (/lab|chem|bio|physic|science/.test(n)) return 'flask';
  return 'book';
}

/**
 * Board RCalendar's day: a rail with a dot per item, times on the left, and
 * a card for each class, session, exam and project task. Deadlines are
 * pills ticked off right on the rail.
 */
export function Timeline({ items, date, today, nowMin, toneFor, ...on }: Props) {
  const entries = withGaps(items);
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

  if (item.kind === 'deadline') return <DeadlineRow item={item} date={date} today={today} onToggle={() => on.onToggleDeadline(item)} />;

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

function DeadlineRow({ item, date, today, onToggle }: { item: CalItem; date: string; today: string; onToggle: () => void }) {
  const done = item.status === 'done';
  const urgent = date <= today;
  const tagBg = urgent ? colors.redSoft : colors.yellowSoft;
  const tagInk = urgent ? colors.redText : colors.yellowText;
  const { scale, pop } = usePop();
  return (
    <Pressable
      onPress={() => {
        if (!done) pop();
        onToggle();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={`Mark done: ${item.title}`}
      style={styles.ev}
    >
      <View style={styles.tm}>
        {item.startsAt ? (
          <Text style={[styles.tmB, { color: done ? colors.faint : tagInk }]}>
            {clock(item.startsAt)}
            <Text style={styles.tmSmall}>{meridiem(item.startsAt)}</Text>
          </Text>
        ) : null}
      </View>
      <View style={styles.ln}>
        <View style={[styles.dot, done ? styles.dotDone : styles.dotDue]} />
      </View>
      <View style={styles.dpill}>
        <View style={styles.ck}>
          <Animated.View style={[styles.ckI, done && styles.ckOn, { transform: [{ scale }] }]}>
            {done ? <Glyph name="check" size={14} color="#fff" strokeWidth={3} /> : null}
          </Animated.View>
        </View>
        <Text style={[styles.dtx, done && styles.dtxDone]} numberOfLines={1}>
          {item.title}
        </Text>
        {done ? null : (
          <View style={[styles.tag, { backgroundColor: tagBg }]}>
            <Glyph name="flag" size={12} color={tagInk} strokeWidth={2.2} />
            <Text style={[styles.tagText, { color: tagInk }]}>Due</Text>
          </View>
        )}
      </View>
    </Pressable>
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
  dpill: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    borderRadius: 20,
    backgroundColor: colors.surface,
    boxShadow: '0 8px 20px rgba(28,22,51,0.05), 0 0 0 0.5px rgba(17,17,17,0.07)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 2,
    paddingRight: 10,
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
  dtx: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 19,
    color: colors.ink,
  },
  dtxDone: {
    color: colors.faint,
    textDecorationLine: 'line-through',
    textDecorationColor: ink.ring,
  },
  tag: {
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
