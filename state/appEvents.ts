import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import Constants from 'expo-constants';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

/**
 * What testers really use (8 Dec, his pick "Know what testers do"): app opens,
 * screens opened and app errors, kept in our own table (app_events, migration
 * 0053). No study content goes in: no question text, notes, chat or answers.
 *
 * Rows wait in a small queue and go up together every 20 s and when the app
 * goes to the background. Nothing here may ever break the app: every failure
 * is swallowed. Off in development builds, so the numbers are testers only.
 */

type Kind = 'open' | 'screen' | 'error';
type Row = { kind: Kind; name: string; detail: Record<string, unknown> | null; app_build: string | null };

const ENABLED = isSupabaseConfigured && !__DEV__;
const FLUSH_MS = 20_000;
/** At most this many rows from one run of the app (a loop of errors can't flood the table). */
const MAX_PER_RUN = 400;
/** The same error message at most this many times in one run. */
const SAME_ERROR_MAX = 3;
/** Opens closer together than this count once (switching apps for a moment). */
const OPEN_GAP_MS = 10 * 60_000;
const CRASH_KEY = 'groupmate.pendingCrash';

const extra = (Constants.expoConfig?.extra ?? {}) as { buildNumber?: number | string; channel?: string };
const APP_BUILD = extra.buildNumber ? `${extra.channel ?? 'test'}-${extra.buildNumber}` : null;

let queue: Row[] = [];
let sentThisRun = 0;
let lastScreen: string | null = null;
let lastOpenAt = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;
let failures = 0;
const errorCounts = new Map<string, number>();

function push(kind: Kind, name: string, detail: Record<string, unknown> | null = null) {
  if (!ENABLED) return;
  if (sentThisRun + queue.length >= MAX_PER_RUN) return;
  queue.push({ kind, name: name.slice(0, 80), detail, app_build: APP_BUILD });
  if (!timer) timer = setTimeout(() => void flush(), FLUSH_MS);
}

/** A screen was opened. The same screen twice in a row counts once. */
export function recordScreen(name: string) {
  if (!name || name === lastScreen) return;
  lastScreen = name;
  push('screen', name);
}

/**
 * For a screen drawn inside another one (Mistakes inside Study, the viva call inside today's prep):
 * counted when it opens, and again each time it is opened again.
 */
export function useRecordScreen(name: string) {
  useEffect(() => {
    recordScreen(name);
    return () => {
      if (lastScreen === name) lastScreen = null;
    };
  }, [name]);
}

/** The app came to the front (at most once in 10 minutes). */
export function recordOpen() {
  const now = Date.now();
  if (now - lastOpenAt < OPEN_GAP_MS) return;
  lastOpenAt = now;
  push('open', 'app');
}

/** An error the app hit: the message and the top of the stack, never more than that. */
export function recordError(error: unknown, fatal = false) {
  const message = (error instanceof Error ? error.message : String(error ?? 'unknown')).slice(0, 300);
  const seen = errorCounts.get(message) ?? 0;
  if (seen >= SAME_ERROR_MAX) return;
  errorCounts.set(message, seen + 1);
  const stack = error instanceof Error && error.stack ? error.stack.split('\n').slice(0, 6).join('\n').slice(0, 900) : null;
  push('error', fatal ? 'crash' : 'error', { message, ...(stack ? { stack } : {}), screen: lastScreen });
}

/** Sends what is queued. Signed out: keeps it for later. A failed send is tried again twice, then dropped. */
export async function flush() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!ENABLED || flushing || queue.length === 0) return;
  flushing = true;
  const batch = queue;
  queue = [];
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      queue = [...batch, ...queue].slice(-100);
      return;
    }
    const { error } = await supabase.from('app_events').insert(batch);
    if (error) throw error;
    sentThisRun += batch.length;
    failures = 0;
  } catch {
    failures += 1;
    if (failures <= 2) queue = [...batch, ...queue].slice(-200);
  } finally {
    flushing = false;
    if (queue.length && !timer) timer = setTimeout(() => void flush(), FLUSH_MS);
  }
}

let installed = false;

/**
 * Once, when the signed-in app starts: counts this open, sends the queue when
 * the app goes to the back, and records app errors. A crash (fatal error) is
 * kept on the phone first, because the app closes before it can be sent; it
 * goes up on the next start.
 */
export function startAppEvents() {
  if (!ENABLED || installed) return;
  installed = true;

  recordOpen();
  void AsyncStorage.getItem(CRASH_KEY)
    .then((saved) => {
      if (!saved) return;
      void AsyncStorage.removeItem(CRASH_KEY);
      const crash = JSON.parse(saved) as { message?: string; stack?: string; screen?: string | null; build?: string | null };
      push('error', 'crash', { message: String(crash.message ?? '').slice(0, 300), stack: crash.stack ?? null, screen: crash.screen ?? null, crashedOn: crash.build ?? null });
    })
    .catch(() => {});

  AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active') recordOpen();
    else void flush();
  });

  const errorUtils = (globalThis as any).ErrorUtils;
  if (!errorUtils?.getGlobalHandler || !errorUtils?.setGlobalHandler) return;
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    if (!isFatal) {
      try {
        recordError(error, false);
      } catch {
        // never in the way
      }
      previous?.(error, isFatal);
      return;
    }
    // Fatal: save it on the phone (a short wait at most), then let the app close as before.
    let handed = false;
    const handOn = () => {
      if (handed) return;
      handed = true;
      previous?.(error, isFatal);
    };
    try {
      const message = (error instanceof Error ? error.message : String(error ?? 'unknown')).slice(0, 300);
      const stack = error instanceof Error && error.stack ? error.stack.split('\n').slice(0, 6).join('\n').slice(0, 900) : null;
      AsyncStorage.setItem(CRASH_KEY, JSON.stringify({ message, stack, screen: lastScreen, build: APP_BUILD }))
        .catch(() => {})
        .finally(handOn);
      setTimeout(handOn, 800);
    } catch {
      handOn();
    }
  });
}
