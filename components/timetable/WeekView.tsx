import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../home/homeMotion';
import { LookSheet } from '../projects/LookSheet';
import { abbreviations, ErrorLine, font, Glyph, ink, MainButton, RoundButton, Tone, TONES } from '../calendar/parts';
import { ClassForm, ClassValues } from './ClassForm';
import { clock, WEEKDAY_SHORT } from '../../state/calendar';
import { addSlot, patchSlot, subjectFor, summarise, toMinutes, TtCheck, TtSlot, Week } from '../../state/timetable';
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
    return Array.from(starts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([start, kind]) => ({ start, kind }));
  }, [week.slots, week.breaks]);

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
  const total = week.checks.filter((c) => live.has(c.slotIndex) || answered.has(c.slotIndex)).length;
  const open = week.checks.filter((c) => live.has(c.slotIndex) && !answered.has(c.slotIndex));
  const current: TtCheck | undefined = open[0];
  const asking = new Set(open.map((c) => c.slotIndex));
  const currentSlot = current ? week.slots.find((s) => s.index === current.slotIndex) : undefined;

  function answer(check: TtCheck, i: number) {
    setAnswered((prev) => new Set(prev).add(check.slotIndex));
    const patch = check.options[i]?.patch ?? {};
    if (Object.keys(patch).length) onChange(patchSlot(week, check.slotIndex, patch));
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
    if (form.slot) setAnswered((prev) => new Set(prev).add(form.slot!.index));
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
                ) : (
                  <Text key={`t${i}`} style={[styles.time, { top: tops[i] + 3 }]}>
                    {clock(`${Math.floor(r.start / 60)}:${r.start % 60}`)}
                  </Text>
                )
              )}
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
                return (
                  <Cell
                    key={`s${s.index}`}
                    left={colX(s.weekday)}
                    top={top}
                    width={colW}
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
                  {total - open.length + 1} of {total} to check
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
                    {o.label}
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
        <MainButton label="Looks right" onPress={onSave} loading={saving} disabled={week.slots.length === 0} />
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
  askBadge: {
    position: 'absolute',
    right: -5,
    top: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: ink.askAmber,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  askBadgeText: {
    fontFamily: font.medium,
    fontSize: 10,
    lineHeight: 12,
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
