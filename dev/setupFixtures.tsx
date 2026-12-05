import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AboutScreen, AllowScreen } from '../components/setup/SetupScreens';
import { ClassScreen } from '../screens/ClassScreen';
import { classSpaceDevOverrides, MySpace, SpaceDetail } from '../state/classSpace';
import { addDaysYmd, ymd } from '../state/deadlines';
import { useNavigation } from '../state/NavigationProvider';
import { PREVIEW_USER_ID } from './previewFixtures';

/**
 * The first-run setup and the class space in the web preview (DEV_PREVIEW
 * in App.tsx). `?setup=about|allow|class` opens one; `?setup=class&none=1`
 * shows the no-class page. Nothing here reaches the network.
 */

type SetupPage = 'about' | 'allow' | 'class';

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
  return v === 'about' || v === 'allow' || v === 'class' ? v : null;
}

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
}

/** Draws the picked setup page over the preview's tabs. */
export function SetupPreviewStart() {
  const [page, setPage] = useState<SetupPage | null>(startPage);
  const { openCalendar } = useNavigation();
  if (!page) return null;
  const close = () => setPage(null);
  return (
    <View style={StyleSheet.absoluteFill}>
      {page === 'about' ? (
        <AboutScreen initial={null} onSkip={close} onNext={() => setPage('allow')} />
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
