import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { starterSet, starterTitle } from '../data/starterQuestions';
import type { StudyTrack } from '../state/aboutYou';
import { booksApi } from '../state/books';
import { syllabusApi } from '../state/syllabus';
import { clearStart, firstStartDevOverrides, loadFirstDay, saveStart } from '../state/firstStart';
import { mistakesDevOverrides } from '../state/mistakes';
import { studyDevOverrides } from '../state/studyQuiz';
import { StartPage, StartScreen } from '../screens/StartScreen';
import { PREVIEW_USER_ID } from './previewFixtures';

/**
 * A new student's first two minutes, for the preview (22 Dec):
 *
 *   ?start=full                   from the welcome page on, as on a new phone
 *   ?start=welcome|course|score   one page (&right=0..5 answers right, &google=1 the Google button)
 *   ?firstDay=1                   Today and Study on the first day (&track=mbbs|bams|bhms|college|…)
 *
 * Nothing here runs in a release build.
 */

function query(key: string): string | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get(key) : null;
  } catch {
    return null;
  }
}

const trackParam = () => (query('track') as StudyTrack | null) ?? 'class11_12';

export function startFromQuery(): 'full' | StartPage | null {
  const v = query('start');
  return v === 'full' || v === 'welcome' || v === 'course' || v === 'score' ? v : null;
}

export function StartPreview({ page }: { page: 'full' | StartPage }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void (async () => {
      await clearStart();
      if (page === 'score') {
        const track = trackParam();
        const right = Number(query('right') ?? 4);
        // The wrong ones come after the third, as in the drawing: "3 in a row".
        const wrong = new Set([3, 4, 2, 1, 0].slice(0, 5 - right));
        await saveStart({
          track,
          at: new Date().toISOString(),
          answers: starterSet(track).questions.map((q, i) => ({ chosen: wrong.has(i) ? (q.correctIndex + 1) % 4 : q.correctIndex, seconds: 20 })),
        });
      }
      setReady(true);
    })();
  }, [page]);
  return ready ? <StartScreen preview={{ page: page === 'full' ? undefined : page, google: query('google') !== null }} /> : null;
}

export const isFirstDayPreview = () => query('firstDay') !== null;

/** After every other fake: an account with only the first five questions in it. */
export function installFirstDayFixtures() {
  if (!isFirstDayPreview()) return;
  const track = trackParam();
  const set = starterSet(track);
  firstStartDevOverrides.ownThings = async () => false;
  studyDevOverrides.quizzes = async () => [
    { id: 'sq-first', title: starterTitle(set), difficulty: 'easy', questionCount: 5, bestScore: 4, noteCount: 0, joined: false },
  ];
  studyDevOverrides.written = async () => [];
  studyDevOverrides.questions = async () => set.questions;
  booksApi.list = async () => ({ ok: true, data: [] });
  syllabusApi.subjects = async () => ({ ok: true, data: [] });
  syllabusApi.progress = async () => ({ ok: true, data: [] });
  const all = mistakesDevOverrides.load;
  mistakesDevOverrides.load = async () => ((await all?.()) ?? []).slice(0, 1);
  void AsyncStorage.setItem(`groupmate:firstDay:${PREVIEW_USER_ID}`, JSON.stringify({ track })).then(() => loadFirstDay(PREVIEW_USER_ID));
}
