import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pack, PackNote } from './studyPack';
import { Trick, tricksIn } from './tricks';

/**
 * Today's prep (boards PrepToday and PrepParts, his pick 8 Dec): today's pack
 * shown as parts. Recap = its short notes, Remember it = its memory-trick
 * cards, then the MCQs (with old mistakes mixed in), the short answers and
 * the viva call (2 min a question; the server's minutes leave it out, so old
 * apps show the same pack as before).
 */

/** Minutes a trick takes to learn. */
const TRICK_MIN = 1.5;

export type PrepShape = {
  /** The notes for Recap (every card but the tricks; all of them if there are only tricks). */
  recap: PackNote[];
  tricks: Trick[];
  /** Recap, Remember it, MCQs, Short answers, Viva: the ones this pack has. */
  parts: number;
  /** The pack's own minutes plus the tricks' and the viva's. */
  minutes: number;
};

export function prepShape(pack: Pack, hasWritten: boolean, vivaCount = 0): PrepShape {
  const tricks = tricksIn(pack.notes);
  const rest = pack.notes.filter((n) => n.kind !== 'trick');
  const recap = rest.length > 0 ? rest : pack.notes;
  const parts = (recap.length > 0 ? 1 : 0) + (tricks.length > 0 ? 1 : 0) + 1 + (hasWritten ? 1 : 0) + (vivaCount > 0 ? 1 : 0);
  return { recap, tricks, parts, minutes: (pack.minutes || 0) + Math.ceil(tricks.length * TRICK_MIN) + vivaMinutes(vivaCount) };
}

/** Recap takes about 40 s a point (6 points, 4 min). */
export function recapMinutes(points: number) {
  return Math.max(2, Math.round(points * 0.7));
}

/** The viva call: 2 minutes a question (with its follow-up). */
export function vivaMinutes(n: number) {
  return n * 2;
}

export function trickMinutes(n: number) {
  return Math.max(1, Math.ceil(n * TRICK_MIN));
}

/* Remember it has no column on daily_packs: the packs whose tricks are done are kept on the phone. */
const KEY = 'groupmate:prepTricksDone';

export async function tricksDoneFor(packId: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const ids = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(ids) && ids.includes(packId);
  } catch {
    return false;
  }
}

export async function markTricksDone(packId: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const ids = raw ? (JSON.parse(raw) as string[]) : [];
    const next = [packId, ...(Array.isArray(ids) ? ids.filter((x) => x !== packId) : [])].slice(0, 30);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Not kept: Remember it shows as not done next time.
  }
}
