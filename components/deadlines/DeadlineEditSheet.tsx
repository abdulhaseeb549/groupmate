import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GradientButton } from '../GradientButton';
import { Sheet } from '../Sheet';
import { PressScale } from '../home/homeMotion';
import { font, SoftField } from '../settings/parts';
import { addDaysYmd, DraftDeadline, formatClock, formatDay, fromYmd, KIND_LABEL, KINDS, ymd } from '../../state/deadlines';
import { colors, look } from '../../theme';

type Props = {
  draft: DraftDeadline | null;
  today: Date;
  onChange: (patch: Partial<DraftDeadline>) => void;
  /** Drops this one from the list (nothing is saved yet). */
  onRemove: () => void;
  onClose: () => void;
};

const TIMES = ['09:00', '10:00', '12:00', '14:00', '17:00', '23:59'];
const DAYS_AHEAD = 45;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// The day tile's width plus the strip's gap, for opening on the chosen day.
const DAY_STEP = 66;

/**
 * The pencil on a found deadline (board NReviewDeadlines): its name, the day
 * (a strip of the next weeks), an optional time, the subject and the kind.
 * No date-picker dependency: a strip of days is faster to tap than a
 * calendar for "this week / next week", which is nearly every deadline.
 * Picked chips go navy, the boards' "selected" (purple stays for actions).
 */
export function DeadlineEditSheet({ draft, today, onChange, onRemove, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const start = ymd(today);
  const days = useMemo(() => {
    const list = Array.from({ length: DAYS_AHEAD }, (_, i) => addDaysYmd(start, i));
    // A day the AI found further out (or in the past week) stays pickable.
    if (draft?.dueOn && !list.includes(draft.dueOn)) list.unshift(draft.dueOn);
    return list;
  }, [start, draft?.dueOn]);

  const times = draft?.dueTime && !TIMES.includes(draft.dueTime) ? [...TIMES, draft.dueTime].sort() : TIMES;

  return (
    <Sheet visible={draft !== null} onClose={onClose}>
      {draft ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 0) + 20 }}
        >
          <View style={styles.head}>
            <Text style={styles.h2} accessibilityRole="header">
              {draft.title.trim() ? 'Edit deadline' : 'New deadline'}
            </Text>
          </View>

          <View style={styles.pad}>
            <SoftField
              glyph="pencil"
              value={draft.title}
              onChangeText={(t) => onChange({ title: t })}
              placeholder="What is it?"
              accessibilityLabel="Name"
              maxLength={200}
            />
          </View>

          <Text style={[styles.label, styles.pad]}>Day</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.strip}
            // Opens on the chosen day, with one day of context to its left.
            contentOffset={{ x: Math.max(0, (draft.dueOn ? days.indexOf(draft.dueOn) : 0) - 1) * DAY_STEP, y: 0 }}
          >
            {days.map((d) => {
              const on = d === draft.dueOn;
              const date = fromYmd(d);
              const near = formatDay(d, today);
              const label = near === 'Today' || near === 'Tomorrow' ? near : near.slice(0, 3);
              return (
                <PressScale
                  key={d}
                  to={0.94}
                  onPress={() => onChange({ dueOn: d })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  accessibilityLabel={formatDay(d, today, true)}
                  style={[styles.day, on && styles.on, on && styles.dayOn]}
                >
                  <Text style={[styles.dayTop, on && styles.onText]}>{label}</Text>
                  <Text style={[styles.dayNum, on && styles.onText]}>{date.getDate()}</Text>
                  <Text style={[styles.dayTop, on && styles.onText]}>{MONTH[date.getMonth()]}</Text>
                </PressScale>
              );
            })}
          </ScrollView>

          <View style={[styles.section, styles.pad]}>
            <Text style={styles.label}>Time</Text>
            <View style={styles.wrap}>
              <Choice label="Any time" on={!draft.dueTime} onPress={() => onChange({ dueTime: null })} />
              {times.map((t) => (
                <Choice key={t} label={formatClock(t)} on={draft.dueTime === t} onPress={() => onChange({ dueTime: t })} />
              ))}
            </View>
          </View>

          <View style={[styles.section, styles.pad]}>
            <Text style={styles.label}>Subject</Text>
            <SoftField
              glyph="book"
              value={draft.course ?? ''}
              onChangeText={(t) => onChange({ course: t ? t : null })}
              placeholder="DBMS, Maths…"
              accessibilityLabel="Subject"
              maxLength={80}
            />
          </View>

          <View style={[styles.section, styles.pad]}>
            <Text style={styles.label}>Type</Text>
            <View style={styles.wrap}>
              {KINDS.map((k) => (
                <Choice key={k} label={KIND_LABEL[k]} on={draft.kind === k} onPress={() => onChange({ kind: k })} />
              ))}
            </View>
          </View>

          <View style={[styles.done, styles.pad]}>
            <GradientButton label={draft.dueOn ? 'Done' : 'Pick a day'} onPress={onClose} disabled={!draft.dueOn} />
            <PressScale onPress={onRemove} accessibilityRole="button" containerStyle={styles.removeWrap} style={styles.remove}>
              <Text style={styles.removeText}>Remove this one</Text>
            </PressScale>
          </View>
        </ScrollView>
      ) : null}
    </Sheet>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      to={0.95}
      accessibilityRole="radio"
      accessibilityState={{ selected: on, checked: on }}
      style={[styles.choice, on && styles.on]}
    >
      <Text style={[styles.choiceText, on && styles.choiceTextOn]}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  pad: {
    paddingHorizontal: 20,
  },
  head: {
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  h2: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  // .a-lab: 13/600 muted.
  label: {
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
    marginTop: 18,
    marginBottom: 8,
  },
  strip: {
    paddingHorizontal: 20,
    paddingVertical: 4,
    gap: 8,
  },
  day: {
    width: 58,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    alignItems: 'center',
    gap: 2,
  },
  // .a-sc.on: navy, white text, a soft navy lift.
  on: {
    backgroundColor: look.navy,
    boxShadow: '0 8px 16px rgba(30,34,87,0.22)',
  },
  // A tighter lift in the strip, so the scroll view doesn't cut it off.
  dayOn: {
    boxShadow: '0 4px 10px rgba(30,34,87,0.2)',
  },
  dayTop: {
    fontFamily: font.medium,
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
  },
  dayNum: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 26,
    color: colors.ink,
  },
  onText: {
    color: '#FFFFFF',
  },
  section: {
    gap: 0,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // .a-sc at 40: white, a hairline ring.
  choice: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    justifyContent: 'center',
  },
  choiceText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  choiceTextOn: {
    fontFamily: font.semiBold,
    color: '#FFFFFF',
  },
  done: {
    paddingTop: 24,
    gap: 4,
  },
  removeWrap: {
    alignSelf: 'center',
  },
  remove: {
    height: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  removeText: {
    fontFamily: font.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.redText,
  },
});
