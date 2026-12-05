import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { supabase } from '../lib/supabase';

/**
 * The study alarm (board BAlarm) and the study-time settings (FFocusSet).
 *
 * Local notifications on the 'study-alarm' channel, scheduled on the phone
 * from `study_prefs` (study_time, study_days, study_minutes) and the planned
 * `study_sessions` of the next 14 days (docs/STUDY_AGENT_API.md §7). One
 * notification per alarm, never a repeating one, so each can carry its own
 * session; the whole set is rebuilt on app open, when the app comes back,
 * and after anything that changes the prefs or the sessions
 * (requestAlarmReschedule).
 *
 * Phone-only settings (AsyncStorage): whether the alarm rings at all, and
 * whether focus mode pins the screen and turns on Do Not Disturb.
 */

export const STUDY_ALARM_CHANNEL = 'study-alarm';
export const STUDY_ALARM_CATEGORY = 'study-alarm';
const ID_PREFIX = 'study-alarm:';
const DAYS_AHEAD = 14;
const MAX_ALARMS = 40;
export const SNOOZE_MINUTES = 10;

const ALARM_ON_KEY = 'groupmate:studyAlarmOn';
const FOCUS_PREFS_KEY = 'groupmate:focusPrefs';

export type AlarmData = {
  kind: 'study_alarm';
  source: 'daily' | 'session';
  /** Local "YYYY-MM-DDTHH:MM" the alarm was set for. */
  at: string;
  minutes: number;
  title: string | null;
  sessionId: string | null;
  packId: string | null;
};

export type StudyTimePrefs = {
  /** "HH:MM", local. */
  studyTime: string;
  /** ISO weekdays, 1 = Monday. */
  studyDays: number[];
  studyMinutes: number;
  /** A study_prefs row exists (the student has set study up). */
  saved: boolean;
};

export type FocusPrefs = { pin: boolean; dnd: boolean };

export const DEFAULT_STUDY_TIME: StudyTimePrefs = {
  studyTime: '20:00',
  studyDays: [1, 2, 3, 4, 5, 6, 7],
  studyMinutes: 25,
  saved: false,
};

type PlannedSession = { id: string; title: string; plannedOn: string; startsAt: string; minutes: number; packId: string | null };

/** Fixtures for the web preview (dev/focusFixtures.tsx). */
export const studyAlarmDevOverrides: {
  loadPrefs?: () => Promise<StudyTimePrefs>;
  savePrefs?: (p: Omit<StudyTimePrefs, 'saved'>) => Promise<{ error: string | null }>;
} = {};

// ---------------------------------------------------------------------------
// Dates (local, pure)
// ---------------------------------------------------------------------------

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 1 = Monday … 7 = Sunday. */
export function isoWeekday(d: Date): number {
  return ((d.getDay() + 6) % 7) + 1;
}

function at(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0, 0, 0);
  return d;
}

/** "8:00 PM" */
export function timeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const hour = ((h ?? 0) % 12) || 12;
  return `${hour}:${pad(m ?? 0)} ${(h ?? 0) < 12 ? 'AM' : 'PM'}`;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function loadStudyTime(): Promise<StudyTimePrefs> {
  if (studyAlarmDevOverrides.loadPrefs) return studyAlarmDevOverrides.loadPrefs();
  try {
    const { data } = await supabase.from('study_prefs').select('study_time, study_days, study_minutes').maybeSingle();
    if (!data) return DEFAULT_STUDY_TIME;
    const days = Array.isArray(data.study_days) ? (data.study_days as number[]).filter((d) => d >= 1 && d <= 7) : DEFAULT_STUDY_TIME.studyDays;
    return {
      studyTime: typeof data.study_time === 'string' ? data.study_time.slice(0, 5) : DEFAULT_STUDY_TIME.studyTime,
      studyDays: days,
      studyMinutes: Number(data.study_minutes) || DEFAULT_STUDY_TIME.studyMinutes,
      saved: true,
    };
  } catch {
    return DEFAULT_STUDY_TIME;
  }
}

export async function saveStudyTime(p: Omit<StudyTimePrefs, 'saved'>): Promise<{ error: string | null }> {
  if (studyAlarmDevOverrides.savePrefs) return studyAlarmDevOverrides.savePrefs(p);
  try {
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id;
    if (!uid) return { error: 'Could not save that. Check your internet and try again.' };
    const { error } = await supabase.from('study_prefs').upsert(
      {
        owner_id: uid,
        study_time: `${p.studyTime}:00`,
        study_days: [...p.studyDays].sort((a, b) => a - b),
        study_minutes: Math.min(180, Math.max(10, p.studyMinutes)),
      },
      { onConflict: 'owner_id' }
    );
    return { error: error ? 'Could not save that. Try again.' : null };
  } catch {
    return { error: 'Could not save that. Check your internet and try again.' };
  }
}

/** null = never set: on once the student has a study_prefs row. */
async function storedAlarmOn(): Promise<boolean | null> {
  try {
    const v = await AsyncStorage.getItem(ALARM_ON_KEY);
    return v === null ? null : v === '1';
  } catch {
    return null;
  }
}

export async function loadAlarmOn(prefs?: StudyTimePrefs): Promise<boolean> {
  const stored = await storedAlarmOn();
  if (stored !== null) return stored;
  return (prefs ?? (await loadStudyTime())).saved;
}

export async function setAlarmOn(on: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(ALARM_ON_KEY, on ? '1' : '0');
  } catch {
    // Stays as it was.
  }
  emitAlarmOn(on);
  requestAlarmReschedule(0);
}

export async function loadFocusPrefs(): Promise<FocusPrefs> {
  try {
    const raw = await AsyncStorage.getItem(FOCUS_PREFS_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return { pin: v?.pin !== false, dnd: v?.dnd === true };
  } catch {
    return { pin: true, dnd: false };
  }
}

export async function saveFocusPrefs(p: FocusPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(FOCUS_PREFS_KEY, JSON.stringify(p));
  } catch {
    // Stays as it was.
  }
}

// The alarm switch is on the pack page and in Settings: both follow one value.
const alarmOnListeners = new Set<(on: boolean) => void>();
function emitAlarmOn(on: boolean) {
  alarmOnListeners.forEach((l) => l(on));
}
export function onAlarmOnChange(l: (on: boolean) => void): () => void {
  alarmOnListeners.add(l);
  return () => {
    alarmOnListeners.delete(l);
  };
}

// ---------------------------------------------------------------------------
// Channel, category, scheduling
// ---------------------------------------------------------------------------

let setUp: Promise<void> | null = null;

/** The 'study-alarm' channel (high importance, alarm sound) and its Start / In 10 minutes buttons. */
export function setupStudyAlarm(): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  if (!setUp) {
    setUp = (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync(STUDY_ALARM_CHANNEL, {
            name: 'Study alarm',
            importance: Notifications.AndroidImportance.MAX,
            sound: 'default',
            enableVibrate: true,
            vibrationPattern: [0, 600, 400, 600, 400, 600],
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
            audioAttributes: {
              usage: Notifications.AndroidAudioUsage.ALARM,
              contentType: Notifications.AndroidAudioContentType.SONIFICATION,
            },
          });
        }
        await Notifications.setNotificationCategoryAsync(STUDY_ALARM_CATEGORY, [
          { identifier: 'start', buttonTitle: 'Start', options: { opensAppToForeground: true } },
          { identifier: 'snooze', buttonTitle: `In ${SNOOZE_MINUTES} minutes`, options: { opensAppToForeground: false } },
        ]);
      } catch {
        setUp = null;
      }
    })();
  }
  return setUp;
}

async function fetchPlannedSessions(from: Date): Promise<PlannedSession[]> {
  const to = new Date(from);
  to.setDate(to.getDate() + DAYS_AHEAD);
  try {
    const { data, error } = await supabase
      .from('study_sessions')
      .select('id, title, planned_on, starts_at, minutes, pack_id')
      .eq('status', 'planned')
      .gte('planned_on', ymd(from))
      .lte('planned_on', ymd(to))
      .order('planned_on')
      .order('starts_at')
      .limit(MAX_ALARMS);
    if (error || !data) return [];
    return data.map((r: any) => ({
      id: r.id,
      title: r.title ?? 'Study session',
      plannedOn: r.planned_on,
      startsAt: String(r.starts_at ?? '20:00').slice(0, 5),
      minutes: Number(r.minutes) || 25,
      packId: r.pack_id ?? null,
    }));
  } catch {
    return [];
  }
}

function content(d: AlarmData): Notifications.NotificationContentInput {
  const time = timeLabel(d.at.slice(11, 16));
  return {
    title: `Study time · ${time}`,
    body: d.title ? `${d.title} · ${d.minutes} min` : `${d.minutes} min`,
    data: d as unknown as Record<string, unknown>,
    categoryIdentifier: STUDY_ALARM_CATEGORY,
    priority: Notifications.AndroidNotificationPriority.MAX,
    sound: 'default',
  };
}

async function cancelOurs(): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all.filter((n) => n.identifier.startsWith(ID_PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

let running: Promise<void> | null = null;
let again = false;

/** Rebuilds every study alarm from the prefs and the planned sessions. Never throws. */
export function rescheduleStudyAlarms(): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      await setupStudyAlarm();
      const prefs = await loadStudyTime();
      const on = await loadAlarmOn(prefs);
      await cancelOurs();
      if (!on) return;

      const now = new Date();
      const sessions = await fetchPlannedSessions(now);
      const alarms: { when: Date; data: AlarmData }[] = [];

      for (const s of sessions) {
        const when = at(new Date(`${s.plannedOn}T00:00:00`), s.startsAt);
        if (when.getTime() <= now.getTime() + 30_000) continue;
        alarms.push({
          when,
          data: { kind: 'study_alarm', source: 'session', at: `${s.plannedOn}T${s.startsAt}`, minutes: s.minutes, title: s.title, sessionId: s.id, packId: s.packId },
        });
      }

      for (let i = 0; i <= DAYS_AHEAD; i++) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        if (!prefs.studyDays.includes(isoWeekday(day))) continue;
        const when = at(day, prefs.studyTime);
        if (when.getTime() <= now.getTime() + 30_000) continue;
        // A planned session within 45 minutes rings instead.
        const near = alarms.some((a) => a.data.source === 'session' && Math.abs(a.when.getTime() - when.getTime()) < 45 * 60_000);
        if (near) continue;
        alarms.push({
          when,
          data: { kind: 'study_alarm', source: 'daily', at: `${ymd(day)}T${prefs.studyTime}`, minutes: prefs.studyMinutes, title: null, sessionId: null, packId: null },
        });
      }

      alarms.sort((a, b) => a.when.getTime() - b.when.getTime());
      for (const a of alarms.slice(0, MAX_ALARMS)) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${ID_PREFIX}${a.data.at}:${a.data.sessionId ?? 'daily'}`,
          content: content(a.data),
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: a.when, channelId: STUDY_ALARM_CHANNEL },
        });
      }
    } catch {
      // The next app open tries again.
    } finally {
      running = null;
      if (again) {
        again = false;
        void rescheduleStudyAlarms();
      }
    }
  })();
  return running;
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Call after anything that changes study_prefs or study_sessions. */
export function requestAlarmReschedule(delayMs: number = 1500): void {
  if (Platform.OS === 'web') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void rescheduleStudyAlarms();
  }, delayMs);
}

/** "In 10 minutes": the same alarm again, once. */
export async function snoozeAlarm(d: AlarmData): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await setupStudyAlarm();
    const when = new Date(Date.now() + SNOOZE_MINUTES * 60_000);
    await Notifications.scheduleNotificationAsync({
      identifier: 'study-snooze',
      content: content(d),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: STUDY_ALARM_CHANNEL },
    });
  } catch {
    // Nothing to undo.
  }
}

export function isAlarmData(x: unknown): x is AlarmData {
  return !!x && typeof x === 'object' && (x as { kind?: unknown }).kind === 'study_alarm';
}

// ---------------------------------------------------------------------------
// The in-app alarm screen (BAlarm), opened from a notification
// ---------------------------------------------------------------------------

let shown: AlarmData | null = null;
const shownListeners = new Set<() => void>();

export function showAlarmScreen(d: AlarmData | null) {
  shown = d;
  shownListeners.forEach((l) => l());
}

export function useShownAlarm(): AlarmData | null {
  return useSyncExternalStore(
    (l) => {
      shownListeners.add(l);
      return () => {
        shownListeners.delete(l);
      };
    },
    () => shown,
    () => shown
  );
}
