import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { ConfirmDialog } from '../../ConfirmDialog';
import { PressScale, useReduceMotion } from '../../home/homeMotion';
import { NightBackdrop } from '../parts';
import { FocusLock, PinState } from '../../../modules/focus-lock';
import { RoomState } from '../../../state/focusRoom';
import {
  blockedPkgs,
  clockText,
  extendBreak,
  focusedMs,
  modeLabel,
  openFocusRoute,
  pauseTimer,
  phaseFraction,
  phaseLenMs,
  pinPhoneForTimer,
  remainingMs,
  resumeTimer,
  setTimerView,
  skipBreak,
  stopTimer,
  TimerSession,
  upClockText,
  wallClock,
} from '../../../state/focusTimer';
import { look } from '../../../theme';
import { useRecordScreen } from '../../../state/appEvents';
import { PausedAppsCard, StrictView } from './AppBlockScreens';
import {
  announce,
  Appear,
  DarkChip,
  FaceRow,
  font,
  fx,
  GlassCircle,
  Glyph,
  HoldButton,
  LiveDot,
  QuietText,
  Ring,
  RoundDots,
  SunAction,
  useLoop,
} from './parts';

/**
 * Boards TTimer (a focus phase is running) and TBreak (a break). The time
 * shown is worked out from the session's timestamps each second by the
 * layer; nothing here counts.
 *
 * With apps paused (part 3), TTimer shows the "4 paused · till 9:45" card;
 * without, on Android, the offer to pin GroupMate (and turn on Do Not
 * Disturb), the same as focus mode's. In Strict mode a focus phase is
 * XStrict (no Pause, no ending early) and a break has no "End session".
 */

type Props = {
  s: TimerSession;
  now: number;
  room: RoomState;
  pin: PinState;
  dnd: boolean;
};

export function TimerRun(props: Props) {
  useRecordScreen('focus:timer');
  const { s } = props;
  // Say the change out loud for screen readers ("Break time", "Round 3").
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (s.phase === 'focus') announce(`Round ${s.round}. Focus.`);
    else announce(s.phase === 'long' ? 'Long break' : 'Break time');
  }, [s.phase, s.round]);
  if (s.phase === 'focus' && s.strict && s.pausedAt === null) return <StrictView s={s} now={props.now} />;
  return s.phase === 'focus' ? <FocusView {...props} /> : <BreakView {...props} />;
}

function capital(t: string): string {
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

// ---------------------------------------------------------------------------
// TTimer
// ---------------------------------------------------------------------------

function FocusView({ s, now, room, pin, dnd }: Props) {
  const insets = useSafeAreaInsets();
  const paused = s.pausedAt !== null;
  const stopwatch = s.plan.mode === 'stopwatch';
  const left = remainingMs(s, now);
  const time = stopwatch ? upClockText(focusedMs(s, now)) : clockText(left ?? 0);
  const lastRound = s.plan.mode !== 'pomodoro' || s.round >= s.plan.rounds;
  const at = s.phaseEndsAt !== null ? wallClock(s.phaseEndsAt + (paused ? now - (s.pausedAt ?? now) : 0)) : null;
  const metaParts = [
    s.plan.subject,
    paused ? 'paused' : stopwatch ? (s.plan.subject ? null : 'counting up') : lastRound ? `ends at ${at}` : `break at ${at}`,
  ].filter(Boolean) as string[];
  const meta = capital(metaParts.join(' · '));
  const minutesLeft = left !== null ? Math.ceil(left / 60_000) : null;
  const label = stopwatch
    ? `${Math.floor(focusedMs(s, now) / 60_000)} minutes so far${paused ? ', paused' : ''}`
    : `${minutesLeft} minutes left${paused ? ', paused' : ''}`;

  return (
    <View style={[StyleSheet.absoluteFill, st.page]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <NightBackdrop glow={fx.glowFocus} y={0.34} />
      <View style={[st.pad, { paddingTop: insets.top + 16 }]}>
        <View style={st.topb}>
          {s.plan.mode === 'pomodoro' ? (
            <DarkChip height={36} trailing={<RoundDots total={s.plan.rounds} done={s.roundsDone} now={s.round - 1} />}>
              {`Round ${s.round} of ${s.plan.rounds}`}
            </DarkChip>
          ) : (
            <DarkChip height={36}>{modeLabel(s.plan.mode)}</DarkChip>
          )}
          <View style={st.topRight}>
            {dnd ? (
              <View style={st.calls} accessible accessibilityLabel="Calls still ring">
                <Glyph name="phone" size={15} color={fx.mint} />
                <Text style={st.callsText}>Calls on</Text>
              </View>
            ) : null}
            <GlassCircle glyph="down" label="Hide the timer" onPress={() => setTimerView('mini')} />
          </View>
        </View>

        <Appear>
          <View style={st.ringWrap}>
            <Ring size={250} stroke={12} fraction={phaseFraction(s, now)}>
              <Text style={st.hero} accessibilityRole="timer" accessibilityLabel={label}>
                {time}
              </Text>
              {meta ? (
                <Text style={st.ringMeta} numberOfLines={1}>
                  {meta}
                </Text>
              ) : null}
            </Ring>
          </View>
        </Appear>

        {s.spaceId ? <ClassmatesRow s={s} room={room} /> : null}

        {blockedPkgs(s).length > 0 ? (
          <PausedAppsCard s={s} />
        ) : FocusLock.available ? (
          <PhoneCard pinned={pin !== 'none'} locked={s.phoneLocked} dnd={dnd} />
        ) : null}
      </View>

      <View style={[st.bottom, { bottom: insets.bottom + 24 }]}>
        {paused ? (
          <SunAction label="Resume" leading={<Glyph name="play" size={16} color={look.navy} />} onPress={resumeTimer} />
        ) : (
          <PressScale onPress={pauseTimer} accessibilityRole="button" accessibilityLabel="Pause" containerStyle={st.stretch} style={st.pauseBtn}>
            <Glyph name="pause" size={16} color="#FFFFFF" />
            <Text style={st.pauseText}>Pause</Text>
          </PressScale>
        )}
        <HoldButton
          label={stopwatch ? 'Hold to stop' : 'Hold to end early'}
          hint={stopwatch ? 'Stops and saves your time' : 'Ends the session and keeps the minutes so far'}
          onDone={stopTimer}
        />
      </View>
    </View>
  );
}

/** "11 classmates with you": faces, a live dot, and a way into the room (QRoom). */
function ClassmatesRow({ s, room }: { s: TimerSession; room: RoomState }) {
  const others = room.people.filter((p) => !p.isMe);
  const n = others.length;
  const line =
    room.status === 'connecting' || room.status === 'off'
      ? `Joining ${s.spaceName ?? 'your class'}…`
      : room.status === 'error'
        ? 'Room offline. Your timer still runs.'
        : n === 0
          ? `First one in ${s.spaceName ?? 'the room'}`
          : `${n} ${n === 1 ? 'classmate' : 'classmates'} with you`;
  return (
    <Appear delay={120}>
      <PressScale
        onPress={() => s.spaceId && openFocusRoute({ name: 'room', spaceId: s.spaceId, spaceName: s.spaceName ?? 'Your class' })}
        accessibilityRole="button"
        accessibilityLabel={`${line}. Open the room`}
        style={st.mates}
      >
        {n > 0 ? <FaceRow people={others.slice(0, 4)} size={28} ring="#1F2250" /> : null}
        {room.status === 'live' ? <LiveDot color={fx.mint} /> : null}
        <Text style={st.matesText} numberOfLines={1}>
          {line}
        </Text>
      </PressScale>
    </Appear>
  );
}

/** Pin GroupMate (and Do Not Disturb), like focus mode's card; Android only. */
function PhoneCard({ pinned, locked, dnd }: { pinned: boolean; locked: boolean; dnd: boolean }) {
  if (pinned || locked) {
    return (
      <Appear delay={180}>
        <View style={st.phone} accessible accessibilityLabel={`${pinned ? 'Phone pinned' : 'Pin is off'}${dnd ? ', Do Not Disturb on' : ''}`}>
          <View style={st.phoneTile}>
            <Glyph name="pin" size={20} color={look.sun} strokeWidth={1.9} />
          </View>
          <View style={st.phoneText}>
            <Text style={st.phoneBig}>{pinned ? 'Phone pinned' : 'Pin is off'}</Text>
            {dnd ? <Text style={st.phoneSmall}>Do Not Disturb on</Text> : null}
          </View>
          {!pinned ? (
            <PressScale onPress={() => void pinPhoneForTimer()} accessibilityRole="button" accessibilityLabel="Pin again" hitSlop={8} style={st.pinAgain}>
              <Text style={st.pinAgainText}>Pin again</Text>
            </PressScale>
          ) : null}
        </View>
      </Appear>
    );
  }
  return (
    <Appear delay={180}>
      <PressScale onPress={() => void pinPhoneForTimer()} accessibilityRole="button" accessibilityLabel="Pin GroupMate while you focus" style={st.phone}>
        <View style={st.phoneTile}>
          <Glyph name="pin" size={20} color={look.sun} strokeWidth={1.9} />
        </View>
        <View style={st.phoneText}>
          <Text style={st.phoneBig}>Pin GroupMate</Text>
          <Text style={st.phoneSmall}>Stay in the app till it ends</Text>
        </View>
        <Glyph name="arrow" size={18} color="rgba(255,255,255,0.7)" />
      </PressScale>
    </Appear>
  );
}

// ---------------------------------------------------------------------------
// TBreak
// ---------------------------------------------------------------------------

function BreakView({ s, now }: Props) {
  const insets = useSafeAreaInsets();
  const [confirm, setConfirm] = useState(false);
  const left = remainingMs(s, now) ?? 0;
  const len = Math.round((s.phaseEndsAt !== null ? s.phaseEndsAt - s.phaseStartedAt - s.phasePausedMs : phaseLenMs(s.plan, s.phase)) / 60_000);
  const nextRound = s.round + 1;
  const nextAt = s.phaseEndsAt !== null ? wallClock(s.phaseEndsAt) : '';
  const focusedMin = Math.round(focusedMs(s, now) / 60_000);
  const long = s.phase === 'long';
  // The screen's one loop, shared by the glow and its words so they stay in step.
  const breath = useLoop(8000, 0.5);

  return (
    <View style={[StyleSheet.absoluteFill, st.page]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <NightBackdrop glow={fx.glowBreak} y={0.34} />
      <View style={[st.pad, { paddingTop: insets.top + 16 }]}>
        <View style={st.topb}>
          <DarkChip height={36} trailing={<RoundDots total={s.plan.rounds} done={s.roundsDone} now={null} color={fx.mint} />}>
            Break
          </DarkChip>
          <GlassCircle glyph="down" label="Hide the timer" onPress={() => setTimerView('mini')} />
        </View>
        <Text style={st.h1} accessibilityRole="header">
          {long ? 'Long break' : 'Short break'}
        </Text>

        <Appear>
          <View style={st.breathBox}>
            <Breathing loop={breath} />
            <View style={StyleSheet.absoluteFill}>
              <Ring size={250} stroke={10} fraction={1 - left / Math.max(1, len * 60_000)} color={fx.mint} track={fx.glass08}>
                <Text style={st.hero} accessibilityRole="timer" accessibilityLabel={`${Math.ceil(left / 60_000)} minutes of break left`}>
                  {clockText(left)}
                </Text>
                <Text style={st.ringMeta}>of {len} min</Text>
              </Ring>
            </View>
            <BreathLabel loop={breath} />
          </View>
        </Appear>

        <View style={st.tips} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <DarkChip height={40} leading={<Glyph name="water" size={16} color={fx.mint} />}>
            Water
          </DarkChip>
          <DarkChip height={40} leading={<Glyph name="stretch" size={16} color={fx.mint} />}>
            Stretch
          </DarkChip>
          <DarkChip height={40} leading={<Glyph name="eye" size={16} color={fx.mint} />}>
            Look far
          </DarkChip>
        </View>

        <Appear delay={150}>
          <View style={st.nextCard} accessible accessibilityLabel={`Round ${nextRound} at ${nextAt}, ${s.plan.focusMin} minutes`}>
            <View style={[st.phoneTile, st.nextTile]}>
              <Glyph name="clock" size={18} color={look.sun} />
            </View>
            <View style={st.nextText}>
              <Text style={st.nextBig}>
                Round {nextRound} at {nextAt}
              </Text>
              <Text style={st.phoneSmall}>{[`${s.plan.focusMin} min`, s.plan.subject].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
        </Appear>
      </View>

      <View style={[st.bottom, { bottom: insets.bottom + 24 }]}>
        <SunAction label={`Start round ${nextRound} now`} onPress={skipBreak} />
        <View style={st.quietRow}>
          <QuietText label="+5 min" accessibilityLabel="Add 5 minutes to the break" onPress={() => extendBreak(5)} />
          {s.strict ? null : <QuietText label="End session" onPress={() => setConfirm(true)} />}
        </View>
      </View>

      <ConfirmDialog
        visible={confirm}
        title="End the session?"
        message={`You keep ${focusedMin} min of focus.`}
        confirmLabel="End"
        onConfirm={() => {
          setConfirm(false);
          stopTimer();
        }}
        onCancel={() => setConfirm(false)}
      />
    </View>
  );
}

/** The breathing glow inside the ring: in for 4 s, out for 4 s (TBreak's one loop). */
function Breathing({ loop: v }: { loop: Animated.Value }) {
  const scale = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.86, 1, 0.86], easing: Easing.inOut(Easing.sin) });
  return (
    <Animated.View style={[st.breath, { transform: [{ scale }] }]} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="br" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={fx.mint} stopOpacity={0.18} />
            <Stop offset="0.7" stopColor={fx.mint} stopOpacity={0.04} />
            <Stop offset="1" stopColor={fx.mint} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#br)" />
      </Svg>
    </Animated.View>
  );
}

/** "Breathe in" / "Breathe out", in step with the glow. Hidden with Reduce motion (nothing moves to follow). */
function BreathLabel({ loop: v }: { loop: Animated.Value }) {
  const reduce = useReduceMotion();
  if (reduce) return null;
  const inOp = v.interpolate({ inputRange: [0, 0.4, 0.46, 0.94, 1], outputRange: [1, 1, 0, 0, 1] });
  const outOp = v.interpolate({ inputRange: [0, 0.46, 0.52, 0.88, 0.94, 1], outputRange: [0, 0, 1, 1, 0, 0] });
  return (
    <View style={st.breathLabel} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.Text style={[st.breathText, { opacity: inOp }]}>Breathe in</Animated.Text>
      <Animated.Text style={[st.breathText, st.breathOver, { opacity: outOp }]}>Breathe out</Animated.Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// The pill while the timer is hidden
// ---------------------------------------------------------------------------

export function TimerPill({ s, now }: { s: TimerSession; now: number }) {
  const insets = useSafeAreaInsets();
  const paused = s.pausedAt !== null;
  const brk = s.phase !== 'focus';
  const text = s.plan.mode === 'stopwatch' ? upClockText(focusedMs(s, now)) : clockText(remainingMs(s, now) ?? 0);
  return (
    <View style={[st.pillWrap, { top: insets.top + 6 }]} pointerEvents="box-none">
      <PressScale
        onPress={() => setTimerView('full')}
        accessibilityRole="button"
        accessibilityLabel={`${brk ? 'Break' : 'Focus timer'}, ${text}${paused ? ', paused' : ''}. Open`}
        hitSlop={6}
        style={st.pill}
      >
        <Glyph name={paused ? 'pause' : 'timer'} size={14} color={brk ? fx.mint : look.sun} strokeWidth={2.2} />
        <Text style={st.pillText}>{text}</Text>
      </PressScale>
    </View>
  );
}

const st = StyleSheet.create({
  page: { backgroundColor: look.night, zIndex: 50, elevation: 50 },
  pad: { paddingHorizontal: 20 },
  topb: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  calls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  callsText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.7)' },
  h1: { marginTop: 18, textAlign: 'center', fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: '#FFFFFF' },
  ringWrap: { alignItems: 'center', marginTop: 44 },
  hero: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  ringMeta: { marginTop: 8, maxWidth: 190, textAlign: 'center', fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: fx.dim },
  mates: { marginTop: 30, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  matesText: { flexShrink: 1, fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.85)' },
  phone: {
    marginTop: 22,
    borderRadius: 24,
    backgroundColor: fx.glass07,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  phoneTile: { width: 40, height: 40, borderRadius: 13, backgroundColor: fx.glass08, alignItems: 'center', justifyContent: 'center' },
  phoneText: { flex: 1, gap: 1 },
  phoneBig: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  phoneSmall: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: fx.dim },
  pinAgain: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: fx.glass10, alignItems: 'center', justifyContent: 'center' },
  pinAgainText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: '#FFFFFF' },
  bottom: { position: 'absolute', left: 20, right: 20, alignItems: 'center', gap: 10 },
  stretch: { alignSelf: 'stretch' },
  pauseBtn: {
    height: 56,
    borderRadius: 28,
    backgroundColor: fx.glass10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pauseText: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  breathBox: { width: 250, height: 250, alignSelf: 'center', marginTop: 26 },
  breath: { position: 'absolute', top: 26, left: 26, right: 26, bottom: 26, borderRadius: 999, overflow: 'hidden' },
  breathLabel: { position: 'absolute', top: 70, left: 0, right: 0, alignItems: 'center' },
  breathText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: fx.mint },
  breathOver: { position: 'absolute', top: 0 },
  tips: { marginTop: 26, flexDirection: 'row', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  nextCard: {
    marginTop: 20,
    borderRadius: 24,
    backgroundColor: fx.glass07,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  nextTile: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(255,205,77,0.14)' },
  nextText: { flex: 1, gap: 1 },
  nextBig: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  quietRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: -4 },
  pillWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 50, elevation: 50 },
  pill: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    backgroundColor: look.navy,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    boxShadow: '0 8px 18px rgba(30,34,87,0.3)',
  },
  pillText: { fontFamily: font.semiBold, fontSize: 13, lineHeight: 17, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
});
