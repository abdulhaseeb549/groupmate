import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../home/homeMotion';
import { LookSheet } from '../projects/LookSheet';
import { abbreviations, ErrorLine, font, Glyph, ink, MainButton, RoundButton, Tone, TONES } from '../calendar/parts';
import { ClassForm, ClassValues } from './ClassForm';
import { clock, WEEKDAY_SHORT } from '../../state/calendar';
import { addSlot, patchSlot, subjectFor, summarise, toMinutes, TtPatch, TtSlot, Week } from '../../state/timetable';
import { colors, look } from '../../theme';
import { StatusScrim } from '../StatusScrim';

type Props = {
  week: Week;
  onChange: (next: Week) => void;
  onBack: () => void;
  onSave: () => void;
  saving: boolean;
  error: string | null;
};

const TIME_COL = 34;
const GAP = 4;
const HEAD = 22;
const ROW = 46;
const BREAK_ROW = 24;

type Row = { start: number; kind: 'class' | 'break' };

/** One question under the grid: the photo reader's (TtCheck) or a clash this screen found. */
type Ask = {
  slotIndex: number;
  question: string;
  options: { label: string; patch?: TtPatch; fix?: boolean; keep?: boolean }[];
};

/**
 * Board AWeek: the week as a grid, a legend, and the photo's doubts asked
 * one at a time. Tap any class to fix it; Edit lets the student add a
 * class in a free cell. Breaks show as a band, never as a subject.
 */
export function WeekView({ week, onChange, onBack, onSave, saving, error }: Props) {
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [editing, setEditing] = useState(false);
  const [answered, setAnswered] = useState<Set<number>>(new Set());
  /** Clashes the student said are right (or fixed by hand): not asked again. */
  const [kept, setKept] = useState<Set<number>>(new Set());
  const [form, setForm] = useState<{ slot: TtSlot | null; initial: ClassValues } | null>(null);
  const [rename, setRename] = useState<{ key: string; name: string } | null>(null);

  const tones = useMemo(() => {
    const map: Record<string, Tone> = {};
    week.subjects.forEach((s, i) => (map[s.key] = TONES[i % TONES.length]));
    return map;
  }, [week.subjects]);
  const abbr = useMemo(() => abbreviations(week.subjects), [week.subjects]);
  const nameOf = useMemo(() => Object.fromEntries(week.subjects.map((s) => [s.key, s.name])), [week.subjects]);

  const lastDay = Math.max(6, ...week.slots.map((s) => s.weekday));
  const days = Array.from({ length: lastDay }, (_, i) => i + 1);

  const rows: Row[] = useMemo(() => {
    const starts = new Map<number, Row['kind']>();
    week.slots.forEach((s) => starts.set(toMinutes(s.start), 'class'));
    week.breaks.forEach((b) => {
      const m = toMinutes(b.start);
      if (!starts.has(m)) starts.set(m, 'break');
    });
    // A time with no class on any day (lunch) gets its own band, so 12:00
    // then 2:00 never looks like one hour (his 9 Dec screenshot).
    const spans = week.slots.map((s) => [toMinutes(s.start), toMinutes(s.end)] as const).sort((a, b) => a[0] - b[0]);
    let reach = spans.length ? spans[0][1] : 0;
    for (const [s, e] of spans.slice(1)) {
      if (s - reach >= 30 && ![...starts.keys()].some((m) => m >= reach && m < s)) starts.set(reach, 'break');
      reach = Math.max(reach, e);
    }
    return Array.from(starts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([start, kind]) => ({ start, kind }));
  }, [week.slots, week.breaks]);

  // Classes that overlap on one day sit side by side, so none hides another.
  const lanes = useMemo(() => {
    const pos = new Map<number, { lane: number; of: number }>();
    const weekdays = [...new Set(week.slots.map((s) => s.weekday))];
    for (const d of weekdays) {
      const list = week.slots
        .filter((s) => s.weekday === d)
        .sort((a, b) => toMinutes(a.start) - toMinutes(b.start) || toMinutes(b.end) - toMinutes(a.end));
      let group: TtSlot[] = [];
      let ends: number[] = [];
      let groupEnd = -1;
      const close = () => {
        group.forEach((s) => pos.set(s.index, { lane: pos.get(s.index)?.lane ?? 0, of: ends.length }));
        group = [];
        ends = [];
        groupEnd = -1;
      };
      for (const s of list) {
        const st = toMinutes(s.start);
        const en = toMinutes(s.end);
        if (group.length && st >= groupEnd) close();
        let lane = ends.findIndex((e) => e <= st);
        if (lane < 0) {
          lane = ends.length;
          ends.push(en);
        } else ends[lane] = en;
        pos.set(s.index, { lane, of: 1 });
        group.push(s);
        groupEnd = Math.max(groupEnd, en);
      }
      close();
    }
    return pos;
  }, [week.slots]);

  // Clashes: two classes at once on a day is usually a misread time ("8-3"
  // for "8-9"). The likely wrong one clashes with the most, then is the longest.
  const clash = useMemo(() => {
    const overlaps = (a: TtSlot, b: TtSlot) =>
      a.weekday === b.weekday && toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);
    const len = (s: TtSlot) => toMinutes(s.end) - toMinutes(s.start);
    const found = week.slots
      .map((s) => ({ s, others: week.slots.filter((o) => o.index !== s.index && overlaps(s, o)) }))
      .filter((x) => x.others.length > 0)
      .sort((a, b) => b.others.length - a.others.length || len(b.s) - len(a.s));
    const seen = new Set<number>();
    const culprits: { slot: TtSlot; others: number }[] = [];
    for (const x of found) {
      if (seen.has(x.s.index)) continue;
      seen.add(x.s.index);
      x.others.forEach((o) => seen.add(o.index));
      culprits.push({ slot: x.s, others: x.others.length });
    }
    return { clashing: new Set(found.map((x) => x.s.index)), culprits };
  }, [week.slots]);

  const tops: number[] = [];
  let y = HEAD + GAP;
  rows.forEach((r) => {
    tops.push(y);
    y += (r.kind === 'break' ? BREAK_ROW : ROW) + GAP;
  });
  const gridHeight = y - GAP;
  const colW = width > 0 ? (width - TIME_COL - GAP * days.length) / days.length : 0;
  const colX = (d: number) => TIME_COL + GAP + (d - 1) * (colW + GAP);

  function rowSpan(slot: TtSlot): [number, number] {
    const s = toMinutes(slot.start);
    const e = toMinutes(slot.end);
    let first = rows.findIndex((r) => r.start === s);
    if (first < 0) first = Math.max(0, rows.findIndex((r) => r.start > s) - 1);
    let last = first;
    while (last + 1 < rows.length && rows[last + 1].start < e) last++;
    return [first, last];
  }

  const covered = new Set<string>();
  week.slots.forEach((s) => {
    const [a, b] = rowSpan(s);
    for (let i = a; i <= b; i++) covered.add(`${s.weekday}:${i}`);
  });

  const live = new Set(week.slots.map((s) => s.index));
  const open = week.checks.filter((c) => live.has(c.slotIndex) && !answered.has(c.slotIndex));
  const openSlots = new Set(open.map((c) => c.slotIndex));
  // A clash the photo reader didn't ask about: this screen asks it.
  const clashAsks: Ask[] = clash.culprits
    .filter((c) => !openSlots.has(c.slot.index) && !kept.has(c.slot.index))
    .map(({ slot, others }) => ({
      slotIndex: slot.index,
      question: `${nameOf[slot.subjectKey] ?? 'This class'}, ${clock(slot.start)} to ${clock(slot.end)}, clashes with ${others === 1 ? 'another class' : `${others} classes`}.`,
      options: [
        { label: 'Fix the time', fix: true },
        { label: "It's right", keep: true },
      ],
    }));
  const slotOf = (a: Ask) => week.slots.find((s) => s.index === a.slotIndex);
  const byTime = (a: Ask, b: Ask) => {
    const sa = slotOf(a);
    const sb = slotOf(b);
    if (!sa || !sb) return 0;
    return sa.weekday - sb.weekday || toMinutes(sa.start) - toMinutes(sb.start);
  };
  // Clashes first, in day and time order; then the rest as the reader asked them.
  const queue: Ask[] = [
    ...[...open.filter((c) => clash.clashing.has(c.slotIndex)), ...clashAsks].sort(byTime),
    ...open.filter((c) => !clash.clashing.has(c.slotIndex)),
  ];
  const done = week.checks.filter((c) => answered.has(c.slotIndex)).length + kept.size;
  const current: Ask | undefined = queue[0];
  const asking = new Set(queue.map((c) => c.slotIndex));
  const currentSlot = current ? slotOf(current) : undefined;

  function answer(ask: Ask, i: number) {
    const o = ask.options[i];
    if (!o) return;
    if (o.fix) {
      const slot = slotOf(ask);
      if (slot) openSlot(slot);
      return;
    }
    if (o.keep) {
      setKept((prev) => new Set(prev).add(ask.slotIndex));
      return;
    }
    setAnswered((prev) => new Set(prev).add(ask.slotIndex));
    if (o.patch && Object.keys(o.patch).length) onChange(patchSlot(week, ask.slotIndex, o.patch));
  }

  function openSlot(slot: TtSlot) {
    setForm({
      slot,
      initial: { name: nameOf[slot.subjectKey] ?? '', weekday: slot.weekday, start: slot.start, end: slot.end, room: slot.room ?? '', kind: slot.kind },
    });
  }

  function openFree(day: number, row: number) {
    const start = rows[row].start;
    const h = Math.floor(start / 60);
    const m = start % 60;
    const s = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const e = `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    setForm({ slot: null, initial: { name: '', weekday: day, start: s, end: e, room: '', kind: 'lecture' } });
  }

  function saveForm(v: ClassValues) {
    if (!form) return;
    const { key, created } = subjectFor(week, v.name);
    let next = created ? { ...week, subjects: [...week.subjects, created] } : week;
    const fields = { subjectKey: key, weekday: v.weekday, start: v.start, end: v.end, room: v.room || null, kind: v.kind };
    next = form.slot ? patchSlot(next, form.slot.index, fields) : addSlot(next, { ...fields, teacher: null });
    // A fixed class needs no more checking.
    if (form.slot) {
      setAnswered((prev) => new Set(prev).add(form.slot!.index));
      setKept((prev) => new Set(prev).add(form.slot!.index));
    }
    onChange(next);
    setForm(null);
  }

  function removeForm() {
    if (!form?.slot) return;
    onChange(patchSlot(week, form.slot.index, { remove: true }));
    setForm(null);
  }

  function saveRename() {
    if (!rename) return;
    const clean = rename.name.trim();
    if (!clean) return setRename(null);
    const other = week.subjects.find((s) => s.key !== rename.key && s.name.toLowerCase() === clean.toLowerCase());
    let next: Week;
    if (other) {
      // Same subject read twice ("Bio" and "Biology"): fold it into the other.
      const slots = week.slots.map((s) => (s.subjectKey === rename.key ? { ...s, subjectKey: other.key, edited: true } : s));
      const subjects = week.subjects.filter((s) => s.key !== rename.key);
      next = { ...week, slots, subjects, summary: summarise({ subjects, slots }) };
    } else {
      next = { ...week, subjects: week.subjects.map((s) => (s.key === rename.key ? { ...s, name: clean } : s)) };
    }
    onChange(next);
    setRename(null);
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.pad, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 130 }]}>
        <View style={styles.top}>
          <RoundButton glyph="back" label="Back" onPress={onBack} />
          <Pressable
            onPress={() => setEditing((e) => !e)}
            accessibilityRole="button"
            accessibilityState={{ selected: editing }}
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
          >
            {editing ? null : <Glyph name="pencil" size={16} color={colors.purple} strokeWidth={2} />}
            <Text style={styles.editText}>{editing ? 'Done' : 'Edit'}</Text>
          </Pressable>
        </View>
        <Text style={styles.h1} accessibilityRole="header">
          Your week
        </Text>
        <Text style={styles.sub}>
          {week.summary.classesPerWeek} classes · {week.summary.subjects} subjects
        </Text>

        <View style={[styles.grid, { height: gridHeight }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityLabel="Your week">
          {colW > 0 ? (
            <>
              {days.map((d) => (
                <Text key={`h${d}`} style={[styles.dayHead, { left: colX(d), width: colW }]}>
                  {WEEKDAY_SHORT[d % 7]}
                </Text>
              ))}
              {rows.map((r, i) =>
                r.kind === 'break' ? (
                  <View key={`b${i}`} style={[styles.breakBand, { top: tops[i], left: TIME_COL + GAP, right: 0 }]}>
                    <Glyph name="cup" size={13} color={look.soft} />
                    <Text style={styles.breakText}>Break</Text>
                  </View>
                ) : null
              )}
              {rows.map((r, i) => (
                <Text key={`t${i}`} style={[styles.time, { top: tops[i] + (r.kind === 'break' ? 5 : 3) }]}>
                  {clock(`${Math.floor(r.start / 60)}:${r.start % 60}`)}
                </Text>
              ))}
              {days.map((d) =>
                rows.map((r, i) =>
                  r.kind === 'class' && !covered.has(`${d}:${i}`) ? (
                    <Pressable
                      key={`f${d}-${i}`}
                      disabled={!editing}
                      onPress={() => openFree(d, i)}
                      accessibilityRole={editing ? 'button' : undefined}
                      accessibilityLabel={editing ? `Add a class, ${WEEKDAY_SHORT[d % 7]} ${clock(`${Math.floor(r.start / 60)}:${r.start % 60}`)}` : undefined}
                      style={[styles.free, { left: colX(d), top: tops[i], width: colW, height: ROW }, editing && styles.freeEdit]}
                    >
                      {editing ? <Glyph name="plus" size={16} color={look.soft} strokeWidth={2} /> : null}
                    </Pressable>
                  ) : null
                )
              )}
              {week.slots.map((s) => {
                const [a, b] = rowSpan(s);
                const top = tops[a];
                const height = tops[b] + (rows[b].kind === 'break' ? BREAK_ROW : ROW) - top;
                const tone = tones[s.subjectKey] ?? TONES[0];
                const small = s.room ?? (s.kind === 'lab' ? 'lab' : null);
                const lane = lanes.get(s.index) ?? { lane: 0, of: 1 };
                const laneW = (colW - (lane.of - 1) * 2) / lane.of;
                return (
                  <Cell
                    key={`s${s.index}`}
                    left={colX(s.weekday) + lane.lane * (laneW + 2)}
                    top={top}
                    width={laneW}
                    height={height}
                    tone={tone}
                    code={abbr[s.subjectKey] ?? '?'}
                    small={small}
                    asking={asking.has(s.index)}
                    label={`${WEEKDAY_SHORT[s.weekday % 7]} ${clock(s.start)} ${nameOf[s.subjectKey] ?? ''}`}
                    onPress={() => openSlot(s)}
                  />
                );
              })}
            </>
          ) : null}
        </View>

        <View style={styles.legend}>
          {week.subjects.map((s) => {
            const tone = tones[s.key] ?? TONES[0];
            return (
              <Pressable
                key={s.key}
                onPress={() => setRename({ key: s.key, name: s.name })}
                accessibilityRole="button"
                accessibilityLabel={`Rename ${s.name}`}
                style={({ pressed }) => [styles.chip, { backgroundColor: tone.bg }, pressed && styles.pressed]}
              >
                <Text style={[styles.chipCode, { color: tone.ink }]}>{abbr[s.key]}</Text>
                <Text style={[styles.chipName, { color: tone.ink }]}>{s.name}</Text>
              </Pressable>
            );
          })}
        </View>

        {current && currentSlot ? (
          <View style={styles.check}>
            <View style={styles.checkHead}>
              <View style={styles.checkCount}>
                <View style={styles.q}>
                  <Text style={styles.qText}>?</Text>
                </View>
                <Text style={styles.checkMeta}>
                  {done + 1} of {done + queue.length} to check
                </Text>
              </View>
              <Text style={styles.checkMeta}>
                {WEEKDAY_SHORT[currentSlot.weekday % 7]} · {clock(currentSlot.start)}
              </Text>
            </View>
            <Text style={styles.question}>{current.question}</Text>
            <View style={styles.answers}>
              {current.options.map((o, i) => (
                <Pressable
                  key={`${current.slotIndex}-${i}`}
                  onPress={() => answer(current, i)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.answer, i === 0 ? styles.answerMain : styles.answerOther, pressed && styles.pressed]}
                >
                  <Text style={[styles.answerText, i === 0 && styles.answerTextMain]} numberOfLines={2}>
                    {/* Not "Looks right" twice on one screen: the save button below says it for the week. */}
                    {o.label === 'Looks right' ? 'Yes, keep it' : o.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {error ? <ErrorLine text={error} style={styles.error} /> : null}
      </ScrollView>
      <StatusScrim />

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', colors.bg]}
        locations={[0, 0.7]}
        style={[styles.fade, { height: 120 + insets.bottom }]}
      />
      <View style={[styles.bottom, { bottom: insets.bottom + 26 }]}>
        <MainButton label="Save my week" onPress={onSave} loading={saving} disabled={week.slots.length === 0} />
      </View>

      {form ? (
        <ClassForm
          visible
          title={form.slot ? 'Class' : 'New class'}
          initial={form.initial}
          subjectNames={week.subjects.map((s) => s.name)}
          days={days}
          onSave={saveForm}
          onRemove={form.slot ? removeForm : undefined}
          onClose={() => setForm(null)}
        />
      ) : null}

      <LookSheet visible={!!rename} onClose={() => setRename(null)} accessibilityLabel="Subject">
        <View style={[styles.renameBody, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.renameHead}>
            <Text style={styles.renameTitle} accessibilityRole="header">
              Subject
            </Text>
            <RoundButton glyph="close" label="Close" tone="soft" onPress={() => setRename(null)} />
          </View>
          <TextInput
            value={rename?.name ?? ''}
            onChangeText={(t) => setRename((r) => (r ? { ...r, name: t } : r))}
            style={styles.input}
            accessibilityLabel="Subject name"
            autoFocus
            maxLength={80}
            onSubmitEditing={saveRename}
          />
          <MainButton label="Save" arrow={false} onPress={saveRename} style={styles.renameSave} />
        </View>
      </LookSheet>
    </View>
  );
}

function Cell({
  left,
  top,
  width,
  height,
  tone,
  code,
  small,
  asking,
  label,
  onPress,
}: {
  left: number;
  top: number;
  width: number;
  height: number;
  tone: Tone;
  code: string;
  small: string | null;
  asking: boolean;
  label: string;
  onPress: () => void;
}) {
  const reduce = useReduceMotion();
  const wig = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!asking || reduce) {
      wig.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wig, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(wig, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [asking, reduce, wig]);

  return (
    <Animated.View
      style={[
        styles.cellWrap,
        { left, top, width, height, transform: [{ scale: wig.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }] },
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={asking ? `${label}, to check` : label}
        style={({ pressed }) => [styles.cell, { backgroundColor: tone.bg }, asking && styles.cellAsk, pressed && styles.pressed]}
      >
        <Text style={[styles.cellCode, { color: tone.ink }]} numberOfLines={1}>
          {code}
        </Text>
        {small ? (
          <Text style={[styles.cellSmall, { color: tone.ink }]} numberOfLines={1}>
            {small}
          </Text>
        ) : null}
      </Pressable>
      {asking ? (
        <View style={styles.askBadge} pointerEvents="none">
          <Text style={styles.askBadgeText}>?</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  pad: {
    paddingHorizontal: 20,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  edit: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.purple,
  },
  pressed: {
    opacity: 0.6,
  },
  h1: {
    marginTop: 12,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  sub: {
    marginTop: 4,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  grid: {
    marginTop: 16,
    position: 'relative',
  },
  dayHead: {
    position: 'absolute',
    top: 3,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  time: {
    position: 'absolute',
    left: 0,
    width: TIME_COL,
    fontFamily: font.regular,
    fontSize: 11,
    lineHeight: 14,
    color: look.soft,
    fontVariant: ['tabular-nums'],
  },
  breakBand: {
    position: 'absolute',
    height: BREAK_ROW,
    borderRadius: 12,
    backgroundColor: ink.chip,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  breakText: {
    fontFamily: font.regular,
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.muted,
  },
  free: {
    position: 'absolute',
    borderRadius: 12,
    backgroundColor: 'rgba(21,21,26,0.025)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  freeEdit: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D9D5E3',
  },
  cellWrap: {
    position: 'absolute',
  },
  cell: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    paddingHorizontal: 2,
  },
  cellAsk: {
    borderWidth: 2,
    borderColor: ink.askAmber,
  },
  cellCode: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 16,
  },
  cellSmall: {
    fontFamily: font.regular,
    fontSize: 9.5,
    lineHeight: 12,
    opacity: 0.7,
  },
  // Inside the box's corner: outside it, the last column's badge was cut off.
  askBadge: {
    position: 'absolute',
    right: 4,
    top: 4,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: ink.askAmber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askBadgeText: {
    fontFamily: font.medium,
    fontSize: 9,
    lineHeight: 11,
    color: '#fff',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 14,
  },
  chip: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipCode: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  chipName: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  check: {
    marginTop: 16,
    borderRadius: 24,
    backgroundColor: ink.askPale,
    padding: 14,
  },
  checkHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  checkCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  q: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ink.askAmber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 15,
    color: '#fff',
  },
  checkMeta: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: ink.askText,
  },
  question: {
    marginTop: 8,
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: colors.ink,
  },
  answers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  answer: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  answerMain: {
    backgroundColor: look.navy,
  },
  answerOther: {
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
  },
  answerText: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 19,
    color: colors.ink,
    textAlign: 'center',
  },
  answerTextMain: {
    color: '#fff',
  },
  error: {
    marginTop: 16,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
  renameBody: {
    paddingHorizontal: 20,
  },
  renameHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  renameTitle: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.ink,
  },
  input: {
    height: 50,
    borderRadius: 16,
    backgroundColor: look.field,
    paddingHorizontal: 16,
    fontFamily: font.medium,
    fontSize: 15,
    color: colors.ink,
  },
  renameSave: {
    marginTop: 18,
  },
});
