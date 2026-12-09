import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { LookSheet } from '../projects/LookSheet';
import { ErrorLine, FieldLabel, font, Glyph, ink, MainButton, RoundButton, subjectTones, Switch } from './parts';
import { addDays, fromYmd, SubjectRow, WEEKDAY_SHORT, ymd } from '../../state/calendar';
import { askNotifyPermission } from '../../state/learnReminder';
import {
  addTodo,
  cleanTitle,
  defaultRemindAt,
  guessDay,
  guessSubject,
  guessTime,
  loadSubjectHints,
  remindLabel,
  removeTodo,
  shortClock,
  SubjectHint,
  Todo,
  TodoInput,
  updateTodo,
} from '../../state/todos';
import { colors, look } from '../../theme';

type Props = {
  visible: boolean;
  /** The to-do being changed; null = a new one. */
  todo: Todo | null;
  /** A new one's day before anything is typed ("YYYY-MM-DD"). */
  initialDay: string;
  subjects: SubjectRow[];
  onClose: () => void;
  /** Saved: the to-do as it now is. */
  onSaved: (todo: Todo, isNew: boolean) => void;
  /** Deleted (edit only). */
  onDeleted?: (todo: Todo) => void;
};

const STRIP_DAYS = 60;

/**
 * Board PlanAdd: "Add a to-do". The words lead; the day, time and subject
 * are read from them as they are typed ("… by Friday" picks Fri 11 with a
 * tick) and the chips show what was read, so a wrong guess is one tap to
 * fix. A pick by hand stays until the words name another day or subject.
 * Time (his 9 Dec ask): Anytime, or a time picked from a strip of half
 * hours like the day strip; "at 5pm" typed in the words still sets it.
 * Remind me: a notification at a sensible time (state/todos.ts
 * defaultRemindAt), on by default once notifications are allowed.
 * Opened on a to-do it edits it, with Delete.
 */
export function TodoSheet({ visible, todo, initialDay, subjects, onClose, onSaved, onDeleted }: Props) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [pickedSubject, setPickedSubject] = useState<{ id: string | null } | null>(null);
  /** A time picked by hand; { at: null } = Anytime picked. Null = none picked. */
  const [pickedTime, setPickedTime] = useState<{ at: string | null } | null>(null);
  const [remind, setRemind] = useState(false);
  const [stripOpen, setStripOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [hints, setHints] = useState<SubjectHint[]>([]);
  const [today, setToday] = useState(() => ymd(new Date()));

  const dayGuess = useMemo(() => guessDay(text, today), [text, today]);
  const rest = dayGuess ? cleanTitle(text, [dayGuess.phrase]) : text;
  const timeGuess = useMemo(() => guessTime(rest), [rest]);
  const subjectGuess = useMemo(() => guessSubject(text, subjects, hints), [text, subjects, hints]);

  // What the words said last: a new guess replaces a pick made by hand.
  const lastDayGuess = useRef<string | null>(null);
  const lastSubjectGuess = useRef<string | null>(null);
  const lastTimeGuess = useRef<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const now = ymd(new Date());
    setToday(now);
    setText(todo?.title ?? '');
    setPickedDay(todo?.dueOn ?? null);
    setPickedSubject(todo ? { id: todo.subjectId } : null);
    setPickedTime(null);
    setStripOpen(false);
    setTimeOpen(false);
    setSaving(false);
    setProblem(null);
    lastDayGuess.current = todo ? (guessDay(todo.title, now)?.value ?? null) : null;
    lastSubjectGuess.current = null;
    lastTimeGuess.current = null;
    if (todo) setRemind(!!todo.remindAt);
    else {
      setRemind(false);
      void notifyAllowedNow().then((ok) => ok && setRemind(true));
    }
    void loadSubjectHints().then(setHints);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, todo?.id]);

  useEffect(() => {
    const g = dayGuess?.value ?? null;
    if (g !== lastDayGuess.current) {
      lastDayGuess.current = g;
      if (g) setPickedDay(null);
    }
  }, [dayGuess?.value]);

  useEffect(() => {
    if (subjectGuess !== lastSubjectGuess.current) {
      lastSubjectGuess.current = subjectGuess;
      if (subjectGuess) setPickedSubject(null);
    }
  }, [subjectGuess]);

  useEffect(() => {
    const g = timeGuess?.value ?? null;
    if (g !== lastTimeGuess.current) {
      lastTimeGuess.current = g;
      if (g) setPickedTime(null);
    }
  }, [timeGuess?.value]);

  const day = pickedDay ?? dayGuess?.value ?? (initialDay < today ? today : initialDay);
  const dueAt = pickedTime ? pickedTime.at : (timeGuess?.value ?? todo?.dueAt ?? null);
  const subjectId = pickedSubject ? pickedSubject.id : (subjectGuess ?? null);
  const keepsReminder = !!todo?.remindAt && todo.dueOn === day && todo.dueAt === dueAt && new Date(todo.remindAt).getTime() > Date.now();
  const remindAt = remind ? (keepsReminder ? new Date(todo!.remindAt!) : defaultRemindAt(day, dueAt)) : null;

  const tomorrow = addDays(today, 1);
  const other = day !== today && day !== tomorrow ? day : null;
  const strip = useMemo(() => {
    const list = Array.from({ length: STRIP_DAYS }, (_, i) => addDays(today, i));
    if (!list.includes(day)) list.push(day);
    return list;
  }, [today, day]);
  // Half hours, 6 AM to 11:30 PM; today starts from the next half hour.
  const times = useMemo(() => {
    const at = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`;
    const last = 23 * 60 + 30;
    let from = 6 * 60;
    if (day === today) {
      const n = new Date();
      from = Math.max(from, Math.ceil((n.getHours() * 60 + n.getMinutes() + 1) / 30) * 30);
    }
    if (from > last) from = 6 * 60;
    const list: string[] = [];
    for (let m = from; m <= last; m += 30) list.push(at(m));
    if (dueAt && !list.includes(dueAt)) {
      list.push(dueAt);
      list.sort();
    }
    return list;
  }, [day, today, dueAt]);

  function pickTime(at: string | null) {
    setPickedTime({ at });
    setTimeOpen(false);
  }
  const toneFor = useMemo(() => subjectTones(subjects), [subjects]);

  function pickDay(d: string) {
    setPickedDay(d);
    setStripOpen(false);
  }

  async function toggleRemind(on: boolean) {
    setProblem(null);
    if (!on) return setRemind(false);
    const p = await askNotifyPermission();
    if (p === 'granted') setRemind(true);
    else if (p === 'blocked') setProblem('Notifications are off for CapBuddy. Turn them on in your phone’s Settings.');
  }

  async function save() {
    if (saving) return;
    const usedDay = dayGuess && day === dayGuess.value ? dayGuess.phrase : '';
    // The typed time leaves the words only when it is the time used.
    const usedTime = timeGuess && dueAt === timeGuess.value ? timeGuess.phrase : '';
    const title = cleanTitle(text, [usedDay, usedTime]).slice(0, 200);
    if (!title.trim()) return setProblem('Write what to do.');
    setProblem(null);
    setSaving(true);
    const input: TodoInput = { title, dueOn: day, dueAt, subjectId, remindAt: remindAt ? remindAt.toISOString() : null };
    if (todo) {
      const { error } = await updateTodo(todo.id, input);
      setSaving(false);
      if (error) return setProblem(error);
      onSaved({ ...todo, ...input }, false);
    } else {
      const { todo: made, error } = await addTodo(input);
      setSaving(false);
      if (error || !made) return setProblem(error ?? 'Could not add that.');
      onSaved(made, true);
    }
  }

  async function remove() {
    if (!todo || saving) return;
    setSaving(true);
    const { error } = await removeTodo(todo.id);
    setSaving(false);
    if (error) return setProblem(error);
    onDeleted?.(todo);
  }

  return (
    <LookSheet visible={visible} onClose={onClose} accessibilityLabel={todo ? 'Edit to-do' : 'Add a to-do'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {todo ? 'Edit to-do' : 'Add a to-do'}
          </Text>
          <RoundButton glyph="close" label="Close" tone="soft" onPress={onClose} />
        </View>

        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="What do you need to do?"
          placeholderTextColor={look.soft}
          multiline
          autoFocus={!todo}
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          maxLength={240}
          accessibilityLabel="What to do"
          style={[styles.input, focused && styles.inputOn]}
        />

        <FieldLabel>Day</FieldLabel>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Day">
          <Chip label="Today" on={day === today} onPress={() => pickDay(today)} />
          <Chip label="Tomorrow" on={day === tomorrow} onPress={() => pickDay(tomorrow)} />
          {other ? <Chip label={dayWords(other)} on onPress={() => setStripOpen((o) => !o)} /> : null}
          <Pressable
            onPress={() => setStripOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityLabel="Pick another day"
            accessibilityState={{ expanded: stripOpen }}
            style={({ pressed }) => [styles.chip, styles.calChip, stripOpen && styles.calChipOpen, pressed && styles.pressed]}
          >
            <CalendarIcon color={stripOpen ? colors.purple : colors.ink} />
          </Pressable>
        </View>
        {stripOpen ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.strip} style={styles.stripWrap}>
            {strip.map((d) => {
              const on = d === day;
              const date = fromYmd(d);
              return (
                <Pressable
                  key={d}
                  onPress={() => pickDay(d)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={dayWords(d, true)}
                  style={({ pressed }) => [styles.sd, on && styles.sdOn, pressed && styles.pressed]}
                >
                  <Text style={[styles.sdW, on && styles.onText]}>{WEEKDAY_SHORT[date.getDay()]}</Text>
                  <Text style={[styles.sdN, on && styles.onText]}>{date.getDate()}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <FieldLabel>Time</FieldLabel>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Time">
          <Chip label="Anytime" on={!dueAt} onPress={() => pickTime(null)} />
          <Pressable
            onPress={() => setTimeOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityLabel={dueAt ? `At ${shortClock(dueAt)}, change the time` : 'Set a time'}
            accessibilityState={{ expanded: timeOpen }}
            style={({ pressed }) => [styles.chip, dueAt ? styles.chipOn : timeOpen && styles.calChipOpen, pressed && styles.pressed]}
          >
            {dueAt ? (
              <Glyph name="check" size={14} color="#fff" strokeWidth={2.6} />
            ) : (
              <ClockIcon color={timeOpen ? colors.purple : colors.ink} />
            )}
            <Text style={[styles.chipText, !!dueAt && styles.onText]} numberOfLines={1}>
              {dueAt ? shortClock(dueAt) : 'Set a time'}
            </Text>
          </Pressable>
        </View>
        {timeOpen ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.strip} style={styles.stripWrap}>
            {times.map((t) => {
              const on = t === dueAt;
              const [h, m] = t.split(':').map(Number);
              return (
                <Pressable
                  key={t}
                  onPress={() => pickTime(t)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={shortClock(t)}
                  style={({ pressed }) => [styles.sd, styles.st, on && styles.sdOn, pressed && styles.pressed]}
                >
                  <Text style={[styles.sdN, on && styles.onText]}>{`${h % 12 || 12}:${String(m).padStart(2, '0')}`}</Text>
                  <Text style={[styles.sdW, on && styles.onText]}>{h < 12 ? 'AM' : 'PM'}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {subjects.length > 0 ? (
          <>
            <FieldLabel>Subject</FieldLabel>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.subjects}
              style={styles.subjectsWrap}
              accessibilityRole="radiogroup"
              accessibilityLabel="Subject"
            >
              {subjects.map((s) => {
                const on = s.id === subjectId;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => setPickedSubject({ id: on ? null : s.id })}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={s.name}
                    style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
                  >
                    <View style={[styles.dot, { backgroundColor: toneFor(s.id).art }]} />
                    <Text style={[styles.chipText, on && styles.onText]} numberOfLines={1}>
                      {s.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}

        <View style={styles.remind}>
          <View style={styles.bell}>
            <Glyph name="bell" size={20} color={colors.ink} strokeWidth={1.9} />
          </View>
          <View style={styles.remindText}>
            <Text style={styles.remindTitle}>Remind me</Text>
            <Text style={styles.remindWhen} numberOfLines={1}>
              {remind ? (remindAt ? remindLabel(remindAt) : 'Too late for a reminder') : 'Off'}
            </Text>
          </View>
          <Switch value={remind} onChange={(v) => void toggleRemind(v)} label="Remind me" />
        </View>

        {problem ? <ErrorLine text={problem} style={styles.error} /> : null}
        <MainButton label={todo ? 'Save' : 'Add to-do'} arrow={false} onPress={() => void save()} loading={saving} style={styles.save} />
        {todo ? (
          <Pressable onPress={() => void remove()} accessibilityRole="button" style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
            <Text style={styles.deleteText}>Delete to-do</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </LookSheet>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
    >
      {on ? <Glyph name="check" size={14} color="#fff" strokeWidth={2.6} /> : null}
      <Text style={[styles.chipText, on && styles.onText]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function CalendarIcon({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3.5} stroke={color} strokeWidth={2} />
      <Path d="M3.5 10h17M8 3v4M16 3v4" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function ClockIcon({ color }: { color: string }) {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z" stroke={color} strokeWidth={2} />
      <Path d="M12 7.5V12l3 2" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** "Fri 11"; spoken: "Friday 11 December". */
function dayWords(d: string, spoken = false): string {
  const date = fromYmd(d);
  if (!spoken) return `${WEEKDAY_SHORT[date.getDay()]} ${date.getDate()}`;
  const long = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.getDay()];
  const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][date.getMonth()];
  return `${long} ${date.getDate()} ${month}`;
}

/** Already allowed to notify (no asking): Remind me starts on. The web preview counts as allowed. */
async function notifyAllowedNow(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  try {
    return (await Notifications.getPermissionsAsync()).status === 'granted';
  } catch {
    return false;
  }
}

const styles = StyleSheet.create({
  body: {
    paddingHorizontal: 20,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  input: {
    marginTop: 16,
    minHeight: 74,
    maxHeight: 140,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: ink.rail,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    fontFamily: font.regular,
    fontSize: 16.5,
    lineHeight: 23,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  inputOn: {
    borderColor: '#C9C6F4',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    height: 40,
    paddingHorizontal: 15,
    borderRadius: 20,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    boxShadow: '0 0 0 1px rgba(17,17,17,0.09)',
  },
  chipOn: {
    backgroundColor: look.navy,
    boxShadow: '0 6px 14px rgba(30,34,87,0.2)',
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  onText: {
    color: '#fff',
  },
  calChip: {
    width: 40,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  calChipOpen: {
    backgroundColor: colors.purpleSoft,
    boxShadow: '0 0 0 1px rgba(88,54,214,0.25)',
  },
  stripWrap: {
    marginTop: 10,
    marginHorizontal: -20,
    marginBottom: -10,
  },
  strip: {
    gap: 6,
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 12,
  },
  sd: {
    width: 50,
    height: 58,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
  },
  sdOn: {
    backgroundColor: look.navy,
  },
  /** A time in the strip: "10:30" needs more room than a date. */
  st: {
    width: 62,
  },
  sdW: {
    fontFamily: font.regular,
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
  },
  sdN: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 20,
    color: colors.ink,
  },
  subjectsWrap: {
    marginHorizontal: -20,
    marginBottom: -14,
  },
  subjects: {
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 16,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  remind: {
    marginTop: 22,
    minHeight: 64,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: '0 8px 20px rgba(28,22,51,0.04), 0 0 0 0.5px rgba(17,17,17,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
    paddingVertical: 10,
  },
  bell: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: look.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remindText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  remindTitle: {
    fontFamily: font.medium,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.ink,
  },
  remindWhen: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  error: {
    marginTop: 14,
  },
  save: {
    marginTop: 20,
  },
  delete: {
    marginTop: 8,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 19,
    color: colors.redText,
  },
  pressed: {
    opacity: 0.6,
  },
});
