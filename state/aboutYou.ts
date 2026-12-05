import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * "About you" from the first-run setup (board EAbout): what the student is
 * studying for, and their class. Neither has a column in the backend yet
 * (profiles and study_prefs have nothing for them), so both stay on this
 * phone, per account, the same way the active project and welcomeSeen do.
 *
 * Read back by Settings (the "CSE 3B · College" chip) and by the class
 * screen (the suggested name when making a class).
 */

export type StudyTrack = 'college' | 'class11_12' | 'neet' | 'jee';

export const TRACK_LABEL: Record<StudyTrack, string> = {
  college: 'College',
  class11_12: 'Class 11–12',
  neet: 'NEET',
  jee: 'JEE',
};

export type AboutYou = {
  track: StudyTrack | null;
  /** "CSE 3B, Govt. Engineering College". */
  className: string | null;
};

const aboutKey = (userId: string) => `groupmate:aboutYou:${userId}`;
const setupKey = (userId: string) => `groupmate:setupSeen:${userId}`;

export async function loadAboutYou(userId: string): Promise<AboutYou | null> {
  try {
    const raw = await AsyncStorage.getItem(aboutKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AboutYou>;
    const track = parsed.track && parsed.track in TRACK_LABEL ? parsed.track : null;
    const className = typeof parsed.className === 'string' && parsed.className.trim() ? parsed.className.trim() : null;
    return { track, className };
  } catch {
    return null;
  }
}

export async function saveAboutYou(userId: string, about: AboutYou): Promise<void> {
  try {
    await AsyncStorage.setItem(aboutKey(userId), JSON.stringify(about));
  } catch {
    // Losing the chip in Settings is survivable.
  }
}

/** "CSE 3B · College": the part of the class before the first comma, then the track. */
export function aboutChip(about: AboutYou | null): string | null {
  if (!about) return null;
  const cls = about.className?.split(',')[0].trim() || null;
  const parts = [cls, about.track ? TRACK_LABEL[about.track] : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * Whether this account has already been through the setup screens on this
 * phone. Set the moment they are shown, so nobody sees them twice, even if
 * the app is closed halfway.
 */
export async function loadSetupSeen(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(setupKey(userId))) === '1';
  } catch {
    // Can't tell: skip rather than show it again.
    return true;
  }
}

export async function saveSetupSeen(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(setupKey(userId), '1');
  } catch {
    // Seeing it once more is survivable.
  }
}
