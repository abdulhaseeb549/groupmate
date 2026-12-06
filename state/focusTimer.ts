import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Crypto from 'expo-crypto';
import { supabase } from '../lib/supabase';
import { AppBlock, BlockKind } from '../modules/app-block';
import { FocusLock } from '../modules/focus-lock';
import { loadFocusPrefs } from './studyAlarm';

/**
 * The focus timer (boards TStart → TTimer → TBreak → TDone): Pomodoro,
 * Timer or Stopwatch, alone or in a class focus room (QRoom).
 *
 * Time is never counted by a ticking number. A session keeps timestamps
 * (when it started, when the current phase started and ends, how long it
 * was paused) and every screen works the time out from them, so it stays
 * right after the app is backgrounded or killed. The session is kept in
 * AsyncStorage and brought back on launch; phases that ended while the
 * app was closed are walked through on the way back (`advance`).
 *
 * Every phase end that is still to come has its own local notification,
 * scheduled at its end time, so a phone with the app closed still rings
 * for "Break time" and "Back to focus". Pause, Stop, Skip and +5 min
 * cancel them and schedule them again.
 *
 * A finished session of a minute or more becomes one `focus_sessions` row
 * (migration 0039). Rows that could not be sent wait in a small outbox on
 * the phone and go out on the next launch.
 *
 * Only one focus can run at a time: focus mode (state/focus.ts, started
 * from a pack or the study alarm) asks `timerIsLive()` before it starts.
 */

export type TimerMode = 'pomodoro' | 'timer' | 'stopwatch';
/** focus, a short break, or the long break after every 4th round. */
export type TimerPhase = 'focus' | 'short' | 'long';

export type TimerPlan = {
  mode: TimerMode;
  /** Pomodoro: one round's focus. Timer: the whole length. Stopwatch: unused. */
  focusMin: number;
  breakMin: number;
  longBreakMin: number;
  /** Pomodoro only; 1 otherwise. */
  rounds: number;
  subject: string | null;
};

export type TimerPause = { at: string; seconds: number };

export type SaveState = 'saving' | 'saved' | 'queued' | 'skipped';

export type TimerSession = {
  /** Also the focus_sessions row id, so a retried save never makes two rows. */
  id: string;
  plan: TimerPlan;
  /** The class focus room this session is in (presence `focus:<id>`). */
  spaceId: string | null;
  spaceName: string | null;
  /** ms since epoch. */
  startedAt: number;
  /** 1-based. */
  round: number;
  phase: TimerPhase;
  phaseStartedAt: number;
  /** When the current phase ends; moves later by each pause. Null for the stopwatch. */
  phaseEndsAt: number | null;
  /** Set while paused. */
  pausedAt: number | null;
  /** Finished pauses in the current phase, ms. */
  phasePausedMs: number;
  /** Focus from the phases already over, ms. */
  bankedMs: number;
  roundsDone: number;
  pauses: TimerPause[];
  /** Set when it is over: TDone shows until Done. */
  endedAt: number | null;
  stoppedEarly: boolean;
  /** This session pinned the phone / turned on Do Not Disturb, so it puts them back. */
  phoneLocked: boolean;
  view: 'full' | 'mini';
  save: SaveState | null;
  // App pausing (part 3). Optional: sessions saved by older builds have none.
  /** Apps paused whole while the session runs. */
  blockApps?: string[];
  /** Instagram / YouTube: only Reels and Shorts paused. */
  blockReels?: string[];
  /** Strict mode: no pause, no ending early, no 2-minute opens. */
  strict?: boolean;
  /** Different paused apps opened, read when the session ends (TDone's "N apps opened"). */
  blockTried?: number | null;
};

/** Screens drawn over the app by FocusTimerLayer (besides the running session). */
export type FocusRoute =
  | { name: 'start' }
  | { name: 'room'; spaceId: string; spaceName: string }
  | { name: 'board'; spaceId: string; spaceName: string }
  | { name: 'screen'; tab?: 'today' | 'week' }
  | { name: 'apps' }
  | { name: 'access' }
  | { name: 'paused'; pkg: string; kind: BlockKind };

export const MAX_FOCUS_MS = 12 * 3_600_000;
const MIN_SAVE_MS = 60_000;

export const POMODORO_FOCUS = [15, 20, 25, 30, 45, 50, 60, 90];
export const POMODORO_BREAK = [5, 10, 15, 20];
export const TIMER_LENGTHS = [25, 45, 60, 90];
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 8;

export const DEFAULT_PLAN: TimerPlan = {
  mode: 'pomodoro',
  focusMin: 25,
  breakMin: 5,
  longBreakMin: 15,
  rounds: 4,
  subject: null,
};

/** Network writes, swapped out by the web preview (dev/focusTimerFixtures.tsx). */
export const focusTimerDevOverrides: { noNetwork?: boolean } = {};

const STORE_KEY = 'groupmate:focusTimer';
const PREFS_KEY = 'groupmate:focusTimerPrefs';
const OUTBOX_KEY = 'groupmate:focusTimerOutbox';
const NOTIF_PREFIX = 'focus-timer:';
export const FOCUS_TIMER_CHANNEL = 'focus-timer';

// ---------------------------------------------------------------------------
// The store: the session and the screens over the app
// ---------------------------------------------------------------------------

let session: TimerSession | null = null;
let routes: FocusRoute[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

function setSession(next: TimerSession | null, persist = true) {
  session = next;
  emit();
  syncBlocking(next);
  if (!persist || focusTimerDevOverrides.noNetwork) return;
  if (next) void AsyncStorage.setItem(STORE_KEY, JSON.stringify({ ...next, view: 'full' })).catch(() => {});
  else void AsyncStorage.removeItem(STORE_KEY).catch(() => {});
}

export function getTimerSession(): TimerSession | null {
  return session;
}

export function useTimerSession(): TimerSession | null {
  return useSyncExternalStore(subscribe, getTimerSession, getTimerSession);
}

export function getFocusRoutes(): FocusRoute[] {
  return routes;
}

function getRoutes(): FocusRoute[] {
  return routes;
}

export function useFocusRoutes(): FocusRoute[] {
  return useSyncExternalStore(subscribe, getRoutes, getRoutes);
}

export function openFocusRoute(route: FocusRoute) {
  routes = [...routes, route];
  emit();
}

export function closeFocusRoute() {
  if (routes.length === 0) return;
  routes = routes.slice(0, -1);
  emit();
}

function clearRoutes() {
  if (routes.length === 0) return;
  routes = [];
  emit();
}

/** A timer that is still counting (not on TDone). */
export function timerIsLive(): boolean {
  return !!session && session.endedAt === null;
}

/** Brings the running timer to the front (focus mode calls this instead of starting a second focus). */
export function showTimer() {
  clearRoutes();
  if (session && session.view !== 'full') setSession({ ...session, view: 'full' }, false);
}

export function setTimerView(view: 'full' | 'mini') {
  if (session && session.view !== view) setSession({ ...session, view }, false);
}

/** The phone was pinned (or Do Not Disturb turned on) by this timer, and must be given back. */
export function timerHoldsPhone(): boolean {
  return !!session && session.endedAt === null && session.phoneLocked;
}

// ---------------------------------------------------------------------------
// Time (pure)
// ---------------------------------------------------------------------------

export function phaseLenMs(plan: TimerPlan, phase: TimerPhase): number {
  const min = phase === 'focus' ? plan.focusMin : phase === 'long' ? plan.longBreakMin : plan.breakMin;
  return Math.max(1, min) * 60_000;
}

/** The break after `round` (1-based): long after every 4th round. */
export function breakAfter(round: number): TimerPhase {
  return round % 4 === 0 ? 'long' : 'short';
}

/** Time in the current phase, pauses left out. */
export function phaseElapsedMs(s: TimerSession, now: number = Date.now()): number {
  const until = s.endedAt ?? s.pausedAt ?? now;
  return Math.max(0, until - s.phaseStartedAt - s.phasePausedMs);
}

/** Left in the current phase; null for the stopwatch. */
export function remainingMs(s: TimerSession, now: number = Date.now()): number | null {
  if (s.phaseEndsAt === null) return null;
  const at = s.pausedAt ?? now;
  return Math.max(0, s.phaseEndsAt - at);
}

/** Focus so far: the finished focus phases plus the one running. */
export function focusedMs(s: TimerSession, now: number = Date.now()): number {
  if (s.endedAt !== null || s.phase !== 'focus') return s.bankedMs;
  const run = phaseElapsedMs(s, now);
  const cap = s.phaseEndsAt === null ? MAX_FOCUS_MS : phaseLenMs(s.plan, 'focus');
  return Math.min(MAX_FOCUS_MS, s.bankedMs + Math.min(run, cap));
}

/** How full the ring is, 0-1. The stopwatch's ring fills once an hour. */
export function phaseFraction(s: TimerSession, now: number = Date.now()): number {
  if (s.endedAt !== null) return 1;
  if (s.phaseEndsAt === null) return (phaseElapsedMs(s, now) % 3_600_000) / 3_600_000;
  const len = s.phaseEndsAt - s.phaseStartedAt - s.phasePausedMs;
  const left = remainingMs(s, now) ?? 0;
  return len > 0 ? Math.min(1, Math.max(0, 1 - left / len)) : 1;
}

/** Minutes the plan asks for (the TStart hero), breaks between rounds included. Null for the stopwatch. */
export function planLengthMin(plan: TimerPlan): number | null {
  if (plan.mode === 'stopwatch') return null;
  if (plan.mode === 'timer') return plan.focusMin;
  let total = plan.rounds * plan.focusMin;
  for (let r = 1; r < plan.rounds; r += 1) total += breakAfter(r) === 'long' ? plan.longBreakMin : plan.breakMin;
  return total;
}

/** The focus minutes the plan asks for (stored as planned_minutes). */
export function plannedFocusMin(plan: TimerPlan): number | null {
  if (plan.mode === 'stopwatch') return null;
  return plan.mode === 'timer' ? plan.focusMin : plan.rounds * plan.focusMin;
}

/** The plan as bar segments: each phase with its minutes. */
export function planSegments(plan: TimerPlan): { phase: TimerPhase; min: number }[] {
  if (plan.mode !== 'pomodoro') return [];
  const out: { phase: TimerPhase; min: number }[] = [];
  for (let r = 1; r <= plan.rounds; r += 1) {
    out.push({ phase: 'focus', min: plan.focusMin });
    if (r < plan.rounds) {
      const b = breakAfter(r);
      out.push({ phase: b, min: b === 'long' ? plan.longBreakMin : plan.breakMin });
    }
  }
  return out;
}

/**
 * Walks the session forward to `now`: each phase whose end has passed
 * hands over to the next (focus → break → next round), until the last
 * focus ends the session. Paused or finished sessions stay as they are.
 */
export function advance(s: TimerSession, now: number = Date.now()): TimerSession {
  let x = s;
  for (let guard = 0; guard < 64 && x.endedAt === null && x.pausedAt === null; guard += 1) {
    if (x.phaseEndsAt === null) {
      // Stopwatch: ends itself at 12 h.
      const left = MAX_FOCUS_MS - x.bankedMs - phaseElapsedMs(x, now);
      if (left <= 0) {
        const at = now + left;
        x = { ...x, bankedMs: MAX_FOCUS_MS, endedAt: at, stoppedEarly: false };
      }
      break;
    }
    if (now < x.phaseEndsAt) break;
    const at = x.phaseEndsAt;
    if (x.phase === 'focus') {
      const done = Math.min(phaseLenMs(x.plan, 'focus'), Math.max(0, at - x.phaseStartedAt - x.phasePausedMs));
      const bankedMs = Math.min(MAX_FOCUS_MS, x.bankedMs + done);
      const roundsDone = x.roundsDone + 1;
      if (x.plan.mode !== 'pomodoro' || x.round >= x.plan.rounds) {
        x = { ...x, bankedMs, roundsDone, endedAt: at, stoppedEarly: false };
        break;
      }
      const phase = breakAfter(x.round);
      x = { ...x, bankedMs, roundsDone, phase, phaseStartedAt: at, phasePausedMs: 0, phaseEndsAt: at + phaseLenMs(x.plan, phase) };
    } else {
      x = {
        ...x,
        round: x.round + 1,
        phase: 'focus',
        phaseStartedAt: at,
        phasePausedMs: 0,
        phaseEndsAt: at + phaseLenMs(x.plan, 'focus'),
      };
    }
  }
  return x;
}

/**
 * When the whole session ends if nothing changes: the current phase's end
 * plus the phases still to come. Null for the stopwatch and while paused
 * (no end is known).
 */
export function sessionEndsAt(s: TimerSession): number | null {
  if (s.endedAt !== null) return s.endedAt;
  if (s.phaseEndsAt === null || s.pausedAt !== null) return null;
  let end = s.phaseEndsAt;
  if (s.plan.mode === 'pomodoro') {
    const focus = phaseLenMs(s.plan, 'focus');
    if (s.phase === 'focus') {
      for (let r = s.round; r < s.plan.rounds; r += 1) end += phaseLenMs(s.plan, breakAfter(r)) + focus;
    } else {
      for (let r = s.round + 1; r <= s.plan.rounds; r += 1) {
        end += focus;
        if (r < s.plan.rounds) end += phaseLenMs(s.plan, breakAfter(r));
      }
    }
  }
  return end;
}

// ---------------------------------------------------------------------------
// App pausing (part 3): the native service pauses the picked apps till the
// session's end. Every change to the session (start, pause, skip, +5 min,
// end) moves that end; the stopwatch and a pause get the 12 h cap.
// ---------------------------------------------------------------------------

/** The apps this session pauses, whole or Reels only (no repeats). */
export function blockedPkgs(s: TimerSession): string[] {
  return [...new Set([...(s.blockReels ?? []), ...(s.blockApps ?? [])])];
}

/** Till when the apps stay paused. Fixed while nothing changes, so the service is told once per change. */
export function blockUntil(s: TimerSession): number {
  const end = sessionEndsAt(s);
  if (end !== null) return end + 5_000;
  if (s.pausedAt !== null) return s.pausedAt + MAX_FOCUS_MS;
  // Stopwatch: it stops itself when 12 h of focus is reached.
  return s.phaseStartedAt + s.phasePausedMs + (MAX_FOCUS_MS - s.bankedMs);
}

let blockKey = '';

/** Tells the service what to pause; `reset` for a new session (its count starts at 0). */
function syncBlocking(s: TimerSession | null, reset = false) {
  if (!AppBlock.available) return;
  const pkgs = s ? blockedPkgs(s) : [];
  if (!s || s.endedAt !== null || pkgs.length === 0) {
    if (blockKey !== 'off') {
      blockKey = 'off';
      AppBlock.stop();
    }
    return;
  }
  const until = blockUntil(s);
  const key = [s.id, Math.round(until / 1000), pkgs.join(','), s.strict ? 1 : 0].join('|');
  if (key === blockKey && !reset) return;
  blockKey = key;
  AppBlock.set(until, s.blockApps ?? [], s.blockReels ?? [], !!s.strict, reset);
}

// ---------------------------------------------------------------------------
// Words and clocks
// ---------------------------------------------------------------------------

/** 18:46, or 1:05:12 past an hour. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** The stopwatch counts up, so it shows whole seconds passed (floor), not left (ceil). */
export function upClockText(ms: number): string {
  return clockText(Math.floor(Math.max(0, ms) / 1000) * 1000);
}

/** "1 h 55 m", "45 m", "0 m". */
export function hm(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} m`;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')} m`;
}

/** "8:52 PM" */
export function wallClock(at: number): string {
  const d = new Date(at);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

export function modeLabel(mode: TimerMode): string {
  return mode === 'pomodoro' ? 'Pomodoro' : mode === 'timer' ? 'Timer' : 'Stopwatch';
}

// ---------------------------------------------------------------------------
// The phone: notifications, pinning, Do Not Disturb
// ---------------------------------------------------------------------------

type Ping = { at: number; title: string; body: string };

/** Every phase end still to come, with what the notification says. */
export function upcomingPings(s: TimerSession, now: number = Date.now()): Ping[] {
  if (s.endedAt !== null || s.pausedAt !== null || s.phaseEndsAt === null) return [];
  const out: Ping[] = [];
  let x = s;
  for (let i = 0; i < 40 && x.endedAt === null && x.phaseEndsAt !== null; i += 1) {
    const at = x.phaseEndsAt;
    const next = advance(x, at);
    if (next.endedAt !== null) {
      const min = Math.round(next.bankedMs / 60_000);
      if (x.plan.mode === 'pomodoro') {
        out.push({ at, title: 'Session done', body: `${next.roundsDone} ${next.roundsDone === 1 ? 'round' : 'rounds'} · ${min} min focused` });
      } else {
        out.push({ at, title: "Time's up", body: `${min} min focused` });
      }
    } else if (next.phase !== 'focus') {
      const len = Math.round(phaseLenMs(next.plan, next.phase) / 60_000);
      out.push({
        at,
        title: next.phase === 'long' ? 'Long break' : 'Break time',
        body: `Round ${next.round} done. Rest ${len} min.`,
      });
    } else {
      out.push({ at, title: 'Back to focus', body: `Round ${next.round} of ${next.plan.rounds} · ${next.plan.focusMin} min` });
    }
    x = next;
  }
  return out.filter((p) => p.at > now + 1_000);
}

let channelReady: Promise<void> | null = null;

function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelReady) {
    channelReady = Notifications.setNotificationChannelAsync(FOCUS_TIMER_CHANNEL, {
      name: 'Focus timer',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      enableVibrate: true,
      vibrationPattern: [0, 400, 250, 400],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    })
      .then(() => undefined)
      .catch(() => {
        channelReady = null;
      });
  }
  return channelReady;
}

async function cancelPings() {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => n.identifier.startsWith(NOTIF_PREFIX))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {}))
    );
  } catch {
    // Nothing scheduled.
  }
}

async function schedulePings() {
  await cancelPings();
  const s = session;
  if (!s) return;
  const pings = upcomingPings(s);
  if (pings.length === 0) return;
  await ensureChannel();
  for (let i = 0; i < pings.length; i += 1) {
    const p = pings[i];
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: `${NOTIF_PREFIX}${s.id}:${i}`,
        content: {
          title: p.title,
          body: p.body,
          data: { kind: 'focus_timer' },
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: FOCUS_TIMER_CHANNEL },
      });
    } catch {
      // A missed ping is fine: the timer screen shows the change too.
    }
  }
}

// One at a time, always from the latest session: pause then resume in
// quick succession must not leave the paused set behind.
let pingChain: Promise<void> = Promise.resolve();
function reschedulePings() {
  if (Platform.OS === 'web') return;
  pingChain = pingChain.then(schedulePings, schedulePings).catch(() => {});
}

/** Asks for notification permission once, at the first start (Android 13+ needs it). */
async function askForNotifications() {
  if (Platform.OS === 'web') return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) await Notifications.requestPermissionsAsync();
  } catch {
    // The timer works without it; only the pings are lost.
  }
}

/** The study-time setting decides whether Do Not Disturb comes on with the pin. */
export async function timerDndPref(): Promise<boolean> {
  try {
    const prefs = await loadFocusPrefs();
    return prefs.dnd && FocusLock.hasDndAccess();
  } catch {
    return false;
  }
}

/** "Pin GroupMate" on TTimer: pins the screen and turns on Do Not Disturb (when allowed). */
export async function pinPhoneForTimer() {
  if (!session || session.endedAt !== null) return;
  if (FocusLock.pinState() === 'none') void FocusLock.startPinning();
  const prefs = await loadFocusPrefs().catch(() => ({ pin: true, dnd: false }));
  if (prefs.dnd && FocusLock.hasDndAccess()) void FocusLock.setDoNotDisturb(true);
  if (session && !session.phoneLocked) setSession({ ...session, phoneLocked: true });
}

function givePhoneBack(s: TimerSession) {
  if (!s.phoneLocked) return;
  void FocusLock.stopPinning();
  void FocusLock.setDoNotDisturb(false);
}

// ---------------------------------------------------------------------------
// Prefs (the last plan and the class toggle, kept on the phone)
// ---------------------------------------------------------------------------

export type TimerPrefs = { plan: TimerPlan; withClass: boolean };

export async function loadTimerPrefs(): Promise<TimerPrefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    const p = raw ? (JSON.parse(raw) as Partial<TimerPrefs>) : null;
    return { plan: sanePlan({ ...DEFAULT_PLAN, ...(p?.plan ?? {}) }), withClass: p?.withClass ?? true };
  } catch {
    return { plan: DEFAULT_PLAN, withClass: true };
  }
}

export async function saveTimerPrefs(prefs: TimerPrefs) {
  try {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Next time starts from the defaults.
  }
}

function sanePlan(p: TimerPlan): TimerPlan {
  const clamp = (n: unknown, lo: number, hi: number, d: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
  const mode: TimerMode = p.mode === 'timer' || p.mode === 'stopwatch' ? p.mode : 'pomodoro';
  const breakMin = clamp(p.breakMin, 1, 60, 5);
  return {
    mode,
    focusMin: clamp(p.focusMin, 1, 180, 25),
    breakMin,
    longBreakMin: Math.max(clamp(p.longBreakMin, 1, 60, 15), breakMin),
    rounds: mode === 'pomodoro' ? clamp(p.rounds, MIN_ROUNDS, MAX_ROUNDS, 4) : 1,
    subject: typeof p.subject === 'string' && p.subject.trim() ? p.subject.trim().slice(0, 60) : null,
  };
}

// ---------------------------------------------------------------------------
// Saving: focus_sessions (0039), with an outbox for when the phone is offline
// ---------------------------------------------------------------------------

type Row = {
  id: string;
  mode: TimerMode;
  class_space_id: string | null;
  started_at: string;
  ended_at: string;
  planned_minutes: number | null;
  focused_seconds: number;
  rounds_done: number;
  ended_early: boolean;
  breaks: { category: 'pause'; at: string; seconds: number }[];
};

function rowFor(s: TimerSession): Row {
  const ended = s.endedAt ?? Date.now();
  return {
    id: s.id,
    mode: s.plan.mode,
    class_space_id: s.spaceId,
    started_at: new Date(s.startedAt).toISOString(),
    ended_at: new Date(ended).toISOString(),
    planned_minutes: plannedFocusMin(s.plan),
    focused_seconds: Math.min(MAX_FOCUS_MS / 1000, Math.round(s.bankedMs / 1000)),
    rounds_done: Math.min(24, s.roundsDone),
    ended_early: s.stoppedEarly,
    breaks: s.pauses.slice(-50).map((p) => ({ category: 'pause' as const, at: p.at, seconds: p.seconds })),
  };
}

type Sent = 'saved' | 'retry' | 'drop';

async function sendRow(row: Row): Promise<Sent> {
  if (focusTimerDevOverrides.noNetwork) return 'saved';
  try {
    const { error } = await supabase.from('focus_sessions').insert(row);
    if (!error) return 'saved';
    // Sent before (a retry): already there.
    if (error.code === '23505') return 'saved';
    // Left the class since: keep the minutes, drop the room.
    if (error.code === '42501' && row.class_space_id) {
      return sendRow({ ...row, class_space_id: null });
    }
    // 0039 not on the database yet (unknown column), or offline: try again later.
    if (error.code === '42703' || error.code === 'PGRST204' || !error.code) return 'retry';
    // A row the database will never take (a failed check): let it go.
    if (error.code.startsWith('23') || error.code.startsWith('22')) return 'drop';
    return 'retry';
  } catch {
    return 'retry';
  }
}

async function readOutbox(): Promise<Row[]> {
  try {
    const raw = await AsyncStorage.getItem(OUTBOX_KEY);
    const rows = raw ? (JSON.parse(raw) as Row[]) : [];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function writeOutbox(rows: Row[]) {
  try {
    if (rows.length === 0) await AsyncStorage.removeItem(OUTBOX_KEY);
    else await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(rows.slice(-50)));
  } catch {
    // Lost with the phone's storage.
  }
}

let flushing: Promise<void> | null = null;

/** Sends what waited in the outbox (on launch, and after each save). */
export function flushFocusOutbox(): Promise<void> {
  if (focusTimerDevOverrides.noNetwork) return Promise.resolve();
  if (!flushing) {
    flushing = (async () => {
      const rows = await readOutbox();
      if (rows.length === 0) return;
      const keep: Row[] = [];
      for (const row of rows) {
        const out = await sendRow(row);
        if (out === 'retry') keep.push(row);
      }
      // Rows added while sending stay too.
      const now = await readOutbox();
      const sentIds = new Set(rows.filter((r) => !keep.includes(r)).map((r) => r.id));
      await writeOutbox(now.filter((r) => !sentIds.has(r.id)));
    })().finally(() => {
      flushing = null;
    });
  }
  return flushing;
}

async function saveSession(s: TimerSession) {
  if (s.bankedMs < MIN_SAVE_MS) {
    patch(s.id, { save: 'skipped' });
    return;
  }
  patch(s.id, { save: 'saving' });
  const row = rowFor(s);
  const out = await sendRow(row);
  if (out === 'retry') {
    const rows = await readOutbox();
    if (!rows.some((r) => r.id === row.id)) await writeOutbox([...rows, row]);
    patch(s.id, { save: 'queued' });
    return;
  }
  patch(s.id, { save: out === 'saved' ? 'saved' : 'skipped' });
  void flushFocusOutbox();
}

/** Changes a field on the session if it is still the same one. */
function patch(id: string, change: Partial<TimerSession>) {
  if (session && session.id === id) setSession({ ...session, ...change });
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function newId(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    // Not a v4 UUID, but unique enough for one phone if the module is missing.
    const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
    return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
  }
}

export type StartTimer = {
  plan: TimerPlan;
  spaceId?: string | null;
  spaceName?: string | null;
  /** Preview only: a session already under way. */
  startedAt?: number;
  /** Apps to pause till the end (only when "GroupMate focus" is on). */
  block?: { apps: string[]; reels: string[] } | null;
  /** Strict mode (not for the stopwatch: it has no end). */
  strict?: boolean;
};

/** Starts a session (TStart › Start, QRoom › Join). A session still counting is shown instead of replaced. */
export function startTimer(input: StartTimer) {
  if (session && session.endedAt === null) {
    clearRoutes();
    setSession({ ...session, view: 'full' }, false);
    return;
  }
  const plan = sanePlan(input.plan);
  const at = input.startedAt ?? Date.now();
  const next: TimerSession = {
    id: newId(),
    plan,
    spaceId: input.spaceId ?? null,
    spaceName: input.spaceId ? (input.spaceName ?? null) : null,
    startedAt: at,
    round: 1,
    phase: 'focus',
    phaseStartedAt: at,
    phaseEndsAt: plan.mode === 'stopwatch' ? null : at + phaseLenMs(plan, 'focus'),
    pausedAt: null,
    phasePausedMs: 0,
    bankedMs: 0,
    roundsDone: 0,
    pauses: [],
    endedAt: null,
    stoppedEarly: false,
    phoneLocked: false,
    view: 'full',
    save: null,
    blockApps: input.block?.apps ?? [],
    blockReels: input.block?.reels ?? [],
    strict: !!input.strict && plan.mode !== 'stopwatch',
    blockTried: null,
  };
  clearRoutes();
  const first = advance(next);
  syncBlocking(first, true);
  setSession(first);
  void askForNotifications().then(reschedulePings);
}

/** Puts the running session in a class room (QRoom › Join while a timer already runs). */
export function joinRoomWithTimer(spaceId: string, spaceName: string) {
  if (!session || session.endedAt !== null) return;
  clearRoutes();
  setSession({ ...session, spaceId, spaceName, view: 'full' });
}

/** Moves the session on to now; ends it when its last phase is over. Called every second by the layer. */
export function tickTimer(now: number = Date.now()) {
  if (!session || session.endedAt !== null || session.pausedAt !== null) return;
  const next = advance(session, now);
  if (next === session) return;
  if (next.endedAt !== null) {
    finish({ ...next, view: 'full' });
    return;
  }
  setSession(next);
}

export function pauseTimer() {
  if (!session || session.endedAt !== null || session.pausedAt !== null) return;
  const s = advance(session);
  if (s.endedAt !== null) return finish(s);
  setSession({ ...s, pausedAt: Date.now() });
  reschedulePings();
}

export function resumeTimer() {
  if (!session || session.pausedAt === null || session.endedAt !== null) return;
  const now = Date.now();
  const gap = now - session.pausedAt;
  const seconds = Math.round(gap / 1000);
  const pauses = seconds > 0 ? [...session.pauses, { at: new Date(session.pausedAt).toISOString(), seconds }].slice(-50) : session.pauses;
  setSession({
    ...session,
    pausedAt: null,
    phasePausedMs: session.phasePausedMs + gap,
    phaseEndsAt: session.phaseEndsAt === null ? null : session.phaseEndsAt + gap,
    pauses,
  });
  reschedulePings();
}

/** TBreak › "Start round 3 now": the break ends here and the next round begins. */
export function skipBreak() {
  if (!session || session.endedAt !== null) return;
  const s = advance(session);
  if (s.endedAt !== null) return finish(s);
  if (s.phase === 'focus') return;
  const now = Date.now();
  setSession({
    ...s,
    round: s.round + 1,
    phase: 'focus',
    phaseStartedAt: now,
    phasePausedMs: 0,
    pausedAt: null,
    phaseEndsAt: now + phaseLenMs(s.plan, 'focus'),
  });
  reschedulePings();
}

/** TBreak › "+5 min". */
export function extendBreak(minutes = 5) {
  if (!session || session.endedAt !== null || session.phase === 'focus' || session.phaseEndsAt === null) return;
  setSession({ ...session, phaseEndsAt: session.phaseEndsAt + minutes * 60_000 });
  reschedulePings();
}

/** "Hold to end early" / the stopwatch's Stop: ends now and keeps the focus so far. */
export function stopTimer() {
  if (!session || session.endedAt !== null) return;
  const now = Date.now();
  let s = advance(session, now);
  if (s.endedAt === null) {
    if (s.pausedAt !== null) {
      const gap = now - s.pausedAt;
      const seconds = Math.round(gap / 1000);
      s = {
        ...s,
        pausedAt: null,
        phasePausedMs: s.phasePausedMs + gap,
        pauses: seconds > 0 ? [...s.pauses, { at: new Date(s.pausedAt).toISOString(), seconds }].slice(-50) : s.pauses,
      };
    }
    const bankedMs = focusedMs(s, now);
    s = { ...s, bankedMs, endedAt: now, stoppedEarly: s.plan.mode !== 'stopwatch' };
  }
  finish({ ...s, view: 'full' });
}

/** Over: puts the phone back, cancels the pings and saves. Under a minute closes at once (nothing to show or keep). */
function finish(ended: TimerSession) {
  // Read before the session ends below (that unpauses the apps).
  const s = blockedPkgs(ended).length > 0 && AppBlock.available ? { ...ended, blockTried: AppBlock.tried() } : ended;
  givePhoneBack(s);
  void cancelPings();
  clearRoutes();
  if (s.bankedMs < MIN_SAVE_MS) {
    setSession(null);
    return;
  }
  setSession({ ...s, phoneLocked: false, save: 'saving' });
  void saveSession(s);
}

/**
 * Strict mode's "Emergency exit": ends at once and keeps nothing. The
 * minutes are not saved, so the session counts for nothing (no Study path
 * day, no class minutes).
 */
export function abandonTimer() {
  if (!session || session.endedAt !== null) return;
  givePhoneBack(session);
  void cancelPings();
  clearRoutes();
  setSession(null);
}

/** TDone › Done. */
export function closeTimer() {
  if (session && session.endedAt === null) return;
  setSession(null);
}

/**
 * On app open: brings back a session the phone closed, walking it through
 * any phases that ended meanwhile, and sends rows that waited offline.
 */
let restoring: Promise<void> | null = null;
export function restoreTimer(): Promise<void> {
  if (!restoring) {
    restoring = (async () => {
      if (session || focusTimerDevOverrides.noNetwork) return;
      let saved: TimerSession | null = null;
      try {
        const raw = await AsyncStorage.getItem(STORE_KEY);
        saved = raw ? (JSON.parse(raw) as TimerSession) : null;
      } catch {
        saved = null;
      }
      void flushFocusOutbox();
      if (!saved || typeof saved.startedAt !== 'number' || !saved.plan) return;
      if (session) return;
      const now = Date.now();
      if (saved.endedAt !== null) {
        // A finished session waits on TDone for half a day at most.
        if (now - saved.endedAt > 6 * 3_600_000) setSession(null);
        else setSession({ ...saved, view: 'full' }, false);
        return;
      }
      // Paused and forgotten for half a day: end it where it stood.
      if (saved.pausedAt !== null && now - saved.pausedAt > 12 * 3_600_000) {
        session = saved;
        const s = { ...saved, bankedMs: focusedMs(saved, saved.pausedAt), endedAt: saved.pausedAt, stoppedEarly: true, view: 'full' as const };
        finish(s);
        return;
      }
      const next = advance({ ...saved, view: 'full' }, now);
      session = next;
      if (next.endedAt !== null) {
        finish(next);
        return;
      }
      setSession(next);
      reschedulePings();
    })();
  }
  return restoring;
}
