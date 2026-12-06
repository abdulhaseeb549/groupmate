import { FocusRow, istWeekStart, weekStatsApi } from '../state/weekStats';
import { dayBefore, istIso } from '../state/studyStreak';

const ok = <T,>(data: T) => ({ ok: true as const, data });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Board TToday3 / TFocus2's week: 110, 130, 0, 90, 125, 55, 20 minutes (8 h 50 m), 11 sessions.
const MINUTES = [110, 130, 0, 90, 125, 55, 20];
const SESSIONS = [2, 2, 0, 2, 2, 2, 1];

/**
 * Fake reads for state/weekStats.ts (Home's number tiles, the Focus tab's
 * week). Days after today stay empty. `?stats=none` on web shows a student
 * with no focus sessions and no MCQs yet.
 */
export function installWeekStatsFixtures() {
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  const none = new URLSearchParams(search).get('stats') === 'none';

  weekStatsApi.focusSessions = async () => {
    await wait(200);
    if (none) return ok([]);
    const start = istWeekStart();
    const today = istIso();
    const rows: FocusRow[] = [];
    MINUTES.forEach((min, i) => {
      const day = dayBefore(start, -i);
      if (day > today || min === 0) return;
      const n = SESSIONS[i];
      for (let k = 0; k < n; k += 1) {
        // Spread over the evening, India time; the split keeps the day's total exact.
        const secs = k === n - 1 ? min * 60 - Math.floor((min * 60) / n) * (n - 1) : Math.floor((min * 60) / n);
        rows.push({ started_at: new Date(Date.parse(`${day}T${String(17 + k * 2).padStart(2, '0')}:00:00+05:30`)).toISOString(), focused_seconds: secs });
      }
    });
    return ok(rows);
  };

  // 41 of 50 right: "82%".
  weekStatsApi.attempts = async () => {
    await wait(200);
    if (none) return ok([]);
    return ok([
      { score: 9, total: 10 },
      { score: 4, total: 5 },
      { score: 12, total: 15 },
      { score: 16, total: 20 },
    ]);
  };
}
