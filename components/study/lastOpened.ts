import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The Study tab's Continue card: the chapter the student opened, made or
 * played most recently, and when. Device-local (AsyncStorage), like the
 * chat's last-read stamps: quizzes carry no "opened at" on the server, and
 * this only has to remember what this phone did.
 */

export type LastOpened = { key: string; at: string };

function storageKey(userId: string) {
  return `groupmate:studyLastOpened:${userId}`;
}

export async function loadLastOpened(userId: string): Promise<LastOpened | null> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LastOpened>;
    return typeof v.key === 'string' && typeof v.at === 'string' ? { key: v.key, at: v.at } : null;
  } catch {
    return null;
  }
}

export function saveLastOpened(userId: string, value: LastOpened) {
  void AsyncStorage.setItem(storageKey(userId), JSON.stringify(value)).catch(() => {});
}
