import { supabase } from '../lib/supabase';
import { requestNotesReschedule } from './learnReminder';

/**
 * Attendance (board ASubjects): per-subject percent with "Can miss" from
 * the `attendance_summary` RPC, and one mark per class written straight to
 * `attendance_records` (docs/STUDY_AGENT_API.md §3, §4). A mark is keyed by
 * (subject, day, start time), so marking again just changes it.
 */

export type AttendanceStatus = 'present' | 'absent' | 'cancelled';

export type SubjectAttendance = {
  subjectId: string;
  name: string;
  code: string | null;
  target: number;
  held: number;
  attended: number;
  /** null until a class has been marked. */
  percent: number | null;
  canMiss: number;
  /** Classes in a row to get back to the target; null when that can't happen this term. */
  mustAttend: number | null;
};

export type ClassMark = {
  subjectId: string;
  /** timetable_slots id, when the class came from the timetable. */
  slotId: string | null;
  classOn: string;
  /** "HH:MM:SS" */
  startsAt: string | null;
};

/** Fixtures for the web preview (dev/calendarFixtures.ts). */
export const attendanceDevOverrides: {
  summary?: () => Promise<SubjectAttendance[]>;
  mark?: (c: ClassMark, status: AttendanceStatus | null) => Promise<{ error: string | null }>;
} = {};

export async function fetchAttendance(): Promise<{ rows: SubjectAttendance[] | null; error: string | null }> {
  if (attendanceDevOverrides.summary) return { rows: await attendanceDevOverrides.summary(), error: null };
  const { data, error } = await supabase.rpc('attendance_summary');
  if (error) return { rows: null, error: 'Could not load attendance. Check your internet and try again.' };
  return {
    rows: (data ?? []).map((r: any) => ({
      subjectId: r.subject_id,
      name: r.name,
      code: r.code ?? null,
      target: Number(r.target ?? 75),
      held: Number(r.held ?? 0),
      attended: Number(r.attended ?? 0),
      percent: r.percent === null || r.percent === undefined ? null : Math.round(Number(r.percent)),
      canMiss: Number(r.can_miss ?? 0),
      mustAttend: r.must_attend === null || r.must_attend === undefined ? null : Number(r.must_attend),
    })),
    error: null,
  };
}

/**
 * Marks one class. `status: null` takes the mark away again (Undo when the
 * class had no mark before).
 */
export async function markClass(c: ClassMark, status: AttendanceStatus | null): Promise<{ error: string | null }> {
  if (attendanceDevOverrides.mark) return attendanceDevOverrides.mark(c, status);
  if (status === null) {
    let q = supabase.from('attendance_records').delete().eq('subject_id', c.subjectId).eq('class_on', c.classOn);
    q = c.startsAt ? q.eq('starts_at', c.startsAt) : q.is('starts_at', null);
    const { error } = await q;
    // An undone "cancelled" brings the class's reminder back.
    if (!error) requestNotesReschedule();
    return { error: error ? 'Could not undo that. Try again.' : null };
  }
  const { error } = await supabase.from('attendance_records').upsert(
    {
      subject_id: c.subjectId,
      slot_id: c.slotId,
      class_on: c.classOn,
      starts_at: c.startsAt,
      status,
      marked_at: new Date().toISOString(),
    },
    { onConflict: 'subject_id,class_on,starts_at' }
  );
  // A cancelled class gets no "Snap your notes".
  if (!error && status === 'cancelled') requestNotesReschedule();
  return { error: error ? 'Could not save that. Try again.' : null };
}

/** Whole-term percent across subjects (the big number on ASubjects). */
export function overallPercent(rows: SubjectAttendance[]): number | null {
  const held = rows.reduce((n, r) => n + r.held, 0);
  if (held === 0) return null;
  const attended = rows.reduce((n, r) => n + r.attended, 0);
  return Math.round((100 * attended) / held);
}

/** The target most subjects share ("Your college needs 75%"). */
export function usualTarget(rows: SubjectAttendance[]): number {
  const count = new Map<number, number>();
  rows.forEach((r) => count.set(r.target, (count.get(r.target) ?? 0) + 1));
  let best = 75;
  let n = 0;
  count.forEach((c, t) => {
    if (c > n) {
      best = t;
      n = c;
    }
  });
  return best;
}
