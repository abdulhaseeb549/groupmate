import { setScreenTimePreview, UsageWindow } from '../modules/screen-time';
import { screenTimeApi } from '../state/screenTime';
import { dayBefore, istIso } from '../state/studyStreak';

/**
 * Screen time fakes for DEV_PREVIEW (boards SToday, SWeek, SUsage). On web,
 * `?focus2=screen|screenweek|usage` opens one (focusTimerFixtures.tsx).
 * Nothing here proves the Android usage log is read right: that needs a
 * phone.
 */

const MIN = 60_000;

function tile(bg: string, letter: string, fg = '#FFFFFF'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="29" fill="${bg}"/><text x="48" y="62" font-family="Arial" font-size="44" font-weight="700" fill="${fg}" text-anchor="middle">${letter}</text></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

const APPS: Record<string, { label: string; icon: string }> = {
  'com.instagram.android': { label: 'Instagram', icon: tile('#D6307A', 'I') },
  'com.google.android.youtube': { label: 'YouTube', icon: tile('#FF2D2D', 'Y') },
  'com.snapchat.android': { label: 'Snapchat', icon: tile('#FFF46B', 'S', '#1A1A1A') },
  'com.pubg.imobile': { label: 'BGMI', icon: tile('#2B2E36', 'B', '#F5B323') },
  'com.twitter.android': { label: 'X', icon: tile('#111111', 'X') },
  'com.netflix.mediaclient': { label: 'Netflix', icon: tile('#141414', 'N', '#E50914') },
  'com.whatsapp': { label: 'WhatsApp', icon: tile('#25D366', 'W') },
  'com.google.android.dialer': { label: 'Phone', icon: tile('#1A73E8', 'P') },
  'com.android.settings': { label: 'Settings', icon: tile('#5F6368', 'S') },
};

/** The phone's apps for the XApps list (app pausing preview). */
export const PREVIEW_LAUNCHER_APPS = [
  { pkg: 'com.instagram.android', label: 'Instagram', always: false },
  { pkg: 'com.google.android.youtube', label: 'YouTube', always: false },
  { pkg: 'com.snapchat.android', label: 'Snapchat', always: false },
  { pkg: 'com.pubg.imobile', label: 'BGMI', always: false },
  { pkg: 'com.twitter.android', label: 'X', always: false },
  { pkg: 'com.netflix.mediaclient', label: 'Netflix', always: false },
  { pkg: 'com.whatsapp', label: 'WhatsApp', always: true },
  { pkg: 'com.google.android.dialer', label: 'Phone', always: true },
  { pkg: 'com.android.settings', label: 'Settings', always: true },
];

// Phone and focus per day, oldest first (Sun … Today in the board).
const PHONE_H = [4.6, 3.9, 4.4, 3.2, 2.8, 3.6, 4.08];
const FOCUS_MIN = [90, 132, 108, 156, 180, 120, 130];

function windowFor(i: number): UsageWindow {
  const total = PHONE_H[i] * 60 * MIN;
  return {
    totalMs: total,
    unlocks: 46,
    apps: [
      { pkg: 'com.instagram.android', ms: 82 * MIN, launchable: true, own: false },
      { pkg: 'com.google.android.youtube', ms: 58 * MIN, launchable: true, own: false },
      { pkg: 'com.groupmate.app', ms: 40 * MIN, launchable: true, own: true },
      { pkg: 'com.snapchat.android', ms: 34 * MIN, launchable: true, own: false },
      { pkg: 'com.pubg.imobile', ms: 25 * MIN, launchable: true, own: false },
      { pkg: 'com.twitter.android', ms: 12 * MIN, launchable: true, own: false },
      { pkg: 'com.whatsapp', ms: 31 * MIN, launchable: true, own: false },
    ],
  };
}

export function installScreenTimeFixtures(page: string | null) {
  let access = page !== 'usage';
  setScreenTimePreview({
    hasAccess: () => access,
    openAccessSettings: async () => {
      access = true;
      return true;
    },
    windows: async (starts) => {
      await new Promise((r) => setTimeout(r, 300));
      return starts.map((_, i) =>
        i < 7 ? windowFor(i) : i === 7 ? { totalMs: 6.8 * 60 * MIN, unlocks: 70, apps: [] } : { totalMs: 32.5 * 60 * 60 * MIN / 60, unlocks: 0, apps: [] }
      );
    },
    apps: async (pkgs) => pkgs.map((pkg) => ({ pkg, label: APPS[pkg]?.label ?? null, icon: APPS[pkg]?.icon ?? null })),
  });
  screenTimeApi.focusByDay = async () => {
    const today = istIso();
    const m = new Map<string, number>();
    FOCUS_MIN.forEach((min, i) => m.set(dayBefore(today, 6 - i), min));
    return { ok: true, data: m };
  };
}
