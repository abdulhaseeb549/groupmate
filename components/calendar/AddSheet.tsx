import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { LookSheet } from '../projects/LookSheet';
import { LookSegmented } from '../projects/LookSegmented';
import { PressScale } from '../home/homeMotion';
import { ErrorLine, FieldLabel, font, Glyph, GlyphName, MainButton, RoundButton } from './parts';
import { parseTime, timeLabel } from '../timetable/ClassForm';
import { addDays, fromYmd, WEEKDAY_SHORT } from '../../state/calendar';
import { colors, look } from '../../theme';

export type AddChoice = 'timetable' | 'class' | 'exam' | 'session' | 'deadline' | 'todo';

/**
 * Board RCalAdd: "Add to calendar". The timetable photo leads; under it,
 * one class, exam, study session or deadline, and a to-do of your own
 * (board PlanAdd) across the bottom, nearest the thumb.
 */
export function AddSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (c: AddChoice) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <LookSheet visible={visible} onClose={onClose} accessibilityLabel="Add to calendar">
      <View style={[styles.body, { paddingBottom: insets.bottom + 34 }]}>
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            Add to calendar
          </Text>
          <RoundButton glyph="close" label="Close" tone="soft" onPress={onClose} />
        </View>
        <SnapCard onPress={() => onPick('timetable')} style={styles.snap} />
        <Text style={styles.or}>Or add one thing</Text>
        <View style={styles.grid}>
          <Tile label="Class" glyph="grid" bg={colors.surface} stroke="#5A5FD6" tileBg={look.lavender} raised onPress={() => onPick('class')} />
          <Tile label="Exam" glyph="examDoc" bg={colors.redSoft} stroke={colors.red} tileBg="#fff" onPress={() => onPick('exam')} />
          <Tile label="Study session" glyph="book" bg={look.lavender} stroke="#5A5FD6" tileBg="#fff" onPress={() => onPick('session')} />
          <Tile label="Deadline" glyph="flag" bg={look.butter} stroke="#C98A00" tileBg="#fff" onPress={() => onPick('deadline')} />
          <Tile label="To-do" glyph="checkCircle" bg={look.mintPale} stroke={look.mintInk} tileBg="#fff" onPress={() => onPick('todo')} />
        </View>
      </View>
    </LookSheet>
  );
}

/** The sun-yellow "Snap your timetable" card (also shown on an empty calendar). */
export function SnapCard({ onPress, style }: { onPress: () => void; style?: object }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Snap your timetable. One photo fills in every class for the term"
      style={[styles.snapCard, style]}
    >
      <View style={styles.snapArt}>
        <Svg width={42} height={40} viewBox="0 0 42 40">
          <Rect x={4} y={5} width={30} height={31} rx={5} fill="#fff" />
          <Path d="M4 13h30M14 13v23M24 13v23M4 21h30M4 29h30" stroke="#E7E3F3" strokeWidth={1.6} />
          <Rect x={15.5} y={14.5} width={7} height={5} rx={1.5} fill="#7479EE" />
          <Rect x={5.5} y={22.5} width={7} height={5} rx={1.5} fill="#5CCB97" />
          <Rect x={25.5} y={30.5} width={7} height={4} rx={1.5} fill="#FF8FB3" />
          <Circle cx={33} cy={30} r={8} fill={look.navy} />
          <Path d="M29.5 29.2a1 1 0 0 1 1-1h.8l.6-.9h2.2l.6.9h.8a1 1 0 0 1 1 1v3.3a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1z" fill="#fff" />
          <Circle cx={33} cy={30.9} r={1.2} fill={look.navy} />
        </Svg>
      </View>
      <View style={styles.snapText}>
        <Text style={styles.snapTitle}>Snap your timetable</Text>
        <Text style={styles.snapSub}>One photo · every class, all term</Text>
      </View>
      <View style={styles.snapBtn}>
        <Glyph name="camera" size={20} color={look.sun} strokeWidth={2} />
      </View>
    </PressScale>
  );
}

function Tile({
  label,
  glyph,
  bg,
  stroke,
  tileBg,
  raised,
  onPress,
}: {
  label: string;
  glyph: GlyphName;
  bg: string;
  stroke: string;
  tileBg: string;
  raised?: boolean;
  onPress: () => void;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Add ${label}`}
      containerStyle={styles.tileWrap}
      style={[styles.tile, { backgroundColor: bg }, raised && styles.tileRaised]}
    >
      <View style={[styles.ai, { backgroundColor: tileBg }]}>
        <Glyph name={glyph} size={21} color={stroke} />
      </View>
      <Text style={styles.at}>{label}</Text>
    </PressScale>
  );
}

// ---------------------------------------------------------------------------
// Study session: title, day, time, length
// ---------------------------------------------------------------------------

const LENGTHS = [
  { value: '25', label: '25 min' },
  { value: '45', label: '45 min' },
  { value: '60', label: '1 hour' },
];

export function SessionForm({
  visible,
  firstDay,
  saving,
  error,
  onSave,
  onClose,
}: {
  visible: boolean;
  /** The first day offered ("YYYY-MM-DD"); seven days from it. */
  firstDay: string;
  saving: boolean;
  error: string | null;
  onSave: (s: { title: string; plannedOn: string; startsAt: string; minutes: number }) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [day, setDay] = useState(firstDay);
  const [time, setTime] = useState(timeLabel('20:00'));
  const [length, setLength] = useState('25');
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTitle('');
    setDay(firstDay);
    setTime(timeLabel('20:00'));
    setLength('25');
    setProblem(null);
  }, [visible, firstDay]);

  const days = Array.from({ length: 7 }, (_, i) => addDays(firstDay, i));

  function save() {
    const t = parseTime(time);
    if (!title.trim()) return setProblem('Add what to study.');
    if (!t) return setProblem('Check the time.');
    setProblem(null);
    onSave({ title: title.trim(), plannedOn: day, startsAt: t, minutes: Number(length) });
  }

  return (
    <LookSheet visible={visible} onClose={onClose} accessibilityLabel="Study session">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            Study session
          </Text>
          <RoundButton glyph="close" label="Close" tone="soft" onPress={onClose} />
        </View>
        <FieldLabel>What</FieldLabel>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Unit 4 · revise"
          placeholderTextColor={look.soft}
          style={styles.input}
          accessibilityLabel="What to study"
          maxLength={120}
        />
        <FieldLabel>Day</FieldLabel>
        <View style={styles.days} accessibilityRole="radiogroup" accessibilityLabel="Day">
          {days.map((d) => {
            const on = d === day;
            const date = fromYmd(d);
            return (
              <Pressable
                key={d}
                onPress={() => setDay(d)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [styles.day, on && styles.dayOn, pressed && styles.pressed]}
              >
                <Text style={[styles.dayW, on && styles.onText]}>{WEEKDAY_SHORT[date.getDay()]}</Text>
                <Text style={[styles.dayN, on && styles.onText]}>{date.getDate()}</Text>
              </Pressable>
            );
          })}
        </View>
        <FieldLabel>Time</FieldLabel>
        <TextInput value={time} onChangeText={setTime} style={styles.input} accessibilityLabel="Time" placeholder="8:00 PM" placeholderTextColor={look.soft} />
        <LookSegmented options={LENGTHS} value={length} onChange={setLength} label="How long" style={styles.seg} />
        {problem || error ? <ErrorLine text={(problem ?? error)!} style={styles.error} /> : null}
        <MainButton label="Add" arrow={false} onPress={save} loading={saving} style={styles.save} />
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
    letterSpacing: -0.2,
    color: colors.ink,
  },
  snap: {
    marginTop: 16,
  },
  snapCard: {
    minHeight: 92,
    borderRadius: 24,
    backgroundColor: look.sun,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    boxShadow: '0 12px 24px rgba(240,170,30,0.25)',
  },
  snapArt: {
    width: 62,
    height: 62,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  snapText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  snapTitle: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: look.navy,
  },
  snapSub: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: 'rgba(30,34,87,0.72)',
  },
  snapBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  or: {
    marginTop: 20,
    marginHorizontal: 2,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 10,
  },
  tileWrap: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  tile: {
    height: 100,
    borderRadius: 24,
    padding: 14,
    justifyContent: 'space-between',
  },
  tileRaised: {
    boxShadow: '0 8px 20px rgba(28,22,51,0.05), 0 0 0 0.5px rgba(17,17,17,0.07)',
  },
  ai: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  at: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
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
  days: {
    flexDirection: 'row',
    gap: 6,
  },
  day: {
    flex: 1,
    height: 58,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
  },
  dayOn: {
    backgroundColor: look.navy,
    boxShadow: '0 8px 16px rgba(30,34,87,0.22)',
  },
  dayW: {
    fontFamily: font.regular,
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
  },
  dayN: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 20,
    color: colors.ink,
  },
  onText: {
    color: '#fff',
  },
  seg: {
    marginTop: 18,
  },
  error: {
    marginTop: 14,
  },
  save: {
    marginTop: 20,
  },
  pressed: {
    opacity: 0.6,
  },
});
