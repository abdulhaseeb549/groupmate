import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { AppBlock } from '../../../modules/app-block';
import { FocusLock, PinState } from '../../../modules/focus-lock';
import { useAuth } from '../../../state/AuthProvider';
import { focusIsLive, setFocusView } from '../../../state/focus';
import { RoomPayload, useFocusRoom } from '../../../state/focusRoom';
import {
  closeFocusRoute,
  closeTimer,
  flushFocusOutbox,
  focusedMs,
  FocusRoute,
  getFocusRoutes,
  getTimerSession,
  openFocusRoute,
  restoreTimer,
  setTimerView,
  showTimer,
  tickTimer,
  timerDndPref,
  timerIsLive,
  TimerSession,
  useFocusRoutes,
  useTimerSession,
} from '../../../state/focusTimer';
import { useHardwareBackHandler } from '../../../utils/hardwareBack';
import { cancelAccess } from '../../../state/appBlock';
import { AccessScreen, AppsScreen, PausedScreen } from './AppBlockScreens';
import { FocusBoardScreen } from './FocusBoardScreen';
import { FocusRoom } from './FocusRoom';
import { ScreenTimeScreen } from './ScreenTimeScreen';
import { TimerDone } from './TimerDone';
import { TimerPill, TimerRun } from './TimerRun';
import { TimerStart } from './TimerStart';

/**
 * The focus timer over the whole app (mounted after FocusLayer in App.tsx):
 * TStart, the running session (TTimer / TBreak, or a pill when minimised),
 * TDone, and the class room (QRoom) and board (QBoard) opened from them or
 * from the class page, and screen time (SToday / SWeek) from TDone.
 * App pausing (part 3): the apps to pause (XApps), the disclosure before
 * Usage access and Display over other apps (XAccess), and the paused screen (XPaused) a paused app
 * brings up when the student opens it during focus.
 *
 * Time always comes from the stored timestamps; the 1 s tick only redraws
 * and moves the session on when a phase ends while the app is open.
 */
export function FocusTimerLayer() {
  const s = useTimerSession();
  const routes = useFocusRoutes();
  const { session: auth, profile } = useAuth();
  const userId = auth?.user.id ?? null;
  const [now, setNow] = useState(() => Date.now());
  const [pin, setPin] = useState<PinState>(() => FocusLock.pinState());
  const [dnd, setDnd] = useState(false);
  const live = !!s && s.endedAt === null;

  useEffect(() => {
    void restoreTimer().then(showPausedApp);
  }, []);

  useEffect(() => {
    if (!live) return;
    const tick = () => {
      const t = Date.now();
      tickTimer(t);
      setNow(t);
      setPin(FocusLock.pinState());
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [live]);

  // Back in the app: catch up at once, and send rows that waited offline.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      tickTimer();
      setNow(Date.now());
      void flushFocusOutbox();
      showPausedApp();
    });
    return () => sub.remove();
  }, []);

  const locked = !!s?.phoneLocked;
  useEffect(() => {
    if (!locked) {
      setDnd(false);
      return;
    }
    let alive = true;
    void timerDndPref().then((v) => alive && setDnd(v));
    return () => {
      alive = false;
    };
  }, [locked]);

  // In the class room while the timer counts: name, face and minutes only.
  const payload = useMemo<RoomPayload | null>(() => (live && s?.spaceId ? roomPayload(s, profile) : null), [live, s, profile]);
  const room = useFocusRoom(s?.spaceId ?? null, userId, payload);

  const stateRef = useRef({ s, routes });
  stateRef.current = { s, routes };
  const onBack = useCallback(() => {
    const { s: cur, routes: open } = stateRef.current;
    if (open.length > 0) closeFocusRoute();
    else if (cur && cur.endedAt !== null) closeTimer();
    else if (cur) setTimerView('mini');
  }, []);
  useHardwareBackHandler(onBack, routes.length > 0 || (!!s && s.view === 'full'));

  const top = routes.length > 0 ? routes[routes.length - 1] : null;
  return (
    <>
      {s && s.view === 'full' ? live ? <TimerRun s={s} now={now} room={room} pin={pin} dnd={dnd} /> : <TimerDone s={s} /> : null}
      {s && live && s.view === 'mini' && !top ? <TimerPill s={s} now={now} /> : null}
      {top ? <RouteView route={top} /> : null}
    </>
  );
}

/**
 * Back in front: restarts the pausing if the session needs it (a setting
 * turned on mid-session, or Android stopped it), and if a paused app sent the
 * student here (AppBlockWatch), its paused screen over the timer (XPaused).
 */
function showPausedApp() {
  AppBlock.refresh();
  const hit = AppBlock.takeBlocked();
  if (!hit || !timerIsLive()) return;
  const open = getFocusRoutes();
  if (open.length > 0 && open[open.length - 1].name === 'paused') closeFocusRoute();
  openFocusRoute({ name: 'paused', pkg: hit.pkg, kind: hit.kind });
}

function RouteView({ route }: { route: FocusRoute }) {
  if (route.name === 'start') return <TimerStart onClose={closeFocusRoute} />;
  if (route.name === 'apps') return <AppsScreen onClose={closeFocusRoute} />;
  if (route.name === 'access') return <AccessScreen onBack={cancelAccess} />;
  if (route.name === 'paused') return <PausedScreen pkg={route.pkg} kind={route.kind} />;
  if (route.name === 'screen') return <ScreenTimeScreen tab={route.tab} onClose={closeFocusRoute} />;
  if (route.name === 'room') return <FocusRoom spaceId={route.spaceId} spaceName={route.spaceName} onClose={closeFocusRoute} />;
  return <FocusBoardScreen spaceId={route.spaceId} spaceName={route.spaceName} onClose={closeFocusRoute} />;
}

/**
 * What classmates see. `at` is a moment fixed by the session (not the
 * clock), so the payload only changes when the session does; each phone
 * adds the time since `at` itself.
 */
function roomPayload(s: TimerSession, profile: { fullName: string; initials: string; avatarBg: string; avatarFg: string } | null): RoomPayload {
  const paused = s.pausedAt !== null;
  const at = paused ? (s.pausedAt as number) : s.phase === 'focus' ? s.phaseStartedAt + s.phasePausedMs : s.phaseStartedAt;
  const lenMs = s.phaseEndsAt === null ? null : s.phaseEndsAt - s.phaseStartedAt - s.phasePausedMs;
  return {
    v: 1,
    name: profile?.fullName?.trim() || 'Classmate',
    initials: profile?.initials || '?',
    bg: profile?.avatarBg || '#ECEBFF',
    fg: profile?.avatarFg || '#3F44B8',
    mode: s.plan.mode,
    phase: s.phase === 'focus' ? 'focus' : 'break',
    paused,
    focusedMs: focusedMs(s, at),
    at,
    endsAt: s.phaseEndsAt,
    lenMs,
  };
}

/** The running timer if there is one, else the focus set-up (the Focus tab's design, as an overlay). */
export function openFocusStart() {
  if (timerIsLive()) {
    showTimer();
    return;
  }
  if (focusIsLive()) {
    setFocusView('full');
    return;
  }
  if (getTimerSession()) closeTimer();
  openFocusRoute({ name: 'start' });
}
