import { supabase } from '../lib/supabase';
import { callFn, callRpc, query, Result } from './studyCall';

/**
 * The syllabus: read from a photo, a PDF or typed text by `read-study`
 * (action `syllabus`), checked by the student (board FSyllabus), then saved
 * with `save_syllabus`. Plus the two read-outs built on it: progress per
 * subject (BBooks) and today's classes with their next topics (BLearned).
 */

export type Subject = { id: string; name: string; code: string | null; position: number };

export type ParsedSubject = {
  name: string;
  code: string | null;
  existingSubjectId: string | null;
  units: { title: string; topics: string[] }[];
};

export type ParsedSyllabus = {
  subjects: ParsedSubject[];
  summary: { subjects: number; units: number; topics: number };
};

export type BookStatus = 'book' | 'reading' | 'notes' | null;

export type SubjectProgress = {
  subjectId: string;
  name: string;
  code: string | null;
  units: number;
  unitsDone: number;
  topics: number;
  topicsLearned: number;
  bookStatus: BookStatus;
};

export type ClassTopic = { topicId: string; unitId: string; title: string };

export type TodaysClass = {
  slotId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string | null;
  startsAt: string;
  topics: ClassTopic[];
};

/** One topic on the Syllabus page: learned or not, and where a book covers it. */
export type OutlineTopic = {
  id: string;
  title: string;
  /** First day it showed up in "what did you learn today"; null = not yet. */
  learnedOn: string | null;
  bookId: string | null;
  pageFrom: number | null;
  pageTo: number | null;
};

/** One unit: done by hand (`doneAt`) or when every topic is learned. */
export type OutlineUnit = { id: string; title: string; doneAt: string | null; topics: OutlineTopic[] };

/** A subject with its units, in syllabus order. */
export type OutlineSubject = { id: string; name: string; code: string | null; units: OutlineUnit[] };

/** The same rule as `syllabus_progress`: ticked by hand, or every topic learned. */
export function unitDone(u: OutlineUnit): boolean {
  return u.doneAt !== null || (u.topics.length > 0 && u.topics.every((t) => t.learnedOn !== null));
}

/** Syllabus text or page pictures (JPEG base64): up to 8 images, 120 000 characters. */
export type SyllabusInput = { text?: string; images?: { page: number; data: string }[] };

export const syllabusApi = {
  async read(input: SyllabusInput): Promise<Result<ParsedSyllabus>> {
    const out = await callFn<{ syllabus?: ParsedSyllabus }>('read-study', {
      action: 'syllabus',
      source: {
        text: input.text?.slice(0, 120_000) || undefined,
        images: input.images?.slice(0, 8),
      },
    });
    if (!out.ok) return out;
    const s = out.data.syllabus;
    if (!s || !Array.isArray(s.subjects) || s.subjects.length === 0) {
      return { ok: false, error: "Couldn't find a syllabus there. Try a clearer photo.", code: 'unreadable' };
    }
    return { ok: true, data: s };
  },

  /** Merges by name and never deletes. */
  async save(s: ParsedSyllabus): Promise<Result<{ subjects: number; units: number; topics: number }>> {
    return callRpc('save_syllabus', {
      p_payload: {
        subjects: s.subjects.map((x) => ({ name: x.name, code: x.code, units: x.units })),
      },
    });
  },

  async progress(): Promise<Result<SubjectProgress[]>> {
    const out = await callRpc<any[]>('syllabus_progress');
    if (!out.ok) return out;
    return {
      ok: true,
      data: (out.data ?? []).map((r) => ({
        subjectId: r.subject_id,
        name: r.name,
        code: r.code ?? null,
        units: r.units ?? 0,
        unitsDone: r.units_done ?? 0,
        topics: r.topics ?? 0,
        topicsLearned: r.topics_learned ?? 0,
        bookStatus: r.book_status ?? null,
      })),
    };
  },

  async subjects(): Promise<Result<Subject[]>> {
    const out = await query<any[]>(() =>
      supabase.from('subjects').select('id, name, code, position').is('archived_at', null).order('position')
    );
    if (!out.ok) return out;
    return { ok: true, data: (out.data ?? []).map((r) => ({ id: r.id, name: r.name, code: r.code ?? null, position: r.position ?? 0 })) };
  },

  /** The Syllabus page: every subject with units, its units and their topics. */
  async outline(): Promise<Result<OutlineSubject[]>> {
    const out = await query<any[]>(() =>
      supabase
        .from('subjects')
        .select(
          'id, name, code, position, syllabus_units(id, title, position, done_at, syllabus_topics(id, title, position, learned_on, book_id, page_from, page_to))'
        )
        .is('archived_at', null)
        .order('position')
    );
    if (!out.ok) return out;
    const byPosition = (a: any, b: any) => (a.position ?? 0) - (b.position ?? 0);
    return {
      ok: true,
      data: (out.data ?? [])
        .map((r) => ({
          id: r.id,
          name: r.name,
          code: r.code ?? null,
          units: [...(r.syllabus_units ?? [])].sort(byPosition).map((u: any) => ({
            id: u.id,
            title: u.title,
            doneAt: u.done_at ?? null,
            topics: [...(u.syllabus_topics ?? [])].sort(byPosition).map((t: any) => ({
              id: t.id,
              title: t.title,
              learnedOn: t.learned_on ?? null,
              bookId: t.book_id ?? null,
              pageFrom: t.page_from ?? null,
              pageTo: t.page_to ?? null,
            })),
          })),
        }))
        .filter((x) => x.units.length > 0),
    };
  },

  /** Ticks a unit done by hand (or takes the tick away). */
  async setUnitDone(unitId: string, done: boolean): Promise<Result<null>> {
    const out = await query<null>(() =>
      supabase
        .from('syllabus_units')
        .update({ done_at: done ? new Date().toISOString() : null })
        .eq('id', unitId)
    );
    if (!out.ok) return out;
    return { ok: true, data: null };
  },

  async todaysClasses(): Promise<Result<TodaysClass[]>> {
    const out = await callRpc<any[]>('todays_class_topics');
    if (!out.ok) return out;
    return {
      ok: true,
      data: (out.data ?? []).map((r) => ({
        slotId: r.slot_id,
        subjectId: r.subject_id,
        subjectName: r.subject_name,
        subjectCode: r.subject_code ?? null,
        startsAt: r.starts_at,
        topics: Array.isArray(r.topics) ? r.topics : [],
      })),
    };
  },
};

/** Two letters for a subject tile: "MA" for Maths, "DB" for Database Management. */
export function subjectInitials(name: string, code?: string | null): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length >= 2 && /^[A-Za-z]/.test(words[1])) return (words[0][0] + words[1][0]).toUpperCase();
  const w = words[0] ?? code ?? '?';
  return w.slice(0, 2).toUpperCase();
}
