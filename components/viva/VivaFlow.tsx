import { MutableRefObject, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { QuizResult } from '../study/QuizResult';
import { BottomBar, font, PrimaryButton, SoftButton } from '../study/ui';
import { TintSpinner } from '../books/bookArt';
import { Result } from '../../state/studyCall';
import { isGood, vivaApi, VivaQuestion, VivaSet, VivaTurn } from '../../state/viva';
import { wordCount } from '../../state/vivaCall';
import { MarkedAnswer, MissedPoints, missedPoints } from '../../state/writtenQuiz';
import { look } from '../../theme';
import { CallOver, VivaCall, VivaRecording } from './VivaCall';
import { dropRecordings, VivaAnswer, VivaReview } from './VivaReview';

/**
 * The viva part of today's prep, start to end: the call, then the marking
 * (each answer with its follow-up, written-quiz `mark`), then QuizResult
 * with the review. "Redo the wrong ones" is a new call with only the
 * answers under 80% (not saved on the pack; only the first call is).
 */

export type VivaMarked = {
  marks: number;
  total: number;
  missed: string[];
  /** The same, question by question. */
  byQuestion: MissedPoints[];
};

type Stage = { at: 'call' } | { at: 'marking' } | { at: 'result' } | { at: 'answer'; i: number };

const GROUND = ['#6C80F6', '#7479EE', '#7A70E9'] as const;

/** Nothing said: no marks, and no call to the marker. */
function zero(q: VivaQuestion): MarkedAnswer {
  return {
    total: 0,
    outOf: q.marks,
    points: q.scheme.map((p) => ({ point: p.point, marks: p.marks, got: 0, note: '' })),
    feedback: '',
  };
}

type Props = {
  topInset: number;
  bottomInset: number;
  /** The pack's topics: "Brachial plexus · Axilla". */
  title: string;
  viva: VivaSet;
  /** Hardware back while the viva is open. */
  backRef: MutableRefObject<(() => void) | null>;
  /** The first call's marks: saved on the pack. */
  onMarked: (r: VivaMarked) => void;
  /** Done on the result: on to the next part. */
  onDone: () => void;
  /** Left before any marks (ended with nothing said): back to the prep. */
  onExit: () => void;
};

export function VivaFlow({ topInset, bottomInset, title, viva, backRef, onMarked, onDone, onExit }: Props) {
  const [stage, setStage] = useState<Stage>({ at: 'call' });
  /** Which of the set's questions this call asks (all of them, or the ones to redo). */
  const [asked, setAsked] = useState<number[]>(() => viva.questions.map((_, i) => i));
  const [redo, setRedo] = useState(false);
  const [callKey, setCallKey] = useState(0);
  const [over, setOver] = useState<CallOver | null>(null);
  const [marks, setMarks] = useState<(MarkedAnswer | null)[]>([]);
  const [markError, setMarkError] = useState<string | null>(null);
  const recordings = useRef<(VivaRecording | null)[]>([]);
  const callBack = useRef<(() => void) | null>(null);
  const alive = useRef(true);

  const questions = useMemo(() => asked.map((i) => viva.questions[i]), [asked, viva]);

  useEffect(
    () => () => {
      alive.current = false;
      dropRecordings(recordings.current);
    },
    []
  );

  async function mark(o: CallOver, before: (MarkedAnswer | null)[]) {
    setStage({ at: 'marking' });
    setMarkError(null);
    const results: Result<MarkedAnswer>[] = await Promise.all(
      questions.map(async (q, j): Promise<Result<MarkedAnswer>> => {
        if (before[j]) return { ok: true, data: before[j]! };
        const a = o.answers[j];
        if (!a || (!wordCount(a.said) && !wordCount(a.saidFollow))) return { ok: true, data: zero(q) };
        return vivaApi.mark(q, a);
      })
    );
    if (!alive.current) return;
    const got = results.map((r) => (r.ok ? r.data : null));
    setMarks(got);
    const failed = results.find((r): r is Extract<Result<MarkedAnswer>, { ok: false }> => !r.ok);
    if (failed) {
      setMarkError(failed.error);
      return;
    }
    if (!redo) {
      const all = got as MarkedAnswer[];
      onMarked({
        marks: all.reduce((n, m) => n + m.total, 0),
        total: all.reduce((n, m) => n + m.outOf, 0),
        missed: all.flatMap((m) => m.points.filter((p) => p.got < p.marks).map((p) => p.point)).slice(0, 3),
        byQuestion: missedPoints(questions, all),
      });
    }
    setStage({ at: 'result' });
  }

  function callOver(o: CallOver) {
    setOver(o);
    void mark(o, []);
  }

  /** Redo the wrong ones: a new call with the answers under 80%. */
  function again() {
    const wrong = asked.filter((_, j) => !isGood(marks[j] ?? null));
    if (wrong.length === 0) return;
    dropRecordings(recordings.current);
    recordings.current = [];
    setAsked(wrong);
    setRedo(true);
    setOver(null);
    setMarks([]);
    setCallKey((k) => k + 1);
    setStage({ at: 'call' });
  }

  // Hardware back: the call's End; the answer page back to the result; the result as Done.
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const latest = useRef({ onDone, onExit, markError });
  latest.current = { onDone, onExit, markError };
  useEffect(() => {
    backRef.current = () => {
      const st = stageRef.current;
      if (st.at === 'call') callBack.current?.();
      else if (st.at === 'answer') setStage({ at: 'result' });
      else if (st.at === 'result') latest.current.onDone();
      else if (latest.current.markError) latest.current.onExit();
    };
    return () => {
      backRef.current = null;
    };
  }, [backRef]);

  if (stage.at === 'call') {
    return (
      <VivaCall
        key={callKey}
        topInset={topInset}
        bottomInset={bottomInset}
        title={title}
        questions={questions}
        recordings={recordings}
        backRef={callBack}
        onOver={callOver}
        onLeave={onExit}
      />
    );
  }

  if (stage.at === 'marking') {
    return (
      <VivaMarkingView
        topInset={topInset}
        bottomInset={bottomInset}
        title={title}
        error={markError}
        onLeave={onExit}
        onRetry={() => over && void mark(over, marks)}
      />
    );
  }

  if (stage.at === 'answer') {
    const i = stage.i;
    return (
      <VivaAnswer
        topInset={topInset}
        bottomInset={bottomInset}
        n={i + 1}
        q={questions[i]}
        m={marks[i] ?? null}
        turn={(over?.answers[i] as VivaTurn | undefined) ?? null}
        recording={recordings.current[i] ?? null}
        onBack={() => setStage({ at: 'result' })}
      />
    );
  }

  const good = marks.filter(isGood).length;
  let best = 0;
  let streak = 0;
  for (const x of marks) {
    streak = isGood(x) ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return (
    <QuizResult
      topInset={topInset}
      bottomInset={bottomInset}
      title={redo ? `${title} · Viva again` : `${title} · Viva`}
      total={questions.length}
      score={good}
      bestStreak={best}
      timedOut={false}
      durationMs={over?.durationMs ?? 0}
      quizId={null}
      onDone={onDone}
      onFix={good < questions.length ? again : undefined}
    >
      <VivaReview questions={questions} marks={marks} recordings={recordings.current} onOpenAnswer={(i) => setStage({ at: 'answer', i })} />
    </QuizResult>
  );
}

/** Between the call and the result: the call's ground, the cap listening, "Marking your answers". */
export function VivaMarkingView({
  topInset,
  bottomInset,
  title,
  error,
  onLeave,
  onRetry,
}: {
  topInset: number;
  bottomInset: number;
  title: string;
  error: string | null;
  onLeave: () => void;
  onRetry: () => void;
}) {
  return (
    <View style={m.page}>
      <StatusBar style="light" />
      <LinearGradient colors={GROUND} locations={[0, 0.58, 1]} style={StyleSheet.absoluteFill} />
      <View style={[m.top, { paddingTop: topInset + 18 }]}>
        <Text style={m.title} numberOfLines={1}>
          {title} · Viva
        </Text>
      </View>
      <View style={m.middle}>
        <Image source={require('../../assets/viva/listen.webp')} style={m.cap} contentFit="contain" />
        <View style={m.chip} accessibilityLiveRegion="polite">
          {error ? null : <TintSpinner size={14} color="#FFFFFF" />}
          <Text style={m.chipText}>{error ? "Couldn't mark your answers" : 'Marking your answers'}</Text>
        </View>
        {error ? <Text style={m.error}>{error}</Text> : null}
      </View>
      {error ? (
        <BottomBar inline bottomInset={bottomInset}>
          <SoftButton label="Leave" onPress={onLeave} />
          <PrimaryButton label="Try again" onPress={onRetry} style={m.flex} />
        </BottomBar>
      ) : null}
    </View>
  );
}

const m = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: look.periwinkle, overflow: 'hidden' },
  top: { alignItems: 'center', paddingHorizontal: 64 },
  title: { fontFamily: font.semiBold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, paddingBottom: 40 },
  cap: { width: 281, height: 170, marginBottom: 24 },
  chip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: '#FFFFFF' },
  error: { marginTop: 14, textAlign: 'center', fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: 'rgba(255,255,255,0.9)' },
});

