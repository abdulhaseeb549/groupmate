import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeaderScrim } from '../components/StatusScrim';
import { Sheet } from '../components/Sheet';
import { PressScale, Rise } from '../components/home/homeMotion';
import { PillButton } from '../components/books/bookArt';
import { difficultyWord, QUIZ_TONE, SetHero } from '../components/books/SetPanel';
import { ReviewItem, TestReview } from '../components/books/TestReview';
import { FaceStack, RankRow, topAndMe } from '../components/share/shareParts';
import { QuizPlayer } from '../components/study/QuizPlayer';
import { QuizResult } from '../components/study/QuizResult';
import { clockWords, quizTimeMs, useQuizClock } from '../components/study/quizClock';
import { BottomBar, CircleButton, ErrorNote, font, Glyph } from '../components/study/ui';
import { useNavigation } from '../state/NavigationProvider';
import type { PackRoute } from '../state/packRoutes';
import { ReportSheet } from '../components/groups/ReportSheet';
import { firstName, ordinal, SharedSet, sharedSetApi } from '../state/sharedSets';
import { packApi, PackQuiz } from '../state/studyPack';
import { LeaderRow } from '../state/studyQuiz';
import { colors, look } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';

/**
 * A set shared with your class, or by a friend's code (migration 0042;
 * boards ShareStart, ShareRank, ShareBoard, 7 Dec). The chapter page's look
 * without its tabs (the notes are the sharer's): the set, "First try
 * counts", who took it and the best score, and Start. The set is fixed:
 * same questions, same level, same clock for everyone, and no question
 * shows before Start. After it: your result with the class ranking first
 * (top 3 and you), See all for everyone, then your answers.
 */

type Run = {
  quiz: PackQuiz;
  index: number;
  selected: number | null;
  slip: string | null;
  answers: (number | null)[];
  shownAt: number;
  startedAt: number;
  /** Redo the wrong ones: nothing goes on the ranking. */
  fix: boolean;
};

type Result = {
  score: number;
  total: number;
  bestStreak: number;
  durationMs: number;
  timedOut: boolean;
  review: ReviewItem[];
  fix: PackQuiz | null;
  /** A fix round: no ranking under it. */
  wasFix: boolean;
};

const HEAD_GRADIENT = ['#6C80F6', '#7479EE', '#7A70E9'] as const;

function newRun(quiz: PackQuiz, fix = false): Run {
  const now = Date.now();
  return { quiz, index: 0, selected: null, slip: null, answers: quiz.questions.map(() => null), shownAt: now, startedAt: now, fix };
}

export function SharedSetScreen({ quizId, back: backTo = null }: { quizId: string; back?: PackRoute | null }) {
  const insets = useSafeAreaInsets();
  const { closePack, openPack } = useNavigation();
  const scrim = useHeaderScrim();
  const [set, setSet] = useState<SharedSet | null>(null);
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<'page' | 'quiz' | 'result'>('page');
  const [quiz, setQuiz] = useState<PackQuiz | null>(null);
  const [starting, setStarting] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [boardOpen, setBoardOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  // Bumped after your go, so the ranking under the result looks again.
  const [boardKey, setBoardKey] = useState(0);

  const alive = useRef(true);
  useEffect(() => {
    // Set again on mount: a remount (fast refresh, strict mode) runs the cleanup first.
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const runRef = useRef<Run | null>(null);
  runRef.current = run;
  const clock = useQuizClock(stage === 'quiz' && !!run, () => {
    const r = runRef.current;
    if (r) void finishRun(r, true);
  });

  async function load() {
    const out = await sharedSetApi.open(quizId);
    if (!alive.current) return;
    if (!out.ok) {
      setError(out.error);
      setFailed(true);
      return;
    }
    setSet(out.data);
    setFailed(false);
    const opened = out.data;
    // The questions come now (you're on the set once it's open), so Start opens
    // at once. None of their words shows before Start.
    const [board, qs] = await Promise.all([
      sharedSetApi.ranking(quizId).catch(() => [] as LeaderRow[]),
      quiz ? null : sharedSetApi.questions(quizId),
    ]);
    if (!alive.current) return;
    setRows(board);
    if (qs?.ok && qs.data.length > 0) setQuiz({ id: quizId, title: opened.title, questions: qs.data });
  }

  useEffect(() => {
    void load();
    // once per set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizId]);

  /* ---------------------------- playing ---------------------------- */

  async function start() {
    if (!set || starting) return;
    setError(null);
    let q = quiz;
    if (!q) {
      setStarting(true);
      const out = await sharedSetApi.questions(quizId);
      if (!alive.current) return;
      setStarting(false);
      if (!out.ok) return setError(out.error);
      if (out.data.length === 0) return setError("Couldn't load the questions. Try again.");
      q = { id: quizId, title: set.title, questions: out.data };
      setQuiz(q);
    }
    clock.start(quizTimeMs(q.questions.length, set.difficulty));
    setRun(newRun(q));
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

  /** After the last answer, or when the clock runs out (unanswered count as wrong). */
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
    const durationMs = Date.now() - done.startedAt;
    const missed = qs.filter((_, i) => !right[i]);
    setResult({
      score,
      total: qs.length,
      bestStreak: best,
      durationMs,
      timedOut,
      review: qs.map((q, i) => ({
        prompt: q.prompt,
        choices: q.choices,
        correctIndex: q.correctIndex,
        picked: done.answers[i],
        explanation: q.explanation ?? '',
        source: q.sourceLabel ?? null,
        slips: q.detail?.slips ?? null,
        bookId: null,
        page: null,
      })),
      fix: missed.length > 0 ? { ...done.quiz, questions: missed } : null,
      wasFix: done.fix,
    });
    setRun(null);
    setStage('result');
    if (!done.fix) {
      // Every go is saved; the ranking only ever counts your first.
      await sharedSetApi.attempt(quizId, score, qs.length, durationMs);
      if (alive.current) setBoardKey((k) => k + 1);
    }
  }

  /** Again: the whole set once more. Saved as another try; the ranking keeps your first. */
  function again() {
    if (!quiz || !set) return;
    clock.start(quizTimeMs(quiz.questions.length, set.difficulty));
    setRun(newRun(quiz));
    setResult(null);
    setStage('quiz');
  }

  function fixMissed() {
    if (!result?.fix || !set) return;
    clock.start(quizTimeMs(result.fix.questions.length, set.difficulty));
    setRun(newRun(result.fix, true));
    setResult(null);
    setStage('quiz');
  }

  function resultDone() {
    setResult(null);
    setStage('page');
    void load();
  }

  function back() {
    if (boardOpen) return setBoardOpen(false);
    if (stage === 'quiz') {
      setRun(null);
      setStage('page');
      return;
    }
    if (stage === 'result') return resultDone();
    if (backTo) openPack(backTo);
    else closePack();
  }

  useHardwareBackHandler(back, !reportOpen);

  /* ---------------------------- drawing ---------------------------- */

  if (stage === 'quiz' && run && set) {
    return (
      <View style={s.flex}>
        <QuizPlayer
          topInset={insets.top}
          bottomInset={insets.bottom}
          quiz={run.quiz}
          index={run.index}
          selected={run.selected}
          onAnswer={answer}
          onNext={() => void nextQuestion()}
          onExit={back}
          variant="pack"
          clock
          timeLeftMs={clock.leftMs}
          timeTotalMs={quizTimeMs(run.quiz.questions.length, set.difficulty)}
          answers={run.answers}
          slip={run.slip}
        />
      </View>
    );
  }

  if (stage === 'result' && result && set) {
    return (
      <QuizResult
        topInset={insets.top}
        bottomInset={insets.bottom}
        title={result.wasFix ? `${set.title} · Missed ones` : set.title}
        total={result.total}
        score={result.score}
        bestStreak={result.bestStreak}
        timedOut={result.timedOut}
        durationMs={result.durationMs}
        quizId={null}
        onDone={resultDone}
        onAgain={quiz ? again : undefined}
        onFix={result.fix ? fixMissed : undefined}
      >
        {!result.wasFix ? (
          <ClassRanking key={boardKey} quizId={quizId} heading={set.spaceName ? 'Class ranking' : 'Ranking'} onSeeAll={() => setBoardOpen(true)} />
        ) : null}
        <TestReview items={result.review} revision={null} revisedDay={null} />
        <RankingSheet visible={boardOpen} onClose={() => setBoardOpen(false)} set={set} quizId={quizId} />
      </QuizResult>
    );
  }

  const who = set ? (set.mine ? 'Shared by you' : `From ${firstName(set.sharerName)}`) : null;
  const eyebrow = set ? [set.subject, who].filter(Boolean).join(' · ') : '';
  const n = set?.questionCount ?? 0;
  const tried = set?.myScore != null;
  // Your own colours here: the white "you" face is for your tinted row on the ranking.
  const top = rows ? rows.slice(0, 3).map((r) => ({ initials: r.initials, bg: r.avatarBg, fg: r.avatarFg })) : [];
  const classLine = set?.spaceName
    ? `${set.spaceName} · ${set.spaceSize ?? 0} ${set.spaceSize === 1 ? 'student' : 'students'}`
    : set
      ? set.mine
        ? 'Friends with your code'
        : `Shared by ${firstName(set.sharerName)}`
      : '';

  return (
    <View style={s.flex}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }} showsVerticalScrollIndicator={false} {...scrim.scroll}>
        <LinearGradient colors={[...HEAD_GRADIENT]} locations={[0, 0.62, 1]} style={[s.head, { paddingTop: insets.top + 16 }]}>
          <View style={s.headDeco} pointerEvents="none">
            <View style={s.headDecoInner} />
          </View>
          <View style={s.topRow}>
            <CircleButton onPress={back} label="Back" glyph="back" tone="onColor" />
            {set && !set.mine ? <CircleButton onPress={() => setReportOpen(true)} label="Report this set" glyph="more" tone="onColor" /> : null}
          </View>
          <Rise>
            <Text style={s.eyebrow} numberOfLines={1}>
              {eyebrow}
            </Text>
            <Text style={s.title} accessibilityRole="header" numberOfLines={2}>
              {set?.title ?? ' '}
            </Text>
          </Rise>
        </LinearGradient>

        <View onLayout={scrim.onEdgeLayout} style={s.sheet}>
          {error ? <ErrorNote text={error} style={s.error} /> : null}
          {!set ? (
            failed ? null : (
              <View style={s.loading}>
                <ActivityIndicator color={colors.purple} />
              </View>
            )
          ) : (
            <Rise delay={80}>
              <SetHero
                tone={QUIZ_TONE}
                icon="doc"
                title={`${n} MCQs`}
                meta={`${difficultyWord(set.difficulty)} · Timed · ${clockWords(quizTimeMs(n, set.difficulty))}`}
                got={tried ? set.myScore : null}
                outOf={tried ? n : null}
                fresh="First try counts"
                scored="First try"
              />
              <PressScale
                onPress={() => setBoardOpen(true)}
                disabled={set.took === 0}
                accessibilityRole="button"
                accessibilityLabel={
                  set.took === 0
                    ? `No one has taken it yet. ${classLine}`
                    : `${set.took} took it. ${classLine}.${set.myRank ? ` You came ${ordinal(set.myRank)}.` : set.best != null ? ` Best ${set.best} of ${n}.` : ''} See the ranking`
                }
                containerStyle={s.setGap}
                style={s.paper}
              >
                {top.length > 0 ? (
                  <FaceStack faces={top} />
                ) : (
                  <View style={s.users}>
                    <Glyph name="users" size={19} color={look.lavenderInk} strokeWidth={1.9} />
                  </View>
                )}
                <View style={s.classText}>
                  <Text style={s.classTitle} numberOfLines={1}>
                    {set.took === 0 ? 'No tries yet' : `${set.took} took it`}
                  </Text>
                  <Text style={s.classSub} numberOfLines={1}>
                    {classLine}
                  </Text>
                </View>
                {set.myRank ? (
                  <View style={s.best}>
                    <Text style={s.bestLab}>You</Text>
                    <Text style={s.bestNum}>{ordinal(set.myRank)}</Text>
                  </View>
                ) : set.best != null ? (
                  <View style={s.best}>
                    <Text style={s.bestLab}>Best</Text>
                    <Text style={s.bestNum}>
                      {set.best}
                      <Text style={s.bestOf}>/{n}</Text>
                    </Text>
                  </View>
                ) : null}
              </PressScale>
            </Rise>
          )}
        </View>
      </ScrollView>
      {scrim.node}

      {set ? (
        <BottomBar bottomInset={insets.bottom}>
          <PillButton label={`${tried ? 'Try again' : 'Start'} · ${n} MCQs`} onPress={() => void start()} loading={starting} style={s.grow} />
        </BottomBar>
      ) : null}

      <RankingSheet visible={boardOpen} onClose={() => setBoardOpen(false)} set={set} quizId={quizId} />
      <ReportSheet
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        kind="shared_set"
        targetId={set?.quizId ?? null}
        title="Report this set"
        author={set && !set.mine ? { userId: set.sharerId, name: set.sharerName } : null}
      />
    </View>
  );
}

/**
 * Board ShareRank: on your result, the ranking first: the top 3 and you,
 * See all for everyone. Your go is saved beside this screen, so it looks
 * again once if you aren't on it yet.
 */
function ClassRanking({ quizId, heading, onSeeAll }: { quizId: string; heading: string; onSeeAll: () => void }) {
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => {
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const get = (again: boolean) =>
      sharedSetApi
        .ranking(quizId)
        .then((r) => {
          if (!alive) return;
          setRows(r);
          if (again && !r.some((x) => x.isMe)) retry = setTimeout(() => get(false), 2000);
        })
        .catch(() => alive && setRows((r) => r ?? []));
    const first = setTimeout(() => get(true), 500);
    return () => {
      alive = false;
      clearTimeout(first);
      if (retry) clearTimeout(retry);
    };
  }, [quizId]);

  if (rows !== null && rows.length === 0) return null;
  const list = rows ? topAndMe(rows) : [];
  return (
    <View style={s.rankWrap}>
      <View style={s.lab}>
        <Text style={s.h2} accessibilityRole="header">
          {heading}
        </Text>
        {rows && rows.length > list.length ? (
          <Pressable onPress={onSeeAll} accessibilityRole="button" accessibilityLabel={`See all ${rows.length}`} style={s.seeAll} hitSlop={6}>
            <Text style={s.seeAllText}>See all {rows.length}</Text>
            <Glyph name="chevronRight" size={15} color={colors.purple} strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </View>
      <View style={[s.card, s.rankCard]}>
        {rows === null ? (
          <ActivityIndicator color={colors.purple} style={s.rankLoading} />
        ) : (
          list.map((r, i) => <RankRow key={r.userId} row={r} first={i === 0} />)
        )}
      </View>
    </View>
  );
}

/** Board ShareBoard: everyone who took it, score then time; first tries only. */
function RankingSheet({ visible, onClose, set, quizId }: { visible: boolean; onClose: () => void; set: SharedSet | null; quizId: string }) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setRows(null);
    sharedSetApi
      .ranking(quizId)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [visible, quizId]);

  const took = rows?.length ?? set?.took ?? 0;
  const left = set?.spaceName ?? 'Everyone';
  const right = set?.spaceName && set.spaceSize ? `${took} of ${set.spaceSize} took it` : `${took} took it`;
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingBottom: Math.max(insets.bottom, 0) + 24 }}>
        <View style={s.sheetHead}>
          <Text style={s.sheetTitle} numberOfLines={2} accessibilityRole="header">
            {set?.title ?? 'Ranking'}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={s.close} hitSlop={4}>
            <Glyph name="close" size={18} color={colors.ink} strokeWidth={2.2} />
          </Pressable>
        </View>
        <View style={s.sheetLab}>
          <Text style={s.sheetLabText}>{left}</Text>
          <Text style={s.sheetLabText}>{right}</Text>
        </View>
        <ScrollView style={s.sheetList} contentContainerStyle={s.sheetListIn} showsVerticalScrollIndicator={false}>
          <View style={[s.card, s.rankCard]}>
            {rows === null ? (
              <ActivityIndicator color={colors.purple} style={s.rankLoading} />
            ) : (
              rows.map((r, i) => <RankRow key={r.userId} row={r} first={i === 0} />)
            )}
          </View>
        </ScrollView>
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  grow: { flex: 1 },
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
  sheet: {
    marginTop: -30,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  error: { marginBottom: 14 },
  loading: { paddingVertical: 30, alignItems: 'center' },
  setGap: { marginTop: 16 },
  // SetBuilder's paper: the class sits where Questions / Level would (the set is fixed).
  paper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    boxShadow: '0 10px 26px rgba(28,22,51,0.07), 0 0 0 0.5px rgba(17,17,17,0.06)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  users: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  classText: { flex: 1, minWidth: 0, gap: 2 },
  classTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  classSub: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: colors.muted },
  best: { alignItems: 'flex-end', gap: 1 },
  bestLab: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  bestNum: { fontFamily: font.medium, fontSize: 18, lineHeight: 22, color: colors.ink, fontVariant: ['tabular-nums'] },
  bestOf: { fontSize: 13, color: look.soft },
  rankWrap: { marginBottom: 26 },
  lab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 2, marginBottom: 10, minHeight: 21 },
  h2: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  seeAll: { marginVertical: -12, marginRight: -6, height: 44, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { fontFamily: font.medium, fontSize: 13.5, lineHeight: 18, color: colors.purple },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  rankCard: { overflow: 'hidden' },
  rankLoading: { paddingVertical: 24 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 14, paddingHorizontal: 20, paddingBottom: 16 },
  sheetTitle: { flex: 1, fontFamily: font.display, fontSize: 22, lineHeight: 26, letterSpacing: -0.5, color: colors.ink },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(21,21,26,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetLab: { marginTop: 2, marginHorizontal: 22, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between' },
  sheetLabText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.muted },
  sheetList: { maxHeight: 420 },
  sheetListIn: { paddingHorizontal: 20, paddingBottom: 6 },
});
