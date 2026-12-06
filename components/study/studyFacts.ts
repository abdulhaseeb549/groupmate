import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Book, booksApi } from '../../state/books';

/**
 * Small reads behind the Study tab's first screen (board TStudy2): the
 * upcoming exams for the Exams tile and the books for Books and My
 * subjects. Front-end reads only (RLS: the student's own rows).
 */

export type UpcomingExams = { count: number; nextId: string | null };

/** The preview's fakes (dev/studyFixtures.ts); empty in a real build. */
export const studyFactsDevOverrides: { upcomingExams?: () => Promise<UpcomingExams> } = {};

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Exams from today on, soonest first. */
export async function fetchUpcomingExams(): Promise<UpcomingExams> {
  if (studyFactsDevOverrides.upcomingExams) return studyFactsDevOverrides.upcomingExams();
  const { data, error } = await supabase
    .from('exams')
    .select('id, exam_on')
    .gte('exam_on', todayYmd())
    .order('exam_on')
    .limit(50);
  if (error || !data) return { count: 0, nextId: null };
  return { count: data.length, nextId: (data[0]?.id as string | undefined) ?? null };
}

/** Null until the first read lands; read again whenever `refreshKey` changes. */
export function useUpcomingExams(refreshKey?: unknown): UpcomingExams | null {
  const [value, setValue] = useState<UpcomingExams | null>(null);
  useEffect(() => {
    let alive = true;
    fetchUpcomingExams()
      .then((v) => alive && setValue(v))
      .catch(() => alive && setValue({ count: 0, nextId: null }));
    return () => {
      alive = false;
    };
  }, [refreshKey]);
  return value;
}

/** The student's books; null until read (or if the read fails). */
export function useBooks(refreshKey?: unknown): Book[] | null {
  const [books, setBooks] = useState<Book[] | null>(null);
  useEffect(() => {
    let alive = true;
    void booksApi.list().then((out) => {
      if (alive && out.ok) setBooks(out.data);
    });
    return () => {
      alive = false;
    };
  }, [refreshKey]);
  return books;
}
