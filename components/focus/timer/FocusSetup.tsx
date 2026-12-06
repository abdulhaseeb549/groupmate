import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { G, Path } from 'react-native-svg';
import { Sheet } from '../../Sheet';
import { ActionButton } from '../../start/parts';
import { PressScale, useReduceMotion } from '../../home/homeMotion';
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
  MIN_ROUNDS,
  openFocusRoute,
  planLengthMin,
  planSegments,
  POMODORO_BREAK,
  POMODORO_FOCUS,
  saveTimerPrefs,
  startTimer,
  TIMER_LENGTHS,
  TimerMode,
  TimerPlan,
  useTimerSession,
  wallClock,
} from '../../../state/focusTimer';
import { useStudyPath } from '../../../state/studyStreak';
import { useFocusWeek } from '../../../state/weekStats';
import { colors, look } from '../../../theme';
import { AppStack } from './AppBlockScreens';
import { WeekSection } from './FocusWeek';
import { Appear, DaySwitch, EASE, FaceRow, font, fx, Glyph, GlyphName, Segmented, SunAction } from './parts';

/**
 * Board TFocus2: the focus set-up on a light page. Pick Pomodoro, Timer or
 * Stopwatch and the length in the navy card, Start there; under it the
 * subject, the apps to pause (Android), Strict mode and focusing with your
 * class; then this week's focus. One design for both places it shows: the
 * Focus tab (with the bottom bar) and the set-up overlay other screens open
 * (`openFocusStart()`, with a close button instead).
 *
 * On Android: "Pause apps" (XApps) and Strict mode, which turns the button
 * into "Start strict". Apps picked but Usage access or Display over other
 * apps off: the disclosure (XAccess) comes first; "Not now" starts without
 * pausing.
 */

const MODES: { value: TimerMode; label: string }[] = [
  { value: 'pomodoro', label: 'Pomodoro' },
  { value: 'timer', label: 'Timer' },
  { value: 'stopwatch', label: 'Stopwatch' },
];

/** Board colours with no token. */
const B = {
  heroTop: '#1C2860',
  heroEnd: '#201D56',
  dim: 'rgba(255,255,255,0.72)',
  stepBg: 'rgba(255,255,255,0.1)',
  chevron: '#B5B1C2',
  coralBg: '#FFE9E7',
  shieldInk: '#5A5FD6',
} as const;

export function FocusSetup({ topInset, bottomPad, onClose }: { topInset: number; bottomPad: number; onClose?: () => void }) {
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

  // This week: read again when a session starts, ends and closes (it is saved as it ends).
  const timer = useTimerSession();
  const refresh = timer ? (timer.endedAt === null ? 'live' : `done-${timer.endedAt}`) : 'none';
  const week = useFocusWeek(!!userId, refresh);
  const path = useStudyPath(!!userId, refresh);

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
      onClose?.();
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
  const rows: ReactNode[] = [];

  if (showSubject) {
    rows.push(
      <PressScale
        key="subject"
        to={0.99}
        onPress={() => setSheet('subject')}
        accessibilityRole="button"
        accessibilityLabel={`Subject, ${plan.subject ?? 'none'}. Change`}
        style={s.row}
      >
        <RowIcon bg={look.blush}>
          <Bone color={look.blushInk} />
        </RowIcon>
        <Text style={s.rowLabel}>Subject</Text>
        <Text style={s.rowValue} numberOfLines={1}>
          {plan.subject ?? 'None'}
        </Text>
        <Glyph name="next" size={18} color={B.chevron} strokeWidth={2.2} />
      </PressScale>
    );
  }
  if (canBlock) {
    rows.push(
      <PressScale
        key="apps"
        to={0.99}
        onPress={() => openFocusRoute({ name: 'apps' })}
        accessibilityRole="button"
        accessibilityLabel={`Pause apps, ${picked.length > 0 ? `${picked.length} picked` : 'none'}. Change`}
        style={s.row}
      >
        <RowIcon bg={B.coralBg} glyph="lock" ink={colors.redText} />
        <Text style={s.rowLabel}>Pause apps</Text>
        {picked.length > 0 ? <AppStack pkgs={picked} size={22} ring="#FFFFFF" /> : null}
        <Text style={s.rowValue}>{picked.length > 0 ? picked.length : 'None'}</Text>
        <Glyph name="next" size={18} color={B.chevron} strokeWidth={2.2} />
      </PressScale>
    );
  }
  if (canStrict) {
    rows.push(
      <Pressable
        key="strict"
        onPress={() => setStrict((v) => !v)}
        accessibilityRole="switch"
        accessibilityState={{ checked: strict }}
        accessibilityLabel="Strict mode"
        accessibilityHint="No pause and no ending early"
        style={({ pressed }) => [s.row, pressed && s.pressed]}
      >
        <RowIcon bg={look.lavender} glyph="shield" ink={B.shieldInk} />
        <Text style={s.rowLabel}>Strict mode</Text>
        <DaySwitch on={strict} />
      </Pressable>
    );
  }
  if (showClass) {
    rows.push(
      <Pressable
        key="class"
        onPress={() => setWithClass((v) => !v)}
        accessibilityRole="switch"
        accessibilityState={{ checked: withClass }}
        accessibilityLabel={`Focus with ${space!.name}`}
        accessibilityHint="Your class sees your name and minutes"
        style={({ pressed }) => [s.row, pressed && s.pressed]}
      >
        <RowIcon bg={look.mintPale} glyph="room" ink={look.mintInk} />
        <Text style={s.rowLabel} numberOfLines={1}>
          With {space!.name}
        </Text>
        {withClass && inRoom.length > 0 ? <FaceRow people={inRoom.slice(0, 3)} size={24} ring="#FFFFFF" /> : null}
        <DaySwitch on={withClass} />
      </Pressable>
    );
  }

  return (
    <>
      <ScrollView
        style={s.flex}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.pad, { paddingTop: topInset + 24, paddingBottom: bottomPad }]}
      >
        <View style={s.topb}>
          <Text style={s.h1} accessibilityRole="header">
            Focus
          </Text>
          <View style={s.topActions}>
            <PressScale
              onPress={() => openFocusRoute({ name: 'screen', tab: 'week' })}
              accessibilityRole="button"
              accessibilityLabel="Your focus and screen time"
              hitSlop={4}
              style={s.circle}
            >
              <Glyph name="chart" size={20} color={colors.ink} strokeWidth={2} />
            </PressScale>
            {onClose ? (
              <PressScale onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={4} style={s.circle}>
                <Glyph name="close" size={20} color={colors.ink} strokeWidth={2.2} />
              </PressScale>
            ) : null}
          </View>
        </View>

        <View style={s.segGap}>
          <Segmented label="Mode" options={MODES} value={plan.mode} onChange={(mode) => update({ mode })} />
        </View>

        <Appear delay={50}>
          <LinearGradient colors={[B.heroTop, look.navy, B.heroEnd]} locations={[0, 0.6, 1]} style={s.hero}>
            <Appear key={plan.mode} from="none" replayKey={plan.mode}>
              {plan.mode === 'pomodoro' ? (
                <PomodoroPane plan={plan} ready={ready} onRounds={(rounds) => update({ rounds })} onLength={() => setSheet('length')} />
              ) : plan.mode === 'timer' ? (
                <TimerPane plan={plan} onPick={(focusMin) => update({ focusMin })} />
              ) : (
                <View>
                  <Text style={s.big}>0:00</Text>
                  <Text style={[s.dm, s.stopMeta]}>Counts up until you stop</Text>
                </View>
              )}
            </Appear>
            <View style={s.startGap}>
              {strictOn ? (
                <SunAction label="Start strict" leading={<Glyph name="lock" size={18} color={look.navy} strokeWidth={2.4} />} onPress={start} />
              ) : (
                <SunAction label="Start" arrow onPress={start} accessibilityLabel={`Start ${MODES.find((m) => m.value === plan.mode)?.label}`} />
              )}
            </View>
          </LinearGradient>
        </Appear>

        {rows.length > 0 ? (
          <Appear delay={120}>
            <View style={s.card}>
              {rows.map((row, i) => (
                <View key={i}>
                  {i > 0 ? <View style={s.divider} /> : null}
                  {row}
                </View>
              ))}
            </View>
          </Appear>
        ) : null}

        <WeekSection week={week} path={path} />
      </ScrollView>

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
    </>
  );
}

function RowIcon({ bg, glyph, ink, children }: { bg: string; glyph?: GlyphName; ink?: string; children?: ReactNode }) {
  return <View style={[s.rowIcon, { backgroundColor: bg }]}>{glyph && ink ? <Glyph name={glyph} size={18} color={ink} /> : children}</View>;
}

/** The board's subject mark (a bone, the MBBS first-year subject), drawn on the 24 grid. */
function Bone({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <G transform="rotate(-45 12 12) translate(12 12) scale(1.22) translate(-12 -12)">
        <Path
          d="M15.38 10.6A2.2 2.2 0 1 1 18.42 12A2.2 2.2 0 1 1 15.38 13.4H8.62A2.2 2.2 0 1 1 5.58 12A2.2 2.2 0 1 1 8.62 10.6Z"
          stroke={color}
          strokeWidth={2 / 1.22}
          strokeLinejoin="round"
        />
      </G>
    </Svg>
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
          <Text style={s.big} accessibilityLabel={`${total} minutes in all`}>
            {hm(total)}
          </Text>
          <Pressable
            onPress={onLength}
            // 17 tall: 14 above and below makes a 45 target.
            hitSlop={{ top: 14, bottom: 14, left: 4, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel={`${plan.focusMin} minutes focus, ${plan.breakMin} minutes break. Change`}
            style={({ pressed }) => [s.lengthLink, pressed && s.pressed]}
          >
            <Text style={s.dm}>
              {plan.focusMin} min focus · {plan.breakMin} min break
            </Text>
            <Glyph name="down" size={14} color={B.dim} strokeWidth={2.4} />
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
        <Text style={s.dm}>
          {plan.rounds} {plan.rounds === 1 ? 'round' : 'rounds'}
        </Text>
        <Text style={s.dm}>{hasLong ? `long break ${plan.longBreakMin} min` : `ends ${ends}`}</Text>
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
      <Text style={s.big} accessibilityLabel={`${plan.focusMin} minutes`}>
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
  flex: { flex: 1 },
  pad: { paddingHorizontal: 20 },
  topb: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h1: { fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: colors.ink },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 18px rgba(28,22,51,0.08), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  segGap: { marginTop: 14 },
  hero: { marginTop: 16, borderRadius: 28, padding: 18, boxShadow: '0 14px 28px rgba(30,34,87,0.16)' },
  // The screen's hero number; a step under the board's 40 (owner, 6 Dec: fonts "too bold and big").
  big: { fontFamily: font.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.8, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  dm: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: B.dim },
  stopMeta: { marginTop: 8 },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  heroCol: { gap: 4, flexShrink: 1 },
  lengthLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  pressed: { opacity: 0.7 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 36, height: 36, borderRadius: 18, backgroundColor: B.stepBg, alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.35 },
  stepNum: { minWidth: 22, textAlign: 'center', fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  bar: { flexDirection: 'row', gap: 3, marginTop: 20, height: 10 },
  seg: { height: 10, borderRadius: 5, transformOrigin: 'left center' },
  barMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 16, flexWrap: 'wrap' },
  lenChip: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: B.stepBg, alignItems: 'center', justifyContent: 'center' },
  lenChipOn: { backgroundColor: '#FFFFFF' },
  lenChipText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: '#FFFFFF' },
  lenChipTextOn: { color: look.navy },
  startGap: { marginTop: 18 },
  card: {
    marginTop: 14,
    borderRadius: 24,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  row: { minHeight: 60, paddingLeft: 12, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { position: 'absolute', top: 0, left: 60, right: 14, height: StyleSheet.hairlineWidth, backgroundColor: look.hairline, zIndex: 1 },
  rowIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowValue: { maxWidth: 140, fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.muted },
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
