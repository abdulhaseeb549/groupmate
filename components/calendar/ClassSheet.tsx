import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LookSheet } from '../projects/LookSheet';
import { classArt, font, Glyph, RoundButton, Tone } from './parts';
import { AttendanceStatus } from '../../state/attendance';
import { CalItem, clock, fromYmd, meridiem, MONTH_LONG, WEEKDAY_SHORT } from '../../state/calendar';
import { colors, look } from '../../theme';

type Props = {
  item: CalItem | null;
  tone: Tone;
  today: string;
  onMark: (item: CalItem, status: AttendanceStatus) => void;
  onAttendance: () => void;
  onClose: () => void;
};

const MARKS: { status: AttendanceStatus; label: string }[] = [
  { status: 'present', label: 'Yes' },
  { status: 'absent', label: 'No' },
  { status: 'cancelled', label: 'Cancelled' },
];

/**
 * One class from the calendar: were you there? (writes attendance_records),
 * and the way to the attendance page (ASubjects). A class still to come can
 * only be marked cancelled.
 */
export function ClassSheet({ item, tone, today, onMark, onAttendance, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const d = item ? fromYmd(item.onDate) : null;
  const ahead = item ? item.onDate > today : false;
  const marks = ahead ? MARKS.filter((m) => m.status === 'cancelled') : MARKS;

  return (
    <LookSheet visible={!!item} onClose={onClose} accessibilityLabel={item?.title}>
      {item && d ? (
        <View style={[styles.body, { paddingBottom: insets.bottom + 30 }]}>
          <View style={styles.head}>
            <View style={[styles.swatch, { backgroundColor: tone.bg }]}>
              <Glyph name={classArt(item.title, item.detail)} size={20} color={tone.ink} />
            </View>
            <View style={styles.headText}>
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                {item.title}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {WEEKDAY_SHORT[d.getDay()]} {d.getDate()} {MONTH_LONG[d.getMonth()].slice(0, 3)}
                {item.startsAt ? ` · ${clock(item.startsAt)} ${meridiem(item.startsAt)}` : ''}
                {item.place ? ` · ${item.place}` : ''}
              </Text>
            </View>
            <RoundButton glyph="close" label="Close" tone="soft" onPress={onClose} />
          </View>

          {!ahead ? <Text style={styles.q}>Were you there?</Text> : null}
          <View style={[styles.marks, ahead && styles.marksAhead]} accessibilityRole="radiogroup">
            {marks.map((m) => {
              const on = item.status === m.status;
              return (
                <Pressable
                  key={m.status}
                  onPress={() => onMark(item, m.status)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [
                    styles.mark,
                    m.status === 'present' ? styles.markYes : styles.markOther,
                    on && (m.status === 'present' ? styles.markYesOn : styles.markOn),
                    pressed && styles.pressed,
                  ]}
                >
                  {on ? <Glyph name="check" size={16} color={m.status === 'present' ? look.navy : '#fff'} strokeWidth={2.6} /> : null}
                  <Text style={[styles.markText, m.status === 'present' ? styles.markYesText : null, on && m.status !== 'present' && styles.markOnText]}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable onPress={onAttendance} accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <Text style={styles.linkText}>Attendance</Text>
            <Glyph name="arrow" size={18} color={colors.purple} strokeWidth={2} />
          </Pressable>
        </View>
      ) : null}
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
    gap: 12,
  },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 23,
    color: colors.ink,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  q: {
    marginTop: 22,
    marginHorizontal: 2,
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  marks: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  marksAhead: {
    marginTop: 22,
  },
  mark: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  markYes: {
    backgroundColor: look.sun,
  },
  markYesOn: {
    boxShadow: `0 0 0 2.5px ${look.navy}`,
  },
  markOther: {
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
  },
  markOn: {
    backgroundColor: look.navy,
  },
  markText: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 19,
    color: colors.ink,
  },
  markYesText: {
    color: look.navy,
  },
  markOnText: {
    color: '#fff',
  },
  link: {
    marginTop: 16,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.purpleSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  linkText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.purple,
  },
  pressed: {
    opacity: 0.6,
  },
});
