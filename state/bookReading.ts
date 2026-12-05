import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Where the student is in each book (the reader, 6 Dec), kept on the phone
 * next to the book's file (utils/bookFiles). Not `books.pages_read`: that
 * column counts the pages READ IN when the book was added, and its trigger
 * (migration 0032, book_pages_progress) sets the book's status from it.
 *
 * One small JSON map: { [bookId]: { page, total, at } }.
 */

export type ReadingSpot = { page: number; total: number; at: number };

const KEY = 'gm.bookReading.v1';
let cache: Record<string, ReadingSpot> | null = null;

async function load(): Promise<Record<string, ReadingSpot>> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    cache = parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    cache = {};
  }
  return cache!;
}

export const readingApi = {
  async all(): Promise<Record<string, ReadingSpot>> {
    return { ...(await load()) };
  },

  async get(bookId: string): Promise<ReadingSpot | null> {
    return (await load())[bookId] ?? null;
  },

  async save(bookId: string, page: number, total: number): Promise<void> {
    const map = await load();
    map[bookId] = { page: Math.max(1, Math.round(page)), total: Math.max(1, Math.round(total)), at: Date.now() };
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(map));
    } catch {
      // the spot is kept for this session
    }
  },

  async forget(bookId: string): Promise<void> {
    const map = await load();
    if (!(bookId in map)) return;
    delete map[bookId];
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(map));
    } catch {
      // kept in memory only
    }
  },
};

/** The book read last, among those still on the shelf. */
export function lastRead(spots: Record<string, ReadingSpot>, bookIds: string[]): { bookId: string; spot: ReadingSpot } | null {
  let best: { bookId: string; spot: ReadingSpot } | null = null;
  for (const id of bookIds) {
    const spot = spots[id];
    if (spot && (!best || spot.at > best.spot.at)) best = { bookId: id, spot };
  }
  return best;
}
