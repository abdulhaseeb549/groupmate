import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The two goals behind the Screen time rings card: minutes of focus a day
 * (green ring) and minutes on the phone a day (amber ring). Both start at
 * 3 hours (his pick, 8 Dec 2026) and are changed in Focus settings. Kept on
 * this phone, like the other focus choices.
 */
export type RingGoals = { focusMin: number; phoneMin: number };

export const DEFAULT_RING_GOALS: RingGoals = { focusMin: 180, phoneMin: 180 };
export const GOAL_CHOICES = [120, 180, 240] as const;

const KEY = 'groupmate:ringGoals';

function pick(v: unknown, fallback: number): number {
  return typeof v === 'number' && (GOAL_CHOICES as readonly number[]).includes(v) ? v : fallback;
}

export async function loadRingGoals(): Promise<RingGoals> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : null;
    return { focusMin: pick(v?.focusMin, DEFAULT_RING_GOALS.focusMin), phoneMin: pick(v?.phoneMin, DEFAULT_RING_GOALS.phoneMin) };
  } catch {
    return DEFAULT_RING_GOALS;
  }
}

export async function saveRingGoals(goals: RingGoals): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(goals));
  } catch {
    // Stays as it was.
  }
}

/** "3 h" */
export function goalLabel(min: number): string {
  return `${Math.round(min / 60)} h`;
}
