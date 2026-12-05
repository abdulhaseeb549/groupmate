import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../Icon';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { PressScale, Rise } from '../home/homeMotion';
import { colors, look } from '../../theme';
import { getAnswerPhoto, AnswerPhoto } from '../../utils/answerPhoto';
import {
  formatMarks,
  MarkedAnswer,
  markWritten,
  SECONDS_PER_MARK,
  totalMarks,
  WrittenQuestion,
  WrittenQuiz,
} from '../../state/writtenQuiz';
import {
  BottomBar,
  card,
  Chip,
  CircleButton,
  ErrorNote,
  font,
  Glyph,
  PrimaryButton,
  ProgressLine,
  SoftButton,
  TimerChip,
  tint,
  Twinkle,
} from './ui';

type Props = {
  quiz: WrittenQuiz;
  /** Called when the quiz ends: the marks per question (null = skipped). */
  onFinish: (results: (MarkedAnswer | null)[]) => void;
  onExit: () => void;
  /** After the result screen: make new questions from what lost marks. */
  onPractiseMissed: (results: (MarkedAnswer | null)[]) => void;
  practising: boolean;
  practiseError: string | null;
  /** Today's pack: no result screen of its own; `onFinish` moves on to FDone. */
  skipResult?: boolean;
};

type Step = 'writing' | 'marking' | 'marked' | 'done';

const TONE = {
  mint: { bg: colors.mint, fg: colors.mintText, word: 'Good' },
  amber: { bg: colors.yellowSoft, fg: colors.yellowText, word: 'Nearly there' },
  coral: { bg: colors.redSoft, fg: colors.redText, word: 'Needs work' },
};

/** Mint at 80% and up, amber from half, coral below: the same rule as the MCQ score. */
function tone(got: number, outOf: number) {
  const share = outOf > 0 ? got / outOf : 0;
  return share >= 0.8 ? TONE.mint : share >= 0.5 ? TONE.amber : TONE.coral;
}

// `.f-line`: 6px dashes, 6px apart (a one-sided dashed border doesn't draw on Android).
const DASHES = Array.from({ length: 40 }, (_, i) => i);

function wordCount(text: string) {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

function clock(totalSeconds: number) {
  const s = Math.max(0, totalSeconds);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Written answers, one question at a time (boards FWritten and NMarked):
 * write (or photograph) the answer, get it marked point by point, see the
 * model answer, move on. The marks of every question end on one result
 * screen, in the NQuizResult style.
 */
export function WrittenPlayer({ quiz, onFinish, onExit, onPractiseMissed, practising, practiseError, skipResult }: Props) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>('writing');
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<AnswerPhoto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<(MarkedAnswer | null)[]>(() => quiz.questions.map(() => null));
  const [showModel, setShowModel] = useState(false);
  const [showViva, setShowViva] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() => totalMarks(quiz) * SECONDS_PER_MARK);

  const question: WrittenQuestion = quiz.questions[index];
  const total = quiz.questions.length;
  const marked = results[index];

  // The paper's clock runs while a question is being written, and stops at 0:00
  // without cutting the student off.
  useEffect(() => {
    if (step === 'done') return;
    const id = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [step]);

  const canCheck = (text.trim().length > 0 || photo !== null) && step === 'writing';

  async function check() {
    setError(null);
    setStep('marking');
    const out = await markWritten(question, { text: text.trim() || undefined, imageBase64: photo?.base64 });
    if (!out.marked) {
      setError(out.error);
      setStep('writing');
      return;
    }
    setResults((r) => r.map((x, i) => (i === index ? out.marked : x)));
    setShowModel(false);
    setShowViva(false);
    setStep('marked');
  }

  function next(finalResults: (MarkedAnswer | null)[]) {
    if (index + 1 >= total) {
      setStep('done');
      onFinish(finalResults);
      return;
    }
    setIndex(index + 1);
    setText('');
    setPhoto(null);
    setError(null);
    setStep('writing');
  }

  async function snap() {
    setError(null);
    const { photo: taken, error: photoError } = await getAnswerPhoto();
    if (photoError) setError(photoError);
    if (taken) setPhoto(taken);
  }

  const progress = (index + (step === 'marked' ? 1 : 0)) / total;

  if (step === 'done') {
    if (skipResult) return <View style={styles.flex} />;
    return (
      <ResultView
        quiz={quiz}
        results={results}
        secondsUsed={totalMarks(quiz) * SECONDS_PER_MARK - secondsLeft}
        onDone={onExit}
        onPractise={() => onPractiseMissed(results)}
        practising={practising}
        error={practiseError}
      />
    );
  }

  const practical = question.kind === 'practical';

  return (
    <View style={styles.flex}>
      <View style={[styles.topb, { paddingTop: insets.top + 20 }]}>
        <CircleButton onPress={onExit} label="Exit quiz" glyph="close" />
        <ProgressLine
          progress={progress}
          label={`${index + 1} / ${total}`}
          accessibilityLabel={`Question ${index + 1} of ${total}`}
        />
        {/* NMarked drops the clock; it keeps running underneath. */}
        {step === 'marked' ? null : <TimerChip seconds={secondsLeft} accessibilityLabel={`${clock(secondsLeft)} left`} />}
      </View>

      {step === 'marked' && marked ? (
        <MarkedView
          question={question}
          marked={marked}
          showModel={showModel}
          onToggleModel={() => setShowModel((v) => !v)}
          showViva={showViva}
          onToggleViva={() => setShowViva((v) => !v)}
          isLast={index + 1 >= total}
          onNext={() => next(results)}
          bottom={insets.bottom}
        />
      ) : (
        <KeyboardAvoider style={styles.flex}>
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Rise key={index}>
              <View style={styles.chips}>
                <Chip
                  label={practical ? `Practical · ${question.marks} marks` : `${question.marks} marks`}
                  bg={look.blush}
                  fg={look.blushInk}
                  leading={practical ? <Icon name="flask" size={13} color={look.blushInk} strokeWidth={2} /> : undefined}
                />
                {question.source?.label ? (
                  <Chip
                    label={question.source.label}
                    bg={look.mintPale}
                    fg={look.mintInk}
                    leading={<Glyph name="book" size={13} color={look.mintInk} strokeWidth={2} />}
                  />
                ) : null}
              </View>
              <Text style={styles.prompt} accessibilityRole="header">
                {question.prompt}
              </Text>

              <View style={styles.answerCard}>
                {photo ? (
                  <View style={styles.photoRow}>
                    <Image source={{ uri: photo.uri }} style={styles.photo} accessibilityLabel="Your page" />
                    <View style={styles.flexText}>
                      <Text style={styles.photoTitle}>Your page</Text>
                      <Text style={styles.small}>The AI reads your handwriting</Text>
                    </View>
                    <Pressable
                      onPress={() => setPhoto(null)}
                      accessibilityRole="button"
                      accessibilityLabel="Remove photo"
                      hitSlop={8}
                      style={styles.removeBtn}
                    >
                      <Glyph name="close" size={14} color={colors.muted} strokeWidth={2.4} />
                    </Pressable>
                  </View>
                ) : (
                  <TextInput
                    value={text}
                    onChangeText={setText}
                    placeholder={practical ? '1. First step…' : 'Write your answer'}
                    placeholderTextColor={look.soft}
                    selectionColor={colors.purple}
                    multiline
                    textAlignVertical="top"
                    editable={step === 'writing'}
                    accessibilityLabel="Your answer"
                    style={styles.answer}
                  />
                )}
                <View style={styles.dashes} pointerEvents="none">
                  {DASHES.map((i) => (
                    <View key={i} style={styles.dash} />
                  ))}
                </View>
                <View style={styles.answerFoot}>
                  <Text style={styles.footHint}>
                    {practical ? 'Steps in order' : `About ${Math.max(20, question.marks * 25)} words`}
                  </Text>
                  {photo ? null : <Text style={styles.footCount}>{wordCount(text)} words</Text>}
                </View>
              </View>

              <PressScale
                onPress={snap}
                disabled={step === 'marking'}
                accessibilityRole="button"
                accessibilityLabel="Snap a photo of your answer on paper"
                style={styles.snap}
              >
                <Glyph name="camera" size={19} color={colors.ink} strokeWidth={1.9} />
                <Text style={styles.snapText}>{photo ? 'Retake the photo' : 'Snap my paper'}</Text>
              </PressScale>

              {error ? <ErrorNote text={error} style={styles.errorGap} /> : null}
            </Rise>
          </ScrollView>

          <BottomBar bottomInset={insets.bottom} inline>
            {/* Not on the board: skipping a question stays, as the quiet partner button. */}
            <SoftButton label="Skip" onPress={() => next(results)} disabled={step === 'marking'} />
            <PrimaryButton
              label={step === 'marking' ? 'Checking…' : 'Check my answer'}
              onPress={check}
              disabled={!canCheck}
              loading={step === 'marking'}
              style={styles.flex}
            />
          </BottomBar>
        </KeyboardAvoider>
      )}
    </View>
  );
}

function MarkedView({
  question,
  marked,
  showModel,
  onToggleModel,
  showViva,
  onToggleViva,
  isLast,
  onNext,
  bottom,
}: {
  question: WrittenQuestion;
  marked: MarkedAnswer;
  showModel: boolean;
  onToggleModel: () => void;
  showViva: boolean;
  onToggleViva: () => void;
  isLast: boolean;
  onNext: () => void;
  bottom: number;
}) {
  const t = tone(marked.total, marked.outOf);
  const practical = question.kind === 'practical';
  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.markedBody, { paddingBottom: 120 + bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <Rise>
          <View style={styles.scoreRow}>
            <View
              style={styles.scoreNums}
              accessible
              accessibilityLabel={`${formatMarks(marked.total)} out of ${marked.outOf} marks`}
            >
              <Text style={styles.score}>{formatMarks(marked.total)}</Text>
              <Text style={styles.of}>/ {marked.outOf}</Text>
            </View>
            <Chip label={t.word} bg={t.bg} fg={t.fg} height={30} style={styles.scoreChip} />
          </View>
          <Text style={styles.qEcho}>{question.prompt}</Text>
        </Rise>

        <Rise delay={60}>
          <View style={styles.points} accessibilityRole="list" accessibilityLabel={practical ? 'Your steps' : 'Marking'}>
            {marked.points.map((p, i) => (
              <PointRow key={i} point={p} step={practical ? i + 1 : null} first={i === 0} />
            ))}
          </View>
        </Rise>

        {marked.feedback ? (
          <Rise delay={90}>
            <Text style={styles.feedback}>{marked.feedback}</Text>
          </Rise>
        ) : null}

        <Rise delay={110}>
          <PressScale
            onPress={onToggleModel}
            accessibilityRole="button"
            accessibilityState={{ expanded: showModel }}
            style={styles.modelRow}
          >
            <View style={styles.modelIcon}>
              <Glyph name="doc" size={18} color={tint.iconInk} strokeWidth={1.9} />
            </View>
            <Text style={styles.modelLabel}>Model answer</Text>
            <View style={{ transform: [{ rotate: showModel ? '90deg' : '0deg' }] }}>
              <Glyph name="chevronRight" size={16} color={tint.rank} strokeWidth={2.2} />
            </View>
          </PressScale>
          {showModel ? (
            <View style={styles.modelBody}>
              <Text style={styles.modelText}>{question.modelAnswer || question.scheme.map((s) => s.point).join('. ')}</Text>
            </View>
          ) : null}
        </Rise>

        {practical && question.viva ? (
          <Rise delay={130}>
            <View style={styles.vivaCard}>
              <Text style={styles.vivaLab}>Viva question</Text>
              <View style={styles.vivaRow}>
                <Text style={styles.vivaQ}>{question.viva.question}</Text>
                <Pressable
                  onPress={onToggleViva}
                  accessibilityRole="button"
                  accessibilityLabel={showViva ? 'Hide the viva answer' : 'Show the viva answer'}
                  style={({ pressed }) => [styles.vivaBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.vivaBtnText}>{showViva ? 'Hide' : 'Show'}</Text>
                </Pressable>
              </View>
              {showViva ? <Text style={styles.small}>{question.viva.answer}</Text> : null}
            </View>
          </Rise>
        ) : null}
      </ScrollView>

      <BottomBar bottomInset={bottom}>
        <PrimaryButton
          label={isLast ? 'See my marks' : 'Next question'}
          onPress={onNext}
          trailing={<Glyph name="arrowRight" size={20} color="#FFFFFF" strokeWidth={2.4} />}
          style={styles.flex}
        />
      </BottomBar>
    </View>
  );
}

/** `.n-pt`: tick, half or cross, the point and what was missing, the marks it got. */
function PointRow({ point, step, first }: { point: MarkedAnswer['points'][number]; step: number | null; first: boolean }) {
  const full = point.got >= point.marks;
  const none = point.got <= 0;
  const mark = full ? colors.green : none ? colors.red : colors.amber;
  const chipBg = full ? look.mintPale : none ? colors.redSoft : colors.yellowSoft;
  const chipFg = full ? colors.mintText : none ? colors.redText : colors.yellowText;
  const gotLabel = none ? '0' : `+${formatMarks(point.got)}`;
  return (
    <View
      style={[styles.pt, !first && styles.ptRule]}
      accessibilityRole="text"
      accessibilityLabel={`${point.point}. ${full ? 'Full marks' : none ? 'No marks' : 'Half marks'}, ${formatMarks(point.got)} of ${point.marks}`}
    >
      <View style={[styles.ptMark, { backgroundColor: mark }]}>
        {step !== null && full ? (
          <Text style={styles.ptStep}>{step}</Text>
        ) : full ? (
          <Glyph name="check" size={12} color="#FFFFFF" strokeWidth={3.2} />
        ) : none ? (
          <Glyph name="close" size={12} color="#FFFFFF" strokeWidth={3.2} />
        ) : (
          <Text style={styles.ptHalf}>½</Text>
        )}
      </View>
      <View style={styles.flexText}>
        <Text style={styles.ptText}>{point.point}</Text>
        {point.note ? <Text style={styles.small}>{point.note}</Text> : null}
      </View>
      <View style={[styles.mk, { backgroundColor: chipBg }]}>
        <Text style={[styles.mkText, { color: chipFg }]}>{gotLabel}</Text>
      </View>
    </View>
  );
}

/** The marks of the whole paper, in the NQuizResult style. */
function ResultView({
  quiz,
  results,
  secondsUsed,
  onDone,
  onPractise,
  practising,
  error,
}: {
  quiz: WrittenQuiz;
  results: (MarkedAnswer | null)[];
  secondsUsed: number;
  onDone: () => void;
  onPractise: () => void;
  practising: boolean;
  error: string | null;
}) {
  const insets = useSafeAreaInsets();
  const out = totalMarks(quiz);
  const got = useMemo(() => results.reduce((n, r) => n + (r ? r.total : 0), 0), [results]);
  const percent = out > 0 ? Math.round((got / out) * 100) : 0;
  const t = tone(got, out);
  const missed = out - got;
  const minutes = Math.max(1, Math.round(secondsUsed / 60));

  return (
    <View style={styles.flex}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 130 + insets.bottom }} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { paddingTop: insets.top + 20 }]}>
          <View style={styles.rings} pointerEvents="none">
            <Svg width={260} height={260} viewBox="0 0 260 260">
              <Circle cx={130} cy={130} r={128} fill="#fff" opacity={0.07} />
              <Circle cx={130} cy={130} r={78} fill="#fff" opacity={0.07} />
            </Svg>
          </View>
          <Twinkle size={30} color={look.sun} style={[styles.tw, { right: 60, top: insets.top + 96 }]} />
          <Twinkle size={14} color="#FFFFFF" delay={700} style={[styles.tw, { right: 114, top: insets.top + 160 }]} />
          <View style={styles.heroTop}>
            <CircleButton onPress={onDone} label="Close" glyph="close" tone="onColor" />
            <Text style={styles.heroTitle} numberOfLines={1}>
              {quiz.title}
            </Text>
            <View style={styles.spacer} />
          </View>
          <Rise>
            <View style={styles.heroScore} accessible accessibilityLabel={`${formatMarks(got)} out of ${out} marks`}>
              <Text style={styles.heroBig}>{formatMarks(got)}</Text>
              <Text style={styles.heroOf}>/{out}</Text>
            </View>
          </Rise>
          <View style={styles.heroChips}>
            <Chip label={t.word} bg="#FFFFFF" fg={look.navy} />
            <Chip label={`${percent}%`} bg="rgba(255,255,255,0.18)" fg="#FFFFFF" />
            <Chip label={`${minutes} min`} bg="rgba(255,255,255,0.18)" fg="#FFFFFF" />
          </View>
        </View>

        <View style={styles.sheet}>
          <Rise delay={100}>
            <View style={styles.lab}>
              <Text style={styles.labText}>Your answers</Text>
              {missed > 0 ? <Text style={styles.labText}>{formatMarks(missed)} marks missed</Text> : null}
            </View>
            <View style={styles.points} accessibilityRole="list" accessibilityLabel="Your marks">
              {quiz.questions.map((q, i) => {
                const r = results[i];
                const rt = r ? tone(r.total, r.outOf) : { bg: 'rgba(21,21,26,0.05)', fg: colors.muted };
                return (
                  <View key={i} style={[styles.resultRow, i > 0 && styles.ptRule]} accessibilityRole="text">
                    <View style={styles.kindTile}>
                      {q.kind === 'practical' ? (
                        <Icon name="flask" size={15} color={look.blushInk} strokeWidth={2} />
                      ) : (
                        <Text style={styles.kindText}>{q.marks}</Text>
                      )}
                    </View>
                    <Text style={styles.resultPrompt} numberOfLines={2}>
                      {q.prompt}
                    </Text>
                    <View style={[styles.mk, { backgroundColor: rt.bg }]}>
                      <Text style={[styles.mkText, { color: rt.fg }]}>
                        {r ? `${formatMarks(r.total)}/${r.outOf}` : 'Skipped'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </Rise>
          {error ? <ErrorNote text={error} style={styles.errorGap} /> : null}
        </View>
      </ScrollView>

      <BottomBar bottomInset={insets.bottom}>
        {missed > 0 ? (
          <>
            <SoftButton label="Done" onPress={onDone} />
            <PrimaryButton
              label="Practise what I missed"
              onPress={onPractise}
              loading={practising}
              style={styles.flex}
            />
          </>
        ) : (
          <PrimaryButton label="Done" onPress={onDone} style={styles.flex} />
        )}
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexText: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { opacity: 0.6 },
  topb: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
  body: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  prompt: {
    marginTop: 14,
    fontFamily: font.medium,
    fontSize: 18,
    lineHeight: 26,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  answerCard: {
    ...card,
    marginTop: 18,
    minHeight: 300,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  answer: {
    flex: 1,
    minHeight: 220,
    fontFamily: font.regular,
    fontSize: 15.5,
    lineHeight: 25,
    color: colors.ink,
    padding: 0,
  },
  // `.f-line`: a dashed rule over the card's foot.
  dashes: {
    marginTop: 10,
    height: 1,
    flexDirection: 'row',
    gap: 6,
    overflow: 'hidden',
  },
  dash: {
    width: 6,
    height: 1,
    backgroundColor: '#D9D5E3',
  },
  answerFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
  },
  footHint: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 17, color: look.blushInk },
  footCount: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 17, color: look.soft },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 220 },
  photo: { width: 84, height: 112, borderRadius: 12, backgroundColor: colors.surfaceMuted },
  photoTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  small: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: colors.muted },
  removeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(21,21,26,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  snap: {
    marginTop: 12,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  snapText: { fontFamily: font.medium, fontSize: 14.5, lineHeight: 20, color: colors.ink },
  errorGap: { marginTop: 14 },
  // NMarked
  markedBody: { paddingHorizontal: 20, paddingTop: 16 },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  scoreNums: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  score: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  of: { fontFamily: font.display, fontSize: 18, lineHeight: 24, color: look.soft },
  scoreChip: { marginBottom: 8 },
  qEcho: { marginTop: 10, fontFamily: font.medium, fontSize: 16, lineHeight: 23, color: colors.ink },
  points: { ...card, marginTop: 14, overflow: 'hidden' },
  pt: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  ptRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: look.hairline },
  ptMark: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  ptStep: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: '#FFFFFF' },
  ptHalf: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: '#FFFFFF' },
  ptText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  mk: {
    minWidth: 44,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mkText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, fontVariant: ['tabular-nums'] },
  feedback: { marginTop: 12, paddingHorizontal: 4, fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  modelRow: {
    ...card,
    marginTop: 12,
    minHeight: 60,
    borderRadius: 20,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modelIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modelLabel: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  modelBody: { ...card, borderRadius: 20, marginTop: 8, padding: 16 },
  modelText: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.ink },
  vivaCard: { ...card, borderRadius: 20, marginTop: 12, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  vivaLab: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.muted },
  vivaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  vivaQ: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 21, color: colors.ink },
  vivaBtn: { height: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  vivaBtnText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.purple },
  // Result (NQuizResult style)
  hero: { backgroundColor: look.periwinkle, paddingHorizontal: 20, paddingBottom: 62, overflow: 'hidden' },
  rings: { position: 'absolute', right: -90, top: -90 },
  tw: { position: 'absolute' },
  heroTop: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  spacer: { width: 44 },
  heroScore: { marginTop: 14, flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  heroBig: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  heroOf: { fontFamily: font.display, fontSize: 18, lineHeight: 24, color: 'rgba(255,255,255,0.7)' },
  heroChips: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheet: {
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  lab: { marginHorizontal: 2, flexDirection: 'row', justifyContent: 'space-between' },
  labText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.muted },
  resultRow: {
    minHeight: 64,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  kindTile: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: look.blush,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindText: { fontFamily: font.medium, fontSize: 16, lineHeight: 20, color: look.blushInk },
  resultPrompt: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
});
