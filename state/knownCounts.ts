import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The last number each tile had, kept on this phone per account (22 Dec: a
 * tile shows only when it holds something). Study and Today show their tiles
 * from these at once, so a tile doesn't appear a second late on every visit,
 * and one that can't be read (no internet) stays instead of vanishing.
 *
 * A fresh number of null means "not known": the last one is kept. A real 0
 * takes the tile away.
 */

/** Study's tiles, Today's three number tiles, and Today's streak. */
const PLACES = ['study', 'today', 'streak'] as const;

type Counts<K extends string> = Partial<Record<K, number>>;

/** Read once per app run, then kept here: moving between tabs never waits. */
const memory = new Map<string, Counts<string>>();

const storeKey = (place: string, userId: string) => `groupmate:tiles:${place}:${userId}`;

async function readCounts(key: string): Promise<Counts<string>> {
  const known = memory.get(key);
  if (known) return known;
  try {
    const raw = await AsyncStorage.getItem(key);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    const out: Counts<string> = {};
    if (saved && typeof saved === 'object') {
      for (const [k, v] of Object.entries(saved)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
    // Something fresh may have landed while the phone was being read: it wins.
    const now = { ...out, ...memory.get(key) };
    memory.set(key, now);
    return now;
  } catch {
    return memory.get(key) ?? {};
  }
}

/** Read before the app draws (FirstRunGate), so the tiles are right from the first moment. */
export async function loadKnownCounts(userId: string): Promise<void> {
  await Promise.all(PLACES.map((place) => readCounts(storeKey(place, userId))));
}

/** Fresh numbers over the last known ones; the unknown (null) are left out. */
export function mergeCounts<K extends string>(known: Counts<K>, fresh: Record<K, number | null>): Counts<K> {
  const out: Counts<K> = { ...known };
  for (const k of Object.keys(fresh) as K[]) {
    const v = fresh[k];
    if (v !== null) out[k] = v;
  }
  return out;
}

const same = (a: Counts<string>, b: Counts<string>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => a[k] === b[k]);
};

/**
 * The tiles' numbers for one page: this read's where it has landed, else the
 * last known. A key that is missing has never been read on this phone.
 */
export function useKnownCounts<K extends string>(place: (typeof PLACES)[number], userId: string | undefined, fresh: Record<K, number | null>): Counts<K> {
  const key = userId ? storeKey(place, userId) : null;
  const [known, setKnown] = useState<{ key: string | null; counts: Counts<string> }>(() => ({ key, counts: (key && memory.get(key)) || {} }));
  const print = JSON.stringify(fresh);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    void readCounts(key).then((before) => {
      const next = mergeCounts(before, JSON.parse(print) as Record<string, number | null>);
      if (!same(before, next)) {
        memory.set(key, next);
        void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
      }
      if (alive) setKnown((now) => (now.key === key && same(now.counts, next) ? now : { key, counts: next }));
    });
    return () => {
      alive = false;
    };
  }, [key, print]);

  return useMemo(
    () => mergeCounts((known.key === key ? known.counts : {}) as Counts<K>, JSON.parse(print) as Record<K, number | null>),
    [known, key, print]
  );
}
