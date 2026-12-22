import { useEffect, useMemo, useRef, useState } from 'react';
import { Share, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, NavTab } from '../components/BottomNav';
import { GlassScene, GlassTarget } from '../components/Glass';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../state/AuthProvider';
import { useChatUnread } from '../state/chatUnread';
import { BookQuestionsRequest, useNavigation } from '../state/NavigationProvider';
import { openedPdf, useOpenedPdf } from '../state/openedPdf';
import {
  attachQuizNotes,
  commitQuiz,
  deleteQuiz,
  Difficulty,
  ExtractedQuestion,
  ExtractedQuiz,
  fetchQuizNotes,
  fetchQuizQuestions,
  fetchQuizzes,
  generateNotes,
  generateQuizParts,
  leaveQuiz,
  materialForNotes,
  NotePage,
  QUESTIONS_PER_PART,
  QuizSummary,
  hasMyAttempt,
  recordAttempt,
  recordBestScore,
  shareQuiz,
  StudyMaterial,
  studyDevOverrides,
} from '../state/studyQuiz';
import {
  commitWritten,
  deleteWritten,
  fetchWrittenQuiz,
  fetchWrittenQuizzes,
  generateWritten,
  MarkedAnswer,
  missedMaterial,
  recordWrittenBest,
  WrittenKind,
  WrittenQuiz,
  WrittenSummary,
} from '../state/writtenQuiz';
import { fetchDueReview, fetchDueReviewCount, recordReview } from '../state/dailyReview';
import { packApi } from '../state/studyPack';
import { asComeBack, originalChoice, shuffled } from '../state/mistakeRewords';
import { setShareMessage, sharedSetApi, setTitle } from '../state/sharedSets';
import { colors } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { PdfFileInput, pickStudyPdf, PickedStudyPdf } from '../utils/pdfPicker';
import { pdfReader, ReaderError, ReaderInfo, readerErrorText } from '../utils/pdfReader/reader';
import { PdfReaderHost } from '../components/study/PdfReaderHost';
import { PageRange, rangeProblem } from '../components/study/PagePicker';
import { JoinQuizSheet } from '../components/study/JoinQuizSheet';
import { BoardQuiz, LeaderboardSheet } from '../components/study/LeaderboardSheet';
import { WrittenPlayer } from '../components/study/WrittenPlayer';
import { StudyHome } from '../components/study/StudyHome';
import { StudyFront } from '../components/study/StudyFront';
import { MistakesView } from '../components/study/MistakesView';
import { ReportQuestionSheet } from '../components/study/ReportQuestionSheet';
import { LastOpened, loadLastOpened, saveLastOpened } from '../components/study/lastOpened';
import { ChapterView } from '../components/study/ChapterView';
import { NotesReader } from '../components/study/NotesReader';
import { PdfState, QuizSetup, stripPdf } from '../components/study/QuizSetup';
import { MakingView, ReadProgress } from '../components/study/MakingView';
import { QuizPlayer } from '../components/study/QuizPlayer';
import { QuizResult } from '../components/study/QuizResult';
import { TestReview } from '../components/books/TestReview';
import { buildChapters, Chapter, ChapterFilter, ChapterPart, chapterKey as keyOf, partKey } from '../components/study/chapters';

/** Pasted notes need at least this much text to make questions from. */
const MIN_LENGTH = 40;

/**
 * home: the Study tab's first screen (TStudy2) · list: Your chapters (RStudy), a page under it · mistakes: the Mistakes notebook
 * (PrepMistakes), a page under it · chapter: one chapter (RChapter) ·
 * notes: points to remember (FNotes) · setup: Make a quiz (NQuiz), and
 * NMaking while it writes · quiz / results: MCQ player and NQuizResult ·
 * written: written answers (FWritten, NMarked).
 */
type Phase = 'home' | 'list' | 'mistakes' | 'chapter' | 'notes' | 'setup' | 'quiz' | 'results' | 'written';

type Props = {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
};

/** Most pages one quiz reads: text pages, and scanned pages (sent as pictures, so far fewer). */
const TEXT_PAGE_LIMIT = 120;
const SCAN_PAGE_LIMIT = 20;

/** The quiz clock: this many seconds for every question (2 questions = 1:20). */
const SECONDS_PER_QUESTION = 40;

/**
 * One sitting of a quiz. A new quiz is played before it is saved, so its score
 * and its answers wait here until the quiz and its questions have ids; what
 * lands late (the next part, the ids) only ever touches the sitting it is for.
 */
type Sitting = {
  quizId: string | null;
  /** The new quiz's question ids by question, once saved. */
  ids: Map<string, string> | null;
  answers: { prompt: string; chosen: number; correct: boolean; seconds: number }[];
  attempt: { score: number; total: number; durationMs: number } | null;
};

const newSitting = (quizId: string | null): Sitting => ({ quizId, ids: null, answers: [], attempt: null });

/** A quiz sat again: questions in a new order, and each one's options too (where order doesn't matter). */
function mixedUp(quiz: ExtractedQuiz): ExtractedQuiz {
  const qs = quiz.questions.slice();
  for (let i = qs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [qs[i], qs[j]] = [qs[j], qs[i]];
  }
  return { ...quiz, questions: qs.map((q) => shuffled(q)) };
}

export function StudyScreen({ activeTab, onSelectTab }: Props) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { hasUnread } = useChatUnread();
  const userId = session?.user.id;
  const { studySetupRequested, clearStudySetupRequest, bookQuestions, clearBookQuestions, quizToPlay, clearQuizToPlay, openPack } =
    useNavigation();

  const [phase, setPhase] = useState<Phase>('home');
  // Whether "Your chapters" is open under the first screen: where a chapter
  // (or a quiz started from the list) goes back to. Its chip on opening.
  const [listOpen, setListOpen] = useState(false);
  const [listFilter, setListFilter] = useState<ChapterFilter>('all');
  // Whether the Mistakes notebook is open: where its Re-test comes back to.
  const [mistakesOpen, setMistakesOpen] = useState(false);
  const [retesting, setRetesting] = useState(false);
  // A quiz sat before is practice: mixed up, and the score stays as the first try set it.
  const [practice, setPractice] = useState(false);
  /** This sitting sets the quiz's score: the first try, finished or left halfway. */
  const countsRef = useRef(false);
  /** A Re-test is reading its new words: a second tap waits. */
  const retestStarting = useRef(false);
  // Report this question (the flag on the question): the clock waits while the sheet is open.
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState<Set<string>>(() => new Set());
  // The Continue card: the chapter opened, made or played last, and when (this phone).
  const [lastOpened, setLastOpened] = useState<LastOpened | null>(null);
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuizSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Chapters are drawn from the quiz titles (components/study/chapters).
  // `openChapter` is the one on screen, or the one to go back to;
  // `recent` puts what was made or played in this visit first.
  const [openChapter, setOpenChapter] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [opening, setOpening] = useState<string | null>(null);
  const [notes, setNotes] = useState<{ quizId: string; title: string; pages: NotePage[] } | null>(null);

  // Written answers (migration 0030): 2 / 5 / 10-mark questions and practicals.
  const [answerMode, setAnswerMode] = useState<'choose' | 'write'>('choose');
  const [writtenKinds, setWrittenKinds] = useState<WrittenKind[]>(['short', 'medium', 'long']);
  const [writtenCount, setWrittenCount] = useState<number>(5);
  const [writtenList, setWrittenList] = useState<WrittenSummary[]>([]);
  const [writtenDelete, setWrittenDelete] = useState<WrittenSummary | null>(null);
  const [writtenQuiz, setWrittenQuiz] = useState<{ quiz: WrittenQuiz; id: string | null } | null>(null);
  const [writtenRun, setWrittenRun] = useState(0);
  const [practising, setPractising] = useState(false);
  const [practiseError, setPractiseError] = useState<string | null>(null);
  const pendingBest = useRef<number | null>(null);

  const [studyText, setStudyText] = useState('');
  // The picked PDF stays on the phone; the reader takes the chosen pages from it.
  const [pdf, setPdf] = useState<PickedStudyPdf | null>(null);
  const [pdfInfo, setPdfInfo] = useState<ReaderInfo | null>(null);
  /** opening: reader starting; ready: pick pages; fallback: reader failed, the file (15 MB or less) is sent as before. */
  const [pdfState, setPdfState] = useState<PdfState>('opening');
  const [pageRange, setPageRange] = useState<PageRange | null>(null);
  const [readProgress, setReadProgress] = useState<ReadProgress | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [questionCount, setQuestionCount] = useState<number>(15);
  const [generating, setGenerating] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  /** Questions from a book page (the reader's "Make questions"): what the making screen names. */
  const [bookMaking, setBookMaking] = useState<{ label: string; pages: number; count: number } | null>(null);

  const [activeQuiz, setActiveQuiz] = useState<ExtractedQuiz | null>(null);
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  // Each pick of the attempt on screen (null: not answered), for the result's "What you missed".
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  // "Redo the 4 wrong ones": the round on screen is only the missed ones. The score stays.
  const [fixRound, setFixRound] = useState(false);
  // The quiz starts on its first part while the rest are still writing.
  const [moreComing, setMoreComing] = useState(false);
  const [expectedTotal, setExpectedTotal] = useState(0);
  // Quiz clock (SECONDS_PER_QUESTION each) and how the last attempt ended.
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  // The whole set's time, for the clock ring on the question screen.
  const [timeTotalMs, setTimeTotalMs] = useState(0);
  const [timedOut, setTimedOut] = useState(false);
  const [resultTotal, setResultTotal] = useState(0);
  const [resultDurationMs, setResultDurationMs] = useState(0);
  // Leaderboard: each finished attempt is saved with its time.
  const quizStartedAt = useRef(0);
  const questionShownAt = useRef(0);
  const sittingRef = useRef<Sitting>(newSitting(null));
  const [board, setBoard] = useState<BoardQuiz | null>(null);
  // The Share button on a chapter's MCQ row: the quiz whose code is being made.
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [joinOpen, setJoinOpen] = useState(false);
  // Daily review (migration 0024): the due count for the Study row, and
  // whether the quiz on screen is a review sitting (each answer is then
  // also sent to record_review, and nothing is saved as a quiz attempt).
  const [reviewDue, setReviewDue] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);

  const chapters = useMemo(
    () => (quizzes === null ? null : buildChapters(quizzes, writtenList, recent)),
    [quizzes, writtenList, recent]
  );
  const chapter = chapters?.find((c) => c.key === openChapter) ?? null;

  function bumpRecent(title: string) {
    const key = keyOf(title);
    setRecent((r) => [key, ...r.filter((k) => k !== key)]);
    markOpened(key);
  }

  function markOpened(key: string) {
    const value = { key, at: new Date().toISOString() };
    setLastOpened(value);
    if (userId) saveLastOpened(userId, value);
  }

  /** Where leaving a chapter (or a quiz with no chapter to go back to) lands. */
  const listOrHome: Phase = mistakesOpen ? 'mistakes' : listOpen ? 'list' : 'home';

  function openList(filter: ChapterFilter) {
    setListError(null);
    setListFilter(filter);
    setListOpen(true);
    setPhase('list');
  }

  function closeList() {
    setListOpen(false);
    setPhase('home');
  }

  function openMistakes() {
    setMistakesOpen(true);
    setPhase('mistakes');
  }

  function closeMistakes() {
    setMistakesOpen(false);
    setPhase('home');
  }

  /** The empty Mistakes page's one button. */
  function practiseFromMistakes() {
    setMistakesOpen(false);
    openList('all');
  }

  /**
   * The Mistakes notebook's Re-test: those questions as a set, in new words
   * where there are some, the options shuffled. Each answer is saved, so two
   * rights take a mistake out.
   */
  async function retest(questions: ExtractedQuestion[]) {
    if (questions.length === 0 || retestStarting.current) return;
    retestStarting.current = true;
    const shown = await asComeBack(questions).finally(() => {
      retestStarting.current = false;
    });
    setOpenChapter(null);
    setMoreComing(false);
    setExpectedTotal(shown.length);
    startQuiz({ title: 'Mistakes', questions: shown }, null);
    setRetesting(true);
  }

  async function refreshList() {
    if (!userId) return;
    try {
      setQuizzes(await fetchQuizzes(userId));
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load your questions.');
      setQuizzes((rows) => rows ?? []);
    }
  }

  async function refreshWritten() {
    if (!userId) return;
    try {
      // The preview's fake written sets (dev/studyFixtures.ts); never set in a release build.
      const fetchWritten = (__DEV__ && studyDevOverrides.written) || fetchWrittenQuizzes;
      setWrittenList(await fetchWritten(userId));
    } catch {
      // Not set up on the server yet: there are simply no written quizzes to list.
    }
  }

  async function refreshReview() {
    if (!userId) return;
    setReviewDue(await fetchDueReviewCount().catch(() => 0));
  }

  useEffect(() => {
    void refreshList();
    void refreshWritten();
    void refreshReview();
    if (!userId) return;
    let alive = true;
    void loadLastOpened(userId).then((v) => {
      if (alive && v) setLastOpened((now) => now ?? v);
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  /** The "questions due" row on Questions: today's due questions in the quiz player. */
  async function startReview() {
    if (reviewLoading) return;
    setReviewLoading(true);
    setListError(null);
    try {
      const questions = await fetchDueReview();
      if (questions.length === 0) {
        setReviewDue(0);
        return;
      }
      setOpenChapter(null);
      setMoreComing(false);
      setExpectedTotal(questions.length);
      startQuiz({ title: 'Questions due', questions }, null);
      setReviewing(true);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load your questions.');
    } finally {
      setReviewLoading(false);
    }
  }

  // Preview only (DEV_PREVIEW on web): ?study=chapters|mcq|notes|chapter|mistakes opens that page once the chapters load.
  const previewOpened = useRef(false);
  useEffect(() => {
    if (!__DEV__ || previewOpened.current || chapters === null) return;
    previewOpened.current = true;
    const page = previewStudyPage();
    if (page === 'chapters') openList('all');
    else if (page === 'mcq' || page === 'notes') openList(page);
    else if (page === 'mistakes') openMistakes();
    else if (page === 'chapter' && chapters[0]) showChapter(chapters.find((c) => c.key === 'brachial plexus') ?? chapters[0]);
  }, [chapters]);

  // The "+" menu's "Make questions" sets this from anywhere in the app.
  useEffect(() => {
    if (studySetupRequested) {
      setOpenChapter(null);
      openSetup();
      clearStudySetupRequest();
    }
  }, [studySetupRequested]);

  // The book reader's "Make questions": that page, quizzed on straight away.
  useEffect(() => {
    if (!bookQuestions) return;
    const request = bookQuestions;
    clearBookQuestions();
    void makeFromBook(request);
  }, [bookQuestions]);

  // "Make questions" on a PDF opened with CapBuddy from another app: the setup, with that PDF in it.
  const opened = useOpenedPdf();
  useEffect(() => {
    if (opened?.goingTo !== 'study') return;
    const file = opened.pdf;
    openedPdf.clear();
    setOpenChapter(null);
    openSetup();
    void takePdf(file);
  }, [opened]);

  // Ask's "Mistakes" card: the mistakes to fix, played straight away.
  useEffect(() => {
    if (!quizToPlay) return;
    const quiz = quizToPlay;
    clearQuizToPlay();
    if (quiz.questions.length === 0) return;
    setOpenChapter(null);
    setMoreComing(false);
    setExpectedTotal(quiz.questions.length);
    startQuiz({ title: quiz.title, questions: quiz.questions }, null);
  }, [quizToPlay]);

  // A chapter whose last quiz was deleted (or left) is gone: back to the list.
  useEffect(() => {
    if (phase === 'chapter' && chapters !== null && !chapter) setPhase(listOrHome);
  }, [phase, chapters, chapter]);

  function removePdf() {
    pdfReader.close();
    setPdf(null);
    setPdfInfo(null);
    setPageRange(null);
  }

  function openSetup() {
    setStudyText('');
    removePdf();
    setSetupError(null);
    setPhase('setup');
  }

  async function pickFile() {
    const { pdf: picked, error } = await pickStudyPdf();
    if (error) {
      setSetupError(error);
      return;
    }
    if (!picked) return;
    await takePdf(picked);
  }

  /** A picked PDF, or one opened with CapBuddy from another app ("Make MCQs" in OpenedPdfHost). */
  async function takePdf(picked: PickedStudyPdf) {
    setSetupError(null);
    setPdf(picked);
    setPdfInfo(null);
    setPageRange(null);
    setPdfState('opening');
    try {
      const info = await pdfReader.open(picked.source);
      setPdfInfo(info);
      setPdfState('ready');
      const limit = info.scanned ? SCAN_PAGE_LIMIT : TEXT_PAGE_LIMIT;
      if (info.pages <= limit) setPageRange({ from: 1, to: info.pages });
    } catch (err) {
      const code = err instanceof ReaderError ? err.code : 'failed';
      if ((code === 'offline' || code === 'timeout' || code === 'failed') && picked.size <= 15 * 1024 * 1024) {
        // The reader couldn't start (offline CDN, an old web view): a small
        // PDF can still go the old way, sent whole.
        setPdfState('fallback');
      } else {
        setPdfState('failed');
        setSetupError(readerErrorText(err));
      }
    }
  }

  /** Reads the chosen pages on the phone. Null (with the error shown) when there's nothing to quiz on. */
  async function readPages(partCount: number): Promise<StudyMaterial | null> {
    if (!pdfInfo || !pageRange) return null;
    const { from, to } = pageRange;
    const total = to - from + 1;
    setReadProgress({ done: 0, total });
    try {
      const out = await pdfReader.extract(
        from,
        to,
        { maxScans: Math.min(SCAN_PAGE_LIMIT, 8 * partCount), maxFigures: Math.min(12, 3 * partCount) },
        (p) => setReadProgress({ done: p.stage === 'text' ? Math.min(total, p.done) : total, total })
      );
      if (out.pages.length === 0 && out.scans.length === 0) {
        setSetupError("Couldn't find anything to read on those pages. Try other pages.");
        return null;
      }
      return { from, to, pages: out.pages, scans: out.scans, figures: out.figures };
    } catch (err) {
      setSetupError(readerErrorText(err));
      return null;
    } finally {
      setReadProgress(null);
    }
  }

  /** Written answers: reads the material the same way, then writes questions with a marking scheme. */
  async function handleGenerateWritten() {
    setGenerating(true);
    setSetupError(null);
    let source: { text: string; images: { page: number; data: string }[] } | undefined;
    let syllabusFile: PdfFileInput | undefined;
    if (pdf && pdfState === 'ready') {
      const read = await readPages(1);
      if (!read) {
        setGenerating(false);
        return;
      }
      source = materialForNotes(read);
    } else if (pdf && pdfState === 'fallback') {
      syllabusFile = (await pdf.readAll()) ?? undefined;
      if (!syllabusFile) {
        setGenerating(false);
        setSetupError("Couldn't read this PDF. Try again, or try another copy.");
        return;
      }
    }
    const result = await generateWritten({
      studyText: studyText.trim() || undefined,
      source,
      syllabusFile,
      kinds: writtenKinds,
      questionCount: writtenCount,
    });
    setGenerating(false);
    if (!result.quiz) {
      setSetupError(result.error);
      return;
    }
    // A new set is its own chapter: leaving it goes to the list, where it is first.
    setOpenChapter(null);
    await startWritten(result.quiz);
  }

  /** Opens the written quiz at once; saving runs beside, so a slow save never holds the student up. */
  async function startWritten(quiz: WrittenQuiz) {
    pendingBest.current = null;
    setPractiseError(null);
    setWrittenQuiz({ quiz, id: null });
    setWrittenRun((n) => n + 1);
    bumpRecent(quiz.title);
    setPhase('written');
    const { quizId } = await commitWritten(quiz);
    if (!quizId) return; // already playing: saving can fail quietly
    setWrittenQuiz((w) => (w && w.quiz === quiz ? { ...w, id: quizId } : w));
    if (pendingBest.current !== null) {
      void recordWrittenBest(quizId, pendingBest.current);
      pendingBest.current = null;
    }
  }

  async function openWritten(summary: WrittenSummary) {
    setListError(null);
    try {
      const quiz = await fetchWrittenQuiz(summary.id);
      setPractiseError(null);
      setWrittenQuiz({ quiz, id: summary.id });
      setWrittenRun((n) => n + 1);
      setPhase('written');
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load those questions.');
    }
  }

  function finishWritten(results: (MarkedAnswer | null)[]) {
    const got = results.reduce((n, r) => n + (r ? r.total : 0), 0);
    if (writtenQuiz?.id) void recordWrittenBest(writtenQuiz.id, got);
    else pendingBest.current = got;
  }

  async function practiseMissed(results: (MarkedAnswer | null)[]) {
    if (!writtenQuiz) return;
    setPractising(true);
    setPractiseError(null);
    const material = missedMaterial(writtenQuiz.quiz, results);
    const out = await generateWritten({ studyText: material.text, kinds: material.kinds, questionCount: material.count });
    setPractising(false);
    if (!out.quiz) {
      setPractiseError(out.error);
      return;
    }
    // ": missed" keeps it in the same chapter as the set it came from.
    await startWritten({ ...out.quiz, title: `${writtenQuiz.quiz.title}: missed` });
  }

  async function confirmDeleteWritten() {
    if (!writtenDelete) return;
    setDeleting(true);
    const { error } = await deleteWritten(writtenDelete.id);
    setDeleting(false);
    setWrittenDelete(null);
    if (error) {
      setListError(error);
      return;
    }
    void refreshWritten();
  }

  async function handleGenerate() {
    if (answerMode === 'write') {
      await handleGenerateWritten();
      return;
    }
    setGenerating(true);
    setSetupError(null);

    const partCount = Math.max(1, Math.ceil(questionCount / QUESTIONS_PER_PART));
    let material: StudyMaterial | undefined;
    let syllabusFile: PdfFileInput | undefined;
    if (pdf && pdfState === 'ready') {
      const read = await readPages(partCount);
      if (!read) {
        setGenerating(false);
        return;
      }
      material = read;
    } else if (pdf && pdfState === 'fallback') {
      syllabusFile = (await pdf.readAll()) ?? undefined;
      if (!syllabusFile) {
        setGenerating(false);
        setSetupError("Couldn't read this PDF. Try again, or try another copy.");
        return;
      }
    }

    const typed = studyText.trim() || undefined;
    // Notes run beside the quiz and never hold it up: they're attached to
    // the saved quiz whenever they land.
    const notesJob = generateNotes(
      material ? { studyText: typed, source: materialForNotes(material) } : { studyText: typed, syllabusFile }
    );

    let mine: Sitting | null = null;
    const result = await generateQuizParts({ studyText: typed, syllabusFile, difficulty, questionCount }, (quiz, settled, parts) => {
      if (!mine) {
        setGenerating(false);
        setExpectedTotal(questionCount);
        // A new quiz is its own chapter: leaving it goes to the list, where it is first.
        setOpenChapter(null);
        bumpRecent(quiz.title);
        mine = startQuiz(quiz, null, questionCount, 'first');
      } else if (sittingRef.current === mine) {
        setActiveQuiz(quiz);
      }
      if (sittingRef.current === mine) setMoreComing(settled < parts);
    }, material);

    if (!result.quiz || !mine) {
      setGenerating(false);
      setSetupError(result.error);
      return;
    }
    const quizId = await saveNewQuiz(mine, result.quiz);
    // The student is already playing; saving can fail quietly.
    if (!quizId) return;
    void notesJob.then(async (n) => {
      if (!n.pages) return;
      await attachQuizNotes(quizId, n.pages);
      // The chapter's "Points to remember" row shows once they're saved.
      void refreshList();
    });
  }

  /**
   * Questions on a book page from the reader: the same parts-mode quiz as a
   * PDF's picked pages (generate-quiz, `source.text`), with the selected
   * sentence as extra focus. No pointer notes: a page is too short for them.
   */
  async function makeFromBook(request: BookQuestionsRequest) {
    setOpenChapter(null);
    setStudyText('');
    removePdf();
    setSetupError(null);
    setListError(null);
    setBookMaking({ label: request.label, pages: request.material.to - request.material.from + 1, count: request.count });
    setPhase('setup');
    setGenerating(true);

    const focus = request.focus && request.focus.trim().length >= 20 ? `Focus on: ${request.focus.trim()}` : undefined;
    let mine: Sitting | null = null;
    const result = await generateQuizParts(
      { studyText: focus, difficulty, questionCount: request.count },
      (quiz, settled, parts) => {
        if (!mine) {
          setGenerating(false);
          setExpectedTotal(request.count);
          bumpRecent(quiz.title);
          mine = startQuiz(quiz, null, request.count, 'first');
        } else if (sittingRef.current === mine) {
          setActiveQuiz(quiz);
        }
        if (sittingRef.current === mine) setMoreComing(settled < parts);
      },
      request.material
    );
    setBookMaking(null);
    if (!result.quiz || !mine) {
      setGenerating(false);
      setListError(result.error);
      setPhase(listOrHome);
      return;
    }
    await saveNewQuiz(mine, result.quiz);
  }

  /**
   * A new quiz, all its parts written: saved, then the score and the answers
   * already given go with it. Null when it couldn't be saved.
   */
  async function saveNewQuiz(mine: Sitting, quiz: ExtractedQuiz): Promise<string | null> {
    if (sittingRef.current === mine) setActiveQuiz(quiz);
    const { quizId, questionIds, error } = await commitQuiz(quiz, difficulty, null);
    if (error || !quizId) return null;
    const ids = new Map<string, string>();
    quiz.questions.forEach((q, i) => {
      const id = questionIds[i];
      if (id) ids.set(q.prompt, id);
    });
    mine.quizId = quizId;
    mine.ids = ids;
    if (mine.attempt) {
      void recordAttempt(quizId, mine.attempt.score, mine.attempt.total, mine.attempt.durationMs);
      void recordBestScore(quizId, mine.attempt.score);
      mine.attempt = null;
    }
    const given = mine.answers.flatMap((a) => (ids.has(a.prompt) ? [{ ...a, questionId: ids.get(a.prompt)! }] : []));
    mine.answers = [];
    void packApi.recordAnswers(given);
    if (sittingRef.current === mine) {
      setActiveQuizId(quizId);
      // The questions on screen (a round of the missed ones too) can be reported now.
      setActiveQuiz((now) => (now ? { ...now, questions: now.questions.map((q) => (q.id ? q : { ...q, id: ids.get(q.prompt) })) } : now));
    }
    return quizId;
  }

  async function openExistingQuiz(summary: QuizSummary) {
    setListError(null);
    try {
      const [questions, tried] = await Promise.all([
        fetchQuizQuestions(summary.id),
        // A joined quiz's best_score is its owner's: only your own attempts count there.
        hasMyAttempt(summary.id).catch(() => false),
      ]);
      setMoreComing(false);
      setExpectedTotal(questions.length);
      const sat = tried || (!summary.joined && summary.bestScore !== null);
      startQuiz({ title: summary.title, questions }, summary.id, questions.length, sat ? 'practice' : 'first');
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load those questions.');
    }
  }

  async function openNotes(summary: QuizSummary) {
    setListError(null);
    try {
      const pages = await fetchQuizNotes(summary.id);
      if (pages.length === 0) {
        setListError('No notes on this one yet.');
        return;
      }
      setNotes({ quizId: summary.id, title: summary.title, pages });
      setPhase('notes');
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load the notes.');
    }
  }

  /** A row on the chapter page: points to remember, an MCQ quiz or a written set. */
  async function openPart(part: ChapterPart) {
    if (opening) return;
    setOpening(partKey(part));
    try {
      if (part.kind === 'notes') await openNotes(part.quiz);
      else if (part.kind === 'mcq') await openExistingQuiz(part.quiz);
      else await openWritten(part.written);
    } finally {
      setOpening(null);
    }
  }

  function showChapter(ch: Chapter) {
    setListError(null);
    setOpenChapter(ch.key);
    markOpened(ch.key);
    setPhase('chapter');
  }

  /**
   * The Share button on a chapter's MCQ row: get the code (a chapter's MCQs
   * share one fixed copy, share_set; a Study quiz has its own code), then
   * the phone's share list straight away.
   */
  async function shareChapterQuiz(q: QuizSummary) {
    if (sharingId) return;
    setSharingId(q.id);
    setListError(null);
    let message: string | null = null;
    if ((q.origin ?? 'study') === 'study') {
      const out = await shareQuiz(q.id);
      if (out.code) message = `Can you beat me on "${q.title}"? Open CapBuddy → Study → Friend's code, and type ${out.code}.`;
      else setListError(out.error ?? 'Could not make a code. Try again.');
    } else {
      const out = await sharedSetApi.codeFor({ id: q.id, title: q.title, difficulty: q.difficulty });
      if (out.ok) message = setShareMessage(setTitle(q.title), q.questionCount, out.data.code);
      else setListError(out.error);
    }
    setSharingId(null);
    if (!message) return;
    try {
      await Share.share({ message });
    } catch {
      // The share sheet was closed: nothing to do.
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = deleteTarget.joined ? await leaveQuiz(deleteTarget.id) : await deleteQuiz(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (error) {
      setListError(error);
      return;
    }
    void refreshList();
  }

  /**
   * `plannedTotal`: how many questions the quiz will have once every part lands.
   * `sitting`: 'first' sets the score; 'practice' (sat before) is mixed up and
   * leaves the score alone; 'other' (review, re-test, Ask's quiz) saves no
   * attempt. Every answer is saved in all of them (answer()).
   */
  function startQuiz(
    quiz: ExtractedQuiz,
    quizId: string | null,
    plannedTotal = quiz.questions.length,
    sitting: 'first' | 'practice' | 'other' = 'other'
  ): Sitting {
    setReviewing(false);
    setRetesting(false);
    setFixRound(false);
    setPractice(sitting === 'practice');
    countsRef.current = sitting === 'first';
    setAnswers([]);
    setActiveQuiz(sitting === 'practice' ? mixedUp(quiz) : quiz);
    setActiveQuizId(quizId);
    const mine = newSitting(quizId);
    sittingRef.current = mine;
    quizStartedAt.current = Date.now();
    questionShownAt.current = Date.now();
    const ms = Math.max(1, plannedTotal) * SECONDS_PER_QUESTION * 1000;
    setTimeLeftMs(ms);
    setTimeTotalMs(ms);
    setTimedOut(false);
    setIndex(0);
    setSelected(null);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setPhase('quiz');
    return mine;
  }

  /** Locks an answer in, and saves it: a wrong one goes to Mistakes, two rights take it out again. */
  function answer(choiceIndex: number) {
    if (selected !== null || !activeQuiz) return;
    setSelected(choiceIndex);
    setAnswers((a) => {
      const next = a.slice();
      next[index] = choiceIndex;
      return next;
    });
    const question = activeQuiz.questions[index];
    const correct = choiceIndex === question.correctIndex;
    const seconds = (Date.now() - questionShownAt.current) / 1000;
    // A question asked again has its options shuffled: the server gets the option as it first was.
    const chosen = originalChoice(question, choiceIndex);
    const mine = sittingRef.current;
    const id = question.id ?? mine.ids?.get(question.prompt);
    if (id) void packApi.recordAnswer(id, chosen, seconds);
    // A new quiz still being saved: the answer goes up with it (saveNewQuiz).
    else mine.answers.push({ prompt: question.prompt, chosen, correct, seconds });
    // A review sitting: the server reschedules this question (right: later, wrong: tomorrow).
    if (reviewing && question.id) void recordReview(question.id, correct);
    if (correct) {
      setScore((s) => s + 1);
      setStreak((s) => {
        const next = s + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
    }
  }

  /** Ends the attempt: saves it (or holds it until the quiz has an id) and shows results. */
  function finishQuiz(outOfTime: boolean) {
    if (!activeQuiz) return;
    // Out of time while parts are still writing: the unwritten ones count as missed too.
    const total = Math.min(50, outOfTime && moreComing ? Math.max(expectedTotal, activeQuiz.questions.length) : activeQuiz.questions.length);
    setResultTotal(total);
    const durationMs = Date.now() - quizStartedAt.current;
    setResultDurationMs(durationMs);
    saveFirstTry(total, durationMs);
    setTimedOut(outOfTime);
    setPhase('results');
  }

  /**
   * The first try sets the score, once: at its end, or when it's left
   * halfway (unanswered count as wrong). Practice, reviews, re-tests and
   * "Redo the wrong ones" leave the score as it is.
   */
  function saveFirstTry(total: number, durationMs: number) {
    if (!countsRef.current) return;
    countsRef.current = false;
    const mine = sittingRef.current;
    if (mine.quizId) {
      void recordBestScore(mine.quizId, score);
      void recordAttempt(mine.quizId, score, total, durationMs);
    } else {
      // Still saving (fast student): recorded once the quiz has an id.
      mine.attempt = { score, total, durationMs };
    }
  }

  /**
   * "Redo the 4 wrong ones": those questions again, straight away. The score
   * and a review's schedule stay as the first answers set them; the answers
   * count towards Mistakes, as in today's prep.
   */
  function fixMissed() {
    if (!activeQuiz) return;
    const missed = activeQuiz.questions.filter((q, i) => answers[i] !== q.correctIndex);
    if (missed.length === 0) return;
    setReviewing(false);
    setFixRound(true);
    // Mixed up, so the round is about the answers, not where they sat.
    setActiveQuiz(mixedUp({ title: activeQuiz.title, questions: missed }));
    setMoreComing(false);
    setExpectedTotal(missed.length);
    quizStartedAt.current = Date.now();
    questionShownAt.current = Date.now();
    setTimeLeftMs(missed.length * SECONDS_PER_QUESTION * 1000);
    setTimeTotalMs(missed.length * SECONDS_PER_QUESTION * 1000);
    setTimedOut(false);
    setResultTotal(0);
    setAnswers([]);
    setIndex(0);
    setSelected(null);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setPhase('quiz');
  }

  function next() {
    if (!activeQuiz) return;
    const loadedLast = index + 1 >= activeQuiz.questions.length;
    if (loadedLast && moreComing) return; // the button shows "Writing the next ones…"
    if (loadedLast) {
      finishQuiz(false);
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
    questionShownAt.current = Date.now();
  }

  // The quiz clock: SECONDS_PER_QUESTION for every question, for the whole
  // quiz. It stops while the student waits for the next part to be written
  // (that wait is ours, not theirs) and ends the quiz at zero.
  const waitingForQuestions =
    phase === 'quiz' && !!activeQuiz && moreComing && selected !== null && index + 1 >= activeQuiz.questions.length;
  const clockRunning = phase === 'quiz' && !!activeQuiz && !waitingForQuestions && !reportOpen;
  const finishRef = useRef(finishQuiz);
  finishRef.current = finishQuiz;
  useEffect(() => {
    if (!clockRunning) return;
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const step = now - last;
      last = now;
      setTimeLeftMs((t) => Math.max(0, t - step));
    }, 250);
    return () => clearInterval(id);
  }, [clockRunning]);
  useEffect(() => {
    if (phase === 'quiz' && timeLeftMs <= 0) finishRef.current(true);
  }, [phase, timeLeftMs]);

  /** Back to the chapter it came from, else to the list (when open) or the first screen. */
  function backOut() {
    setPhase(openChapter && chapter ? 'chapter' : listOrHome);
  }

  /** Leaving a quiz: back out, and pick up the new scores. */
  function leave() {
    // A first try left halfway still counts (unanswered = wrong), once anything was answered.
    if (phase === 'quiz' && activeQuiz && answers.some((a) => a != null)) {
      const total = Math.min(50, Math.max(expectedTotal, activeQuiz.questions.length));
      saveFirstTry(total, Date.now() - quizStartedAt.current);
    }
    countsRef.current = false;
    setPractice(false);
    backOut();
    setReviewing(false);
    setRetesting(false);
    setFixRound(false);
    void refreshList();
    void refreshWritten();
    void refreshReview();
  }

  /** RStudy's "Make questions" card: straight to choosing the PDF. */
  function makeFromList() {
    setOpenChapter(null);
    openSetup();
    void pickFile();
  }

  const pageLimit = pdfInfo?.scanned ? SCAN_PAGE_LIMIT : TEXT_PAGE_LIMIT;
  const pdfUsable =
    pdf !== null &&
    (pdfState === 'fallback' || (pdfState === 'ready' && !!pdfInfo && !rangeProblem(pageRange, pdfInfo.pages, pageLimit)));
  const canSubmit =
    (pdf ? pdfUsable : studyText.trim().length >= MIN_LENGTH) && (answerMode === 'choose' || writtenKinds.length > 0);

  useHardwareBackHandler(() => {
    if (phase === 'list') closeList();
    else if (phase === 'mistakes') closeMistakes();
    else if (phase === 'chapter') setPhase(listOrHome);
    else if (phase === 'setup' || phase === 'notes') backOut();
    else if (phase === 'quiz' || phase === 'results' || phase === 'written') leave();
  }, phase !== 'home' && !generating);

  const top = insets.top;
  const bottom = insets.bottom;
  // Answered wrong and saved (a new quiz's questions have ids once it is).
  const savedMistakes = activeQuiz
    ? activeQuiz.questions.filter((q, i) => !!q.id && answers[i] != null && answers[i] !== q.correctIndex).length
    : 0;

  return (
    <GlassScene style={styles.screen}>
      <GlassTarget>
        {phase === 'home' || (phase === 'chapter' && !chapter && !listOpen) ? (
          <StudyFront
            topInset={top}
            bottomInset={bottom}
            chapters={chapters}
            lastOpened={lastOpened}
            error={listError}
            onJoin={() => setJoinOpen(true)}
            onPractise={() => openList('all')}
            onNotes={() => openList('notes')}
            onMistakes={openMistakes}
            onOpenChapter={showChapter}
          />
        ) : phase === 'mistakes' ? (
          <MistakesView topInset={top} bottomInset={bottom} onBack={closeMistakes} onRetest={retest} onPractise={practiseFromMistakes} />
        ) : phase === 'list' || (phase === 'chapter' && !chapter) ? (
          <StudyHome
            key={listFilter}
            topInset={top}
            bottomInset={bottom}
            chapters={chapters}
            error={listError}
            initialFilter={listFilter}
            onBack={closeList}
            onMake={makeFromList}
            onOpen={showChapter}
            reviewDue={reviewDue}
            onReview={startReview}
          />
        ) : phase === 'chapter' && chapter ? (
          <ChapterView
            chapter={chapter}
            topInset={top}
            bottomInset={bottom}
            error={listError}
            opening={opening}
            onBack={() => setPhase(listOrHome)}
            onOpenPart={openPart}
            onMakeMore={openSetup}
            onBoard={(q) =>
              setBoard({
                id: q.id,
                title: q.title,
                joined: q.joined,
                origin: q.origin,
                difficulty: q.difficulty,
                questionCount: q.questionCount,
              })
            }
            onShare={(q) => void shareChapterQuiz(q)}
            sharing={sharingId}
            onDeleteQuiz={setDeleteTarget}
            onDeleteWritten={setWrittenDelete}
          />
        ) : phase === 'notes' && notes ? (
          <NotesReader topInset={top} bottomInset={bottom} title={notes.title} pages={notes.pages} onClose={backOut} />
        ) : phase === 'setup' && generating ? (
          <MakingView
            topInset={top}
            count={bookMaking ? bookMaking.count : answerMode === 'write' ? writtenCount : questionCount}
            reading={readProgress}
            pages={bookMaking ? bookMaking.pages : pdf && pdfState === 'ready' && pageRange ? pageRange.to - pageRange.from + 1 : null}
            sourceLabel={bookMaking ? bookMaking.label : pdf ? stripPdf(pdf.name) : 'Your notes'}
          />
        ) : phase === 'setup' ? (
          <QuizSetup
            topInset={top}
            bottomInset={bottom}
            studyText={studyText}
            onChangeText={setStudyText}
            pdf={pdf}
            pdfState={pdfState}
            pdfInfo={pdfInfo}
            pageRange={pageRange}
            onChangeRange={setPageRange}
            pageLimit={pageLimit}
            onPickFile={pickFile}
            onRemoveFile={removePdf}
            difficulty={difficulty}
            onChangeDifficulty={setDifficulty}
            questionCount={questionCount}
            onChangeQuestionCount={setQuestionCount}
            answerMode={answerMode}
            onChangeAnswerMode={setAnswerMode}
            kinds={writtenKinds}
            onChangeKinds={setWrittenKinds}
            writtenCount={writtenCount}
            onChangeWrittenCount={setWrittenCount}
            canSubmit={canSubmit}
            error={setupError}
            onBack={backOut}
            onGenerate={handleGenerate}
          />
        ) : phase === 'written' && writtenQuiz ? (
          <WrittenPlayer
            key={writtenRun}
            quiz={writtenQuiz.quiz}
            onFinish={finishWritten}
            onExit={leave}
            onPractiseMissed={practiseMissed}
            practising={practising}
            practiseError={practiseError}
          />
        ) : phase === 'quiz' && activeQuiz ? (
          <QuizPlayer
            topInset={top}
            bottomInset={bottom}
            quiz={activeQuiz}
            index={index}
            selected={selected}
            streak={streak}
            onAnswer={answer}
            onNext={next}
            onExit={leave}
            moreComing={moreComing}
            expectedTotal={expectedTotal}
            timeLeftMs={timeLeftMs}
            clockPaused={waitingForQuestions}
            // The designed MCQ screen, as in books and today's pack (owner, 7 Dec).
            variant="pack"
            clock
            timeTotalMs={timeTotalMs}
            answers={answers}
            onReport={() => setReportOpen(true)}
            reported={reported.has(activeQuiz.questions[index]?.id ?? '')}
          />
        ) : phase === 'results' && activeQuiz ? (
          <QuizResult
            topInset={top}
            bottomInset={bottom}
            title={fixRound ? (activeQuiz.title === 'Mistakes' ? 'Mistakes' : `${activeQuiz.title} · Mistakes`) : practice ? `${activeQuiz.title} · Practice` : activeQuiz.title}
            total={resultTotal || activeQuiz.questions.length}
            score={score}
            bestStreak={bestStreak}
            timedOut={timedOut}
            durationMs={resultDurationMs}
            quizId={fixRound ? null : activeQuizId}
            onBoard={
              activeQuizId && !fixRound
                ? () =>
                    setBoard({
                      id: activeQuizId,
                      title: activeQuiz.title,
                      joined: quizzes?.find((q) => q.id === activeQuizId)?.joined ?? false,
                      origin: quizzes?.find((q) => q.id === activeQuizId)?.origin,
                      difficulty: quizzes?.find((q) => q.id === activeQuizId)?.difficulty,
                      questionCount: quizzes?.find((q) => q.id === activeQuizId)?.questionCount,
                    })
                : undefined
            }
            onAgain={reviewing || fixRound || retesting ? undefined : openSetup}
            onDone={leave}
            // Not while parts are still being written: the round would miss them.
            onFix={!moreComing && activeQuiz.questions.some((q, i) => answers[i] !== q.correctIndex) ? fixMissed : undefined}
          >
            <TestReview
              items={activeQuiz.questions.map((q, i) => ({
                prompt: q.prompt,
                choices: q.choices,
                correctIndex: q.correctIndex,
                picked: answers[i] ?? null,
                explanation: q.explanation ?? '',
                source: q.sourceLabel ?? null,
                slips: q.detail?.slips ?? null,
              }))}
              revision={null}
              revisedDay={null}
              missedNote={savedMistakes > 0 ? `${savedMistakes} saved to Mistakes` : undefined}
            />
          </QuizResult>
        ) : null}
      </GlassTarget>

      {phase === 'home' || phase === 'list' || phase === 'mistakes' ? <BottomNav active={activeTab} onSelect={onSelectTab} chatUnread={hasUnread} /> : null}
      {/* The on-phone PDF reader, loaded as soon as the quiz setup opens. */}
      {phase === 'setup' ? <PdfReaderHost /> : null}

      <LeaderboardSheet quiz={board} onClose={() => setBoard(null)} />
      <ReportQuestionSheet
        visible={reportOpen && phase === 'quiz' && !!activeQuiz}
        questionId={activeQuiz?.questions[index]?.id ?? null}
        meta={activeQuiz ? `${activeQuiz.title} · Question ${index + 1}` : ''}
        onClose={() => setReportOpen(false)}
        onSent={(id) => setReported((s) => new Set(s).add(id))}
      />
      <JoinQuizSheet
        visible={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoined={async (quizId) => {
          setJoinOpen(false);
          // A chapter's MCQs a friend sent on WhatsApp (0042): their own page, start and ranking.
          const shared = await sharedSetApi.open(quizId);
          if (shared.ok) {
            openPack({ name: 'sharedSet', quizId });
            return;
          }
          await refreshList();
          try {
            const [questions, tried] = await Promise.all([fetchQuizQuestions(quizId), hasMyAttempt(quizId).catch(() => false)]);
            const title = (await fetchQuizzes(userId!)).find((q) => q.id === quizId)?.title ?? "Friend's questions";
            setMoreComing(false);
            setExpectedTotal(questions.length);
            // Leaving the friend's quiz lands on its chapter.
            bumpRecent(title);
            setOpenChapter(keyOf(title));
            startQuiz({ title, questions }, quizId, questions.length, tried ? 'practice' : 'first');
          } catch {
            setListError('Joined. Open it from Questions.');
          }
        }}
      />

      <ConfirmDialog
        visible={writtenDelete !== null}
        title="Delete these questions?"
        message={writtenDelete ? `"${writtenDelete.title}" will be gone for good.` : undefined}
        confirmLabel={deleting ? 'One moment…' : 'Delete'}
        destructive
        onConfirm={confirmDeleteWritten}
        onCancel={() => setWrittenDelete(null)}
      />
      <ConfirmDialog
        visible={deleteTarget !== null}
        title={deleteTarget?.joined ? 'Leave these questions?' : 'Delete these questions?'}
        message={
          deleteTarget
            ? deleteTarget.joined
              ? `"${deleteTarget.title}" leaves your list. Your score stays on your friend's board.`
              : `"${deleteTarget.title}" and your friends' scores on it will be gone for good.`
            : undefined
        }
        confirmLabel={deleting ? 'One moment…' : deleteTarget?.joined ? 'Leave' : 'Delete'}
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </GlassScene>
  );
}

/** The preview's `?study=` page (web only; read under __DEV__). */
function previewStudyPage(): string | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get('study') : null;
  } catch {
    return null;
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
