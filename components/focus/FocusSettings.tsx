import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FocusLock } from '../../modules/focus-lock';
import {
  DEFAULT_STUDY_TIME,
  loadAlarmOn,
  loadFocusPrefs,
  loadStudyTime,
  saveFocusPrefs,
  saveStudyTime,
  setAlarmOn,
} from '../../state/studyAlarm';
import { DEFAULT_RING_GOALS, GOAL_CHOICES, goalLabel, loadRingGoals, saveRingGoals } from '../../state/ringGoals';
import { PageModal } from '../settings/PageModal';
import { CircleButton } from '../settings/parts';
import { Switch } from '../calendar/parts';
import { card, ErrorNote, PrimaryButton, Seg } from '../study/ui';
import { PressScale } from '../home/homeMotion';
import { colors, look } from '../../theme';
import { font, Icon, IconName, night } from './parts';
import { StatusScrim } from '../StatusScrim';

/**
 * Board FFocusSet in Settings (rows "Study time" and "Focus"): the alarm's
 * time and days and the session length, saved to `study_prefs`; and what
 * focus mode does on this phone — the alarm, pinning the screen, Do Not
 * Disturb — kept on the phone. The board's "Pause while I study" app list
 * needs the Accessibility API (restricted on Google Play), so this list has
 * the pin and Do Not Disturb instead.
 */
export type FocusSection = 'time' | 'focus';

export function FocusSettingsPage({ visible, section = 'time', onClose }: { visible: boolean; section?: FocusSection; onClose: () => void }) {
  return (
    <PageModal visible={visible} onRequestClose={onClose}>
      {visible ? <FocusSettings section={section} onClose={onClose} /> : null}
    </PageModal>
  );
}

const DAYS = [
  { iso: 1, letter: 'M', name: 'Monday' },
  { iso: 2, letter: 'T', name: 'Tuesday' },
  { iso: 3, letter: 'W', name: 'Wednesday' },
  { iso: 4, letter: 'T', name: 'Thursday' },
  { iso: 5, letter: 'F', name: 'Friday' },
  { iso: 6, letter: 'S', name: 'Saturday' },
  { iso: 7, letter: 'S', name: 'Sunday' },
];

const LENGTHS = [
  { value: 25, label: '25 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hour' },
];

const GOALS = GOAL_CHOICES.map((value) => ({ value: value as number, label: goalLabel(value) }));

const BELL_TILE = look.navy;
const PIN_INK = '#5A5FD6';

function split(hhmm: string): { h: number; m: number } {
  const [h, m] = hhmm.split(':').map(Number);
  return { h: h || 0, m: m || 0 };
}

function join(h: number, m: number): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function FocusSettings({ section = 'time', onClose }: { section?: FocusSection; onClose: () => void }) {
  const isTime = section === 'time';
  const insets = useSafeAreaInsets();
  const [loaded, setLoaded] = useState(false);
  const [time, setTime] = useState(DEFAULT_STUDY_TIME.studyTime);
  const [days, setDays] = useState<number[]>(DEFAULT_STUDY_TIME.studyDays);
  const [minutes, setMinutes] = useState(DEFAULT_STUDY_TIME.studyMinutes);
  const [alarm, setAlarm] = useState(true);
  const [pin, setPin] = useState(true);
  const [dnd, setDnd] = useState(false);
  const [focusGoal, setFocusGoal] = useState(DEFAULT_RING_GOALS.focusMin);
  const [phoneLimit, setPhoneLimit] = useState(DEFAULT_RING_GOALS.phoneMin);
  const [dndAccess, setDndAccess] = useState(() => FocusLock.hasDndAccess());
  const [exactOk, setExactOk] = useState(() => FocusLock.canScheduleExactAlarms());
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const prefs = await loadStudyTime();
      const [on, focus, goals] = await Promise.all([loadAlarmOn(prefs), loadFocusPrefs(), loadRingGoals()]);
      if (!alive) return;
      setTime(prefs.studyTime);
      setDays(prefs.studyDays);
      setMinutes(prefs.studyMinutes);
      // Opening Study time is setting the alarm: on unless switched off here before.
      setAlarm(prefs.saved ? on : true);
      setPin(focus.pin);
      setDnd(focus.dnd);
      setFocusGoal(goals.focusMin);
      setPhoneLimit(goals.phoneMin);
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Back from the system's settings pages.
  const recheck = useCallback(() => {
    setDndAccess(FocusLock.hasDndAccess());
    setExactOk(FocusLock.canScheduleExactAlarms());
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && recheck());
    return () => sub.remove();
  }, [recheck]);

  const { h, m } = split(time);
  const hour12 = h % 12 || 12;
  const pm = h >= 12;

  function shift(minutesBy: number) {
    const total = (((h * 60 + m + minutesBy) % 1440) + 1440) % 1440;
    setTime(join(Math.floor(total / 60), total % 60));
  }

  function toggleDay(iso: number) {
    setDays((d) => (d.includes(iso) ? d.filter((x) => x !== iso) : [...d, iso].sort((a, b) => a - b)));
  }

  function toggleDnd(on: boolean) {
    setDnd(on);
    if (on && !dndAccess) void FocusLock.openDndSettings();
  }

  async function save() {
    setSaving(true);
    setError(null);
    const out = await saveStudyTime({ studyTime: time, studyDays: days, studyMinutes: minutes });
    if (out.error) {
      setSaving(false);
      setError(out.error);
      return;
    }
    await saveFocusPrefs({ pin, dnd });
    await saveRingGoals({ focusMin: focusGoal, phoneMin: phoneLimit });
    await setAlarmOn(alarm);
    setSaving(false);
    onClose();
  }

  return (
    <View style={s.page}>
      <ScrollView
        contentContainerStyle={[s.pad, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.topb}>
          <CircleButton glyph="back" label="Back" onPress={onClose} />
        </View>
        <Text style={s.h1} accessibilityRole="header">
          {isTime ? 'Study time' : 'Focus'}
        </Text>

        {isTime ? (
        <>
        <View style={[card, s.timeCard, !loaded && s.dim]}>
          <View style={s.timeRow}>
            <Text style={s.big} accessibilityLabel={`Study time ${hour12}:${String(m).padStart(2, '0')} ${pm ? 'PM' : 'AM'}`}>
              {hour12}:{String(m).padStart(2, '0')}
              <Text style={s.ampm}> {pm ? 'PM' : 'AM'}</Text>
            </Text>
            <PressScale
              onPress={() => setEditing((e) => !e)}
              accessibilityRole="button"
              accessibilityState={{ expanded: editing }}
              style={s.change}
            >
              <Text style={s.changeText}>{editing ? 'Done' : 'Change'}</Text>
            </PressScale>
          </View>

          {editing ? (
            <View style={s.steppers}>
              <Stepper label="Hour" value={String(hour12)} onMinus={() => shift(-60)} onPlus={() => shift(60)} />
              <Stepper label="Minutes" value={`:${String(m).padStart(2, '0')}`} onMinus={() => shift(-5)} onPlus={() => shift(5)} />
              <Pressable
                onPress={() => shift(pm ? -720 : 720)}
                accessibilityRole="button"
                accessibilityLabel={pm ? 'Change to AM' : 'Change to PM'}
                style={s.ampmBtn}
              >
                <Text style={s.ampmBtnText}>{pm ? 'PM' : 'AM'}</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={s.days}>
            {DAYS.map((d) => {
              const on = days.includes(d.iso);
              return (
                <Pressable
                  key={d.iso}
                  onPress={() => toggleDay(d.iso)}
                  accessibilityRole="checkbox"
                  accessibilityLabel={d.name}
                  accessibilityState={{ checked: on }}
                  hitSlop={2}
                  style={[s.day, on ? s.dayOn : s.dayOff]}
                >
                  <Text style={[s.dayText, { color: on ? '#FFFFFF' : look.soft }]}>{d.letter}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={s.segWrap}>
          <Seg value={minutes} options={LENGTHS} onChange={setMinutes} label="Session length" />
        </View>

        <Text style={s.lab}>Reminder</Text>
        <View style={card}>
          <View style={s.clip}>
            <ToggleRow first icon="bell" tile={BELL_TILE} ink={look.sun} label="Alarm" value={alarm} onChange={setAlarm} />
            {FocusLock.available && !exactOk ? (
              <ToggleRow
                icon="clock"
                tile={look.butter}
                ink={night.amber}
                label="Ring on time"
                value={false}
                onChange={() => void FocusLock.openExactAlarmSettings()}
              />
            ) : null}
          </View>
        </View>
        </>
        ) : (
        <>
        <Text style={[s.lab, { marginTop: 4 }]}>While I study</Text>
        <View style={card}>
          <View style={s.clip}>
            {FocusLock.available ? (
              <>
                <ToggleRow first icon="pin" tile={look.lavender} ink={PIN_INK} label="Pin GroupMate" value={pin} onChange={setPin} />
                <ToggleRow icon="moon" tile={look.mintPale} ink={look.mintInk} label="Do Not Disturb" value={dnd && dndAccess} onChange={toggleDnd} />
              </>
            ) : null}
          </View>
        </View>

        <View style={s.calls}>
          <Icon name="phone" size={15} color={look.mintInk} />
          <Text style={s.callsText}>Calls always come through</Text>
        </View>

        {/* The Screen time rings card's two goals (his pick, 8 Dec). */}
        <Text style={s.lab}>Focus goal a day</Text>
        <Seg value={focusGoal} options={GOALS} onChange={setFocusGoal} label="Focus goal a day" />
        <Text style={s.lab}>Phone limit a day</Text>
        <Seg value={phoneLimit} options={GOALS} onChange={setPhoneLimit} label="Phone limit a day" />
        </>
        )}

        {error ? <ErrorNote text={error} style={{ marginTop: 16 }} /> : null}
      </ScrollView>
      <StatusScrim />

      <View style={[s.bottom, { bottom: insets.bottom + 26 }]}>
        <PrimaryButton label="Save" onPress={() => void save()} loading={saving} disabled={!loaded} />
      </View>
    </View>
  );
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={s.stepper} accessibilityLabel={`${label} ${value}`}>
      <StepButton icon="minus" label={`${label} down`} onPress={onMinus} />
      <Text style={s.stepValue}>{value}</Text>
      <StepButton icon="plus" label={`${label} up`} onPress={onPlus} />
    </View>
  );
}

function StepButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [s.stepBtn, pressed && s.stepPressed]}>
      <Icon name={icon} size={16} color={colors.purple} strokeWidth={2.4} />
    </Pressable>
  );
}

function ToggleRow({
  icon,
  tile,
  ink,
  label,
  value,
  onChange,
  first,
}: {
  icon: IconName;
  tile: string;
  ink: string;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  first?: boolean;
}) {
  return (
    <Pressable onPress={() => onChange(!value)} accessible={false} style={s.trow}>
      {first ? null : <View style={s.line} />}
      <View style={[s.tile, { backgroundColor: tile }]}>
        <Icon name={icon} size={20} color={ink} strokeWidth={1.9} />
      </View>
      <Text style={s.tl} numberOfLines={1}>
        {label}
      </Text>
      <Switch value={value} onChange={onChange} label={label} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  pad: { paddingHorizontal: 20 },
  topb: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  h1: { marginTop: 12, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: colors.ink },
  timeCard: { marginTop: 16, padding: 16 },
  dim: { opacity: 0.6 },
  timeRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  big: { fontFamily: font.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] },
  ampm: { fontFamily: font.semiBold, fontSize: 16, letterSpacing: 0, color: colors.muted },
  change: { height: 44, borderRadius: 22, paddingHorizontal: 14, backgroundColor: colors.purpleSoft, justifyContent: 'center' },
  changeText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.purple },
  steppers: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepper: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  stepBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  stepPressed: { opacity: 0.7 },
  stepValue: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] },
  ampmBtn: { height: 44, minWidth: 56, borderRadius: 22, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  ampmBtnText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: '#FFFFFF' },
  days: { marginTop: 16, flexDirection: 'row', justifyContent: 'space-between' },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: look.navy },
  dayOff: { backgroundColor: look.field },
  dayText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17 },
  segWrap: { marginTop: 12 },
  lab: { marginTop: 22, marginBottom: 10, marginHorizontal: 2, fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  clip: { borderRadius: 24, overflow: 'hidden' },
  trow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingRight: 14 },
  line: { position: 'absolute', left: 64, right: 14, top: 0, height: StyleSheet.hairlineWidth, backgroundColor: look.hairline },
  tile: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tl: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  calls: { marginTop: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  callsText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: look.mintInk },
  bottom: { position: 'absolute', left: 20, right: 20 },
});
