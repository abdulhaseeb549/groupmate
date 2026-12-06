import { useEffect, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppBlock, LauncherApp, REELS_APPS } from '../modules/app-block';
import { AppInfo, ScreenTime } from '../modules/screen-time';
import { closeFocusRoute, openFocusRoute } from './focusTimer';

/**
 * App pausing on the JS side (boards XApps, XAccess, XPaused): which apps
 * the student picked (kept on the phone for next time), their names and
 * icons, today's minutes for the list, the one 2-minute open a day, and
 * the hand-off through the disclosure (XAccess: Usage access and Display
 * over other apps) before the first paused session.
 *
 * The session itself (what is paused, till when) is told to the service by
 * state/focusTimer.ts.
 */

export type BlockPrefs = { apps: string[]; reels: string[] };

const PREFS_KEY = 'groupmate:appBlockPrefs';
const PASS_KEY = 'groupmate:appBlockPass';
/** "Open for 2 min". */
export const PASS_MS = 2 * 60_000;
export const PASSES_PER_DAY = 1;

// ---------------------------------------------------------------------------
// The picked apps
// ---------------------------------------------------------------------------

let prefs: BlockPrefs = { apps: [], reels: [] };
let loaded = false;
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

function clean(p: Partial<BlockPrefs> | null | undefined): BlockPrefs {
  const list = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0))].slice(0, 60) : []);
  return { apps: list(p?.apps), reels: list(p?.reels).filter((x) => x in REELS_APPS) };
}

async function loadPrefs() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    if (raw) {
      prefs = clean(JSON.parse(raw) as Partial<BlockPrefs>);
      emit();
    }
  } catch {
    // Nothing picked yet.
  }
}

export function getBlockPrefs(): BlockPrefs {
  return prefs;
}

/** The picked apps; read from the phone once, then kept here. */
export function useBlockPrefs(): BlockPrefs {
  useEffect(() => {
    void loadPrefs();
  }, []);
  return useSyncExternalStore(subscribe, getBlockPrefs, getBlockPrefs);
}

export function saveBlockPrefs(next: BlockPrefs) {
  prefs = clean(next);
  loaded = true;
  emit();
  void AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => {});
}

/** Preview only: picks without touching storage. */
export function setBlockPrefsPreview(next: BlockPrefs) {
  prefs = clean(next);
  loaded = true;
  emit();
}

/** The picked apps in one list, Reels apps first (no repeats). */
export function pickedPkgs(p: BlockPrefs): string[] {
  return [...new Set([...p.reels, ...p.apps])];
}

// ---------------------------------------------------------------------------
// Names and icons
// ---------------------------------------------------------------------------

const infoCache = new Map<string, AppInfo>();

/** Names and icons (from the screen-time module), cached for the app's life. Missing ones come back as null. */
export function useAppInfo(pkgs: string[], size = 96): Record<string, AppInfo | undefined> {
  const key = pkgs.join(',');
  const [, bump] = useState(0);
  useEffect(() => {
    const want = pkgs.filter((p) => !infoCache.has(p));
    if (want.length === 0) return;
    let alive = true;
    void ScreenTime.apps(want, size).then((rows) => {
      rows.forEach((r) => infoCache.set(r.pkg, r));
      want.forEach((p) => {
        if (!infoCache.has(p)) infoCache.set(p, { pkg: p, label: null, icon: null });
      });
      if (alive) bump((n) => n + 1);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size]);
  const out: Record<string, AppInfo | undefined> = {};
  pkgs.forEach((p) => {
    out[p] = infoCache.get(p);
  });
  return out;
}

/** A readable name when the phone gave none ("com.snapchat.android" → "Snapchat"). */
export function appName(pkg: string, info?: AppInfo | null, apps?: LauncherApp[]): string {
  const fromList = apps?.find((a) => a.pkg === pkg)?.label;
  const label = info?.label || fromList;
  if (label) return label;
  const parts = pkg.split('.').filter((x) => !['com', 'android', 'app', 'org', 'in', 'co', 'apps', 'google'].includes(x));
  const last = parts[0] ?? pkg;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

// ---------------------------------------------------------------------------
// The apps to pick from (XApps)
// ---------------------------------------------------------------------------

export type PickApp = LauncherApp & { todayMs: number | null };

function todayStart(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** The phone's apps with today's minutes (when usage access is on), most used first. */
export async function loadPickApps(): Promise<PickApp[]> {
  const apps = await AppBlock.listApps();
  let use = new Map<string, number>();
  if (ScreenTime.hasAccess()) {
    try {
      const [w] = await ScreenTime.windows([{ start: todayStart(), end: Date.now() }]);
      use = new Map((w?.apps ?? []).map((a) => [a.pkg, a.ms]));
    } catch {
      // The list still works without minutes.
    }
  }
  const known = use.size > 0;
  return apps
    .map((a) => ({ ...a, todayMs: known ? (use.get(a.pkg) ?? 0) : null }))
    .sort((a, b) => (b.todayMs ?? 0) - (a.todayMs ?? 0) || a.label.localeCompare(b.label));
}

// ---------------------------------------------------------------------------
// One 2-minute open a day (not in Strict mode)
// ---------------------------------------------------------------------------

function dayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export async function passesLeft(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(PASS_KEY);
    const p = raw ? (JSON.parse(raw) as { day?: string; used?: number }) : null;
    const used = p?.day === dayKey() ? Math.max(0, Number(p.used) || 0) : 0;
    return Math.max(0, PASSES_PER_DAY - used);
  } catch {
    return PASSES_PER_DAY;
  }
}

/** Opens a paused app for 2 minutes, if today's open is still there. */
export async function openForTwoMinutes(pkg: string): Promise<boolean> {
  const left = await passesLeft();
  if (left <= 0) return false;
  const ok = await AppBlock.grantPass(pkg, PASS_MS);
  if (!ok) return false;
  await AsyncStorage.setItem(PASS_KEY, JSON.stringify({ day: dayKey(), used: PASSES_PER_DAY - left + 1 })).catch(() => {});
  return true;
}

// ---------------------------------------------------------------------------
// The disclosure before the first paused session (XAccess)
// ---------------------------------------------------------------------------

let afterAccess: ((on: boolean) => void) | null = null;

/** Shows XAccess; `then(on)` runs when the student comes back with it on, or picks "Not now". */
export function askForAccess(then: (on: boolean) => void) {
  afterAccess = then;
  openFocusRoute({ name: 'access' });
}

/** Back on XAccess: nothing starts. */
export function cancelAccess() {
  afterAccess = null;
  closeFocusRoute();
}

/** XAccess is done: closes it and goes on. */
export function finishAccess(on: boolean) {
  const then = afterAccess;
  afterAccess = null;
  closeFocusRoute();
  then?.(on);
}
