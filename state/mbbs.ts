import AsyncStorage from '@react-native-async-storage/async-storage';
import nmcFile from '../assets/mbbs/nmc-cbme-2024.json';
import type { ParsedSyllabus } from './syllabus';

/**
 * MBBS (boards MYear, MSyllabus): NMC's CBME 2024 curriculum, shipped inside
 * the app as assets/mbbs/nmc-cbme-2024.json. That file is made from NMC's
 * PDF by `GroupMate design/mbbs-syllabus/tools/make_app_asset.py`; edit the
 * tool, never the file.
 *
 * A student who picks MBBS and a year gets that year's subjects as their
 * syllabus, saved like any other syllabus (syllabusApi.save): one unit per
 * NMC topic ("Axilla, shoulder and scapular region"), and that topic's
 * points as the unit's topics. Nothing is uploaded or read by AI.
 *
 * Codes: a subject keeps NMC's two letters (AN, PY, BC…) as its `code`, so
 * screens can show "AN 10" next to a unit with nmcCode().
 *
 * BAMS and BHMS (his 9 Dec ask) work the same way from their own files:
 * assets/bams/ncism-bams-2021.json (NCISM) and assets/bhms/nch-bhms-cbdc.json
 * (NCH), made by `GroupMate design/bams-syllabus` and `bhms-syllabus`
 * tools/make_app_asset.py. Their codes never clash with NMC's (BAMS: KC,
 * PT…; BHMS: AN1, MM2… with the year), so the lookups below search all
 * three. They load only when a BAMS or BHMS subject is looked up.
 */

export type MedCourse = 'mbbs' | 'bams' | 'bhms';

export const MED_COURSES: MedCourse[] = ['mbbs', 'bams', 'bhms'];

export const COURSE_LABEL: Record<MedCourse, string> = { mbbs: 'MBBS', bams: 'BAMS', bhms: 'BHMS' };

/** The body whose syllabus it is: MSyllabus's eyebrow ("BAMS first professional · NCISM"). */
const COURSE_BODY: Record<MedCourse, string> = { mbbs: 'NMC 2024', bams: 'NCISM', bhms: 'NCH' };

export function isMedCourse(track: string | null | undefined): track is MedCourse {
  return track === 'mbbs' || track === 'bams' || track === 'bhms';
}

export type MbbsYear = 1 | 2 | 3 | 4 | 'intern';

export type NmcPoint = { code: string; text: string; core: boolean };
export type NmcTopic = { n: number; title: string; points: NmcPoint[] };
export type NmcSubject = {
  /** "AN" */
  code: string;
  /** Saved as the syllabus subject: "Anatomy", "Obstetrics and Gynaecology". */
  name: string;
  /** For small tiles: "Anatomy", "OBG", "Eye". */
  short: string;
  year: 1 | 2 | 3 | 4;
  topics: NmcTopic[];
};

type RawFile = {
  source: string;
  years: { year: number; label: string; subjects: string[] }[];
  subjects: Record<
    string,
    { name: string; short: string; year: number; topics: { n: number; title: string; points: [string, string, number][] }[] }
  >;
};

const RAW = nmcFile as unknown as RawFile;

export const NMC_SOURCE = RAW.source;

const files = new Map<MedCourse, RawFile>([['mbbs', RAW]]);

/** A course's file, read the first time it is needed (BAMS and BHMS are ~0.6 MB each). */
function rawOf(course: MedCourse): RawFile {
  const hit = files.get(course);
  if (hit) return hit;
  const file = (
    course === 'bams' ? require('../assets/bams/ncism-bams-2021.json') : require('../assets/bhms/nch-bhms-cbdc.json')
  ) as RawFile;
  files.set(course, file);
  return file;
}

/** The course a subject code belongs to (MBBS first), or null. */
function courseOf(code: string): MedCourse | null {
  return MED_COURSES.find((c) => !!rawOf(c).subjects[code]) ?? null;
}

export type MbbsYearInfo = {
  year: MbbsYear;
  /** "First year" … "Intern" */
  label: string;
  /** The line under it on the year path (board MYear). */
  line: string;
  /** NMC subject codes, in the order students say them. */
  subjects: string[];
};

const YEAR_LINE: Record<MedCourse, Record<string, string>> = {
  mbbs: {
    '1': 'Anatomy, Physiology, Biochemistry',
    '2': 'Pathology, Pharmacology, Microbiology',
    '3': 'Community Medicine, FMT, ENT, Eye',
    '4': 'Medicine, Surgery, OBG, Paediatrics',
    intern: 'NEET PG',
  },
  bams: {
    '1': 'Samhita, Rachana, Kriya, Padartha',
    '2': 'Dravyaguna, Rasashastra, Roga Nidan',
    '3': 'Kayachikitsa, Shalya, Shalakya, Prasuti',
    intern: 'AIAPGET',
  },
  bhms: {
    '1': 'Anatomy, Physiology, Pharmacy, Organon',
    '2': 'Pathology, Forensic, Materia Medica',
    '3': 'Medicine, Surgery, Obs and Gynae',
    '4': 'Medicine, Repertory, Community Medicine',
    intern: 'AIAPGET',
  },
};

/** "First professional" is long for the year path: BAMS years as students say them. */
const YEAR_LABEL: Partial<Record<MedCourse, Record<number, string>>> = {
  bams: { 1: 'First prof', 2: 'Second prof', 3: 'Third prof' },
  bhms: { 1: 'First year', 2: 'Second year', 3: 'Third year', 4: 'Final year' },
};

function yearsOf(course: MedCourse): MbbsYearInfo[] {
  const raw = rawOf(course);
  const lines = YEAR_LINE[course];
  return [
    ...raw.years.map((y) => ({
      year: y.year as 1 | 2 | 3 | 4,
      label: YEAR_LABEL[course]?.[y.year] ?? y.label,
      line: lines[String(y.year)],
      subjects: y.subjects,
    })),
    // Interns prepare for the PG entrance (NEET PG, AIAPGET): every subject.
    { year: 'intern' as const, label: 'Intern', line: lines.intern, subjects: raw.years.flatMap((y) => y.subjects) },
  ];
}

export const MBBS_YEARS: MbbsYearInfo[] = yearsOf('mbbs');

const yearsCache = new Map<MedCourse, MbbsYearInfo[]>([['mbbs', MBBS_YEARS]]);

/** A course's years and intern, in order (the year path). */
export function courseYears(course: MedCourse): MbbsYearInfo[] {
  const hit = yearsCache.get(course);
  if (hit) return hit;
  const years = yearsOf(course);
  yearsCache.set(course, years);
  return years;
}

const cache = new Map<string, NmcSubject>();

/** One subject by its code ("AN", BAMS "KC", BHMS "MM2"), or null. */
export function nmcSubject(code: string): NmcSubject | null {
  const key = code.trim().toUpperCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const course = courseOf(key);
  const raw = course ? rawOf(course).subjects[key] : undefined;
  if (!raw) return null;
  const subject: NmcSubject = {
    code: key,
    name: raw.name,
    short: raw.short,
    year: raw.year as 1 | 2 | 3 | 4,
    topics: raw.topics.map((t) => ({
      n: t.n,
      title: t.title,
      points: t.points.map(([c, text, core]) => ({ code: c, text, core: core === 1 })),
    })),
  };
  cache.set(key, subject);
  return subject;
}

export function mbbsYearInfo(year: MbbsYear, course: MedCourse = 'mbbs'): MbbsYearInfo {
  const years = courseYears(course);
  return years.find((y) => y.year === year) ?? years[0];
}

/** The subjects of a year (interns: all of them), in order. */
export function nmcSubjectsForYear(year: MbbsYear, course: MedCourse = 'mbbs'): NmcSubject[] {
  return mbbsYearInfo(year, course)
    .subjects.map((c) => nmcSubject(c))
    .filter((s): s is NmcSubject => s !== null);
}

/** The year's syllabus in the shape syllabusApi.save() takes. */
export function nmcSyllabus(year: MbbsYear, codes?: string[], course: MedCourse = 'mbbs'): ParsedSyllabus {
  const subjects = nmcSubjectsForYear(year, course).filter((s) => !codes || codes.includes(s.code));
  const parsed = subjects.map((s) => ({
    name: s.name,
    code: s.code,
    existingSubjectId: null,
    units: s.topics.map((t) => ({ title: t.title, topics: t.points.map((p) => p.text) })),
  }));
  return {
    subjects: parsed,
    summary: {
      subjects: parsed.length,
      units: parsed.reduce((n, s) => n + s.units.length, 0),
      topics: parsed.reduce((n, s) => n + s.units.reduce((m, u) => m + u.topics.length, 0), 0),
    },
  };
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * The NMC code of a saved subject: its own code when that is one of NMC's
 * ("AN"), else by name ("Anatomy" → "AN"). Null for anything that isn't an
 * MBBS subject.
 */
export function nmcSubjectCode(subject: { code?: string | null; name?: string | null }): string | null {
  const code = subject.code?.trim().toUpperCase();
  if (code && courseOf(code)) return code;
  const name = subject.name ? norm(subject.name) : '';
  if (!name) return null;
  // By name: MBBS only. BAMS and BHMS subjects are saved with their code, and
  // their names ("Surgery", "Community Medicine") would also match other courses.
  for (const [c, s] of Object.entries(RAW.subjects)) {
    if (norm(s.name) === name || norm(s.short) === name) return c;
  }
  return null;
}

/** "AN 10" for a unit of an MBBS subject (matched by its title), else null. */
export function nmcCode(subject: { code?: string | null; name?: string | null }, unitTitle: string): string | null {
  const code = nmcSubjectCode(subject);
  if (!code) return null;
  const s = nmcSubject(code);
  const want = norm(unitTitle);
  const t = s?.topics.find((x) => norm(x.title) === want);
  return t ? `${code} ${t.n}` : null;
}

export type SubjectTone = { strong: string; pale: string; ink: string };

const PINK: SubjectTone = { strong: '#E46A9A', pale: '#FDE6EF', ink: '#A33461' };
const BLUE: SubjectTone = { strong: '#4A86E0', pale: '#E1EEFF', ink: '#2B5FB0' };
const GREEN: SubjectTone = { strong: '#20A875', pale: '#DDF3E8', ink: '#147A52' };
const CORAL: SubjectTone = { strong: '#E8795A', pale: '#FDEAE3', ink: '#A2462B' };
const VIOLET: SubjectTone = { strong: '#8B6CE8', pale: '#EEE9FD', ink: '#5B3FC0' };
const TEAL: SubjectTone = { strong: '#1FA3A8', pale: '#DDF4F4', ink: '#127075' };
const AMBER: SubjectTone = { strong: '#E0A126', pale: '#FDF1D8', ink: '#8A5A00' };
const SLATE: SubjectTone = { strong: '#6F7A99', pale: '#E9ECF3', ink: '#47506B' };

/** Board colours per MBBS subject (Anatomy pink, Physiology blue, Biochemistry green…). */
const TONES: Record<string, SubjectTone> = {
  AN: PINK,
  PY: BLUE,
  BC: GREEN,
  PA: CORAL,
  PH: VIOLET,
  MI: TEAL,
  CM: AMBER,
  FM: SLATE,
  EN: BLUE,
  OP: TEAL,
  GM: CORAL,
  SU: BLUE,
  OG: PINK,
  PE: GREEN,
  PS: VIOLET,
  DR: AMBER,
  OR: SLATE,
  AS: TEAL,
  RD: VIOLET,
};

const CYCLE: SubjectTone[] = [PINK, BLUE, GREEN, CORAL, VIOLET, TEAL, AMBER, SLATE];

/**
 * The subject's colours when it is an MBBS, BAMS or BHMS subject, else null
 * (use the usual tones). BAMS and BHMS take the colours in turn, by their
 * place in their year.
 */
export function mbbsTone(subject: { code?: string | null; name?: string | null }): SubjectTone | null {
  const code = nmcSubjectCode(subject);
  if (!code) return null;
  if (TONES[code]) return TONES[code];
  const course = courseOf(code);
  if (!course || course === 'mbbs') return null;
  const raw = rawOf(course);
  const year = raw.years.find((y) => y.subjects.includes(code));
  const at = year ? year.subjects.indexOf(code) : 0;
  return CYCLE[at % CYCLE.length];
}

/* ------------------------------------------------------------------ */
/* Setup (MSyllabus): saving a year, and remembering it was saved      */
/* ------------------------------------------------------------------ */

/** "MBBS first year", "BAMS intern": MSyllabus's eyebrow. */
export function mbbsYearPhrase(year: MbbsYear, course: MedCourse = 'mbbs'): string {
  const label = COURSE_LABEL[course];
  return year === 'intern' ? `${label} intern` : `${label} ${mbbsYearInfo(year, course).label.toLowerCase()}`;
}

/** "NMC 2024", "NCISM", "NCH": whose syllabus it is. */
export function courseBody(course: MedCourse): string {
  return COURSE_BODY[course];
}

/** The year's subject codes in groups of `size`, one save_syllabus call each (a big year is sent in parts). */
export function nmcChunks(year: MbbsYear, size = 2, course: MedCourse = 'mbbs'): string[][] {
  const codes = nmcSubjectsForYear(year, course).map((s) => s.code);
  const out: string[][] = [];
  for (let i = 0; i < codes.length; i += size) out.push(codes.slice(i, i + size));
  return out;
}

/** MBBS keeps its first key, so years saved before BAMS and BHMS still count. */
const savedKey = (userId: string, course: MedCourse) =>
  course === 'mbbs' ? `groupmate:mbbsSyllabusSaved:${userId}` : `groupmate:${course}SyllabusSaved:${userId}`;

/** The years of a course whose syllabus this account already saved from this phone. */
export async function loadMbbsSavedYears(userId: string, course: MedCourse = 'mbbs'): Promise<MbbsYear[]> {
  try {
    const raw = await AsyncStorage.getItem(savedKey(userId, course));
    const list = raw ? (JSON.parse(raw) as unknown[]) : [];
    return list.filter((y): y is MbbsYear => y === 1 || y === 2 || y === 3 || y === 4 || y === 'intern');
  } catch {
    return [];
  }
}

export async function markMbbsYearSaved(userId: string, year: MbbsYear, course: MedCourse = 'mbbs'): Promise<void> {
  try {
    const now = await loadMbbsSavedYears(userId, course);
    if (!now.includes(year)) await AsyncStorage.setItem(savedKey(userId, course), JSON.stringify([...now, year]));
  } catch {
    // Saving again is safe (save_syllabus merges by name), only slower.
  }
}
