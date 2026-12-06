import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * The daily "What did you learn today?" reminder (board LSnap): a local
 * notification on this phone, once a week per chosen weekday at the time
 * classes end. A tap opens the snap screen (LearnReminderHost).
 *
 * Kept on this phone, per account (AsyncStorage), like About you. Its
 * notifications carry the identifier prefix `learn-reminder:` and
 * data.kind 'learn-reminder', so re-scheduling only ever touches its own;
 * the study alarm (state/studyAlarm.ts, prefix `study-alarm:`) is left alone.
 */

export type LearnReminder = {
  on: boolean;
  /** 0–23 */
  hour: number;
  minute: number;
  /** ISO weekdays, 1 = Monday … 7 = Sunday. */
  days: number[];
};

export const LEARN_REMINDER_KIND = 'learn-reminder';
export const LEARN_REMINDER_CHANNEL = 'daily-snap';
const ID_PREFIX = 'learn-reminder:';

export const LEARN_REMINDER_TITLE = 'What did you learn today?';
export const LEARN_REMINDER_BODY = 'Snap your notebook pages';

/** 5:00 PM, Monday to Saturday (Sunday a holiday). */
export const DEFAULT_LEARN_REMINDER: LearnReminder = { on: false, hour: 17, minute: 0, days: [1, 2, 3, 4, 5, 6] };

const key = (userId: string) => `groupmate:learnReminder:${userId}`;

function clean(raw: Partial<LearnReminder> | null | undefined): LearnReminder {
  const hour = Number.isInteger(raw?.hour) && raw!.hour! >= 0 && raw!.hour! <= 23 ? raw!.hour! : DEFAULT_LEARN_REMINDER.hour;
  const minute = Number.isInteger(raw?.minute) && raw!.minute! >= 0 && raw!.minute! <= 59 ? raw!.minute! : DEFAULT_LEARN_REMINDER.minute;
  const days = Array.isArray(raw?.days)
    ? [...new Set(raw!.days!.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b)
    : DEFAULT_LEARN_REMINDER.days;
  return { on: raw?.on === true, hour, minute, days };
}

/** Whether this account has saved a choice yet (null = never: the defaults apply). */
export async function loadLearnReminder(userId: string): Promise<LearnReminder | null> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    return raw ? clean(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Saves the choice and puts this phone's notifications in line with it. */
export async function saveLearnReminder(userId: string, prefs: LearnReminder): Promise<void> {
  const next = clean(prefs);
  try {
    await AsyncStorage.setItem(key(userId), JSON.stringify(next));
  } catch {
    // Still schedule: the phone keeps the notifications even if the choice isn't remembered.
  }
  await applyLearnReminder(next);
}

/** On app open: this account's choice again (idempotent). No choice saved = none of ours scheduled. */
export async function reapplyLearnReminder(userId: string): Promise<void> {
  const prefs = await loadLearnReminder(userId);
  await applyLearnReminder(prefs ?? DEFAULT_LEARN_REMINDER);
}

let channelReady: Promise<void> | null = null;

function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelReady) {
    channelReady = Notifications.setNotificationChannelAsync(LEARN_REMINDER_CHANNEL, {
      name: 'Daily snap',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      enableVibrate: true,
      vibrationPattern: [0, 250, 250, 250],
    })
      .then(() => {})
      .catch(() => {
        channelReady = null;
      });
  }
  return channelReady;
}

/** ISO weekday (1 = Monday) → expo's weekly trigger weekday (1 = Sunday). */
function expoWeekday(iso: number): number {
  return iso === 7 ? 1 : iso + 1;
}

let applying: Promise<void> = Promise.resolve();

/**
 * Cancels this reminder's own scheduled notifications, then schedules one
 * weekly repeat per chosen day. Calls run one after another, so two quick
 * saves never leave doubles. Never throws; nothing happens on web.
 */
export function applyLearnReminder(prefs: LearnReminder): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  applying = applying.then(async () => {
    try {
      const all = await Notifications.getAllScheduledNotificationsAsync();
      await Promise.all(
        all
          .filter((n) => n.identifier.startsWith(ID_PREFIX) || (n.content.data as { kind?: string } | null)?.kind === LEARN_REMINDER_KIND)
          .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {}))
      );
      if (!prefs.on || prefs.days.length === 0) return;
      await ensureChannel();
      for (const day of prefs.days) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${ID_PREFIX}${day}`,
          content: {
            title: LEARN_REMINDER_TITLE,
            body: LEARN_REMINDER_BODY,
            data: { kind: LEARN_REMINDER_KIND },
            sound: 'default',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: expoWeekday(day),
            hour: prefs.hour,
            minute: prefs.minute,
            channelId: LEARN_REMINDER_CHANNEL,
          },
        });
      }
    } catch {
      // A reminder that couldn't be set must never break the app.
    }
  });
  return applying;
}

export type NotifyPermission = 'granted' | 'denied' | 'blocked';

/**
 * Asks to send notifications when the phone still can; 'blocked' when it
 * won't ask again (only the phone's own settings can turn them on).
 * Web has none: treated as granted so the choice is still saved.
 */
export async function askNotifyPermission(): Promise<NotifyPermission> {
  if (Platform.OS === 'web') return 'granted';
  try {
    const now = await Notifications.getPermissionsAsync();
    if (now.status === 'granted') return 'granted';
    if (!now.canAskAgain) return 'blocked';
    const asked = await Notifications.requestPermissionsAsync();
    if (asked.status === 'granted') return 'granted';
    return asked.canAskAgain ? 'denied' : 'blocked';
  } catch {
    return 'denied';
  }
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

const DAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "5:00 PM" */
export function reminderTime(hour: number, minute: number): string {
  const h = hour % 12 || 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** "Mon–Sat", "Every day", "Mon, Wed, Fri". */
export function reminderDays(days: number[]): string {
  const d = [...new Set(days)].sort((a, b) => a - b);
  if (d.length === 7) return 'Every day';
  if (d.length === 0) return 'No days';
  const runs: number[][] = [];
  for (const n of d) {
    const last = runs[runs.length - 1];
    if (last && n === last[last.length - 1] + 1) last.push(n);
    else runs.push([n]);
  }
  return runs
    .map((r) => (r.length >= 3 ? `${DAY_SHORT[r[0]]}–${DAY_SHORT[r[r.length - 1]]}` : r.map((n) => DAY_SHORT[n]).join(', ')))
    .join(', ');
}

/** Settings' row value: "5:00 PM · Mon–Sat" or "Off". */
export function reminderLabel(prefs: LearnReminder | null): string {
  if (!prefs || !prefs.on || prefs.days.length === 0) return 'Off';
  return `${reminderTime(prefs.hour, prefs.minute)} · ${reminderDays(prefs.days)}`;
}
