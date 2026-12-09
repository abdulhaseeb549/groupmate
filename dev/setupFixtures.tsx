import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AllowScreen, SetupFlow } from '../components/setup/SetupScreens';
import { AboutStep, BooksStep, ReminderStep, SyllabusStep, YearStep } from '../components/setup/MbbsSetup';
import { ClassScreen } from '../screens/ClassScreen';
import { AboutYou, saveAboutYou, StudyTrack, TRACK_LABEL } from '../state/aboutYou';
import { Book, booksApi } from '../state/books';
import { classSpaceDevOverrides, MySpace, SpaceDetail } from '../state/classSpace';
import { saveLearnReminder } from '../state/learnReminder';
import { MbbsYear } from '../state/mbbs';
import { syllabusApi } from '../state/syllabus';
import { addDaysYmd, ymd } from '../state/deadlines';
import { useNavigation } from '../state/NavigationProvider';
import { PREVIEW_USER_ID } from './previewFixtures';

/**
 * The setup and the class space in the web preview (DEV_PREVIEW in App.tsx).
 * Nothing here reaches the network.
 *
 *   ?setup=about                MAbout (nothing picked); &track=college|mbbs|class11_12|neet_jee picks one
 *   ?setup=year                 MYear; &year=1|2|3|4|intern, &college=… fills the college
 *   ?setup=syllabus             MSyllabus; &year=…, &open=1 shows every topic, &fail=1 makes the save fail
 *   ?setup=books                LBooks (BD Chaurasia on Anatomy's slot); &year=…
 *   ?setup=reminder             LSnap, step 5; &from=settings opens it as Settings does (&on=1: already on)
 *   ?setup=flow                 the whole first run from MAbout
 *   ?setup=settings             Settings (its What you study and Daily snap reminder rows)
 *   ?setup=allow | class        EAllow, the class space (&none=1: no class)
 */

type SetupPage = 'about' | 'allow' | 'class' | 'year' | 'syllabus' | 'books' | 'reminder' | 'flow' | 'settings';

const PAGES: SetupPage[] = ['about', 'allow', 'class', 'year', 'syllabus', 'books', 'reminder', 'flow', 'settings'];

function param(name: string): string | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get(name) : null;
  } catch {
    return null;
  }
}

function startPage(): SetupPage | null {
  const v = param('setup');
  return PAGES.includes(v as SetupPage) ? (v as SetupPage) : null;
}

function yearParam(): MbbsYear {
  const v = param('year');
  if (v === 'intern') return 'intern';
  const n = Number(v);
  return n === 2 || n === 3 || n === 4 ? n : 1;
}

function trackParam(): StudyTrack | null {
  const v = param('track');
  return v && v in TRACK_LABEL ? (v as StudyTrack) : null;
}

/** MBBS first year's shelf: only Anatomy has its book yet (and whatever is added in the preview). */
const SETUP_BOOKS: Book[] = [
  { id: 'book-anat', subjectId: 'sub-anat', subjectName: 'Anatomy', title: 'BD Chaurasia Vol 1', kind: 'textbook', pageCount: 360, pagesRead: 360, status: 'ready', source: 'pdf', chapterCount: 8 },
];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let spaces: MySpace[] = [
  { id: 'space-1', name: 'CSE 3B', inviteCode: 'K7Q2MZ4P', role: 'rep', joinedAt: '2026-11-20T10:00:00Z' },
];

function detail(): SpaceDetail {
  const today = ymd(new Date());
  const people = {
    [PREVIEW_USER_ID]: { id: PREVIEW_USER_ID, name: 'Sk Rahman', initials: 'SK', bg: '#F0ECFF', fg: '#6C4CE8' },
    ayaan: { id: 'ayaan', name: 'Ayaan Shaikh', initials: 'AY', bg: '#DDF3E8', fg: '#147A52' },
  };
  return {
    memberCount: 54,
    reps: [people[PREVIEW_USER_ID], people.ayaan],
    people,
    deadlines: [
      { id: 'sd-1', title: 'DBMS assignment 3', course: 'DBMS', details: 'ER diagram', dueOn: addDaysYmd(today, 1), dueTime: '17:00', ownerId: PREVIEW_USER_ID },
      { id: 'sd-2', title: 'Lab viva', course: 'DBMS', details: 'Normalisation', dueOn: addDaysYmd(today, 5), dueTime: null, ownerId: 'ayaan' },
      { id: 'sd-3', title: 'Mid-sem exams', course: null, details: 'Units 1–3', dueOn: addDaysYmd(today, 12), dueTime: null, ownerId: 'ayaan' },
    ],
  };
}

let installed = false;
export function installSetupFixtures() {
  if (installed) return;
  installed = true;
  if (param('none') === '1') spaces = [];
  classSpaceDevOverrides.mySpaces = async () => {
    await wait(300);
    return { data: spaces, error: null };
  };
  classSpaceDevOverrides.detail = async () => {
    await wait(300);
    return { data: detail(), error: null };
  };
  classSpaceDevOverrides.create = async (name: string) => {
    await wait(500);
    spaces = [{ id: 'space-1', name, inviteCode: 'K7Q2MZ4P', role: 'rep', joinedAt: new Date().toISOString() }];
    return { data: { id: 'space-1', inviteCode: 'K7Q2MZ4P' }, error: null };
  };
  classSpaceDevOverrides.join = async () => {
    await wait(500);
    return { data: null, error: 'That class code is wrong or has been changed.' };
  };
  classSpaceDevOverrides.leave = async () => {
    spaces = [];
    return { data: true, error: null };
  };
  classSpaceDevOverrides.newCode = async () => ({ data: 'N3W9C0DE', error: null });

  // The setup's own fakes, only while a setup page is open (the pack fakes stay as they are otherwise).
  if (!startPage()) return;
  let books = [...SETUP_BOOKS];
  const create = booksApi.create;
  booksApi.list = async () => {
    await wait(250);
    return { ok: true, data: books };
  };
  booksApi.create = async (input) => {
    const out = await create(input);
    if (out.ok) books = [...books, out.data];
    return out;
  };
  if (param('on') === '1') {
    const on = { on: true, hour: 18, minute: 30, days: [1, 2, 3, 4, 5] };
    void saveLearnReminder(`${PREVIEW_USER_ID}-on`, on);
    if (startPage() === 'settings') void saveLearnReminder(PREVIEW_USER_ID, on);
  }
  const track = trackParam();
  if (startPage() === 'settings' && track) {
    void saveAboutYou(PREVIEW_USER_ID, { track, className: track === 'mbbs' ? 'Govt. Medical College, Nagpur' : 'CSE 3B, Govt. Engineering College', mbbsYear: track === 'mbbs' ? 1 : null });
  }
  let failed = false;
  syllabusApi.save = async (s) => {
    await wait(700);
    if (param('fail') === '1' && !failed) {
      failed = true;
      return { ok: false, error: "Couldn't save your syllabus. Check your internet and try again.", code: 'network' };
    }
    return { ok: true, data: s.summary };
  };
}

/** Draws the picked setup page over the preview's tabs. */
export function SetupPreviewStart() {
  const [page, setPage] = useState<SetupPage | null>(startPage);
  const { openCalendar, openSettings } = useNavigation();
  useEffect(() => {
    if (page !== 'settings') return;
    openSettings();
    setPage(null);
  }, [page, openSettings]);
  if (!page || page === 'settings') return null;
  const close = () => setPage(null);
  const track = trackParam();
  const about: AboutYou | null = track
    ? { track, className: track === 'mbbs' ? 'Govt. Medical College, Nagpur' : 'CSE 3B, Govt. Engineering College', mbbsYear: track === 'mbbs' ? 1 : null }
    : null;
  const year = yearParam();
  return (
    <View style={StyleSheet.absoluteFill}>
      {page === 'flow' ? (
        <SetupFlow userId={PREVIEW_USER_ID} mode="first" initialAbout={null} onClose={close} />
      ) : page === 'about' ? (
        <AboutStep
          initial={about}
          stepsFor={(t) => (t === 'mbbs' || t === null ? 5 : 3)}
          onSkip={close}
          onNext={(a) => setPage(a.track === 'mbbs' ? 'year' : 'allow')}
        />
      ) : page === 'year' ? (
        <YearStep course={param('course') === 'bams' || param('course') === 'bhms' ? (param('course') as 'bams' | 'bhms') : 'mbbs'} initialYear={param('year') ? year : null} initialCollege={param('college')} onBack={() => setPage('about')} onNext={() => setPage('syllabus')} />
      ) : page === 'syllabus' ? (
        <SyllabusStep
          userId={`${PREVIEW_USER_ID}-${Date.now()}`}
          year={year}
          previewOpen={param('open') === '1'}
          onBack={() => setPage('year')}
          onNext={() => setPage('books')}
        />
      ) : page === 'books' ? (
        <BooksStep year={year} onBack={() => setPage('syllabus')} onNext={() => setPage('reminder')} />
      ) : page === 'reminder' ? (
        <ReminderStep
          userId={param('on') === '1' ? `${PREVIEW_USER_ID}-on` : `${PREVIEW_USER_ID}-${Date.now()}`}
          mode={param('from') === 'settings' ? 'settings' : 'setup'}
          onBack={param('from') === 'settings' ? close : () => setPage('books')}
          onDone={close}
        />
      ) : page === 'allow' ? (
        <AllowScreen
          onBack={() => setPage('about')}
          onTimetable={() => {
            close();
            openCalendar('timetable');
          }}
          onNotNow={close}
        />
      ) : (
        <ClassScreen onClose={close} />
      )}
    </View>
  );
}
