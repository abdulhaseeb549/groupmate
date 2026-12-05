import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LookSheet } from '../projects/LookSheet';
import { LookSegmented } from '../projects/LookSegmented';
import { ErrorLine, FieldLabel, font, Glyph, MainButton, RoundButton } from '../calendar/parts';
import { WEEKDAY_SHORT } from '../../state/calendar';
import { fromMinutes, SlotKind } from '../../state/timetable';
import { colors, look } from '../../theme';

export type ClassValues = {
  name: string;
  weekday: number;
  /** "HH:MM" */
  start: string;
  end: string;
  room: string;
  kind: SlotKind;
};

/** "9:30", "9.30", "930", "1 pm", "14:00" → "HH:MM". Hours 1–6 with no AM/PM are afternoon. */
export function parseTime(text: string): string | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, '');
  const m = /^(\d{1,2})(?:[:.]?(\d{2}))?(am|pm|a|p)?$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return null;
  const ap = m[3];
  if (ap && h > 12) return null;
  if (ap?.startsWith('p') && h < 12) h += 12;
  if (ap?.startsWith('a') && h === 12) h = 0;
  if (!ap && h >= 1 && h <= 6) h += 12;
  return fromMinutes(h * 60 + min);
}

/** "13:00" → "1:00 PM" for the field. */
export function timeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

const KINDS: { value: SlotKind; label: string }[] = [
  { value: 'lecture', label: 'Class' },
  { value: 'lab', label: 'Lab' },
  { value: 'tutorial', label: 'Tutorial' },
];

type Props = {
  visible: boolean;
  /** "Class" when editing, "New class" when adding. */
  title: string;
  initial: ClassValues;
  subjectNames: string[];
  /** ISO weekdays to offer. */
  days: number[];
  saving?: boolean;
  error?: string | null;
  onSave: (v: ClassValues) => void;
  onRemove?: () => void;
  onClose: () => void;
};

/**
 * Fix or add one class: subject, day, time, room, kind. Used on AWeek (a
 * class the photo got wrong) and from the calendar's Add › Class.
 */
export function ClassForm({ visible, title, initial, subjectNames, days, saving, error, onSave, onRemove, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(initial.name);
  const [weekday, setWeekday] = useState(initial.weekday);
  const [start, setStart] = useState(timeLabel(initial.start));
  const [end, setEnd] = useState(timeLabel(initial.end));
  const [room, setRoom] = useState(initial.room);
  const [kind, setKind] = useState<SlotKind>(initial.kind === 'other' ? 'lecture' : initial.kind);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName(initial.name);
    setWeekday(initial.weekday);
    setStart(timeLabel(initial.start));
    setEnd(timeLabel(initial.end));
    setRoom(initial.room);
    setKind(initial.kind === 'other' ? 'lecture' : initial.kind);
    setProblem(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function save() {
    const s = parseTime(start);
    const e = parseTime(end);
    if (!name.trim()) return setProblem('Add the subject.');
    if (!s || !e) return setProblem('Check the times.');
    if (e <= s) return setProblem('It ends before it starts.');
    setProblem(null);
    onSave({ name: name.trim(), weekday, start: s, end: e, room: room.trim(), kind });
  }

  const shown = problem ?? error ?? null;

  return (
    <LookSheet visible={visible} onClose={onClose} accessibilityLabel={title}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <RoundButton glyph="close" label="Close" tone="soft" onPress={onClose} />
        </View>

        <FieldLabel>Subject</FieldLabel>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Subject"
          placeholderTextColor={look.soft}
          style={styles.input}
          accessibilityLabel="Subject"
          maxLength={80}
        />
        {subjectNames.length ? (
          <View style={styles.chips}>
            {subjectNames.map((n) => {
              const on = n.toLowerCase() === name.trim().toLowerCase();
              return (
                <Pressable
                  key={n}
                  onPress={() => setName(n)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{n}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <FieldLabel>Day</FieldLabel>
        <View style={styles.days} accessibilityRole="radiogroup" accessibilityLabel="Day">
          {days.map((d) => {
            const on = d === weekday;
            return (
              <Pressable
                key={d}
                onPress={() => setWeekday(d)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [styles.day, on && styles.dayOn, pressed && styles.pressed]}
              >
                <Text style={[styles.dayText, on && styles.dayTextOn]}>{WEEKDAY_SHORT[d % 7]}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.timeRow}>
          <View style={styles.timeCol}>
            <FieldLabel>Starts</FieldLabel>
            <TextInput value={start} onChangeText={setStart} placeholder="9:30 AM" placeholderTextColor={look.soft} style={styles.input} accessibilityLabel="Starts" />
          </View>
          <View style={styles.timeCol}>
            <FieldLabel>Ends</FieldLabel>
            <TextInput value={end} onChangeText={setEnd} placeholder="10:30 AM" placeholderTextColor={look.soft} style={styles.input} accessibilityLabel="Ends" />
          </View>
        </View>

        <FieldLabel>Room</FieldLabel>
        <TextInput value={room} onChangeText={setRoom} placeholder="Room" placeholderTextColor={look.soft} style={styles.input} accessibilityLabel="Room" maxLength={40} />

        <LookSegmented options={KINDS} value={kind} onChange={setKind} label="Kind" style={styles.kind} />

        {shown ? <ErrorLine text={shown} style={styles.error} /> : null}

        <MainButton label="Save" arrow={false} onPress={save} loading={saving} style={styles.save} />
        {onRemove ? (
          <Pressable onPress={onRemove} accessibilityRole="button" style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
            <Glyph name="trash" size={18} color={colors.redText} />
            <Text style={styles.removeText}>Remove</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </LookSheet>
  );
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
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  chip: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
  },
  chipOn: {
    backgroundColor: look.navy,
    boxShadow: 'none',
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.ink,
  },
  chipTextOn: {
    color: '#fff',
  },
  days: {
    flexDirection: 'row',
    gap: 6,
  },
  day: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
  },
  dayOn: {
    backgroundColor: look.navy,
    boxShadow: '0 8px 16px rgba(30,34,87,0.22)',
  },
  dayText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.ink,
  },
  dayTextOn: {
    color: '#fff',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timeCol: {
    flex: 1,
  },
  kind: {
    marginTop: 18,
  },
  error: {
    marginTop: 14,
  },
  save: {
    marginTop: 20,
  },
  remove: {
    marginTop: 8,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  removeText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.redText,
  },
  pressed: {
    opacity: 0.6,
  },
});
