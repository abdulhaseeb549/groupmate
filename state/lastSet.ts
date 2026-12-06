import AsyncStorage from '@react-native-async-storage/async-storage';
import { Difficulty } from './studyQuiz';

/**
 * The last MCQ set played on a chapter's MCQs tab (the chapter's own set or
 * one the student made: size and level), kept on the phone under its pack.
 * The tab's ring shows it. The pack row keeps only its own set's score, so
 * today's pack and Home are not changed by extra sets.
 */
export type LastSet = { score: number; total: number; difficulty: Difficulty; on: string };

const key = (packId: string) => `groupmate:lastset:${packId}`;

export async function loadLastSet(packId: string): Promise<LastSet | null> {
  try {
    const raw = await AsyncStorage.getItem(key(packId));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LastSet> | null;
    if (!v || typeof v.score !== 'number' || typeof v.total !== 'number' || v.total <= 0) return null;
    return { score: v.score, total: v.total, difficulty: v.difficulty ?? 'medium', on: v.on ?? '' };
  } catch {
    return null;
  }
}

export async function saveLastSet(packId: string, set: LastSet): Promise<void> {
  try {
    await AsyncStorage.setItem(key(packId), JSON.stringify(set));
  } catch {
    // Only the ring's number is lost.
  }
}
