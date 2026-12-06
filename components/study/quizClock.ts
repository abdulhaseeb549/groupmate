import { useCallback, useEffect, useRef, useState } from 'react';
import { Difficulty } from '../../state/studyQuiz';

/**
 * The MCQ clock outside Study (a chapter's test and MCQs, today's pack):
 * Study's rule, SECONDS_PER_QUESTION for every question, for the whole set;
 * a Hard set gets SECONDS_PER_HARD_QUESTION (its case questions take longer
 * to read; his call, 6 Dec). start(ms) sets it before the set opens; it
 * counts down while `running` and calls onZero once when it reaches zero.
 */

export const SECONDS_PER_QUESTION = 40;
export const SECONDS_PER_HARD_QUESTION = 60;

export function quizTimeMs(questions: number, difficulty: Difficulty = 'medium'): number {
  const per = difficulty === 'hard' ? SECONDS_PER_HARD_QUESTION : SECONDS_PER_QUESTION;
  return Math.max(1, questions) * per * 1000;
}

/** A set's time in words: "3 min 20 s", "8 min", "40 s". */
export function clockWords(ms: number): string {
  const all = Math.round(ms / 1000);
  const m = Math.floor(all / 60);
  const s = all % 60;
  if (m === 0) return `${s} s`;
  return s ? `${m} min ${s} s` : `${m} min`;
}

export function useQuizClock(running: boolean, onZero: () => void) {
  const [leftMs, setLeftMs] = useState(0);
  const zero = useRef(onZero);
  zero.current = onZero;
  const fired = useRef(true);

  useEffect(() => {
    if (!running) return;
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const step = now - last;
      last = now;
      setLeftMs((t) => Math.max(0, t - step));
    }, 250);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (running && leftMs <= 0 && !fired.current) {
      fired.current = true;
      zero.current();
    }
  }, [running, leftMs]);

  const start = useCallback((ms: number) => {
    fired.current = false;
    setLeftMs(ms);
  }, []);

  return { leftMs, start };
}
