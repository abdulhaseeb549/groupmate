import AsyncStorage from '@react-native-async-storage/async-storage';
import { COURSE_LABEL, isMedCourse, type MbbsYear } from './mbbs';

/**
 * "About you" from the first-run setup (boards MAbout, MYear): what the
 * student is studying, their class or college, and for MBBS their year.
 * None has a column in the backend yet (profiles and study_prefs have
 * nothing for them), so all stay on this phone, per account, the same way
 * the active project and welcomeSeen do.
 *
 * Read back by Settings (the "CSE 3B · College" chip, "What you study") and
 * by the class screen (the suggested name when making a class).
 */

/** 'neet' and 'jee' are older choices (one tile each before "NEET · JEE"); kept so saved ones still read. */
export type StudyTrack = 'mbbs' | 'bams' | 'bhms' | 'college' | 'class11_12' | 'neet_jee' | 'neet' | 'jee';

export const TRACK_LABEL: Record<StudyTrack, string> = {
  mbbs: 'MBBS',
  bams: 'BAMS',
  bhms: 'BHMS',
  college: 'College',
  class11_12: 'Class 11–12',
  neet_jee: 'NEET · JEE',
  neet: 'NEET',
  jee: 'JEE',
};

export type AboutYou = {
  track: StudyTrack | null;
  /** "CSE 3B, Govt. Engineering College"; for MBBS the college ("Govt. Medical College, Nagpur"). */
  className: string | null;
  /** MBBS, BAMS and BHMS: the year picked on MYear. */
  mbbsYear?: MbbsYear | null;
};

const aboutKey = (userId: string) => `groupmate:aboutYou:${userId}`;
const setupKey = (userId: string) => `groupmate:setupSeen:${userId}`;

function cleanYear(v: unknown): MbbsYear | null {
  return v === 1 || v === 2 || v === 3 || v === 4 || v === 'intern' ? v : null;
}

export async function loadAboutYou(userId: string): Promise<AboutYou | null> {
  try {
    const raw = await AsyncStorage.getItem(aboutKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AboutYou>;
    const track = parsed.track && parsed.track in TRACK_LABEL ? parsed.track : null;
    const className = typeof parsed.className === 'string' && parsed.className.trim() ? parsed.className.trim() : null;
    const mbbsYear = isMedCourse(track) ? cleanYear(parsed.mbbsYear) : null;
    return { track, className, mbbsYear };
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

/** "MBBS year 1", "BAMS intern", else the track's own label. */
export function trackLabel(about: AboutYou | null): string | null {
  if (!about?.track) return null;
  if (isMedCourse(about.track) && about.mbbsYear) {
    const label = COURSE_LABEL[about.track];
    return about.mbbsYear === 'intern' ? `${label} intern` : `${label} year ${about.mbbsYear}`;
  }
  return TRACK_LABEL[about.track];
}

/** "CSE 3B · College": the part of the class before the first comma, then the track. */
export function aboutChip(about: AboutYou | null): string | null {
  if (!about) return null;
  const cls = about.className?.split(',')[0].trim() || null;
  const parts = [cls, trackLabel(about)].filter(Boolean);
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
