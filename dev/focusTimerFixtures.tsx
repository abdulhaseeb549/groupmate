import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { INSTAGRAM, setAppBlockPreview, YOUTUBE } from '../modules/app-block';
import { ClassScreen } from '../screens/ClassScreen';
import { askForAccess, setBlockPrefsPreview } from '../state/appBlock';
import { BoardRow, focusBoardDevOverrides, weekStartIst } from '../state/focusBoard';
import { focusRoomDevOverrides, RoomPerson } from '../state/focusRoom';
import { focusTimerDevOverrides, openFocusRoute, pinPhoneForTimer, startTimer, TimerPlan } from '../state/focusTimer';
import { PREVIEW_USER_ID } from './previewFixtures';
import { installScreenTimeFixtures, PREVIEW_LAUNCHER_APPS } from './screenTimeFixtures';

/**
 * Focus timer fakes for DEV_PREVIEW (boards TStart, TTimer, TBreak, TDone,
 * QClass, QRoom, QBoard, SToday, SWeek, SUsage, XApps, XAccess, XPaused,
 * XStrict). On web, `?focus2=start|timer|break|done|class|room|board|screen|
 * screenweek|usage|apps|access|paused|reels|strict` opens one. The room is a
 * fixed list of classmates and the board a fixed week; app pausing is a
 * stand-in that pauses nothing: none of it proves presence, the database
 * function or the Accessibility service work.
 */

const PLAN: TimerPlan = { mode: 'pomodoro', focusMin: 25, breakMin: 5, longBreakMin: 15, rounds: 4, subject: 'Chemistry' };
const SPACE = { spaceId: 'space-1', spaceName: 'CSE 3B' };
const MIN = 60_000;
const BLOCK = { apps: ['com.snapchat.android', 'com.pubg.imobile'], reels: [INSTAGRAM, YOUTUBE] };

const PEOPLE: [string, string, string, string, number, 'focus' | 'break'][] = [
  ['ayaan', 'Ayaan Shaikh', '#DDF3E8', '#147A52', 52, 'focus'],
  ['priya', 'Priya Nair', '#FDE6EF', '#A33461', 47, 'focus'],
  ['zoya', 'Zoya Khan', '#E1EEFF', '#2B5FB0', 42, 'focus'],
  ['rohan', 'Rohan Patil', '#FFF1CC', '#6B5000', 38, 'break'],
  ['meera', 'Meera Iyer', '#FFE8D9', '#A8501A', 33, 'focus'],
  ['kabir', 'Kabir Das', '#ECEBFF', '#3F44B8', 29, 'focus'],
  ['sana', 'Sana Mirza', '#DDF3E8', '#147A52', 24, 'focus'],
  ['arjun', 'Arjun Rao', '#E1EEFF', '#2B5FB0', 18, 'focus'],
  ['isha', 'Isha Gupta', '#FDE6EF', '#A33461', 15, 'break'],
  ['dev', 'Dev Joshi', '#FFF1CC', '#6B5000', 11, 'focus'],
  ['neha', 'Neha Kulkarni', '#FFE8D9', '#A8501A', 6, 'focus'],
];

function initials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function fakeRoom(): RoomPerson[] {
  const at = Date.now();
  return PEOPLE.map(([id, name, bg, fg, min, phase], i) => {
    const into = ((min % 25) || 25) * MIN;
    return {
      v: 1,
      id,
      isMe: false,
      name,
      initials: initials(name),
      bg,
      fg,
      mode: 'pomodoro',
      phase,
      paused: false,
      focusedMs: min * MIN,
      at,
      endsAt: phase === 'focus' ? at + 25 * MIN - into : at + (2 + i) * 30_000,
      lenMs: phase === 'focus' ? 25 * MIN : 5 * MIN,
    };
  });
}

// This week: you are #4, 40 min behind #3 (the boards' numbers).
const WEEK: [string, string, string, string, number, number][] = [
  ['ayaan', 'Ayaan Shaikh', '#DDF3E8', '#147A52', 560, 95],
  ['priya', 'Priya Nair', '#FDE6EF', '#A33461', 465, 80],
  ['zoya', 'Zoya Khan', '#E1EEFF', '#2B5FB0', 410, 60],
  [PREVIEW_USER_ID, 'Sk Rahman', '#F0ECFF', '#6C4CE8', 370, 100],
  ['rohan', 'Rohan Patil', '#FFF1CC', '#6B5000', 330, 40],
  ['meera', 'Meera Iyer', '#FFE8D9', '#A8501A', 295, 35],
  ['kabir', 'Kabir Das', '#ECEBFF', '#3F44B8', 220, 30],
  ['sana', 'Sana Mirza', '#DDF3E8', '#147A52', 135, 25],
  ['arjun', 'Arjun Rao', '#E1EEFF', '#2B5FB0', 65, 20],
  ['isha', 'Isha Gupta', '#FDE6EF', '#A33461', 0, 0],
];

function fakeBoard(weekStart: string): BoardRow[] {
  const last = weekStart !== weekStartIst(0);
  const rows = WEEK.map(([userId, name, bg, fg, minutes, today], i) => ({
    userId,
    name,
    initials: initials(name),
    bg,
    fg,
    avatarUrl: null,
    minutes: last ? Math.round(minutes * (0.6 + ((i * 37) % 50) / 100)) : minutes,
    todayMinutes: last ? 0 : today,
    sessions: Math.ceil(minutes / 25),
    rank: 0,
    isMe: userId === PREVIEW_USER_ID,
  }));
  rows.sort((a, b) => b.minutes - a.minutes);
  return rows.map((r) => ({ ...r, rank: 1 + rows.filter((o) => o.minutes > r.minutes).length }));
}

let installed = false;

export function installFocusTimerFixtures() {
  if (installed) return;
  installed = true;
  focusTimerDevOverrides.noNetwork = true;
  const page = which();
  installScreenTimeFixtures(page);
  let on = page !== 'access';
  setAppBlockPreview({
    isEnabled: () => on,
    openSettings: async () => {
      on = true;
      return true;
    },
    openAppInfo: async () => true,
    set: () => true,
    stop: () => true,
    tried: () => 0,
    takeBlocked: () => null,
    grantPass: async () => true,
    goHome: async () => true,
    listApps: async () => PREVIEW_LAUNCHER_APPS,
  });
  setBlockPrefsPreview(BLOCK);
  const room = fakeRoom();
  focusRoomDevOverrides.people = () => room;
  focusBoardDevOverrides.load = async (_spaceId, weekStart) => {
    await new Promise((r) => setTimeout(r, 400));
    return fakeBoard(weekStart);
  };
}

function which(): string | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get('focus2') : null;
  } catch {
    return null;
  }
}

export function FocusTimerPreviewStart() {
  const done = useRef(false);
  const [page, setPage] = useState<string | null>(null);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const name = which();
    setPage(name);
    const now = Date.now();
    if (name === 'start') openFocusRoute({ name: 'start' });
    else if (name === 'room') openFocusRoute({ name: 'room', ...SPACE });
    else if (name === 'board') openFocusRoute({ name: 'board', ...SPACE });
    else if (name === 'screen' || name === 'usage') openFocusRoute({ name: 'screen', tab: 'today' });
    else if (name === 'screenweek') openFocusRoute({ name: 'screen', tab: 'week' });
    else if (name === 'apps') openFocusRoute({ name: 'apps' });
    else if (name === 'access') askForAccess(() => {});
    else if (name === 'timer') {
      // Round 2 of 4, 18:46 left, 4 apps paused.
      startTimer({ plan: PLAN, ...SPACE, block: BLOCK, startedAt: now - 30 * MIN - (6 * 60 + 14) * 1000 });
      void pinPhoneForTimer();
    } else if (name === 'strict') {
      // Strict mode, round 2 of 4.
      startTimer({ plan: PLAN, ...SPACE, block: BLOCK, strict: true, startedAt: now - 30 * MIN - (6 * 60 + 14) * 1000 });
    } else if (name === 'paused' || name === 'reels') {
      // A paused app just sent the student back.
      startTimer({ plan: PLAN, ...SPACE, block: BLOCK, startedAt: now - 30 * MIN - (6 * 60 + 14) * 1000 });
      openFocusRoute(name === 'reels' ? { name: 'paused', pkg: INSTAGRAM, kind: 'reels' } : { name: 'paused', pkg: 'com.snapchat.android', kind: 'app' });
    } else if (name === 'break') {
      // After round 2: the short break, 4:16 left.
      startTimer({ plan: PLAN, ...SPACE, block: BLOCK, startedAt: now - 55 * MIN - 44_000 });
      void pinPhoneForTimer();
    } else if (name === 'done') {
      // All 4 rounds: ends two seconds after opening, then TDone.
      startTimer({ plan: PLAN, ...SPACE, block: BLOCK, startedAt: now - 115 * MIN + 2_000 });
    }
  }, []);

  if (page === 'class') {
    return (
      <View style={StyleSheet.absoluteFill}>
        <ClassScreen onClose={() => setPage(null)} />
      </View>
    );
  }
  return null;
}
