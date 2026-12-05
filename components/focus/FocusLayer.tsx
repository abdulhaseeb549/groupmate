import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FocusLock, PinState } from '../../modules/focus-lock';
import {
  closeFocus,
  completeFocus,
  endFocusEarly,
  FocusRun,
  focusedMs,
  mmss,
  pauseFocus,
  relockFocus,
  remainingMs,
  restoreFocus,
  resumeFocus,
  setFocusView,
  useFocusRun,
} from '../../state/focus';
import { packApi, Pack } from '../../state/studyPack';
import { loadFocusPrefs } from '../../state/studyAlarm';
import { useHardwareBackHandler } from '../../utils/hardwareBack';
import { PressScale, Rise } from '../home/homeMotion';
import { look } from '../../theme';
import { font, Icon, LockBadge, night, NightBackdrop, NightChip, QuietButton, SunButton } from './parts';

/**
 * Focus mode over the whole app (mounted last in App.tsx):
 * - `full`: board BFocus, the timer.
 * - `mini`: a small timer pill at the top while the student studies in the
 *   pack or anywhere else; tap it for the timer.
 * - `away`: what the student sees when they try to leave (Back on the timer,
 *   coming back to the app, or leaving the pin): "Focus is on · 18 min left
 *   · End early". Replaces board BBlocked, which paused single apps — that
 *   needs the Accessibility API, which Google Play restricts.
 */
export function FocusLayer() {
  const run = useFocusRun();
  const [now, setNow] = useState(() => Date.now());
  const [pin, setPin] = useState<PinState>(() => FocusLock.pinState());
  const lastPin = useRef<PinState>(pin);
  const backgroundAt = useRef<number | null>(null);
  const live = !!run && run.finishedAt === null;
  const runRef = useRef<FocusRun | null>(run);
  runRef.current = run;

  useEffect(() => {
    void restoreFocus();
  }, []);

  // One tick a second while a run counts: the clock, the end, the pin.
  useEffect(() => {
    if (!live) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const r = runRef.current;
      if (r && r.finishedAt === null && r.pausedAt === null && remainingMs(r, t) <= 0) completeFocus();
      const p = FocusLock.pinState();
      if (lastPin.current !== 'none' && p === 'none' && r && r.finishedAt === null && r.view !== 'away') setFocusView('away');
      lastPin.current = p;
      setPin(p);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [live]);

  // Coming back to the app during a run shows "Focus is on".
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundAt.current = Date.now();
        return;
      }
      if (state !== 'active') return;
      const left = backgroundAt.current;
      backgroundAt.current = null;
      const r = runRef.current;
      if (!r || r.finishedAt !== null) return;
      if (left !== null && Date.now() - left >= 2000) setFocusView('away');
      if (remainingMs(r) <= 0 && r.pausedAt === null) completeFocus();
    });
    return () => sub.remove();
  }, []);

  const onBack = useCallback(() => {
    const r = runRef.current;
    if (!r) return;
    if (r.finishedAt !== null) closeFocus();
    else setFocusView(r.view === 'full' ? 'away' : 'full');
  }, []);
  useHardwareBackHandler(onBack, !!run && run.view !== 'mini');

  if (!run) return null;
  if (run.view === 'mini') return <FocusPill run={run} now={now} />;
  if (run.view === 'away') return <AwayScreen run={run} now={now} />;
  return <FocusScreen run={run} now={now} pin={pin} />;
}

// ---------------------------------------------------------------------------
// BFocus
// ---------------------------------------------------------------------------

const RING = 232;
const STROKE = 14;
const R = (RING - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

type PartChip = { key: string; label: string; state: 'done' | 'now' | 'later' };

function packChips(pack: Pack): PartChip[] {
  const chips: { key: string; label: string; done: boolean }[] = [
    { key: 'notes', label: 'Notes', done: !!pack.notesDoneAt },
    { key: 'mcq', label: pack.mcqTotal ? `MCQs · ${pack.mcqTotal}` : 'MCQs', done: pack.mcqScore !== null },
  ];
  if (pack.writtenQuizId || (pack.writtenCount ?? 0) > 0 || pack.writtenTotal) {
    chips.push({ key: 'written', label: 'Written', done: pack.writtenMarks !== null });
  }
  const firstOpen = chips.findIndex((c) => !c.done);
  return chips.map((c, i) => ({ key: c.key, label: c.label, state: c.done ? 'done' : i === firstOpen ? 'now' : 'later' }));
}

function FocusScreen({ run, now, pin }: { run: FocusRun; now: number; pin: PinState }) {
  const insets = useSafeAreaInsets();
  const done = run.finishedAt !== null;
  const paused = run.pausedAt !== null;
  const total = run.plannedMinutes * 60_000;
  const left = remainingMs(run, now);
  const fraction = done ? 1 : Math.min(1, Math.max(0, 1 - left / total));
  const [pack, setPack] = useState<Pack | null>(null);
  const [dnd, setDnd] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadFocusPrefs().then((p) => alive && setDnd(p.dnd && FocusLock.hasDndAccess()));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!run.packId) return;
    let alive = true;
    packApi
      .get(run.packId)
      .then((out) => alive && out.ok && setPack(out.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [run.packId]);

  const chips = pack ? packChips(pack) : [];
  const pinned = pin !== 'none';
  const focusedMin = Math.max(1, Math.round(focusedMs(run, now) / 60_000));

  return (
    <View style={[StyleSheet.absoluteFill, s.page]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <NightBackdrop glow={night.glowFocus} y={0.34} />
      <View style={[s.pad, { paddingTop: insets.top + 20 }]}>
        <View style={s.topb}>
          <View style={s.onPill}>
            <Icon name="lock" size={14} color={look.sun} strokeWidth={2.2} />
            <Text style={s.onText}>{done ? 'Focus done' : 'Focus on'}</Text>
          </View>
          <View style={s.calls}>
            <Icon name="phone" size={15} color={night.mint} />
            <Text style={s.callsText}>Calls allowed</Text>
          </View>
        </View>

        <Rise>
          <View style={s.ringWrap}>
            <Svg width={RING} height={RING} style={{ transform: [{ rotate: '-90deg' }] }}>
              <Circle cx={RING / 2} cy={RING / 2} r={R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={STROKE} />
              {fraction > 0 ? (
                <Circle
                  cx={RING / 2}
                  cy={RING / 2}
                  r={R}
                  fill="none"
                  stroke={look.sun}
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  strokeDasharray={`${CIRC} ${CIRC}`}
                  strokeDashoffset={CIRC * (1 - fraction)}
                />
              ) : null}
            </Svg>
            <View style={s.ringIn}>
              <Text
                style={s.time}
                accessibilityRole="timer"
                accessibilityLabel={done ? 'Done' : `${Math.ceil(left / 60_000)} minutes left`}
              >
                {done ? 'Done' : mmss(left)}
              </Text>
              <Text style={s.of}>
                {done ? `${focusedMin} min focused` : paused ? 'Paused' : `left of ${run.plannedMinutes} min`}
              </Text>
              {done ? null : (
                <PressScale
                  onPress={paused ? resumeFocus : pauseFocus}
                  accessibilityRole="button"
                  accessibilityLabel={paused ? 'Go on' : 'Pause'}
                  hitSlop={8}
                  style={s.pause}
                >
                  <Icon name={paused ? 'play' : 'pause'} size={14} color="#FFFFFF" strokeWidth={2.4} />
                  <Text style={s.pauseText}>{paused ? 'Go on' : 'Pause'}</Text>
                </PressScale>
              )}
            </View>
          </View>
        </Rise>

        {chips.length > 0 ? (
          <View style={s.chips}>
            {chips.map((c) => (
              <NightChip
                key={c.key}
                height={32}
                bg={c.state === 'now' ? '#FFFFFF' : c.state === 'done' ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.06)'}
                fg={c.state === 'now' ? look.navy : c.state === 'done' ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.45)'}
                leading={c.state === 'done' ? <Icon name="check" size={11} color={night.mint} strokeWidth={3.4} /> : undefined}
              >
                {c.label}
              </NightChip>
            ))}
          </View>
        ) : (
          <Text style={s.title} numberOfLines={2}>
            {run.title}
          </Text>
        )}

        {FocusLock.available && !done ? <PhoneCard pinned={pinned} dnd={dnd} /> : null}
      </View>

      <View style={[s.bottom, { bottom: insets.bottom + 34 }]}>
        <SunButton label={done ? 'Finish' : 'Keep studying'} arrow={!done} onPress={() => (done ? closeFocus() : setFocusView('mini'))} />
        {done ? (
          <View style={s.quietSpace} />
        ) : (
          <QuietButton label="Hold to end early" onLongPress={endFocusEarly} accessibilityHint="Ends focus now" />
        )}
      </View>
    </View>
  );
}

/** BFocus's "5 apps paused" card, for what this phone can really do: the pin and Do Not Disturb. */
function PhoneCard({ pinned, dnd }: { pinned: boolean; dnd: boolean }) {
  const tiles = (
    <View style={s.tiles}>
      <View style={s.tile}>
        <Icon name="pin" size={22} color="rgba(255,255,255,0.55)" strokeWidth={1.9} />
        {pinned ? <LockBadge /> : null}
      </View>
      {dnd ? (
        <View style={s.tile}>
          <Icon name="moon" size={22} color="rgba(255,255,255,0.55)" strokeWidth={1.9} />
          <LockBadge />
        </View>
      ) : null}
    </View>
  );
  if (!pinned) {
    return (
      <PressScale onPress={relockFocus} accessibilityRole="button" accessibilityLabel="Pin GroupMate" style={s.phone}>
        {tiles}
        <View style={s.phoneText}>
          <Text style={s.phoneBig}>Pin GroupMate</Text>
          {dnd ? <Text style={s.phoneSmall}>Do Not Disturb on</Text> : null}
        </View>
        <Icon name="arrow" size={18} color="rgba(255,255,255,0.7)" />
      </PressScale>
    );
  }
  return (
    <View style={s.phone} accessible accessibilityLabel={`Phone pinned${dnd ? ', Do Not Disturb on' : ''}`}>
      {tiles}
      <View style={s.phoneText}>
        <Text style={s.phoneBig}>Phone pinned</Text>
        {dnd ? <Text style={s.phoneSmall}>Do Not Disturb on</Text> : null}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// "Focus is on" (replaces BBlocked)
// ---------------------------------------------------------------------------

function AwayScreen({ run, now }: { run: FocusRun; now: number }) {
  const insets = useSafeAreaInsets();
  const minutes = Math.max(1, Math.ceil(remainingMs(run, now) / 60_000));
  return (
    <View style={[StyleSheet.absoluteFill, s.page]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <NightBackdrop />
      <Rise style={[s.away, { paddingTop: insets.top + 190 }]}>
        <View style={s.lockTile}>
          <Icon name="lock" size={34} color={look.sun} strokeWidth={2} />
        </View>
        <Text style={s.awayTitle} accessibilityRole="header">
          Focus is on
        </Text>
        <View style={s.leftPill} accessibilityLabel={`${minutes} minutes left`}>
          <Text style={s.leftNum}>{minutes}</Text>
          <Text style={s.leftText}>min left</Text>
        </View>
      </Rise>
      <View style={[s.bottom, { bottom: insets.bottom + 34 }]}>
        <SunButton
          label="Back to study"
          onPress={() => {
            setFocusView('full');
            relockFocus();
          }}
        />
        <QuietButton label="End early" onPress={endFocusEarly} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// The pill while studying
// ---------------------------------------------------------------------------

function FocusPill({ run, now }: { run: FocusRun; now: number }) {
  const insets = useSafeAreaInsets();
  const paused = run.pausedAt !== null;
  const left = remainingMs(run, now);
  return (
    <View style={[s.pillWrap, { top: insets.top + 6 }]} pointerEvents="box-none">
      <Pressable
        onPress={() => setFocusView('full')}
        accessibilityRole="button"
        accessibilityLabel={`Focus, ${Math.ceil(left / 60_000)} minutes left${paused ? ', paused' : ''}. Open`}
        hitSlop={6}
        style={({ pressed }) => [s.pill, pressed && { opacity: 0.85 }]}
      >
        <Icon name={paused ? 'pause' : 'lock'} size={13} color={look.sun} strokeWidth={2.4} />
        <Text style={s.pillText}>{mmss(left)}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  page: { backgroundColor: look.night, zIndex: 50, elevation: 50 },
  pad: { paddingHorizontal: 20 },
  topb: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  onPill: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  onText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: '#FFFFFF' },
  calls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  callsText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.7)' },
  ringWrap: { width: RING, height: RING, marginTop: 34, alignSelf: 'center' },
  ringIn: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  time: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  of: { marginTop: 4, fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.7)' },
  pause: {
    marginTop: 14,
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pauseText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.85)' },
  chips: { marginTop: 28, flexDirection: 'row', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  title: {
    marginTop: 28,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.85)',
  },
  phone: {
    marginTop: 26,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneText: { flex: 1, alignItems: 'flex-end', gap: 1 },
  phoneBig: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  phoneSmall: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.65)' },
  bottom: { position: 'absolute', left: 20, right: 20, alignItems: 'center', gap: 6 },
  quietSpace: { height: 48 },
  away: { alignItems: 'center', paddingHorizontal: 28 },
  lockTile: {
    width: 76,
    height: 76,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  awayTitle: {
    marginTop: 26,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  leftPill: {
    marginTop: 16,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  leftNum: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: look.sun, fontVariant: ['tabular-nums'] },
  leftText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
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
