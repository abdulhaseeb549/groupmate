import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { FocusLock } from '../modules/focus-lock';
import { supabase } from '../lib/supabase';
import { STUDY_ALARM_CHANNEL, loadFocusPrefs } from './studyAlarm';
import { restoreTimer, showTimer, timerHoldsPhone, timerIsLive } from './focusTimer';

/**
 * Focus mode (boards BFocus, BBlocked → the "Focus is on" screen): one
 * timed run at a time, drawn by components/focus/FocusLayer over the whole
 * app. A run pins the screen and turns on Do Not Disturb when the student
 * allows it (modules/focus-lock), and is kept in the `focus_sessions` table
 * (migration 0034): a row when it starts, finished when it ends.
 *
 * Kept on the phone too (AsyncStorage), so a run survives Android closing
 * the app in the background.
 */

export type FocusView = 'full' | 'mini' | 'away';

export type FocusBreak = { category: 'pause'; at: string; seconds: number };

export type FocusRun = {
  title: string;
  plannedMinutes: number;
  packId: string | null;
  studySessionId: string | null;
  /** ms since epoch. */
  startedAt: number;
  /** Set while paused. */
  pausedAt: number | null;
  /** All finished pauses, in ms. */
  pausedMs: number;
  breaks: FocusBreak[];
  /** The focus_sessions row, once inserted. */
  rowId: string | null;
  /** Set when the timer ran out (the "Done" state waits for Finish). */
  finishedAt: number | null;
  view: FocusView;
};

export type StartFocus = {
  title: string;
  minutes: number;
  packId?: string | null;
  studySessionId?: string | null;
  /** Preview only: a run already under way. */
  startedAt?: number;
};

/** Network writes, swapped out by the web preview (dev/focusFixtures.tsx). */
export const focusDevOverrides: { noNetwork?: boolean } = {};

const STORE_KEY = 'groupmate:focusRun';
const END_NOTIFICATION = 'focus-end';

let run: FocusRun | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function set(next: FocusRun | null, persist = true) {
  run = next;
  emit();
  if (persist) {
    if (next) void AsyncStorage.setItem(STORE_KEY, JSON.stringify({ ...next, view: 'full' })).catch(() => {});
    else void AsyncStorage.removeItem(STORE_KEY).catch(() => {});
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function getFocusRun(): FocusRun | null {
  return run;
}

export function useFocusRun(): FocusRun | null {
  return useSyncExternalStore(subscribe, getFocusRun, getFocusRun);
}

/** A run that is still counting (not finished). */
export function focusIsLive(): boolean {
  return !!run && run.finishedAt === null;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

export function focusedMs(r: FocusRun, now: number = Date.now()): number {
  const until = r.finishedAt ?? r.pausedAt ?? now;
  return Math.max(0, until - r.startedAt - r.pausedMs);
}

export function remainingMs(r: FocusRun, now: number = Date.now()): number {
  return Math.max(0, r.plannedMinutes * 60_000 - focusedMs(r, now));
}

/** 18:42 */
export function mmss(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// The phone: pinning, Do Not Disturb, the "done" notification
// ---------------------------------------------------------------------------

async function lockPhone() {
  const prefs = await loadFocusPrefs();
  if (prefs.pin && FocusLock.pinState() === 'none') void FocusLock.startPinning();
  // No access = skipped, without a word (the student turns it on in Settings).
  if (prefs.dnd && FocusLock.hasDndAccess()) void FocusLock.setDoNotDisturb(true);
}

function unlockPhone() {
  void FocusLock.stopPinning();
  void FocusLock.setDoNotDisturb(false);
}

/** Pins (and Do Not Disturb) again after the student left, from the "Focus is on" screen. */
export function relockFocus() {
  if (run && run.finishedAt === null) void lockPhone();
}

async function scheduleEndNotification(r: FocusRun) {
  if (Platform.OS === 'web') return;
  await cancelEndNotification();
  const at = Date.now() + remainingMs(r);
  if (at <= Date.now() + 5_000) return;
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: END_NOTIFICATION,
      content: {
        title: 'Focus done',
        body: `${r.plannedMinutes} min`,
        data: { kind: 'focus_end' },
        priority: Notifications.AndroidNotificationPriority.HIGH,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: STUDY_ALARM_CHANNEL },
    });
  } catch {
    // A missed "done" ping is fine: the screen shows it too.
  }
}

async function cancelEndNotification() {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(END_NOTIFICATION);
  } catch {
    // Nothing scheduled.
  }
}

// ---------------------------------------------------------------------------
// focus_sessions
// ---------------------------------------------------------------------------

function clampMinutes(m: number): number {
  return Math.min(240, Math.max(5, Math.round(m)));
}

async function insertRow(r: FocusRun): Promise<string | null> {
  if (focusDevOverrides.noNetwork) return 'preview-focus-row';
  try {
    const { data, error } = await supabase
      .from('focus_sessions')
      .insert({
        study_session_id: r.studySessionId,
        pack_id: r.packId,
        started_at: new Date(r.startedAt).toISOString(),
        planned_minutes: clampMinutes(r.plannedMinutes),
      })
      .select('id')
      .single();
    if (error || !data) return null;
    return data.id as string;
  } catch {
    return null;
  }
}

async function finishRow(r: FocusRun, endedEarly: boolean) {
  if (focusDevOverrides.noNetwork) return;
  const end = r.finishedAt ?? Date.now();
  const done = {
    ended_at: new Date(end).toISOString(),
    // 12 hours at most (0039_focus_sessions.sql).
    focused_seconds: Math.min(43_200, Math.round(focusedMs(r, end) / 1000)),
    ended_early: endedEarly,
    breaks: r.breaks.slice(-50),
  };
  try {
    if (r.rowId) {
      await supabase.from('focus_sessions').update(done).eq('id', r.rowId);
    } else {
      await supabase.from('focus_sessions').insert({
        study_session_id: r.studySessionId,
        pack_id: r.packId,
        started_at: new Date(r.startedAt).toISOString(),
        planned_minutes: clampMinutes(r.plannedMinutes),
        ...done,
      });
    }
    // A planned session run to the end is done (the calendar ticks it).
    if (!endedEarly && r.studySessionId) {
      await supabase
        .from('study_sessions')
        .update({ status: 'done', done_at: new Date(end).toISOString() })
        .eq('id', r.studySessionId)
        .eq('status', 'planned');
    }
  } catch {
    // Kept on the phone only; the timer itself already did its job.
  }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Opens focus mode. A run already counting is shown again instead of replaced. */
export function startFocus(input: StartFocus) {
  // One focus at a time: a focus timer already counting is shown instead.
  if (timerIsLive()) {
    showTimer();
    return;
  }
  if (run && run.finishedAt === null) {
    set({ ...run, view: 'full' }, false);
    return;
  }
  const next: FocusRun = {
    title: input.title,
    plannedMinutes: clampMinutes(input.minutes || 25),
    packId: input.packId ?? null,
    studySessionId: input.studySessionId ?? null,
    startedAt: input.startedAt ?? Date.now(),
    pausedAt: null,
    pausedMs: 0,
    breaks: [],
    rowId: null,
    finishedAt: null,
    view: 'full',
  };
  set(next);
  void lockPhone();
  void scheduleEndNotification(next);
  void insertRow(next).then((rowId) => {
    if (rowId && run && run.startedAt === next.startedAt) set({ ...run, rowId });
  });
}

export function setFocusView(view: FocusView) {
  if (run && run.view !== view) set({ ...run, view }, false);
}

export function pauseFocus() {
  if (!run || run.pausedAt !== null || run.finishedAt !== null) return;
  set({ ...run, pausedAt: Date.now() });
  void cancelEndNotification();
}

export function resumeFocus() {
  if (!run || run.pausedAt === null) return;
  const now = Date.now();
  const seconds = Math.round((now - run.pausedAt) / 1000);
  const breaks = seconds > 0 ? [...run.breaks, { category: 'pause' as const, at: new Date(run.pausedAt).toISOString(), seconds }].slice(-50) : run.breaks;
  const next = { ...run, pausedMs: run.pausedMs + (now - run.pausedAt), pausedAt: null, breaks };
  set(next);
  void scheduleEndNotification(next);
}

/** The timer ran out: unpin, put Do Not Disturb back, show "Done". */
export function completeFocus() {
  if (!run || run.finishedAt !== null) return;
  const finishedAt = Date.now();
  const next = { ...run, finishedAt, pausedAt: null, view: 'full' as const };
  set(next);
  unlockPhone();
  void cancelEndNotification();
  void finishRow(next, false);
}

/** "Hold to end early" / "End early": closes focus mode at once. */
export function endFocusEarly() {
  if (!run) return;
  if (run.finishedAt !== null) return closeFocus();
  let ended = run;
  if (ended.pausedAt !== null) {
    const now = Date.now();
    ended = { ...ended, pausedMs: ended.pausedMs + (now - ended.pausedAt), pausedAt: null };
  }
  ended = { ...ended, finishedAt: Date.now() };
  set(null);
  unlockPhone();
  void cancelEndNotification();
  void finishRow(ended, true);
}

/** Finish on the "Done" state. */
export function closeFocus() {
  set(null);
}

/**
 * On app open: brings back a run Android closed, finishing it if its time
 * ran out meanwhile; with no run, puts back any Do Not Disturb a closed run
 * left on.
 */
export async function restoreFocus(): Promise<void> {
  if (run) return;
  // The focus timer may hold the pin; it is not this run's to give back.
  await restoreTimer();
  const timerHolds = timerHoldsPhone();
  let saved: FocusRun | null = null;
  try {
    const raw = await AsyncStorage.getItem(STORE_KEY);
    saved = raw ? (JSON.parse(raw) as FocusRun) : null;
  } catch {
    saved = null;
  }
  if (!saved || typeof saved.startedAt !== 'number') {
    if (!timerHolds) unlockPhone();
    return;
  }
  if (saved.finishedAt !== null) {
    set(null);
    return;
  }
  // Not seen for half a day: let it go quietly as ended early.
  if (Date.now() - saved.startedAt > 12 * 3_600_000) {
    set(null);
    unlockPhone();
    void finishRow({ ...saved, finishedAt: Math.min(Date.now(), saved.startedAt + saved.plannedMinutes * 60_000 + saved.pausedMs) }, true);
    return;
  }
  set({ ...saved, view: 'away' }, false);
  if (remainingMs(saved) <= 0) completeFocus();
}
