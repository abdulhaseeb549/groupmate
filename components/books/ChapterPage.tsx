import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useHeaderScrim } from '../StatusScrim';
import { Sheet } from '../Sheet';
import { Rise } from '../home/homeMotion';
import { PackNotes } from '../pack/PackNotes';
import { QuizPlayer } from '../study/QuizPlayer';
import { QuizResult } from '../study/QuizResult';
import { clockWords, quizTimeMs, useQuizClock } from '../study/quizClock';
import { WrittenPlayer } from '../study/WrittenPlayer';
import { BottomBar, CircleButton, ErrorNote, font, Glyph, GlyphName, Spinner } from '../study/ui';
import { Book, BookChapter, ChapterLearned } from '../../state/books';
import { ChapterRevision, RevisionDay } from '../../state/revision';
import { shortDate } from '../../state/studyCall';
import { LastSet, loadLastSet, saveLastSet } from '../../state/lastSet';
import { Pack, packApi, PackQuiz, PackTopic, PackWritten } from '../../state/studyPack';
import { setShareMessage, sharedSetApi, ShareTarget } from '../../state/sharedSets';
import { groupApi } from '../../state/groups';
import { ShareClassCard } from '../share/ShareClassCard';
import { ShareSetSheet } from '../share/ShareSetSheet';
import { Difficulty } from '../../state/studyQuiz';
import { MarkedAnswer, missedPoints, saveMissed } from '../../state/writtenQuiz';
import { colors, look } from '../../theme';
import { useHardwareBackHandler } from '../../utils/hardwareBack';
import { PillButton } from './bookArt';
import { bookTone, pagesLabel, splitVolume } from './chapterStatus';
import { RevisionRoad } from './RevisionRoad';
import { KeyPoints } from './KeyPoints';
import { NotesPage } from './NotesPage';
import { difficultyWord, QUIZ_TONE, SET_SIZES, SetBuilder, SetHero } from './SetPanel';
import { ReviewItem, TestReview } from './TestReview';

/**
 * Board LRevise: one learned chapter of a book. The periwinkle header with
 * the chapter's name and its tabs (Notes, Revise, MCQs, and Written when its
 * pack has written questions); Revise shows the 1-3-7-21 road, the first
 * key points of the pack's notes and where they came from, and "Test
 * yourself · 5 MCQs", which ticks off the revision due. The board's Viva tab
 * waits for the viva feature.
 */

export type ChapterTab = 'notes' | 'revise' | 'mcq' | 'written';

type Props = {
  topInset: number;
  bottomInset: number;
  book: Book;
  chapter: BookChapter;
  learned: ChapterLearned | null;
  revision: ChapterRevision | null;
  tab?: ChapterTab;
  onBack: () => void;
  /** A new pack on this chapter (the book's play). */
  onPlay: () => void;
  onRead: () => void;
  /** The due stop was done (Test yourself finished). */
  onRevised: (day: RevisionDay) => Promise<void>;
  /** Open page under a missed question: the reader over this page, at that page. */
  onOpenPage?: (bookId: string, page: number) => void;
  canOpenBook?: (bookId: string) => boolean;
  /** The reader is open over this page: its back button wins. */
  covered?: boolean;
};

type Stage = 'page' | 'notes' | 'quiz' | 'result' | 'written';
/**
 * test = Revise's Test yourself; mcq = the chapter's own set; set = one the student made (size, level);
 * practice = after Written; fix = only the ones just missed (Redo the 4 wrong ones), nothing saved.
 */
type RunKind = 'test' | 'mcq' | 'set' | 'practice' | 'fix';

type SetChoice = { size: number; difficulty: Difficulty };

type Run = {
  kind: RunKind;
  /** The kind a fix run is fixing (where Done returns to); else its own kind. */
  origin: RunKind;
  difficulty: Difficulty;
  quiz: PackQuiz;
  index: number;
  selected: number | null;
  slip: string | null;
  answers: (number | null)[];
  shownAt: number;
  startedAt: number;
};

type Result = {
  kind: RunKind;
  origin: RunKind;
  difficulty: Difficulty;
  title: string;
  score: number;
  total: number;
  bestStreak: number;
  durationMs: number;
  /** The clock ran out before the last answer. */
  timedOut: boolean;
  review: ReviewItem[];
  /** The revision stop this test ticked off, if it was due. */
  revisedDay: RevisionDay | null;
  /** The last set on this chapter before this one ("Up from 7"). */
  previous: { score: number; total: number } | null;
  /** Only the questions missed, for Redo the 4 wrong ones; null when none were. */
  fix: PackQuiz | null;
  /** The set's own quiz, when it can be shared with the class (the MCQs tab's sets); else null. */
  shareQuizId: string | null;
};

/** What the share sheet has done for the result on screen (migration 0042). */
type ShareState = {
  open: boolean;
  /** Null while loading; [] when you're in no class. */
  targets: ShareTarget[] | null;
  /** False when sharing isn't on the server yet: the card stays hidden. */
  ready: boolean;
  sharedTo: string[];
  copy: { quizId: string; code: string } | null;
  sharing: boolean;
  sending: boolean;
  error: string | null;
};

const NO_SHARE: ShareState = { open: false, targets: null, ready: true, sharedTo: [], copy: null, sharing: false, sending: false, error: null };

const TEST_COUNT = 5;
const HEAD_GRADIENT = ['#6C80F6', '#7479EE', '#7A70E9'] as const;

function newRun(kind: RunKind, quiz: PackQuiz, difficulty: Difficulty = 'medium', origin: RunKind = kind): Run {
  const now = Date.now();
  return { kind, origin, difficulty, quiz, index: 0, selected: null, slip: null, answers: quiz.questions.map(() => null), shownAt: now, startedAt: now };
}

export function ChapterPage({
  topInset,
  bottomInset,
  book,
  chapter,
  learned,
  revision,
  tab: startTab,
  onBack,
  onPlay,
  onRead,
  onRevised,
  onOpenPage,
  canOpenBook,
  covered = false,
}: Props) {
  const scrim = useHeaderScrim();
  const [tab, setTab] = useState<ChapterTab>(startTab ?? (revision?.due ? 'revise' : 'notes'));
  const [stage, setStage] = useState<Stage>('page');
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The chapter's pack: undefined while it loads, null when it has none.
  const [pack, setPack] = useState<Pack | null | undefined>(learned?.packId ? undefined : null);
  const [quiz, setQuiz] = useState<PackQuiz | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [written, setWritten] = useState<PackWritten | null | undefined>(undefined);
  const [writtenLoading, setWrittenLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [practising, setPractising] = useState(false);
  const [practiseError, setPractiseError] = useState<string | null>(null);

  const [run, setRun] = useState<Run | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  // The MCQs tab's own set: how many, how hard (null = the tab's default).
  const [pick, setPick] = useState<SetChoice | null>(null);
  const [setLoading, setSetLoading] = useState(false);
  const [lastSet, setLastSet] = useState<LastSet | null>(null);
  const [share, setShare] = useState<ShareState>(NO_SHARE);

  // Study's clock on every set here; at zero the set ends (unanswered count as wrong).
  const runRef = useRef<Run | null>(null);
  runRef.current = run;
  const clock = useQuizClock(stage === 'quiz' && !!run, () => {
    const r = runRef.current;
    if (r) void finishRun(r, true);
  });

  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    []
  );

  useEffect(() => {
    if (!learned?.packId) return;
    // Learned over several days: the last day's pack, with every day's notes.
    const days = learned.packIds ?? [];
    void Promise.all([packApi.get(learned.packId), days.length > 1 ? packApi.notesOf(days) : null]).then(([out, notes]) => {
      if (!alive.current) return;
      if (out.ok) setPack(notes?.ok && notes.data.length > 0 ? { ...out.data, notes: notes.data } : out.data);
      else {
        setPack(null);
        setError(out.error);
      }
    });
  }, [learned?.packId]);

  useEffect(() => {
    if (!pack?.id) return;
    void loadLastSet(pack.id).then((v) => {
      if (alive.current) setLastSet(v);
    });
  }, [pack?.id]);

  const hasWritten = !!pack?.writtenQuizId;
  const tabs: { key: ChapterTab; label: string }[] = [
    { key: 'notes', label: 'Notes' },
    { key: 'revise', label: 'Revise' },
    { key: 'mcq', label: 'MCQs' },
    ...(hasWritten ? [{ key: 'written' as const, label: 'Written' }] : []),
  ];
  // Written asked for but the pack has none: Notes instead.
  const shownTab: ChapterTab = tab === 'written' && pack !== undefined && !hasWritten ? 'notes' : tab;

  // The pack's own sets load when their tab opens (a second call costs nothing).
  useEffect(() => {
    if (shownTab === 'mcq' && pack?.quizId && !quiz && !quizLoading) void loadQuiz(pack);
    if (shownTab === 'written' && pack?.writtenQuizId && written === undefined && !writtenLoading) void loadWritten(pack);
    // Only on a tab change or once the pack is in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownTab, pack]);

  async function loadQuiz(p: Pack): Promise<PackQuiz | null> {
    setQuizLoading(true);
    setError(null);
    const out = await packApi.mcq(p.id);
    if (!alive.current) return null;
    setQuizLoading(false);
    if (!out.ok) {
      setError(out.error);
      return null;
    }
    if (out.data.questions.length === 0) {
      setError("Couldn't write the questions. Try again.");
      return null;
    }
    setQuiz(out.data);
    return out.data;
  }

  async function loadWritten(p: Pack) {
    setWrittenLoading(true);
    setError(null);
    const out = await packApi.written(p.id);
    if (!alive.current) return;
    setWrittenLoading(false);
    if (!out.ok) {
      setError(out.error);
      return;
    }
    setWritten(out.data && out.data.quiz.questions.length > 0 ? out.data : null);
  }

  const chapterTopic: PackTopic = {
    title: chapter.title,
    subjectId: book.subjectId,
    unitId: chapter.unitId,
    bookId: book.id,
    chapterId: chapter.id,
  };

  /* ---------------------------- playing ---------------------------- */

  async function test() {
    setError(null);
    setTestLoading(true);
    const out = await packApi.practice([chapterTopic], TEST_COUNT);
    if (!alive.current) return;
    setTestLoading(false);
    if (!out.ok) return setError(out.error);
    if (out.data.questions.length === 0) return setError("Couldn't write those questions. Try again.");
    clock.start(quizTimeMs(out.data.questions.length));
    setRun(newRun('test', out.data));
    setStage('quiz');
  }

  async function playMcq() {
    if (!pack) return;
    const q = quiz ?? (await loadQuiz(pack));
    if (!q || !alive.current) return;
    clock.start(quizTimeMs(q.questions.length));
    setRun(newRun('mcq', q));
    setStage('quiz');
  }

  /** A new set on this chapter, the size and level the student picked (never questions they've had). */
  async function makeSet(c: SetChoice) {
    setError(null);
    setSetLoading(true);
    const out = await packApi.practice([chapterTopic], c.size, c.difficulty);
    if (!alive.current) return;
    setSetLoading(false);
    if (!out.ok) return setError(out.error);
    if (out.data.questions.length === 0) return setError("Couldn't write those questions. Try again.");
    clock.start(quizTimeMs(out.data.questions.length, c.difficulty));
    setRun(newRun('set', out.data, c.difficulty));
    setStage('quiz');
  }

  function answer(choice: number) {
    if (!run || run.selected !== null) return;
    const q = run.quiz.questions[run.index];
    const seconds = (Date.now() - run.shownAt) / 1000;
    const index = run.index;
    setRun({ ...run, selected: choice, answers: run.answers.map((a, i) => (i === index ? choice : a)) });
    if (!q.id) return;
    void packApi.recordAnswer(q.id, choice, seconds).then((out) => {
      if (!alive.current || !out.ok || out.data.correct || !out.data.slip) return;
      const slip = out.data.slip;
      setRun((r) => (r && r.index === index ? { ...r, slip } : r));
    });
  }

  async function nextQuestion() {
    if (!run) return;
    if (run.index + 1 < run.quiz.questions.length) {
      setRun({ ...run, index: run.index + 1, selected: null, slip: null, shownAt: Date.now() });
      return;
    }
    await finishRun(run, false);
  }

  /** The set ends: after its last answer, or when the clock runs out (unanswered count as wrong). */
  async function finishRun(done: Run, timedOut: boolean) {
    const qs = done.quiz.questions;
    const right = qs.map((q, i) => done.answers[i] === q.correctIndex);
    let best = 0;
    let streak = 0;
    for (const ok of right) {
      streak = ok ? streak + 1 : 0;
      best = Math.max(best, streak);
    }
    const score = right.filter(Boolean).length;
    // "Up from 7": the last set played on this chapter (either kind), read before this one is saved.
    const previous =
      done.kind === 'mcq' || done.kind === 'set'
        ? lastSet
          ? { score: lastSet.score, total: lastSet.total }
          : done.kind === 'mcq' && pack?.mcqTotal
            ? { score: pack.mcqScore ?? 0, total: pack.mcqTotal }
            : null
        : null;
    const missed = qs.filter((_, i) => !right[i]);
    setResult({
      kind: done.kind,
      origin: done.origin,
      difficulty: done.difficulty,
      title:
        done.kind === 'fix'
          ? `${chapter.title} · Missed ones`
          : done.kind === 'set'
          ? `${chapter.title} · ${difficultyWord(done.difficulty)}`
          : done.kind === 'mcq'
          ? `${chapter.title} · MCQs`
          : chapter.title,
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
      revisedDay: done.kind === 'test' ? revision?.due?.day ?? null : null,
      previous,
      fix: missed.length > 0 ? { ...done.quiz, questions: missed } : null,
      shareQuizId: (done.kind === 'mcq' || done.kind === 'set') && done.quiz.id ? done.quiz.id : null,
    });
    setRun(null);
    setStage('result');
    // Share with your class (0042): the classes, for the card at the top of the result.
    setShare(NO_SHARE);
    if ((done.kind === 'mcq' || done.kind === 'set') && done.quiz.id) {
      void sharedSetApi.targets().then((out) => {
        if (!alive.current) return;
        setShare((st) => (out.ok ? { ...st, targets: out.data } : { ...st, targets: [], ready: out.code !== 'not_ready' }));
      });
    }
    if (done.kind === 'mcq' && pack) {
      setPack({ ...pack, mcqScore: score, mcqTotal: qs.length });
      void packApi.saveResults(pack.id, { mcq_score: score, mcq_total: qs.length });
    }
    // The MCQs tab's ring: the last set played there, either kind.
    if ((done.kind === 'mcq' || done.kind === 'set') && pack) {
      const last: LastSet = { score, total: qs.length, difficulty: done.difficulty, on: new Date().toISOString() };
      setLastSet(last);
      void saveLastSet(pack.id, last);
    }
    // Testing yourself is the revision: the stop due is done.
    if (done.kind === 'test' && revision?.due) await onRevised(revision.due.day);
  }

  /** The shared copy for this result: made the first time, then reused (one set, one ranking). */
  async function shareTo(spaceIds: string[]): Promise<{ quizId: string; code: string } | null> {
    if (!result?.shareQuizId) return null;
    const out = await sharedSetApi.share({
      quizId: result.shareQuizId,
      title: chapter.title,
      subject: book.subjectName ?? null,
      difficulty: result.difficulty,
      spaceIds,
      score: result.score,
      total: result.total,
      durationMs: result.durationMs,
    });
    if (!alive.current) return null;
    if (!out.ok) {
      setShare((st) => ({ ...st, sharing: false, sending: false, error: out.error }));
      return null;
    }
    setShare((st) => ({ ...st, copy: out.data }));
    return out.data;
  }

  /** A class (0042) or a study group's chat (0043): one copy, one ranking, either way. */
  async function shareWithClass(spaceId: string) {
    const target = share.targets?.find((t) => t.spaceId === spaceId);
    setShare((st) => ({ ...st, sharing: true, error: null }));
    if (target?.kind === 'group') {
      const copy = share.copy ?? (await shareTo([]));
      if (!copy) return;
      const posted = await groupApi.postSet(spaceId, copy.quizId);
      if (!alive.current) return;
      if (!posted.ok) {
        setShare((st) => ({ ...st, sharing: false, error: posted.error }));
        return;
      }
      setShare((st) => ({ ...st, sharing: false, sharedTo: [...st.sharedTo, spaceId] }));
      return;
    }
    const copy = await shareTo([spaceId]);
    if (!copy) return;
    setShare((st) => ({ ...st, sharing: false, sharedTo: [...st.sharedTo, spaceId] }));
    sharedSetApi.notifyClass(copy.quizId);
  }

  /** WhatsApp straight away when it's on the phone, else the phone's own share sheet. */
  async function sendOnWhatsApp() {
    if (!result) return;
    setShare((st) => ({ ...st, sending: true, error: null }));
    const copy = share.copy ?? (await shareTo([]));
    if (!copy) return;
    setShare((st) => ({ ...st, sending: false }));
    const message = setShareMessage(chapter.title, result.total, copy.code);
    try {
      await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`);
    } catch {
      try {
        await Share.share({ message });
      } catch {
        // The share sheet was closed: nothing to do.
      }
    }
  }

  function resultDone() {
    const kind = result?.origin;
    setShare(NO_SHARE);
    setResult(null);
    setStage('page');
    setTab(kind === 'test' ? 'revise' : kind === 'practice' ? 'written' : 'mcq');
  }

  /** Redo the 4 wrong ones: those questions again, straight away. Nothing is saved; Done goes where the first set's would. */
  function fixMissed() {
    if (!result?.fix) return;
    clock.start(quizTimeMs(result.fix.questions.length, result.difficulty));
    setRun(newRun('fix', result.fix, result.difficulty, result.origin));
    setResult(null);
    setStage('quiz');
  }

  function writtenFinished(results: (MarkedAnswer | null)[]) {
    if (!written || !pack) return;
    const marks = results.reduce((n, r) => n + (r?.total ?? 0), 0);
    const total = written.quiz.questions.reduce((n, q) => n + q.marks, 0);
    setPack({ ...pack, writtenMarks: marks, writtenTotal: total });
    void packApi.saveResults(pack.id, { written_marks: marks, written_total: total });
    void saveMissed(written.id, missedPoints(written.quiz.questions, results));
  }

  async function practiseMissed(results: (MarkedAnswer | null)[]) {
    const missed = results.flatMap((r) => (r ? r.points.filter((p) => p.got < p.marks).map((p) => p.point) : [])).slice(0, 3);
    const topics: PackTopic[] = missed.length
      ? missed.map((m) => ({ title: m.slice(0, 120), subjectId: book.subjectId, unitId: chapter.unitId }))
      : [chapterTopic];
    setPractiseError(null);
    setPractising(true);
    const out = await packApi.practice(topics, 4);
    if (!alive.current) return;
    setPractising(false);
    if (!out.ok) return setPractiseError(out.error);
    if (out.data.questions.length === 0) return setPractiseError("Couldn't write those questions. Try again.");
    clock.start(quizTimeMs(out.data.questions.length));
    setRun(newRun('practice', out.data));
    setStage('quiz');
  }

  /* ---------------------------- back ---------------------------- */

  function back() {
    if (menu) return setMenu(false);
    if (stage === 'quiz') {
      const kind = run?.origin;
      setRun(null);
      setStage('page');
      if (kind === 'practice') setTab('written');
      return;
    }
    if (stage === 'result') return resultDone();
    if (stage === 'notes' || stage === 'written') return setStage('page');
    onBack();
  }

  useHardwareBackHandler(back, !covered);

  /* ---------------------------- drawing ---------------------------- */

  if (stage === 'notes' && pack) {
    return <PackNotes topInset={topInset} bottomInset={bottomInset} notes={pack.notes} onClose={back} onDone={() => setStage('page')} />;
  }
  if (stage === 'quiz' && run) {
    return (
      <View style={s.flex}>
        <QuizPlayer
          topInset={topInset}
          bottomInset={bottomInset}
          quiz={run.quiz}
          index={run.index}
          selected={run.selected}
          onAnswer={answer}
          onNext={() => void nextQuestion()}
          onExit={back}
          variant="pack"
          clock
          timeLeftMs={clock.leftMs}
          timeTotalMs={quizTimeMs(run.quiz.questions.length, run.difficulty)}
          answers={run.answers}
          slip={run.slip}
        />
      </View>
    );
  }
  if (stage === 'result' && result) {
    return (
      <QuizResult
        topInset={topInset}
        bottomInset={bottomInset}
        title={result.title}
        total={result.total}
        score={result.score}
        bestStreak={result.bestStreak}
        timedOut={result.timedOut}
        durationMs={result.durationMs}
        quizId={null}
        onDone={resultDone}
        previous={result.previous}
        onFix={result.fix ? fixMissed : undefined}
      >
        {result.shareQuizId && share.ready && share.targets !== null ? (
          <ShareClassCard targets={share.targets} onPress={() => setShare((st) => ({ ...st, open: true, error: null }))} />
        ) : null}
        <TestReview
          items={result.review}
          revision={result.kind === 'test' ? revision : null}
          revisedDay={result.revisedDay}
          onOpenPage={onOpenPage}
          canOpen={canOpenBook}
        />
        <ShareSetSheet
          visible={share.open}
          onClose={() => setShare((st) => ({ ...st, open: false }))}
          title={chapter.title}
          meta={[book.subjectName, `${result.total} MCQs`, difficultyWord(result.difficulty)].filter(Boolean).join(' · ')}
          targets={share.targets}
          sharedTo={share.sharedTo}
          sharing={share.sharing}
          sending={share.sending}
          error={share.error}
          onShare={(spaceId) => void shareWithClass(spaceId)}
          onWhatsApp={() => void sendOnWhatsApp()}
        />
      </QuizResult>
    );
  }
  if (stage === 'written' && written) {
    return (
      <View style={s.flex}>
        <StatusBar style="dark" />
        <WrittenPlayer
          quiz={written.quiz}
          onFinish={writtenFinished}
          onExit={() => setStage('page')}
          onPractiseMissed={(r) => void practiseMissed(r)}
          practising={practising}
          practiseError={practiseError}
        />
      </View>
    );
  }

  const { name: bookName } = splitVolume(book.title);
  const pages = pagesLabel(chapter.pageFrom, chapter.pageTo);
  const eyebrow = [book.subjectName, [bookName, pages].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  const tone = bookTone(book);
  const points = (pack?.notes ?? []).flatMap((n) => n.points).filter((p) => p.trim());

  // The MCQs tab. The chapter's own set (made with its pack) comes first while
  // it was never played: its size is the default and it starts at once. Any
  // other size or level makes a new set.
  const ownSize = quiz?.questions.length ?? pack?.mcqCount ?? null;
  const ownFresh = !!pack?.quizId && pack.mcqTotal == null && !!ownSize;
  const sizes = ownFresh && ownSize && !SET_SIZES.includes(ownSize) ? [...SET_SIZES, ownSize].sort((a, b) => a - b) : SET_SIZES;
  const choice: SetChoice = pick ?? { size: ownFresh && ownSize ? ownSize : 10, difficulty: 'medium' };
  const playsOwn = ownFresh && choice.size === ownSize && choice.difficulty === 'medium';
  const lastScore = lastSet ?? (pack?.mcqScore != null && pack.mcqTotal ? { score: pack.mcqScore, total: pack.mcqTotal } : null);

  let bottom: { label: string; onPress: () => void; loading?: boolean; icon?: GlyphName } | null = null;
  if (shownTab === 'revise') {
    bottom = { label: `Test yourself · ${TEST_COUNT} MCQs`, onPress: () => void test(), loading: testLoading };
  } else if (!pack && pack !== undefined) {
    bottom = { label: 'Make a pack on it', onPress: onPlay, icon: 'sparkles' };
  } else if (shownTab === 'notes' && pack && pack.notes.length > 0) {
    bottom = { label: 'Study the cards', onPress: () => setStage('notes') };
  } else if (shownTab === 'mcq' && pack) {
    bottom = {
      label: `Start · ${choice.size} MCQs${choice.difficulty === 'medium' ? '' : ` · ${difficultyWord(choice.difficulty)}`}`,
      onPress: () => void (playsOwn ? playMcq() : makeSet(choice)),
      loading: playsOwn ? quizLoading : setLoading,
    };
  } else if (shownTab === 'written' && written) {
    bottom = { label: `Write answers · ${written.totalMarks || written.quiz.questions.reduce((n, q) => n + q.marks, 0)} marks`, onPress: () => setStage('written') };
  }

  return (
    <View style={s.flex}>
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 120 }} showsVerticalScrollIndicator={false} {...scrim.scroll}>
        <LinearGradient colors={[...HEAD_GRADIENT]} locations={[0, 0.62, 1]} style={[s.head, { paddingTop: topInset + 16 }]}>
          <View style={s.headDeco} pointerEvents="none">
            <View style={s.headDecoInner} />
          </View>
          <View style={s.topRow}>
            <CircleButton onPress={onBack} label="Back" glyph="back" tone="onColor" />
            <CircleButton onPress={() => setMenu(true)} label="More" glyph="more" tone="onColor" />
          </View>
          <Rise>
            <Text style={s.eyebrow} numberOfLines={1}>
              {eyebrow}
            </Text>
            <Text style={s.title} accessibilityRole="header" numberOfLines={2}>
              {chapter.title}
            </Text>
          </Rise>
          <Rise delay={60}>
            <View style={s.tabs} accessibilityRole="tablist" accessibilityLabel="Chapter">
              {tabs.map((t) => {
                const on = t.key === shownTab;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => {
                      setError(null);
                      setTab(t.key);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={t.label}
                    style={[s.tab, on && s.tabOn]}
                  >
                    <Text style={[s.tabText, on && s.tabTextOn]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Rise>
        </LinearGradient>

        <View onLayout={scrim.onEdgeLayout} style={s.sheet}>
          {error ? <ErrorNote text={error} style={s.error} /> : null}

          {shownTab === 'revise' ? (
            <>
              {revision ? (
                <Rise delay={80}>
                  <View style={[s.card, s.roadCard]}>
                    <View style={s.cardHead}>
                      <Text style={s.cardTitle} accessibilityRole="header">
                        Revision
                      </Text>
                      <Text style={s.cnt}>
                        {revision.next ? `Next ${shortDate(revision.next.on)}` : revision.due ? '' : 'All done'}
                      </Text>
                    </View>
                    <View style={s.road}>
                      <RevisionRoad revision={revision} />
                    </View>
                  </View>
                </Rise>
              ) : null}

              {pack === undefined ? (
                <Loading />
              ) : points.length > 0 && pack ? (
                <Rise delay={120}>
                  <View style={revision ? s.labGap : null}>
                    <KeyPoints notes={pack.notes} tone={tone} />
                  </View>
                </Rise>
              ) : null}
            </>
          ) : pack === undefined ? (
            <Loading />
          ) : !pack ? (
            <Text style={s.empty}>No pack on this chapter yet.</Text>
          ) : shownTab === 'notes' ? (
            pack.notes.length === 0 ? (
              <Text style={s.empty}>No notes in this pack.</Text>
            ) : (
              <Rise delay={80}>
                <NotesPage notes={pack.notes} tone={tone} />
              </Rise>
            )
          ) : shownTab === 'mcq' ? (
            <Rise delay={80}>
              <SetHero
                tone={QUIZ_TONE}
                icon="doc"
                title={`${choice.size} MCQs`}
                meta={`${difficultyWord(choice.difficulty)} · Timed · ${clockWords(quizTimeMs(choice.size, choice.difficulty))}`}
                got={lastScore?.score ?? null}
                outOf={lastScore?.total ?? null}
              />
              <View style={s.setGap}>
                <SetBuilder
                  sizes={sizes}
                  size={choice.size}
                  difficulty={choice.difficulty}
                  onSize={(n) => setPick({ ...choice, size: n })}
                  onDifficulty={(d) => setPick({ ...choice, difficulty: d })}
                />
              </View>
            </Rise>
          ) : (
            <Rise delay={80}>
              <SetHero
                tone={QUIZ_TONE}
                icon="pen"
                title={
                  written
                    ? `${written.quiz.questions.length} written ${written.quiz.questions.length === 1 ? 'question' : 'questions'}`
                    : 'Written'
                }
                meta={written ? `${written.quiz.questions.reduce((n, q) => n + q.marks, 0)} marks` : null}
                got={pack.writtenMarks}
                outOf={pack.writtenTotal}
              />
              {writtenLoading ? <Loading /> : null}
            </Rise>
          )}
        </View>
      </ScrollView>
      {/* Behind the clock once the sheet reaches it (the clock turns dark). */}
      {scrim.node}

      {bottom ? (
        <BottomBar bottomInset={bottomInset}>
          <PillButton
            label={bottom.label}
            onPress={bottom.onPress}
            loading={bottom.loading}
            leading={bottom.icon ? <Glyph name={bottom.icon} size={19} color="#FFFFFF" strokeWidth={2} /> : undefined}
            style={s.flex}
          />
        </BottomBar>
      ) : null}

      <Sheet visible={menu} onClose={() => setMenu(false)}>
        <View style={[s.menu, { paddingBottom: Math.max(bottomInset, 0) + 24 }]}>
          <Text style={s.menuTitle} numberOfLines={2}>
            {chapter.title}
          </Text>
          <View style={s.menuCard}>
            <MenuRow
              glyph="book"
              label="Open the book"
              onPress={() => {
                setMenu(false);
                onRead();
              }}
            />
            <MenuRow
              glyph="sparkles"
              label="Make a new pack on it"
              rule
              onPress={() => {
                setMenu(false);
                onPlay();
              }}
            />
          </View>
        </View>
      </Sheet>
    </View>
  );
}

function Loading() {
  return (
    <View style={s.loading}>
      <Spinner light={false} size={24} />
    </View>
  );
}

function MenuRow({ glyph, label, onPress, rule }: { glyph: GlyphName; label: string; onPress: () => void; rule?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.menuRow, rule && s.menuRule, pressed && s.menuPressed]}
    >
      <View style={s.menuIcon}>
        <Glyph name={glyph} size={19} color={look.lavenderInk} strokeWidth={1.9} />
      </View>
      <Text style={s.menuLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  head: { paddingHorizontal: 20, paddingBottom: 48, overflow: 'hidden' },
  headDeco: {
    position: 'absolute',
    right: -158,
    top: -188,
    width: 396,
    height: 396,
    borderRadius: 198,
    backgroundColor: 'rgba(255,255,255,0.035)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headDecoInner: { width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(255,255,255,0.07)' },
  topRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { marginTop: 12, fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: 'rgba(255,255,255,0.85)' },
  title: { marginTop: 2, fontFamily: font.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.4, color: '#FFFFFF' },
  tabs: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 2,
    padding: 4,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.16)',
    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.35)',
  },
  tab: { flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#FFFFFF', boxShadow: '0 6px 14px rgba(30,34,87,0.18)' },
  tabText: { fontFamily: font.medium, fontSize: 13.5, lineHeight: 18, color: 'rgba(255,255,255,0.92)' },
  tabTextOn: { color: look.navy },
  sheet: {
    marginTop: -30,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  error: { marginBottom: 14 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    boxShadow: '0 8px 22px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  roadCard: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  cardTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  road: { marginTop: 10 },
  labGap: { marginTop: 20 },
  cnt: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  setGap: { marginTop: 16 },
  loading: { paddingVertical: 30, alignItems: 'center' },
  empty: { paddingVertical: 30, textAlign: 'center', fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.muted },
  menu: { paddingTop: 14, paddingHorizontal: 20, gap: 14 },
  menuTitle: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
    overflow: 'hidden',
  },
  menuRow: { minHeight: 60, paddingLeft: 12, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: look.hairline },
  menuPressed: { backgroundColor: '#F7F5FB' },
  menuIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: look.lavender, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
});
