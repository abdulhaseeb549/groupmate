import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LearnedView, MAX_NOTEBOOK_PAGES } from '../components/pack/LearnedView';
import { DoneSlip, PackDone } from '../components/pack/PackDone';
import { PackNotes } from '../components/pack/PackNotes';
import { PackView, PartKey, PartState } from '../components/pack/PackView';
import { MakingView } from '../components/study/MakingView';
import { QuizPlayer } from '../components/study/QuizPlayer';
import { WrittenPlayer } from '../components/study/WrittenPlayer';
import { CircleButton, ErrorNote, font, PrimaryButton } from '../components/study/ui';
import { useNavigation } from '../state/NavigationProvider';
import { PackRoute } from '../state/packRoutes';
import { Pack, packApi, PackQuiz, PackTopic, PackWritten } from '../state/studyPack';
import { syllabusApi, TodaysClass } from '../state/syllabus';
import { MarkedAnswer } from '../state/writtenQuiz';
import { colors } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { pickStudyPhotos, StudyPhoto, takeStudyPhoto } from '../utils/studyPhotos';

/**
 * Today's pack, start to end (boards BLearned → BPack → FNotes → BQuestion
 * → FWritten → FDone), drawn over the tabs while `packRoute` is `learned`
 * or `pack`. The MCQs and written questions are written in the background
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
  | 'waitMcq'
  | 'mcq'
  | 'waitWritten'
  | 'written'
  | 'done'
  | 'practice';

type Build = 'idle' | 'building' | 'ready' | 'failed';

/** One run through a set of MCQs: the pack's, or a slip's practice set. */
type Run = {
  quiz: PackQuiz;
  index: number;
  selected: number | null;
  slip: string | null;
  /** The choice made on every question so far. */
  answers: (number | null)[];
  shownAt: number;
};

const DEFAULT_MCQS = 12;
const DEFAULT_WRITTEN = 2;

function newRun(quiz: PackQuiz): Run {
  return { quiz, index: 0, selected: null, slip: null, answers: quiz.questions.map(() => null), shownAt: Date.now() };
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
  const [subjectOrder, setSubjectOrder] = useState<string[]>([]);
  const [making, setMaking] = useState<string | null>(null);

  // The parts
  const [quiz, setQuiz] = useState<PackQuiz | null>(null);
  const [quizBuild, setQuizBuild] = useState<Build>('idle');
  const [written, setWritten] = useState<PackWritten | null | undefined>(undefined);
  const [writtenBuild, setWrittenBuild] = useState<Build>('idle');
  const [notesDone, setNotesDone] = useState(false);
  const [mcqResult, setMcqResult] = useState<{ score: number; total: number } | null>(null);
  const [mcqWrong, setMcqWrong] = useState<{ question: PackQuiz['questions'][number]; chosen: number }[]>([]);
  const [writtenResult, setWrittenResult] = useState<{ marks: number; total: number } | null>(null);
  const [writtenMissed, setWrittenMissed] = useState<string[]>([]);

  const [run, setRun] = useState<Run | null>(null);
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
    const [c, sub] = await Promise.all([syllabusApi.todaysClasses(), syllabusApi.subjects()]);
    if (!alive.current) return;
    setClasses(c.ok ? c.data : []);
    if (sub.ok) setSubjectOrder(sub.data.map((x) => x.id));
  }

  function showPack(p: Pack, step?: 'notes' | 'mcq' | 'written' | 'done') {
    setPack(p);
    setNotesDone(!!p.notesDoneAt);
    if (p.mcqTotal != null && p.mcqScore != null) setMcqResult({ score: p.mcqScore, total: p.mcqTotal });
    if (p.writtenTotal != null && p.writtenMarks != null) setWrittenResult({ marks: p.writtenMarks, total: p.writtenTotal });
    if (p.minutesSpent) startedAt.current = Date.now() - p.minutesSpent * 60_000;
    const finished = step === 'done' || !!p.doneAt;
    // A finished pack opens on FDone; its parts aren't needed again.
    if (!finished) void buildMcq(p.id);
    if (p.writtenCount === 0) {
      setWritten(null);
      setWrittenBuild('ready');
    } else if (!finished) void buildWritten(p.id);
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

  async function snap() {
    setError(null);
    const room = MAX_NOTEBOOK_PAGES - photos.length;
    if (room <= 0) return;
    const cam = await takeStudyPhoto();
    if (cam.photo) {
      setPhotos((p) => [...p, cam.photo!].slice(0, MAX_NOTEBOOK_PAGES));
      return;
    }
    if (!cam.error) return;
    // No camera (or no permission): the pages can come from the gallery instead.
    const picked = await pickStudyPhotos(room);
    if (picked.photos.length) setPhotos((p) => [...p, ...picked.photos].slice(0, MAX_NOTEBOOK_PAGES));
    if (picked.error) setError(picked.error);
  }

  async function make(picked: PackTopic[]) {
    setError(null);
    let topics = picked;
    let notebookText: string | null = null;
    if (photos.length > 0) {
      setMaking('Reading your pages');
      const read = await packApi.readNotebook(
        photos.map((p) => p.base64),
        picked.map((t) => t.topicId).filter((x): x is string => !!x)
      );
      if (!alive.current) return;
      if (!read.ok) {
        setMaking(null);
        setError(read.error);
        return;
      }
      if (read.data.readable) notebookText = read.data.notebookText || null;
      const seen = new Set(picked.map((t) => (t.topicId ?? t.title).toLowerCase()));
      const fromBook = read.data.topics.filter((t) => !seen.has((t.topicId ?? t.title).toLowerCase()));
      topics = [...picked, ...fromBook.map((t) => ({ ...t, from: 'notebook' as const }))];
      if (!notebookText && picked.length === 0) {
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

  async function buildMcq(packId: string) {
    setQuizBuild('building');
    const out = await packApi.mcq(packId);
    if (!alive.current) return;
    if (out.ok && out.data.questions.length > 0) {
      setQuiz(out.data);
      setQuizBuild('ready');
    } else {
      setQuizBuild('failed');
      setError(out.ok ? "Couldn't write the questions. Tap MCQs to try again." : out.error);
    }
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

  // A part being waited on opens as soon as it's written.
  useEffect(() => {
    if (stage === 'waitMcq' && quizBuild === 'ready' && quiz) {
      setRun(newRun(quiz));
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

  /* ---------------------------- the parts ---------------------------- */

  const parts: Record<PartKey, PartState> = {
    notes: notesDone ? 'done' : 'ready',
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
  };

  function open(part: PartKey | 'done') {
    if (!pack) return;
    setError(null);
    if (part === 'notes') return setStage('notes');
    if (part === 'mcq') {
      if (quizBuild === 'failed') void buildMcq(pack.id);
      if (quizBuild === 'ready' && quiz) {
        setRun(newRun(quiz));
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
    void openDone();
  }

  /** After a part: the next one not done yet, or FDone. */
  function next(after: PartKey, doneNow: Partial<Record<PartKey, boolean>>) {
    const isDone = (k: PartKey) => doneNow[k] || parts[k] === 'done' || parts[k] === 'none';
    const order: PartKey[] = ['notes', 'mcq', 'written'];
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

  function nextQuestion() {
    if (!run) return;
    if (run.index + 1 < run.quiz.questions.length) {
      setRun({ ...run, index: run.index + 1, selected: null, slip: null, shownAt: Date.now() });
      return;
    }
    // The end of the set.
    if (stage === 'practice') {
      setRun(null);
      setStage('done');
      return;
    }
    const qs = run.quiz.questions;
    const score = qs.filter((q, i) => run.answers[i] === q.correctIndex).length;
    setMcqResult({ score, total: qs.length });
    setMcqWrong(
      qs.flatMap((q, i) => (run.answers[i] !== null && run.answers[i] !== q.correctIndex ? [{ question: q, chosen: run.answers[i]! }] : []))
    );
    setRun(null);
    if (pack) void packApi.saveResults(pack.id, { mcq_score: score, mcq_total: qs.length });
    next('mcq', { mcq: true });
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
    next('written', { written: true });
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
    for (const row of byTopic.values()) {
      out.push({
        slip: {
          title: row.title,
          sub: [row.subject, `${row.count} ${row.count === 1 ? 'question' : 'questions'}`].filter(Boolean).join(' · '),
        },
        topics: [row.topic],
      });
    }
    const subjectId = pack?.topics[0]?.subjectId ?? null;
    for (const point of writtenMissed) {
      out.push({
        slip: { title: point, sub: 'Missed in your answer' },
        topics: [{ title: point.slice(0, 120), subjectId }],
      });
    }
    return out.slice(0, 4);
  }, [mcqWrong, writtenMissed, pack]);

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
    setRun(newRun(out.data));
    setStage('practice');
  }

  /* ---------------------------- back ---------------------------- */

  function back() {
    if (stage === 'notes' || stage === 'mcq' || stage === 'waitMcq' || stage === 'written' || stage === 'waitWritten') {
      setRun(null);
      setStage('pack');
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
          Today's pack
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
        classes={classes}
        subjectOrder={subjectOrder}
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
        sourceLabel={route.name === 'pack' && route.topics?.[0]?.title ? route.topics[0].title : "Today's pack"}
      />
    );
  } else if (stage === 'waitMcq' || stage === 'waitWritten') {
    body = (
      <MakingView
        topInset={top}
        count={stage === 'waitMcq' ? mcqCount : writtenCount}
        reading={null}
        pages={null}
        sourceLabel={pack?.topics[0]?.title ?? "Today's pack"}
      />
    );
  } else if (stage === 'notes' && pack) {
    body = <PackNotes topInset={top} bottomInset={bottom} notes={pack.notes} onClose={back} onDone={notesFinished} />;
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
        slip={run.slip}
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
        mcqCount={mcqCount}
        mcqLevels={levels}
        writtenCount={writtenCount}
        writtenMarksEach={marksEach}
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
