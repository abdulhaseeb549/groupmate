import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'groupmate:confirmEmail';
/** The link in the email works for a day; after that the page would only mislead. */
const KEEP_MS = 24 * 60 * 60 * 1000;

/** An account made on this phone whose email isn't confirmed yet. `sentAt`: when the last email went, or null if not from here. */
export type PendingEmail = { email: string; sentAt: number | null };

/** The email we are waiting for, so closing the app comes back to "Check your email". Never the password. */
export async function loadPendingEmail(): Promise<PendingEmail | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as { email?: unknown; sentAt?: unknown; at?: unknown }) : null;
    if (typeof saved?.email !== 'string' || typeof saved.at !== 'number' || Date.now() - saved.at > KEEP_MS) return null;
    return { email: saved.email, sentAt: typeof saved.sentAt === 'number' ? saved.sentAt : null };
  } catch {
    return null;
  }
}

export async function savePendingEmail(p: PendingEmail): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...p, at: Date.now() }));
  } catch {
    // The page is still on screen; only reopening the app forgets it.
  }
}

export async function clearPendingEmail(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // It ends by itself in a day.
  }
}
