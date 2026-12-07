import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { addDays, fetchCalendar, fromYmd, ymd } from './calendar';

/**
 * The notes reminder (board LSnap): local notifications on this phone, on
 * the chosen weekdays. With a timetable, one comes after each class ends
 * (board PlanAsk: "Anatomy just ended · Were you there?" with Yes / No /
 * Cancelled; back-to-back classes share one), set for the next week and set
 * again on every app open. The answer marks attendance; Yes then asks for
 * the notes (board PlanAskYes, LearnReminderHost). Chosen days with no
 * classes, and every chosen day without a timetable, get "What did you
 * learn today?" at the chosen time, weekly; a tap opens the snap screen.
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

/**
 * 5:00 PM, Monday to Saturday (Sunday a holiday). ON until the student
 * turns it off (his call, 8 Dec 2026): it's what fills in notes and attendance.
 */
export const DEFAULT_LEARN_REMINDER: LearnReminder = { on: true, hour: 17, minute: 0, days: [1, 2, 3, 4, 5, 6] };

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
  lastUser = userId;
  try {
    await AsyncStorage.setItem(key(userId), JSON.stringify(next));
  } catch {
    // Still schedule: the phone keeps the notifications even if the choice isn't remembered.
  }
  await applyLearnReminder(next, next.on && Platform.OS !== 'web' ? await loadClasses() : null);
}

/**
 * On app open: this account's choice again, with this week's classes
 * (idempotent). No choice saved = the default (on). Offline, what the
 * phone already has stays as it is.
 */
export async function reapplyLearnReminder(userId: string): Promise<void> {
  lastUser = userId;
  const prefs = (await loadLearnReminder(userId)) ?? DEFAULT_LEARN_REMINDER;
  if (!prefs.on) return applyLearnReminder(prefs, null);
  const classes = await loadClasses();
  if (classes === null) return;
  await applyLearnReminder(prefs, classes);
}

let lastUser: string | null = null;
let again: ReturnType<typeof setTimeout> | null = null;

/** The timetable changed (saved, a class added or cancelled): set the after-class reminders again. */
export function requestNotesReschedule(delayMs = 1500): void {
  if (Platform.OS === 'web' || !lastUser) return;
  if (again) clearTimeout(again);
  again = setTimeout(() => {
    again = null;
    if (lastUser) void reapplyLearnReminder(lastUser);
  }, delayMs);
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
 * Cancels this reminder's own scheduled notifications, then sets them again:
 * after each class (dated, the next AHEAD_DAYS days) on chosen days that
 * have classes, and the chosen time (weekly) on chosen days that never do.
 * `classes` null (no timetable read): the chosen time on every chosen day.
 * Calls run one after another, so two quick saves never leave doubles.
 * Never throws; nothing happens on web.
 */
export function applyLearnReminder(prefs: LearnReminder, classes: DayClass[] | null): Promise<void> {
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
      const classDays = new Set((classes ?? []).map((c) => isoDay(c.on)));
      for (const day of prefs.days) {
        if (classDays.has(day)) continue;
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
      if (!classes || classes.length === 0) return;
      await ensureAskCategory();
      const chosen = new Set(prefs.days);
      const lastDay = addDays(ymd(new Date()), AHEAD_DAYS - 1);
      // All of ours were just cancelled: anything not yet due goes back, even one due in a minute.
      const soon = Date.now() + 5_000;
      let count = 0;
      for (const run of classRuns(classes)) {
        if (count >= MAX_CLASS_REMINDERS) break;
        if (run.on > lastDay || !chosen.has(isoDay(run.on))) continue;
        const at = dateAt(run.on, run.endsAt, AFTER_CLASS_MIN);
        if (at.getTime() <= soon) continue;
        // Classes with a subject can be marked: the question, with Yes / No / Cancelled.
        // A run with none (no subject to mark against) keeps the plain notes reminder.
        const ask: AskClass[] = run.classes.filter((c): c is AskClass => !!c.subjectId);
        await Notifications.scheduleNotificationAsync({
          identifier: `${ID_PREFIX}class:${run.on}:${run.endsAt.slice(0, 5)}`,
          content:
            ask.length > 0
              ? {
                  title: classRunBody(run.names),
                  body: CLASS_ASK_BODY,
                  data: { kind: LEARN_REMINDER_KIND, ask: 'attendance', on: run.on, names: run.names, classes: ask },
                  categoryIdentifier: CLASS_ASK_CATEGORY,
                  sound: 'default',
                }
              : {
                  title: CLASS_REMINDER_TITLE,
                  body: classRunBody(run.names),
                  data: { kind: LEARN_REMINDER_KIND },
                  sound: 'default',
                },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: at,
            channelId: LEARN_REMINDER_CHANNEL,
          },
        });
        count += 1;
      }
    } catch {
      // A reminder that couldn't be set must never break the app.
    }
  });
  return applying;
}

/* ------------------------------------------------------------------ */
/* After each class                                                    */
/* ------------------------------------------------------------------ */

/**
 * One class on a date (calendar_items), for the after-class reminder. Times
 * "HH:MM:SS". `slotId` is the calendar item's id and `subjectId` its subject:
 * what attendance is marked against (state/attendance.ts markClass).
 */
export type DayClass = { on: string; startsAt: string; endsAt: string; name: string; subjectId: string | null; slotId: string };

/** A class the question can mark, carried in the notification's data. */
export type AskClass = { name: string; subjectId: string; slotId: string; startsAt: string };

/** The after-class question: the day, the classes it covers and their names ("Anatomy", "Physiology"). */
export type AfterClassAsk = { on: string; names: string[]; classes: AskClass[] };

/** A notification's data → its question; null for the plain reminders (and anything else). */
export function afterClassAsk(data: unknown): AfterClassAsk | null {
  const d = data as { kind?: unknown; ask?: unknown; on?: unknown; names?: unknown; classes?: unknown } | null;
  if (!d || d.kind !== LEARN_REMINDER_KIND || d.ask !== 'attendance' || typeof d.on !== 'string' || !Array.isArray(d.classes)) return null;
  const classes = (d.classes as Partial<AskClass>[]).filter(
    (c): c is AskClass =>
      !!c && typeof c.subjectId === 'string' && typeof c.slotId === 'string' && typeof c.startsAt === 'string' && typeof c.name === 'string'
  );
  if (classes.length === 0) return null;
  const names = Array.isArray(d.names) ? (d.names as unknown[]).filter((n): n is string => typeof n === 'string') : [];
  return { on: d.on, names: names.length > 0 ? names : [...new Set(classes.map((c) => c.name))], classes };
}

export const CLASS_REMINDER_TITLE = 'Snap your notes';
export const CLASS_ASK_BODY = 'Were you there?';
/** The question's buttons (expo notification category); each opens the app, which saves the mark. */
export const CLASS_ASK_CATEGORY = 'class-ended';

let askCategory: Promise<void> | null = null;

/**
 * Yes / No / Cancelled on the after-class notification. All three open the
 * app: the mark is saved there (signed in, with an Undo), and a tap Android
 * kept while the app was closed is never lost.
 */
function ensureAskCategory(): Promise<void> {
  if (!askCategory) {
    askCategory = Notifications.setNotificationCategoryAsync(CLASS_ASK_CATEGORY, [
      { identifier: 'present', buttonTitle: 'Yes', options: { opensAppToForeground: true } },
      { identifier: 'absent', buttonTitle: 'No', options: { opensAppToForeground: true } },
      { identifier: 'cancelled', buttonTitle: 'Cancelled', options: { opensAppToForeground: true } },
    ])
      .then(() => {})
      .catch(() => {
        askCategory = null;
      });
  }
  return askCategory;
}

/** Back-to-back classes (a gap this short or none) share one reminder, after the last of them. */
const BACK_TO_BACK_MIN = 10;
/** Minutes after the class ends: once the bell has gone. */
const AFTER_CLASS_MIN = 2;
/** Dated reminders reach this many days ahead; every app open sets them again. */
const AHEAD_DAYS = 7;
const MAX_CLASS_REMINDERS = 40;

/** The next two weeks' classes, cancelled ones left out; null when they couldn't be read. */
export async function loadClasses(): Promise<DayClass[] | null> {
  const from = ymd(new Date());
  const { items, error } = await fetchCalendar(from, addDays(from, 13));
  if (error || !items) return null;
  return items
    .filter((i) => i.kind === 'class' && i.status !== 'cancelled' && !!i.startsAt && !!i.endsAt)
    .map((i) => ({
      on: i.onDate,
      startsAt: i.startsAt!,
      endsAt: i.endsAt!,
      name: i.title.trim() || 'Class',
      subjectId: i.subjectId,
      slotId: i.id,
    }));
}

/** ISO weekday (1 = Monday) of a "YYYY-MM-DD". */
export function isoDay(on: string): number {
  const d = fromYmd(on).getDay();
  return d === 0 ? 7 : d;
}

/** "HH:MM" or "HH:MM:SS" → minutes after midnight. */
export function clockMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function dateAt(on: string, time: string, plusMin = 0): Date {
  const d = fromYmd(on);
  d.setHours(0, clockMinutes(time) + plusMin, 0, 0);
  return d;
}

export type ClassRun = {
  on: string;
  endsAt: string;
  names: string[];
  /** Every class in the run, for the question's marks. */
  classes: { name: string; subjectId: string | null; slotId: string; startsAt: string }[];
};

/** Each day's classes in order, back-to-back ones joined: one reminder per run, after its last class. */
export function classRuns(classes: DayClass[]): ClassRun[] {
  const sorted = [...classes].sort((a, b) => (a.on === b.on ? clockMinutes(a.startsAt) - clockMinutes(b.startsAt) : a.on < b.on ? -1 : 1));
  const runs: ClassRun[] = [];
  for (const c of sorted) {
    const last = runs[runs.length - 1];
    const one = { name: c.name, subjectId: c.subjectId, slotId: c.slotId, startsAt: c.startsAt };
    if (last && last.on === c.on && clockMinutes(c.startsAt) - clockMinutes(last.endsAt) <= BACK_TO_BACK_MIN) {
      if (clockMinutes(c.endsAt) > clockMinutes(last.endsAt)) last.endsAt = c.endsAt;
      if (!last.names.includes(c.name)) last.names.push(c.name);
      last.classes.push(one);
    } else {
      runs.push({ on: c.on, endsAt: c.endsAt, names: [c.name], classes: [one] });
    }
  }
  return runs;
}

/** "Anatomy just ended" · "Anatomy and Physiology just ended" · "Anatomy, Physiology and Biochemistry just ended" · "Anatomy and 3 more classes just ended" */
export function classRunBody(names: string[]): string {
  const n = names.length;
  if (n <= 1) return `${names[0] ?? 'Class'} just ended`;
  if (n === 2) return `${names[0]} and ${names[1]} just ended`;
  if (n === 3) return `${names[0]}, ${names[1]} and ${names[2]} just ended`;
  return `${names[0]} and ${n - 1} more classes just ended`;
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

/**
 * Settings' row value: "After class · Mon–Sat" with a timetable (the chosen
 * time is then only for days without classes), "5:00 PM · Mon–Sat" without
 * one, or "Off".
 */
export function reminderLabel(prefs: LearnReminder | null, hasClasses = false): string {
  if (!prefs || !prefs.on || prefs.days.length === 0) return 'Off';
  return `${hasClasses ? 'After class' : reminderTime(prefs.hour, prefs.minute)} · ${reminderDays(prefs.days)}`;
}
