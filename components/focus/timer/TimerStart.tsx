import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet } from '../../Sheet';
import { ActionButton } from '../../start/parts';
import { PressScale, useReduceMotion } from '../../home/homeMotion';
import { NightBackdrop } from '../parts';
import { AppBlock } from '../../../modules/app-block';
import { askForAccess, pickedPkgs, useBlockPrefs } from '../../../state/appBlock';
import { useAuth } from '../../../state/AuthProvider';
import { fetchSubjects } from '../../../state/calendar';
import { focusIsLive, setFocusView } from '../../../state/focus';
import { useMyClass } from '../../../state/focusBoard';
import { useFocusRoom } from '../../../state/focusRoom';
import {
  clockText,
  DEFAULT_PLAN,
  hm,
  loadTimerPrefs,
  MAX_ROUNDS,
  openFocusRoute,
  MIN_ROUNDS,
  planLengthMin,
  planSegments,
  POMODORO_BREAK,
  POMODORO_FOCUS,
  saveTimerPrefs,
  startTimer,
  TIMER_LENGTHS,
  TimerMode,
  TimerPlan,
  wallClock,
} from '../../../state/focusTimer';
import { colors, look } from '../../../theme';
import { AppStack } from './AppBlockScreens';
import { Appear, EASE, FaceRow, font, fx, Glyph, GlassCircle, NightSwitch, Segmented, SunAction } from './parts';

/**
 * Board TStart: pick Pomodoro, Timer or Stopwatch, the length, and whether
 * to focus with your class. Opened from Home's focus button.
 *
 * On Android (part 3): "Pause apps" (XApps) and Strict mode, which turns
 * the button into "Start strict". Apps picked but Usage access or Display
 * over other apps off: the disclosure (XAccess) comes first; "Not now"
 * starts without pausing.
 */

const MODES: { value: TimerMode; label: string }[] = [
  { value: 'pomodoro', label: 'Pomodoro' },
  { value: 'timer', label: 'Timer' },
  { value: 'stopwatch', label: 'Stopwatch' },
];

export function TimerStart({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [plan, setPlan] = useState<TimerPlan>(DEFAULT_PLAN);
  const [withClass, setWithClass] = useState(true);
  const [ready, setReady] = useState(false);
  const [subjects, setSubjects] = useState<string[] | null>(null);
  const [sheet, setSheet] = useState<null | 'length' | 'subject'>(null);
  const [strict, setStrict] = useState(false);
  const blockPrefs = useBlockPrefs();
  const picked = pickedPkgs(blockPrefs);
  const myClass = useMyClass();
  const space = myClass.space;
  const room = useFocusRoom(space && withClass ? space.id : null, userId);
  const inRoom = room.people.filter((p) => !p.isMe);

  useEffect(() => {
    let alive = true;
    void loadTimerPrefs().then((p) => {
      if (!alive) return;
      setPlan(p.plan);
      setWithClass(p.withClass);
      setReady(true);
    });
    fetchSubjects()
      .then((rows) => alive && setSubjects(rows.map((r) => r.name).filter(Boolean)))
      .catch(() => alive && setSubjects([]));
    return () => {
      alive = false;
    };
  }, []);

  function update(change: Partial<TimerPlan>) {
    setPlan((p) => ({ ...p, ...change }));
  }

  function start() {
    // Focus mode from a pack is already on: show it rather than start a second focus.
    if (focusIsLive()) {
      onClose();
      setFocusView('full');
      return;
    }
    void saveTimerPrefs({ plan, withClass });
    const go = (pause: boolean) =>
      startTimer({
        plan,
        spaceId: space && withClass ? space.id : null,
        spaceName: space?.name ?? null,
        block: pause ? blockPrefs : null,
        strict: strictOn,
      });
    if (canBlock && picked.length > 0 && !AppBlock.isEnabled()) {
      askForAccess(go);
      return;
    }
    go(canBlock && picked.length > 0);
  }

  const showSubject = !!subjects && subjects.length > 0;
  const showClass = !!space;
  const canBlock = AppBlock.available;
  // The stopwatch has no end, so it has no Strict mode.
  const canStrict = canBlock && plan.mode !== 'stopwatch';
  const strictOn = strict && canStrict;

  return (
    <View style={[StyleSheet.absoluteFill, s.page]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <NightBackdrop glow={fx.glowFocus} y={0.34} />
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.pad, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 110 }]}
      >
        <View style={s.topb}>
          <GlassCircle glyph="close" label="Close" onPress={onClose} />
        </View>
        <Text style={s.h1} accessibilityRole="header">
          Focus
        </Text>
        <View style={s.segGap}>
          <Segmented dark label="Mode" options={MODES} value={plan.mode} onChange={(mode) => update({ mode })} />
        </View>

        <View style={s.paneBox}>
          <Appear key={plan.mode} from="none" replayKey={plan.mode}>
            {plan.mode === 'pomodoro' ? (
              <PomodoroPane plan={plan} ready={ready} onRounds={(rounds) => update({ rounds })} onLength={() => setSheet('length')} />
            ) : plan.mode === 'timer' ? (
              <TimerPane plan={plan} onPick={(focusMin) => update({ focusMin })} />
            ) : (
              <View>
                <Text style={s.hero} accessibilityRole="text">
                  0:00
                </Text>
                <Text style={[s.dmeta, s.stopMeta]}>Counts up until you stop</Text>
              </View>
            )}
          </Appear>
        </View>

        {showSubject || showClass || canBlock ? (
          <Appear delay={120}>
            <View style={s.dcard}>
              {showSubject ? (
                <PressScale
                  to={0.99}
                  onPress={() => setSheet('subject')}
                  accessibilityRole="button"
                  accessibilityLabel={`Subject, ${plan.subject ?? 'none'}. Change`}
                  style={s.dl}
                >
                  <View style={s.di}>
                    <Glyph name="flask" size={18} color={look.sun} />
                  </View>
                  <Text style={s.dt}>Subject</Text>
                  <Text style={s.dval} numberOfLines={1}>
                    {plan.subject ?? 'None'}
                  </Text>
                  <Glyph name="next" size={18} color="rgba(255,255,255,0.4)" strokeWidth={2.2} />
                </PressScale>
              ) : null}
              {canBlock ? (
                <PressScale
                  to={0.99}
                  onPress={() => openFocusRoute({ name: 'apps' })}
                  accessibilityRole="button"
                  accessibilityLabel={`Pause apps, ${picked.length > 0 ? `${picked.length} picked` : 'none'}. Change`}
                  style={s.dl}
                >
                  {showSubject ? <View style={s.divider} /> : null}
                  <View style={s.di}>
                    <Glyph name="lock" size={18} color={look.sun} />
                  </View>
                  <Text style={s.dt}>Pause apps</Text>
                  {picked.length > 0 ? <AppStack pkgs={picked} size={22} ring="#272A5B" /> : null}
                  <Text style={s.dval}>{picked.length > 0 ? picked.length : 'None'}</Text>
                  <Glyph name="next" size={18} color="rgba(255,255,255,0.4)" strokeWidth={2.2} />
                </PressScale>
              ) : null}
              {canStrict ? (
                <Pressable
                  onPress={() => setStrict((v) => !v)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: strict }}
                  accessibilityLabel="Strict mode"
                  accessibilityHint="No pause and no ending early"
                  style={({ pressed }) => [s.dl, pressed && s.pressed]}
                >
                  <View style={s.divider} />
                  <View style={s.di}>
                    <Glyph name="shield" size={18} color={look.sun} />
                  </View>
                  <Text style={s.dt}>Strict mode</Text>
                  <NightSwitch on={strict} />
                </Pressable>
              ) : null}
              {showClass ? (
                <Pressable
                  onPress={() => setWithClass((v) => !v)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: withClass }}
                  accessibilityLabel={`Focus with ${space!.name}`}
                  accessibilityHint="Your class sees your name and minutes"
                  style={({ pressed }) => [s.dl, pressed && s.pressed]}
                >
                  {showSubject || canBlock ? <View style={s.divider} /> : null}
                  <View style={s.di}>
                    <Glyph name="room" size={18} color={look.sun} strokeWidth={1.8} />
                  </View>
                  <Text style={s.dt} numberOfLines={1}>
                    With {space!.name}
                  </Text>
                  {withClass && inRoom.length > 0 ? <FaceRow people={inRoom.slice(0, 3)} size={24} ring="#272A5B" /> : null}
                  <NightSwitch on={withClass} />
                </Pressable>
              ) : null}
            </View>
          </Appear>
        ) : null}
      </ScrollView>

      <View style={[s.bottom, { bottom: insets.bottom + 24 }]}>
        {strictOn ? (
          <SunAction label="Start strict" leading={<Glyph name="lock" size={18} color={look.navy} strokeWidth={2.4} />} onPress={start} />
        ) : (
          <SunAction label="Start" arrow onPress={start} accessibilityLabel={`Start ${MODES.find((m) => m.value === plan.mode)?.label}`} />
        )}
      </View>

      <Sheet visible={sheet === 'length'} onClose={() => setSheet(null)}>
        <View style={s.sheet}>
          <Text style={s.sheetTitle} accessibilityRole="header">
            Round length
          </Text>
          <Text style={s.sheetLab}>Focus</Text>
          <ChipPick values={POMODORO_FOCUS} value={plan.focusMin} onPick={(focusMin) => update({ focusMin })} what="focus" />
          <Text style={s.sheetLab}>Break</Text>
          <ChipPick
            values={POMODORO_BREAK}
            value={plan.breakMin}
            onPick={(breakMin) => update({ breakMin, longBreakMin: Math.max(15, breakMin) })}
            what="break"
          />
          <ActionButton label="Done" onPress={() => setSheet(null)} style={s.sheetBtn} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'subject'} onClose={() => setSheet(null)}>
        <View style={s.sheet}>
          <Text style={s.sheetTitle} accessibilityRole="header">
            Subject
          </Text>
          <ScrollView style={s.subjectList} bounces={false}>
            {[null, ...(subjects ?? [])].map((name) => {
              const on = plan.subject === name;
              return (
                <Pressable
                  key={name ?? '-'}
                  onPress={() => {
                    update({ subject: name });
                    setSheet(null);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  style={({ pressed }) => [s.subjectRow, pressed && s.subjectPressed]}
                >
                  <Text style={s.subjectText} numberOfLines={1}>
                    {name ?? 'No subject'}
                  </Text>
                  {on ? <Glyph name="check" size={18} color={colors.purple} strokeWidth={2.6} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Sheet>
    </View>
  );
}

function PomodoroPane({
  plan,
  ready,
  onRounds,
  onLength,
}: {
  plan: TimerPlan;
  ready: boolean;
  onRounds: (n: number) => void;
  onLength: () => void;
}) {
  const total = planLengthMin(plan) ?? 0;
  const segs = planSegments(plan);
  const hasLong = segs.some((x) => x.phase === 'long');
  const ends = wallClock(Date.now() + total * 60_000);
  return (
    <View>
      <View style={s.heroRow}>
        <View style={s.heroCol}>
          <Text style={s.hero} accessibilityLabel={`${total} minutes in all`}>
            {hm(total)}
          </Text>
          <Pressable
            onPress={onLength}
            hitSlop={{ top: 12, bottom: 12, left: 4, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel={`${plan.focusMin} minutes focus, ${plan.breakMin} minutes break. Change`}
            style={({ pressed }) => [s.lengthLink, pressed && s.pressed]}
          >
            <Text style={s.dmeta}>
              {plan.focusMin} min focus · {plan.breakMin} min break
            </Text>
            <Glyph name="down" size={14} color="rgba(255,255,255,0.66)" strokeWidth={2.4} />
          </Pressable>
        </View>
        <View style={s.stepper}>
          <StepButton glyph="minus" label="Fewer rounds" disabled={plan.rounds <= MIN_ROUNDS} onPress={() => onRounds(plan.rounds - 1)} />
          <Text style={s.stepNum} accessibilityLabel={`${plan.rounds} rounds`} accessibilityLiveRegion="polite">
            {plan.rounds}
          </Text>
          <StepButton glyph="plus" label="More rounds" disabled={plan.rounds >= MAX_ROUNDS} onPress={() => onRounds(plan.rounds + 1)} />
        </View>
      </View>
      <PlanBar plan={plan} play={ready} />
      <View style={s.barMeta}>
        <Text style={s.dmeta}>
          {plan.rounds} {plan.rounds === 1 ? 'round' : 'rounds'}
        </Text>
        <Text style={s.dmeta}>{hasLong ? `long break ${plan.longBreakMin} min` : `ends ${ends}`}</Text>
      </View>
    </View>
  );
}

function StepButton({ glyph, label, disabled, onPress }: { glyph: 'minus' | 'plus'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[s.step, disabled && s.stepOff]}
    >
      <Glyph name={glyph} size={16} color="#FFFFFF" strokeWidth={2.4} />
    </PressScale>
  );
}

/** The plan as a bar: sun for focus, mint for breaks; each piece grows in, 60 ms apart. */
function PlanBar({ plan, play }: { plan: TimerPlan; play: boolean }) {
  const segs = planSegments(plan);
  return (
    <View style={s.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {segs.map((x, i) => (
        <GrowSeg key={i} flex={x.min} color={x.phase === 'focus' ? look.sun : fx.mint} faint={x.phase === 'short'} delay={250 + Math.min(i, 8) * 60} play={play} />
      ))}
    </View>
  );
}

function GrowSeg({ flex, color, faint, delay, play }: { flex: number; color: string; faint: boolean; delay: number; play: boolean }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const started = useRef(false);
  useEffect(() => {
    if (!play || started.current) return;
    started.current = true;
    if (reduce) {
      v.setValue(1);
      return;
    }
    Animated.timing(v, { toValue: 1, duration: 500, delay, easing: EASE, useNativeDriver: true }).start();
  }, [play, reduce, delay, v]);
  return (
    <Animated.View
      style={[
        s.seg,
        { flex, backgroundColor: color, opacity: faint ? 0.7 : 1 },
        reduce ? { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, faint ? 0.7 : 1] }) } : { transform: [{ scaleX: v }] },
      ]}
    />
  );
}

function TimerPane({ plan, onPick }: { plan: TimerPlan; onPick: (m: number) => void }) {
  return (
    <View>
      <Text style={s.hero} accessibilityLabel={`${plan.focusMin} minutes`}>
        {clockText(plan.focusMin * 60_000)}
      </Text>
      <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Length">
        {TIMER_LENGTHS.map((m) => {
          const on = plan.focusMin === m;
          return (
            <PressScale
              key={m}
              onPress={() => onPick(m)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              accessibilityLabel={`${m} minutes`}
              hitSlop={{ top: 2, bottom: 2 }}
              style={[s.lenChip, on ? s.lenChipOn : null]}
            >
              <Text style={[s.lenChipText, on && s.lenChipTextOn]}>{m} min</Text>
            </PressScale>
          );
        })}
      </View>
    </View>
  );
}

function ChipPick({ values, value, onPick, what }: { values: number[]; value: number; onPick: (v: number) => void; what: string }) {
  return (
    <View style={s.pickRow} accessibilityRole="radiogroup" accessibilityLabel={what}>
      {values.map((m) => {
        const on = m === value;
        return (
          <PressScale
            key={m}
            onPress={() => onPick(m)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            accessibilityLabel={`${m} minutes ${what}`}
            style={[s.pick, on && s.pickOn]}
          >
            <Text style={[s.pickText, on && s.pickTextOn]}>{m} min</Text>
          </PressScale>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  page: { backgroundColor: look.night, zIndex: 51, elevation: 51 },
  pad: { paddingHorizontal: 20 },
  topb: { height: 44, flexDirection: 'row', alignItems: 'center' },
  h1: { marginTop: 14, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: '#FFFFFF' },
  segGap: { marginTop: 16 },
  paneBox: { minHeight: 150, marginTop: 16 },
  hero: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  heroCol: { gap: 6, flexShrink: 1 },
  dmeta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: fx.dim },
  stopMeta: { marginTop: 10 },
  lengthLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  pressed: { opacity: 0.7 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 36, height: 36, borderRadius: 18, backgroundColor: fx.glass08, alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.35 },
  stepNum: { minWidth: 22, textAlign: 'center', fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  bar: { flexDirection: 'row', gap: 3, marginTop: 20, height: 10 },
  seg: { height: 10, borderRadius: 5, transformOrigin: 'left center' },
  barMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 18, flexWrap: 'wrap' },
  lenChip: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: fx.glass08, alignItems: 'center', justifyContent: 'center' },
  lenChipOn: { backgroundColor: '#FFFFFF' },
  lenChipText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: '#FFFFFF' },
  lenChipTextOn: { color: look.navy },
  dcard: { marginTop: 14, borderRadius: 24, backgroundColor: fx.glass07, overflow: 'hidden' },
  dl: { minHeight: 60, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { position: 'absolute', top: 0, left: 62, right: 14, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.09)' },
  di: { width: 36, height: 36, borderRadius: 12, backgroundColor: fx.glass08, alignItems: 'center', justifyContent: 'center' },
  dt: { flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  dval: { maxWidth: 140, fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: fx.soft },
  bottom: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  sheet: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 },
  sheetTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: colors.ink },
  sheetLab: { marginTop: 18, marginBottom: 8, fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.muted },
  pickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: { height: 44, minWidth: 64, paddingHorizontal: 14, borderRadius: 22, backgroundColor: look.field, alignItems: 'center', justifyContent: 'center' },
  pickOn: { backgroundColor: look.navy },
  pickText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.ink },
  pickTextOn: { color: '#FFFFFF' },
  sheetBtn: { marginTop: 24 },
  subjectList: { marginTop: 8, maxHeight: 360 },
  subjectRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  subjectPressed: { opacity: 0.6 },
  subjectText: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
});
