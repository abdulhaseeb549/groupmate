import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LearnedView, MAX_NOTEBOOK_PAGES, PagesRead } from '../components/pack/LearnedView';
import { DoneSlip, PackDone } from '../components/pack/PackDone';
import { PackNotes } from '../components/pack/PackNotes';
import { PackView, PartKey, PartState } from '../components/pack/PackView';
import { TrickDeck } from '../components/pack/TrickDeck';
import { ReviewItem, TestReview } from '../components/books/TestReview';
import { MakingView } from '../components/study/MakingView';
import { QuizPlayer } from '../components/study/QuizPlayer';
import { QuizResult } from '../components/study/QuizResult';
import { ReportQuestionSheet } from '../components/study/ReportQuestionSheet';
import { quizTimeMs, useQuizClock } from '../components/study/quizClock';
import { WrittenPlayer } from '../components/study/WrittenPlayer';
import { CircleButton, ErrorNote, font, PrimaryButton } from '../components/study/ui';
import { VivaFlow, VivaMarked } from '../components/viva/VivaFlow';
import { supabase } from '../lib/supabase';
import { useNavigation } from '../state/NavigationProvider';
import { asComeBack, makeMistakeRewords, originalChoice } from '../state/mistakeRewords';
import { makeMistakeTricks } from '../state/mistakeTricks';
import { mistakesFor } from '../state/mistakes';
import { PackRoute } from '../state/packRoutes';
import { markTricksDone, prepShape, tricksDoneFor } from '../state/prep';
import { withoutReported } from '../state/reports';
import { query, Result } from '../state/studyCall';
import { booksApi, NextUp } from '../state/books';
import { Pack, packApi, packChapter, PackQuiz, PackTopic, PackWritten } from '../state/studyPack';
import { ExtractedQuestion } from '../state/studyQuiz';
import { Subject, syllabusApi, TodaysClass } from '../state/syllabus';
import { VIVA_DEFAULT, vivaApi, VivaSet } from '../state/viva';
import { MarkedAnswer, missedPoints, saveMissed } from '../state/writtenQuiz';
import { colors } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { pickStudyPhotos, StudyPhoto, takeStudyPhoto } from '../utils/studyPhotos';

/**
 * Today's prep, start to end (boards BLearned → PrepParts → FNotes (Recap)
 * → PrepTrick (Remember it) → BQuestion → result → FWritten → the viva call
 * (VivaPrep … VivaReview) → FDone), drawn over the tabs while `packRoute` is
 * `learned` or `pack`. The MCQs (with up to 4 old mistakes mixed in), the
 * written questions and the viva questions are written in the background
 * while the notes are read; each part's result is saved on the pack as it
 * ends.
 */

type Stage =
  | 'loading'
  | 'failed'
  | 'learned'
  | 'making'
  | 'pack'
  | 'notes'
  | 'tricks'
  | 'waitMcq'
  | 'mcq'
  | 'mcqResult'
  | 'waitWritten'
  | 'written'
  | 'waitViva'
  | 'viva'
  | 'done'
  | 'practice';

type Build = 'idle' | 'building' | 'ready' | 'failed';

/** One run through a set of MCQs: the pack's, the ones just missed again (fix), or a slip's practice set. */
type Run = {
  quiz: PackQuiz;
  kind: 'pack' | 'fix' | 'practice';
  index: number;
  selected: number | null;
  slip: string | null;
  /** The choice made on every question so far. */
  answers: (number | null)[];
  shownAt: number;
  startedAt: number;
};

/** The page after the MCQs (QuizResult with TestReview). */
type Sheet = {
  title: string;
  score: number;
  total: number;
  bestStreak: number;
  durationMs: number;
  timedOut: boolean;
  review: ReviewItem[];
  /** Answered wrong: they are in Mistakes now. */
  saved: number;
  /** Only the ones missed, for Redo the wrong ones; null when none were. */
  fix: PackQuiz | null;
};

/** The old mistakes spread evenly through the set (12 new and 4 old: one after every three). */
function mixIn(own: ExtractedQuestion[], extra: ExtractedQuestion[]): ExtractedQuestion[] {
  const out = [...own];
  extra.forEach((q, j) => {
    out.splice(Math.round(((j + 1) * own.length) / (extra.length + 1)) + j, 0, q);
  });
  return out;
}

const DEFAULT_MCQS = 12;
const DEFAULT_WRITTEN = 2;
/** Snapped pages are read this long after the last photo comes back (never while the camera is open). */
const READ_AFTER_MS = 3000;

/**
 * One `readNotebook` call. Pages are read in batches: the pages snapped
 * since the last read, never a page twice. `texts`: each page's own text
 * (split at read-study's "[Notebook page n]" lines); `rest`: text that
 * couldn't be split.
 */
type Batch = {
  id: number;
  pages: string[];
  status: 'reading' | 'done' | 'failed';
  topics: PackTopic[];
  texts: Record<string, string>;
  rest: string;
  readable: boolean;
  error: string | null;
  code: string | null;
};

/** A read that failed like this is not tried again for the same pages. */
const FINAL_READ_FAILS = ['unreadable', 'cap', 'input'];

const photoKey = (p: StudyPhoto) => `${p.uri}#${p.base64.length}`;

/** read-study's text, one entry per photo of the call: "[Notebook page 2]\n…". */
function splitPages(text: string, pages: string[]): { texts: Record<string, string>; rest: string } {
  const texts: Record<string, string> = {};
  const parts = text.split(/\[Notebook page (\d+)\]\n?/);
  let rest = parts[0].trim();
  for (let i = 1; i < parts.length; i += 2) {
    const key = pages[Number(parts[i]) - 1];
    const body = (parts[i + 1] ?? '').trim();
    if (key) texts[key] = texts[key] ? `${texts[key]}\n${body}` : body;
    else rest = [rest, body].filter(Boolean).join('\n\n');
  }
  return { texts, rest };
}

const sameTopic = (a: PackTopic, b: PackTopic) =>
  (!!a.topicId && a.topicId === b.topicId) || a.title.trim().toLowerCase() === b.title.trim().toLowerCase();

/**
 * DEV_PREVIEW only (dev/learnedFixtures.tsx, `?pack=learned&learned=…`):
 * pages already snapped as BLearned opens. Nothing in a release build sets it.
 */
export const learnedPreviewSeed: { photos?: StudyPhoto[]; dropped?: string[] } = {};

/**
 * BLearned's look-ups for the topic cards: a syllabus unit's title (for its
 * NMC code, "AN 10") and the pages of the student's own book matched to it
 * ("BD Chaurasia Vol 1 · p. 59–74"). The preview swaps them out.
 */
export const learnedLookup = {
  async units(ids: string[]): Promise<Result<Record<string, string>>> {
    const out = await query<any[]>(() => supabase.from('syllabus_units').select('id, title').in('id', ids));
    if (!out.ok) return out;
    return { ok: true, data: Object.fromEntries((out.data ?? []).map((r) => [r.id as string, String(r.title ?? '')])) };
  },
  async bookLines(ids: string[]): Promise<Result<Record<string, string>>> {
    const out = await query<any[]>(() =>
      supabase.from('book_chapters').select('unit_id, position, page_from, page_to, books(title, created_at)').in('unit_id', ids)
    );
    if (!out.ok) return out;
    // A unit in two books: the book added first.
    const rows = (out.data ?? [])
      .map((r) => ({ ...r, book: Array.isArray(r.books) ? r.books[0] : r.books }))
      .filter((r) => r.book?.title)
      .sort((a, b) => String(a.book.created_at ?? '').localeCompare(String(b.book.created_at ?? '')) || (a.position ?? 0) - (b.position ?? 0));
    const lines: Record<string, string> = {};
    for (const r of rows) {
      if (lines[r.unit_id]) continue;
      const from = r.page_from ?? null;
      const to = r.page_to ?? null;
      const pages = from == null ? '' : to != null && to !== from ? ` · p. ${from}–${to}` : ` · p. ${from}`;
      lines[r.unit_id] = `${r.book.title}${pages}`;
    }
    return { ok: true, data: lines };
  },
};

function newRun(quiz: PackQuiz, kind: Run['kind']): Run {
  const now = Date.now();
  return { quiz, kind, index: 0, selected: null, slip: null, answers: quiz.questions.map(() => null), shownAt: now, startedAt: now };
}

export function PackScreen({ route }: { route: PackRoute }) {
  const insets = useSafeAreaInsets();
  const { closePack, openPack } = useNavigation();
  const top = insets.top;
  const bottom = insets.bottom;

  const [stage, setStage] = useState<Stage>('loading');
  const [error, setError] = useState<string | null>(null);
  const [pack, setPack] = useState<Pack | null>(null);

  // BLearned
  const [photos, setPhotos] = useState<StudyPhoto[]>([]);
  const [classes, setClasses] = useState<TodaysClass[] | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [nextUp, setNextUp] = useState<NextUp | null>(null);
  const [making, setMaking] = useState<string | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [unitTitles, setUnitTitles] = useState<Record<string, string>>({});
  const [bookLines, setBookLines] = useState<Record<string, string>>({});
  /** The read of each page: which batch it went in (a page in a batch is never sent again, unless that read failed and is retried). */
  const batchOf = useRef(new Map<string, number>());
  const runs = useRef(new Map<number, Promise<Batch>>());
  const nextBatch = useRef(1);
  const lookedUp = useRef(new Set<string>());
  const keys = useMemo(() => photos.map(photoKey), [photos]);
  const pagesKey = keys.join('|');

  // The parts
  const [quiz, setQuiz] = useState<PackQuiz | null>(null);
  const [quizBuild, setQuizBuild] = useState<Build>('idle');
  const [written, setWritten] = useState<PackWritten | null | undefined>(undefined);
  const [writtenBuild, setWrittenBuild] = useState<Build>('idle');
  const [notesDone, setNotesDone] = useState(false);
  const [tricksDone, setTricksDone] = useState(false);
  const [mistakeCount, setMistakeCount] = useState(0);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mcqResult, setMcqResult] = useState<{ score: number; total: number } | null>(null);
  const [mcqWrong, setMcqWrong] = useState<{ question: PackQuiz['questions'][number]; chosen: number }[]>([]);
  const [writtenResult, setWrittenResult] = useState<{ marks: number; total: number } | null>(null);
  const [writtenMissed, setWrittenMissed] = useState<string[]>([]);
  const [viva, setViva] = useState<VivaSet | null | undefined>(undefined);
  const [vivaBuild, setVivaBuild] = useState<Build>('idle');
  const [vivaError, setVivaError] = useState<string | null>(null);
  const [vivaResult, setVivaResult] = useState<{ marks: number; total: number } | null>(null);
  const [vivaMissed, setVivaMissed] = useState<string[]>([]);
  /** The viva's own back (its call's End, its answer page): set while it is open. */
  const vivaBack = useRef<(() => void) | null>(null);

  const [run, setRun] = useState<Run | null>(null);
  // Report this question (the flag on the question): the clock waits while the sheet is open.
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState<Set<string>>(() => new Set());

  // Study's clock on the MCQs; at zero the set ends (unanswered count as wrong).
  const runRef = useRef<Run | null>(null);
  runRef.current = run;
  const clock = useQuizClock((stage === 'mcq' || stage === 'practice') && !!run && !reportOpen, () => {
    const r = runRef.current;
    if (r) finishSet(r, true);
  });
  function begin(quiz: PackQuiz, kind: Run['kind']) {
    clock.start(quizTimeMs(quiz.questions.length));
    setRun(newRun(quiz, kind));
  }
  const [practising, setPractising] = useState<number | null>(null);
  const [weekDone, setWeekDone] = useState<string[] | null>(null);
  const startedAt = useRef(Date.now());
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    []
  );


  /* ---------------------------- opening ---------------------------- */

  function close() {
    if (route.name !== 'learned' && route.name !== 'pack') return closePack();
    if (route.back) openPack(route.back);
    else closePack();
  }

  async function openLearned() {
    setStage('learned');
    if (learnedPreviewSeed.photos) {
      setPhotos(learnedPreviewSeed.photos);
      learnedPreviewSeed.photos = undefined;
    }
    const [c, sub, up] = await Promise.all([syllabusApi.todaysClasses(), syllabusApi.subjects(), booksApi.nextUp()]);
    if (!alive.current) return;
    setNextUp(up.ok ? up.data : null);
    setClasses(c.ok ? c.data : []);
    if (sub.ok) setSubjects(sub.data);
  }

  function showPack(p: Pack, step?: 'notes' | 'mcq' | 'written' | 'done') {
    setPack(p);
    setNotesDone(!!p.notesDoneAt);
    void tricksDoneFor(p.id).then((d) => {
      if (alive.current && d) setTricksDone(true);
    });
    if (p.mcqTotal != null && p.mcqScore != null) setMcqResult({ score: p.mcqScore, total: p.mcqTotal });
    if (p.writtenTotal != null && p.writtenMarks != null) setWrittenResult({ marks: p.writtenMarks, total: p.writtenTotal });
    if (p.vivaTotal != null && p.vivaMarks != null) setVivaResult({ marks: p.vivaMarks, total: p.vivaTotal });
    if (p.minutesSpent) startedAt.current = Date.now() - p.minutesSpent * 60_000;
    const finished = step === 'done' || !!p.doneAt;
    // A finished pack opens on FDone; its parts aren't needed again.
    if (!finished) void buildMcq(p);
    if (p.writtenCount === 0) {
      setWritten(null);
      setWrittenBuild('ready');
    } else if (!finished) void buildWritten(p.id);
    if (p.vivaCount === 0) {
      setViva(null);
      setVivaBuild('ready');
    } else if (!finished && !(p.vivaTotal != null && p.vivaMarks != null)) void buildViva(p.id);
    if (finished) void openDone(p);
    else if (step === 'notes') setStage('notes');
    else setStage('pack');
  }

  async function load() {
    setError(null);
    setStage('loading');
    if (route.name === 'learned') return openLearned();
    if (route.name !== 'pack') return closePack();
    if (route.packId) {
      const out = await packApi.get(route.packId);
      if (!alive.current) return;
      if (!out.ok) {
        setError(out.error);
        setStage('failed');
        return;
      }
      showPack(out.data, route.step);
      return;
    }
    if (route.topics && route.topics.length > 0) {
      setStage('making');
      const out = await packApi.start({ topics: route.topics, mcqCount: DEFAULT_MCQS, writtenCount: DEFAULT_WRITTEN });
      if (!alive.current) return;
      if (!out.ok) {
        setError(out.error);
        setStage('failed');
        return;
      }
      showPack(out.data);
      return;
    }
    const today = await packApi.today();
    if (!alive.current) return;
    if (today.ok && today.data) showPack(today.data, route.step);
    else void openLearned();
  }

  useEffect(() => {
    void load();
    // Opened once per route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------------------- BLearned ---------------------------- */

  /** Continue: the next pages of the chapter part-way through (an unfinished day of it opens again). */
  async function goOn() {
    if (!nextUp) return;
    setError(null);
    setStage('making');
    const out = await packApi.start({ topics: [nextUp.topic], mcqCount: DEFAULT_MCQS, writtenCount: DEFAULT_WRITTEN });
    if (!alive.current) return;
    if (!out.ok) {
      setError(out.error);
      setStage('learned');
      return;
    }
    showPack(out.data);
  }

  async function snap(fresh = false) {
    setError(null);
    const room = MAX_NOTEBOOK_PAGES - (fresh ? 0 : photos.length);
    if (room <= 0) return;
    const add = (more: StudyPhoto[]) => setPhotos((p) => [...(fresh ? [] : p), ...more].slice(0, MAX_NOTEBOOK_PAGES));
    // No read while the camera is open: the wait for the next read starts when it closes.
    setCameraOpen(true);
    try {
      const cam = await takeStudyPhoto();
      if (cam.photo) {
        add([cam.photo]);
        return;
      }
      if (!cam.error) return;
      // No camera (or no permission): the pages can come from the gallery instead.
      const picked = await pickStudyPhotos(room);
      if (picked.photos.length) add(picked.photos);
      if (picked.error) setError(picked.error);
    } finally {
      if (alive.current) setCameraOpen(false);
    }
  }

  /** "Snap again" after pages that couldn't be read: those pages go, the camera opens. */
  function snapAgain() {
    const bad = new Set(
      batches.filter((b) => (b.status === 'done' && !b.readable) || (b.status === 'failed' && b.code === 'unreadable')).flatMap((b) => b.pages)
    );
    const keep = photos.filter((p) => !bad.has(photoKey(p)));
    setPhotos(keep);
    if (keep.length === 0) void snap(true);
    else void snap();
  }

  /** Reads these pages (packApi.readNotebook) as one batch. */
  function readBatch(pages: StudyPhoto[]): Promise<Batch> {
    const id = nextBatch.current++;
    const pageKeys = pages.map(photoKey);
    pageKeys.forEach((k) => batchOf.current.set(k, id));
    const classTopicIds = [...new Set((classes ?? []).flatMap((c) => c.topics.map((t) => t.topicId)))];
    const start: Batch = { id, pages: pageKeys, status: 'reading', topics: [], texts: {}, rest: '', readable: false, error: null, code: null };
    setBatches((b) => [...b, start]);
    const run = packApi.readNotebook(
      pages.map((p) => p.base64),
      classTopicIds
    ).then((out): Batch => {
      if (!out.ok) return { ...start, status: 'failed', error: out.error, code: out.code };
      const split = splitPages(out.data.notebookText ?? '', pageKeys);
      return { ...start, status: 'done', topics: out.data.topics, ...split, readable: out.data.readable };
    });
    runs.current.set(id, run);
    void run.then((done) => {
      if (alive.current) setBatches((b) => b.map((x) => (x.id === id ? done : x)));
    });
    return run;
  }

  /** The pages on screen never read (or whose read failed and may be tried again), as one new batch. */
  function readUnread(retry = false): Promise<Batch> | null {
    const failed = new Set(
      batches.filter((b) => b.status === 'failed' && (retry ? !FINAL_READ_FAILS.includes(b.code ?? '') : false)).map((b) => b.id)
    );
    const unread = photos.filter((p) => {
      const b = batchOf.current.get(photoKey(p));
      return b === undefined || failed.has(b);
    });
    if (unread.length === 0) return null;
    if (failed.size) setBatches((b) => b.filter((x) => !failed.has(x.id)));
    return readBatch(unread);
  }

  // New pages are read 3 s after the last photo comes back; opening the camera again cancels the wait.
  useEffect(() => {
    if (stage !== 'learned' || cameraOpen) return;
    if (!keys.some((k) => !batchOf.current.has(k))) return;
    const t = setTimeout(() => void readUnread(), READ_AFTER_MS);
    return () => clearTimeout(t);
    // readUnread reads this render's pages; it runs again only when the pages or the camera change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, pagesKey, cameraOpen]);

  /** The batches behind the pages on screen: a page removed takes with it what only its batch found. */
  const live = useMemo(() => batches.filter((b) => b.pages.some((k) => keys.includes(k))), [batches, keys]);

  const pagesRead: PagesRead = useMemo(() => {
    if (photos.length === 0) return { status: 'idle', topics: [], error: null, canRetry: false };
    const topics: PackTopic[] = [];
    for (const b of live) {
      if (b.status !== 'done') continue;
      for (const t of b.topics) if (!topics.some((x) => sameTopic(x, t))) topics.push(t);
    }
    const unread = keys.some((k) => !batchOf.current.has(k));
    const failed = live.find((b) => b.status === 'failed' && b.code !== 'unreadable');
    const unreadable = live.some((b) => (b.status === 'done' && !b.readable) || (b.status === 'failed' && b.code === 'unreadable'));
    if (unread || live.some((b) => b.status === 'reading')) return { status: 'reading', topics, error: null, canRetry: false };
    if (failed) return { status: 'failed', topics, error: failed.error, canRetry: !FINAL_READ_FAILS.includes(failed.code ?? '') };
    if (unreadable) return { status: 'unreadable', topics, error: null, canRetry: false };
    return { status: 'done', topics, error: null, canRetry: false };
  }, [photos.length, keys, live]);

  // Each topic card's NMC code and book pages: looked up once per syllabus unit.
  const foundTopics = pagesRead.topics;
  useEffect(() => {
    const ids = [
      ...new Set(
        [...foundTopics.map((t) => t.unitId), ...(classes ?? []).flatMap((c) => c.topics.map((t) => t.unitId))].filter(
          (x): x is string => !!x && !lookedUp.current.has(x)
        )
      ),
    ];
    if (ids.length === 0) return;
    ids.forEach((id) => lookedUp.current.add(id));
    void Promise.all([learnedLookup.units(ids), learnedLookup.bookLines(ids)]).then(([u, b]) => {
      if (!alive.current) return;
      if (u.ok) setUnitTitles((m) => ({ ...m, ...u.data }));
      if (b.ok) setBookLines((m) => ({ ...m, ...b.data }));
    });
  }, [foundTopics, classes]);

  async function make(kept: PackTopic[]) {
    setError(null);
    let topics = kept;
    let notebookText: string | null = null;
    if (photos.length > 0) {
      setMaking('Reading your pages');
      // What the screen already showed; anything read after the tap goes in whole.
      const shown = new Set(live.filter((b) => b.status === 'done').map((b) => b.id));
      // Pages not read yet are read now; reads under way are waited for. Never a page twice.
      const fresh = readUnread(true);
      const ids = [...new Set(keys.map((k) => batchOf.current.get(k)).filter((x): x is number => x !== undefined))];
      const done = await Promise.all(ids.map((id) => runs.current.get(id)).filter((r): r is Promise<Batch> => !!r));
      if (fresh) await fresh;
      if (!alive.current) return;
      const byId = new Map(done.map((b) => [b.id, b]));
      const all = ids.map((id) => byId.get(id)).filter((b): b is Batch => !!b);
      const failed = all.find((b) => b.status === 'failed' && !FINAL_READ_FAILS.includes(b.code ?? ''));
      if (failed || (all.every((b) => b.status !== 'done' || !b.readable) && kept.length === 0 && !all.some((b) => b.topics.length))) {
        // The note on the sheet says what went wrong (Try again, or Snap again).
        setMaking(null);
        if (!failed) setError("Couldn't read those pages. Try a clearer photo, or pick a topic.");
        return;
      }
      // The text of the pages still on screen, in their order, numbered again from 1.
      const parts: string[] = [];
      keys.forEach((k, i) => {
        const b = all.find((x) => x.pages.includes(k));
        if (b?.status === 'done' && b.readable && b.texts[k]) parts.push(`[Notebook page ${i + 1}]\n${b.texts[k]}`);
      });
      for (const b of all) if (b.status === 'done' && b.readable && b.rest) parts.push(b.rest);
      notebookText = parts.join('\n\n') || null;
      for (const b of all) {
        if (shown.has(b.id) || b.status !== 'done') continue;
        for (const t of b.topics) if (!topics.some((x) => sameTopic(x, t))) topics = [...topics, { ...t, from: 'notebook' as const }];
      }
      if (!notebookText && topics.length === 0) {
        setMaking(null);
        setError("Couldn't read those pages. Try a clearer photo, or pick a topic.");
        return;
      }
    }
    if (topics.length === 0) {
      setMaking(null);
      setError('Pick a topic, or snap a page.');
      return;
    }
    setMaking('Making your pack');
    const saved = await packApi.saveLearned({ notebookText, topics });
    if (!alive.current) return;
    if (!saved.ok) {
      setMaking(null);
      setError(saved.error);
      return;
    }
    const out = await packApi.start({ learnedEntryId: saved.data, mcqCount: DEFAULT_MCQS, writtenCount: DEFAULT_WRITTEN });
    if (!alive.current) return;
    setMaking(null);
    if (!out.ok) {
      setError(out.error);
      return;
    }
    setPhotos([]);
    showPack(out.data);
  }

  /* ---------------------------- building ---------------------------- */

  async function buildMcq(p: Pack) {
    setQuizBuild('building');
    const out = await packApi.mcq(p.id);
    if (!alive.current) return;
    if (!out.ok) {
      setQuizBuild('failed');
      setError(out.error);
      return;
    }
    // A question the student reported stays out; up to 4 old mistakes go in, the ones from the chapter's
    // earlier pages first, then today's topics, in new words where there are some, their options shuffled.
    const own = await withoutReported(out.data.questions);
    const topicIds = p.topics.map((t) => t.topicId).filter((x): x is string => !!x);
    const day = packChapter(p);
    const place = day ? { bookId: day.bookId, from: day.part.from, to: day.part.to } : null;
    const extra = own.length > 0 ? await asComeBack(await mistakesFor(topicIds, new Set(own.map((q) => q.id ?? '').filter(Boolean)), place)) : [];
    if (!alive.current) return;
    if (own.length === 0) {
      setQuizBuild('failed');
      setError("Couldn't write the questions. Tap MCQs to try again.");
      return;
    }
    setQuiz({ ...out.data, questions: mixIn(own, extra) });
    setMistakeCount(extra.length);
    setQuizBuild('ready');
  }

  async function buildWritten(packId: string) {
    setWrittenBuild('building');
    const out = await packApi.written(packId);
    if (!alive.current) return;
    if (out.ok) {
      setWritten(out.data && out.data.quiz.questions.length > 0 ? out.data : null);
      setWrittenBuild('ready');
    } else {
      setWrittenBuild('failed');
      setError(out.error);
    }
  }

  /** The viva call's questions. A failure shows only when the viva is opened (the call is new; the rest of the prep goes on). */
  async function buildViva(packId: string) {
    setVivaBuild('building');
    setVivaError(null);
    const out = await vivaApi.forPack(packId);
    if (!alive.current) return;
    if (out.ok) {
      setViva(out.data && out.data.questions.length > 0 ? out.data : null);
      setVivaBuild('ready');
    } else {
      setVivaBuild('failed');
      setVivaError(out.error);
    }
  }

  // A part being waited on opens as soon as it's written.
  useEffect(() => {
    if (stage === 'waitMcq' && quizBuild === 'ready' && quiz) {
      begin(quiz, 'pack');
      setStage('mcq');
    } else if (stage === 'waitMcq' && quizBuild === 'failed') setStage('pack');
  }, [stage, quizBuild, quiz]);

  useEffect(() => {
    if (stage !== 'waitWritten') return;
    if (writtenBuild === 'ready') {
      if (written) setStage('written');
      else void openDone();
    } else if (writtenBuild === 'failed') setStage('pack');
  }, [stage, writtenBuild, written]);

  useEffect(() => {
    if (stage !== 'waitViva') return;
    if (vivaBuild === 'ready') {
      if (viva) setStage('viva');
      else void openDone();
    } else if (vivaBuild === 'failed') {
      setError(vivaError);
      setStage('pack');
    }
  }, [stage, vivaBuild, viva, vivaError]);

  /* ---------------------------- the parts ---------------------------- */

  const hasWritten = !(writtenBuild === 'ready' && written === null) && pack?.writtenCount !== 0;
  const vivaCount =
    vivaBuild === 'ready' && viva === null ? 0 : (viva?.questions.length ?? (pack?.vivaCount === 0 ? 0 : (pack?.vivaCount ?? VIVA_DEFAULT)));
  const shape = useMemo(() => (pack ? prepShape(pack, hasWritten, vivaCount) : null), [pack, hasWritten, vivaCount]);

  const parts: Record<PartKey, PartState> = {
    notes: notesDone ? 'done' : 'ready',
    tricks: !shape || shape.tricks.length === 0 ? 'none' : tricksDone ? 'done' : 'ready',
    mcq: mcqResult ? 'done' : quizBuild === 'failed' ? 'failed' : quizBuild === 'ready' ? 'ready' : 'building',
    written:
      writtenResult
        ? 'done'
        : writtenBuild === 'ready' && written === null
          ? 'none'
          : writtenBuild === 'failed'
            ? 'failed'
            : writtenBuild === 'ready'
              ? 'ready'
              : 'building',
    viva: vivaResult
      ? 'done'
      : vivaCount === 0
        ? 'none'
        : vivaBuild === 'failed'
          ? 'failed'
          : vivaBuild === 'ready'
            ? 'ready'
            : 'building',
  };

  function open(part: PartKey | 'done') {
    if (!pack) return;
    setError(null);
    if (part === 'notes') return setStage('notes');
    if (part === 'tricks') return setStage('tricks');
    if (part === 'mcq') {
      if (quizBuild === 'failed') void buildMcq(pack);
      if (quizBuild === 'ready' && quiz) {
        begin(quiz, 'pack');
        setStage('mcq');
      } else setStage('waitMcq');
      return;
    }
    if (part === 'written') {
      if (writtenBuild === 'failed') void buildWritten(pack.id);
      if (writtenBuild === 'ready' && written) setStage('written');
      else if (writtenBuild === 'ready') void openDone();
      else setStage('waitWritten');
      return;
    }
    if (part === 'viva') {
      if (vivaBuild === 'failed' || vivaBuild === 'idle') void buildViva(pack.id);
      if (vivaBuild === 'ready' && viva) setStage('viva');
      else if (vivaBuild === 'ready') void openDone();
      else setStage('waitViva');
      return;
    }
    void openDone();
  }

  /** After a part: the next one not done yet, or FDone. */
  function next(after: PartKey, doneNow: Partial<Record<PartKey, boolean>>) {
    const isDone = (k: PartKey) => doneNow[k] || parts[k] === 'done' || parts[k] === 'none';
    const order: PartKey[] = ['notes', 'tricks', 'mcq', 'written', 'viva'];
    const rest = order.slice(order.indexOf(after) + 1).concat(order.slice(0, order.indexOf(after)));
    const k = rest.find((x) => !isDone(x));
    if (k) open(k);
    else void openDone();
  }

  function notesFinished() {
    if (!pack) return;
    setNotesDone(true);
    void packApi.saveResults(pack.id, { notes_done_at: new Date().toISOString() });
    next('notes', { notes: true });
  }

  function tricksFinished() {
    if (!pack) return;
    setTricksDone(true);
    void markTricksDone(pack.id);
    next('tricks', { tricks: true });
  }

  function answer(choice: number) {
    if (!run || run.selected !== null) return;
    const q = run.quiz.questions[run.index];
    const seconds = (Date.now() - run.shownAt) / 1000;
    const index = run.index;
    setRun({ ...run, selected: choice, answers: run.answers.map((a, i) => (i === index ? choice : a)) });
    if (!q.id) return;
    // A mistake asked again has its options shuffled: the server gets the option as it first was.
    void packApi.recordAnswer(q.id, originalChoice(q, choice), seconds).then((out) => {
      if (!alive.current || !out.ok || out.data.correct || !out.data.slip) return;
      const slip = out.data.slip;
      setRun((r) => (r && r.index === index ? { ...r, slip } : r));
    });
  }

  function nextQuestion() {
    if (!run) return;
    if (run.index + 1 < run.quiz.questions.length) {
      setRun({ ...run, index: run.index + 1, selected: null, slip: null, shownAt: Date.now() });
      return;
    }
    finishSet(run);
  }

  /** The end of the set: after its last answer, or when the clock runs out (unanswered count as wrong). */
  function finishSet(done: Run, timedOut = false) {
    if (done.kind === 'practice') {
      setRun(null);
      setStage('done');
      return;
    }
    const qs = done.quiz.questions;
    const right = qs.map((q, i) => done.answers[i] === q.correctIndex);
    let best = 0;
    let streak = 0;
    for (const ok of right) {
      streak = ok ? streak + 1 : 0;
      best = Math.max(best, streak);
    }
    const score = right.filter(Boolean).length;
    if (done.kind === 'pack') {
      setMcqResult({ score, total: qs.length });
      setMcqWrong(
        qs.flatMap((q, i) => (done.answers[i] !== null && !right[i] ? [{ question: q, chosen: done.answers[i]! }] : []))
      );
      if (pack) void packApi.saveResults(pack.id, { mcq_score: score, mcq_total: qs.length });
    }
    // A mistake missed again now may want its trick, and a new one its new words: once the answers are saved.
    if (right.some((ok) => !ok))
      setTimeout(() => {
        void makeMistakeTricks();
        void makeMistakeRewords();
      }, 4000);
    const missed = qs.filter((_, i) => !right[i]);
    setSheet({
      title: done.kind === 'fix' ? "Today's prep · Missed ones" : "Today's prep",
      score,
      total: qs.length,
      bestStreak: best,
      durationMs: Date.now() - done.startedAt,
      timedOut,
      review: qs.map((q, i) => ({
        prompt: q.prompt,
        choices: q.choices,
        correctIndex: q.correctIndex,
        picked: done.answers[i],
        explanation: q.explanation ?? '',
        source: q.sourceLabel ?? null,
        slips: q.detail?.slips ?? null,
        bookId: q.sourceBookId ?? null,
        page: q.sourcePage ?? null,
      })),
      // Only answers that were sent are kept (an unanswered one isn't saved).
      saved: qs.filter((q, i) => !!q.id && done.answers[i] !== null && !right[i]).length,
      fix: missed.length > 0 ? { ...done.quiz, questions: missed } : null,
    });
    setRun(null);
    setStage('mcqResult');
  }

  /** Done on the result page: on to the next part. */
  function resultDone() {
    setSheet(null);
    next('mcq', { mcq: true });
  }

  /** Redo the wrong ones: those questions again, straight away. Only the first go is saved on the pack. */
  function fixMissed() {
    if (!sheet?.fix) return;
    const fix = sheet.fix;
    setSheet(null);
    begin(fix, 'fix');
    setStage('mcq');
  }

  function writtenFinished(results: (MarkedAnswer | null)[]) {
    if (!written) return;
    const marks = results.reduce((n, r) => n + (r?.total ?? 0), 0);
    const total = written.quiz.questions.reduce((n, q) => n + q.marks, 0);
    setWrittenResult({ marks, total });
    setWrittenMissed(
      results.flatMap((r) => (r ? r.points.filter((p) => p.got < p.marks).map((p) => p.point) : [])).slice(0, 3)
    );
    if (pack) void packApi.saveResults(pack.id, { written_marks: marks, written_total: total });
    void saveMissed(written.id, missedPoints(written.quiz.questions, results));
    next('written', { written: true });
  }

  /** The first call's marks: saved on the pack, and what was missed goes to FDone's slips. */
  function vivaMarked(r: VivaMarked) {
    setVivaResult({ marks: r.marks, total: r.total });
    setVivaMissed(r.missed);
    if (pack) void packApi.saveResults(pack.id, { viva_marks: r.marks, viva_total: r.total });
    if (viva) void saveMissed(viva.id, r.byQuestion);
  }

  async function openDone(p: Pack | null = pack) {
    setStage('done');
    if (p && !p.doneAt) {
      const minutes = Math.max(1, Math.round((Date.now() - startedAt.current) / 60_000));
      const doneAt = new Date().toISOString();
      setPack({ ...p, doneAt, minutesSpent: minutes });
      void packApi.saveResults(p.id, { done_at: doneAt, minutes_spent: minutes });
    }
    const week = await packApi.weekDone();
    if (alive.current) setWeekDone(week.ok ? week.data : []);
  }

  /* ---------------------------- FDone slips ---------------------------- */

  const slips = useMemo(() => {
    const out: { slip: DoneSlip; topics: PackTopic[] }[] = [];
    const byTopic = new Map<string, { title: string; subject: string | null; count: number; topic: PackTopic }>();
    for (const { question } of mcqWrong) {
      const topic =
        pack?.topics.find((t) => (question.topicId && t.topicId === question.topicId) || (question.unitId && t.unitId === question.unitId)) ??
        null;
      const key = topic?.topicId ?? topic?.title ?? question.topicId ?? question.sourceLabel ?? 'pack';
      const subject = question.sourceLabel?.split(' · ')[0] ?? null;
      const title = topic?.title ?? pack?.topics[0]?.title ?? 'Today’s topics';
      const row = byTopic.get(key);
      if (row) row.count += 1;
      else
        byTopic.set(key, {
          title,
          subject,
          count: 1,
          topic: topic ?? { title, subjectId: question.subjectId ?? null, unitId: question.unitId ?? null, topicId: question.topicId ?? null },
        });
    }
    // One day of a chapter: practice on its slips stays on the pages of that day.
    const day = pack ? packChapter(pack) : null;
    const dayTopic: PackTopic | null =
      day && pack?.topics.length === 1
        ? { ...pack.topics[0], bookId: day.bookId, chapterId: day.chapterId, pages: [day.part.from, day.part.to] }
        : null;
    for (const row of byTopic.values()) {
      out.push({
        slip: {
          title: row.title,
          sub: [row.subject, `${row.count} ${row.count === 1 ? 'question' : 'questions'}`].filter(Boolean).join(' · '),
        },
        topics: [dayTopic ?? row.topic],
      });
    }
    const subjectId = pack?.topics[0]?.subjectId ?? null;
    for (const point of writtenMissed) {
      out.push({
        slip: { title: point, sub: 'Missed in your answer' },
        topics: [{ title: point.slice(0, 120), subjectId }],
      });
    }
    for (const point of vivaMissed) {
      out.push({
        slip: { title: point, sub: 'Missed in your viva' },
        topics: [{ title: point.slice(0, 120), subjectId }],
      });
    }
    return out.slice(0, 4);
  }, [mcqWrong, writtenMissed, vivaMissed, pack]);

  async function practise(i: number) {
    const target = slips[i];
    if (!target) return;
    setError(null);
    setPractising(i);
    const out = await packApi.practice(target.topics, 4);
    if (!alive.current) return;
    setPractising(null);
    if (!out.ok) return setError(out.error);
    if (out.data.questions.length === 0) return setError("Couldn't write those questions. Try again.");
    begin(out.data, 'practice');
    setStage('practice');
  }

  /* ---------------------------- back ---------------------------- */

  function back() {
    if (stage === 'viva' && vivaBack.current) {
      vivaBack.current();
    } else if (
      stage === 'notes' ||
      stage === 'tricks' ||
      stage === 'mcq' ||
      stage === 'waitMcq' ||
      stage === 'written' ||
      stage === 'waitWritten' ||
      stage === 'waitViva' ||
      stage === 'viva'
    ) {
      setRun(null);
      setStage('pack');
    } else if (stage === 'mcqResult') {
      resultDone();
    } else if (stage === 'practice') {
      setRun(null);
      setStage('done');
    } else if (stage === 'making' || (stage === 'learned' && making)) {
      // Making can't be stopped half way.
    } else close();
  }

  useHardwareBackHandler(back, true);

  /* ---------------------------- drawing ---------------------------- */

  const mcqCount = quiz?.questions.length ?? pack?.mcqCount ?? pack?.mcqTotal ?? DEFAULT_MCQS;
  const writtenCount = written?.quiz.questions.length ?? pack?.writtenCount ?? DEFAULT_WRITTEN;
  const levels = quiz ? new Set(quiz.questions.map((q) => q.level).filter(Boolean)).size || null : null;
  const marksEach =
    written && written.quiz.questions.length > 0 && written.quiz.questions.every((q) => q.marks === written.quiz.questions[0].marks)
      ? written.quiz.questions[0].marks
      : null;

  let body: React.ReactNode = null;
  if (stage === 'loading') {
    body = <View style={s.blank} />;
  } else if (stage === 'failed') {
    body = (
      <View style={[s.failed, { paddingTop: top + 20, paddingBottom: bottom + 26 }]}>
        <View style={s.topb}>
          <CircleButton onPress={close} label="Close" glyph="close" />
        </View>
        <Text style={s.failedTitle} accessibilityRole="header">
          Today's prep
        </Text>
        <ErrorNote text={error ?? 'Something went wrong.'} style={{ marginTop: 16 }} />
        <View style={s.flex} />
        <PrimaryButton label="Try again" onPress={() => void load()} />
      </View>
    );
  } else if (stage === 'learned') {
    body = (
      <LearnedView
        topInset={top}
        bottomInset={bottom}
        photos={photos}
        onSnap={() => void snap()}
        onRemovePhoto={(i) => setPhotos((p) => p.filter((_, x) => x !== i))}
        initialDropped={learnedPreviewSeed.dropped}
        read={pagesRead}
        onRetryRead={() => void readUnread(true)}
        onSnapAgain={snapAgain}
        nextUp={nextUp}
        onContinue={() => void goOn()}
        classes={classes}
        subjects={subjects}
        unitTitles={unitTitles}
        bookLines={bookLines}
        making={making}
        error={error}
        onClose={close}
        onMake={(t) => void make(t)}
      />
    );
  } else if (stage === 'making') {
    body = (
      <MakingView
        topInset={top}
        count={DEFAULT_MCQS}
        reading={null}
        pages={null}
        sourceLabel={(route.name === 'pack' ? route.topics?.[0]?.title : nextUp?.topic.title) || "Today's prep"}
      />
    );
  } else if (stage === 'waitMcq' || stage === 'waitWritten' || stage === 'waitViva') {
    body = (
      <MakingView
        topInset={top}
        count={stage === 'waitMcq' ? mcqCount : stage === 'waitViva' ? vivaCount : writtenCount}
        reading={null}
        pages={null}
        sourceLabel={pack?.topics[0]?.title ?? "Today's prep"}
      />
    );
  } else if (stage === 'notes' && pack) {
    body = <PackNotes topInset={top} bottomInset={bottom} notes={shape?.recap ?? pack.notes} onClose={back} onDone={notesFinished} />;
  } else if (stage === 'tricks' && shape) {
    body = <TrickDeck tricks={shape.tricks} topInset={top} bottomInset={bottom} onClose={back} onDone={tricksFinished} />;
  } else if (stage === 'mcqResult' && sheet) {
    body = (
      <QuizResult
        topInset={top}
        bottomInset={bottom}
        title={sheet.title}
        total={sheet.total}
        score={sheet.score}
        bestStreak={sheet.bestStreak}
        timedOut={sheet.timedOut}
        durationMs={sheet.durationMs}
        quizId={null}
        onDone={resultDone}
        onFix={sheet.fix ? fixMissed : undefined}
      >
        <TestReview
          items={sheet.review}
          revision={null}
          revisedDay={null}
          missedNote={sheet.saved > 0 ? `${sheet.saved} saved to Mistakes` : undefined}
        />
      </QuizResult>
    );
  } else if ((stage === 'mcq' || stage === 'practice') && run) {
    body = (
      <QuizPlayer
        topInset={top}
        bottomInset={bottom}
        quiz={run.quiz}
        index={run.index}
        selected={run.selected}
        onAnswer={answer}
        onNext={nextQuestion}
        onExit={back}
        variant="pack"
        clock
        timeLeftMs={clock.leftMs}
        timeTotalMs={quizTimeMs(run.quiz.questions.length)}
        answers={run.answers}
        slip={run.slip}
        onReport={() => setReportOpen(true)}
        reported={reported.has(run.quiz.questions[run.index]?.id ?? '')}
      />
    );
  } else if (stage === 'written' && written) {
    body = (
      <WrittenPlayer
        quiz={written.quiz}
        onFinish={writtenFinished}
        onExit={back}
        onPractiseMissed={() => {}}
        practising={false}
        practiseError={null}
        skipResult
      />
    );
  } else if (stage === 'viva' && viva && pack) {
    body = (
      <VivaFlow
        topInset={top}
        bottomInset={bottom}
        title={pack.topics.map((t) => t.title).join(' · ') || pack.title}
        viva={viva}
        backRef={vivaBack}
        onMarked={vivaMarked}
        onDone={() => next('viva', { viva: true })}
        onExit={() => setStage('pack')}
      />
    );
  } else if (stage === 'done') {
    body = (
      <PackDone
        topInset={top}
        bottomInset={bottom}
        minutes={pack?.minutesSpent ?? Math.max(1, Math.round((Date.now() - startedAt.current) / 60_000))}
        mcq={mcqResult}
        written={writtenResult}
        weekDone={weekDone}
        slips={slips.map((x) => x.slip)}
        practising={practising}
        error={error}
        onPractise={(i) => void practise(i)}
        onFinish={close}
      />
    );
  } else if (pack) {
    body = (
      <PackView
        topInset={top}
        bottomInset={bottom}
        pack={pack}
        parts={parts}
        recap={shape?.recap ?? pack.notes}
        trickCount={shape?.tricks.length ?? 0}
        minutes={shape?.minutes ?? pack.minutes}
        mcqCount={mcqCount}
        mistakeCount={mistakeCount}
        mcqLevels={levels}
        writtenCount={writtenCount}
        writtenMarksEach={marksEach}
        vivaCount={vivaCount}
        error={error}
        onClose={close}
        onOpen={open}
      />
    );
  }

  return (
    <View style={s.screen}>
      {stage === 'loading' || stage === 'failed' ? <StatusBar style="dark" /> : null}
      {body}
      <ReportQuestionSheet
        visible={reportOpen && !!run && (stage === 'mcq' || stage === 'practice')}
        questionId={run?.quiz.questions[run.index]?.id ?? null}
        meta={run ? `${run.quiz.title} · Question ${run.index + 1}` : ''}
        onClose={() => setReportOpen(false)}
        onSent={(id) => setReported((s) => new Set(s).add(id))}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  blank: { flex: 1, backgroundColor: colors.bg },
  failed: { flex: 1, paddingHorizontal: 20 },
  topb: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  failedTitle: { marginTop: 12, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: colors.ink },
});
