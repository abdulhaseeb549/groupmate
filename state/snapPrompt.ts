import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchCalendar, ymd } from './calendar';
import { clockMinutes, DEFAULT_LEARN_REMINDER, isoDay, loadLearnReminder } from './learnReminder';
import { packApi } from './studyPack';

/**
 * "Snap today's notes" on opening the app (SnapPromptHost): at most once a
 * day, and only until today's pack is made (the snap page makes it). It
 * comes once today's first class has ended; on a day with no classes, once
 * the notes reminder's time has passed on one of its days. No timetable and
 * no reminder: never.
 */

export type SnapPrompt = {
  /** The classes over so far today, in order (empty on a day without classes). */
  names: string[];
};

const key = (userId: string) => `groupmate:snapPrompt:${userId}`;

/** The web preview's clock (?snapPrompt=17:30 in dev/PreviewGate.tsx); never set in a release build. */
export const snapPromptDevOverrides: { now?: () => Date } = {};

/** Today's prompt, or null: shown already, nothing over yet, the pack is made, or it couldn't tell. */
export async function snapPromptDue(userId: string, now = snapPromptDevOverrides.now?.() ?? new Date()): Promise<SnapPrompt | null> {
  const today = ymd(now);
  const shown = await AsyncStorage.getItem(key(userId)).catch(() => null);
  if (shown === today) return null;

  const { items } = await fetchCalendar(today, today);
  if (!items) return null;
  const mins = now.getHours() * 60 + now.getMinutes();
  const classes = items
    .filter((i) => i.kind === 'class' && i.status !== 'cancelled' && !!i.startsAt && !!i.endsAt)
    .sort((a, b) => clockMinutes(a.startsAt!) - clockMinutes(b.startsAt!));

  let names: string[] = [];
  if (classes.length > 0) {
    const over = classes.filter((c) => clockMinutes(c.endsAt!) <= mins);
    if (over.length === 0) return null;
    names = [...new Set(over.map((c) => c.title.trim()).filter(Boolean))];
  } else {
    const prefs = (await loadLearnReminder(userId)) ?? DEFAULT_LEARN_REMINDER;
    if (!prefs.on || !prefs.days.includes(isoDay(today)) || mins < prefs.hour * 60 + prefs.minute) return null;
  }

  const pack = await packApi.today();
  if (!pack.ok || pack.data) return null;
  return { names };
}

/** Today's prompt has been shown: not again until tomorrow. */
export async function markSnapPrompted(userId: string, now = new Date()): Promise<void> {
  await AsyncStorage.setItem(key(userId), ymd(now)).catch(() => {});
}
