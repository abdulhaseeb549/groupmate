import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { FadeIn } from '../FadeIn';
import { Icon } from '../Icon';
import { fadeLayer, shadowRoom } from '../fadeLayer';
import { useReduceMotion } from '../home/homeMotion';
import { ExtractedQuestion, ExtractedQuiz, formatDuration } from '../../state/studyQuiz';
import { colors } from '../../theme';
import { QuestionFigure } from './QuestionFigure';
import { BottomBar, CircleButton, Flame, font, Glyph, PrimaryButton, ProgressLine, TimerChip } from './ui';
import { choiceLabel, QuestionChips, QuestionDetailBlock, questionStem, SlipCard, slipFor } from './QuestionParts';
import { look } from '../../theme';
import { useRecordScreen } from '../../state/appEvents';

/**
 * The MCQ question, in the new look of FWritten: close, the pink progress
 * line with "3 / 10", the clock and the streak. Tapping an answer checks it
 * at once; the choices sit in the thumb zone (`.b-opt`).
 *
 * Study-agent questions (board BQuestion) add a level chip, the source page,
 * the statements / lists / passage of their kind, and "Your slip" after a
 * wrong answer. `variant="pack"` is BQuestion itself: no clock or streak, a
 * periwinkle line, the choices under the question and Next at the bottom.
 * Every MCQ screen uses it now: books, today's pack and the Study tab's
 * quizzes (owner, 7 Dec: "I thought we designed MCQ screen").
 */

const KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];
const OPTION_ROOM = shadowRoom(16);

type Props = {
  topInset: number;
  bottomInset: number;
  quiz: ExtractedQuiz;
  index: number;
  selected: number | null;
  streak?: number;
  onAnswer: (choiceIndex: number) => void;
  onNext: () => void;
  onExit: () => void;
  moreComing?: boolean;
  expectedTotal?: number;
  timeLeftMs?: number;
  clockPaused?: boolean;
  /** 'timed' (Study quizzes, the default) or 'pack' (BQuestion: no streak). */
  variant?: 'timed' | 'pack';
  /** The pack look with the clock (timeLeftMs of timeTotalMs) in the top bar. */
  clock?: boolean;
  timeTotalMs?: number;
  /** The pack look: the picks so far, so the progress segments show right and wrong. */
  answers?: (number | null)[];
  /** Why the chosen wrong option was tempting, from record_answer. Falls back to the question's own slips. */
  slip?: string | null;
  /** The flag on the question (board PrepReport): opens Report this question. Only on a saved question (it has an id). */
  onReport?: () => void;
  /** This question was reported: the flag stays, filled in. */
  reported?: boolean;
};

export function QuizPlayer({
  topInset,
  bottomInset,
  quiz,
  index,
  selected,
  streak = 0,
  onAnswer,
  onNext,
  onExit,
  moreComing = false,
  expectedTotal = 0,
  timeLeftMs = 0,
  clockPaused = false,
  variant = 'timed',
  clock = false,
  timeTotalMs = 0,
  answers,
  slip: slipFromServer,
  onReport,
  reported = false,
}: Props) {
  useRecordScreen('quiz');
  const pack = variant === 'pack';
  const reduce = useReduceMotion();
  const question: ExtractedQuestion = quiz.questions[index];
  // While parts are still writing, count against what was asked for.
  const total = moreComing ? Math.max(expectedTotal, quiz.questions.length) : quiz.questions.length;
  const answered = selected !== null;
  const isCorrect = answered && selected === question.correctIndex;
  const waiting = moreComing && index + 1 >= quiz.questions.length;
  const isLast = !moreComing && index + 1 >= total;
  const secs = Math.ceil(timeLeftMs / 1000);
  const slip = answered && !isCorrect ? slipFor(question, selected, slipFromServer) : null;

  // The question block slides in fresh for every question.
  const enter = useRef(new Animated.Value(0)).current;
  // While it slides in, the block fades as one layer (Android: no shadow boxes).
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    if (reduce) {
      enter.setValue(1);
      setEntering(false);
      return;
    }
    enter.setValue(0);
    setEntering(true);
    Animated.timing(enter, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished) setEntering(false);
      }
    );
  }, [index, enter, reduce]);
  const enterLayer = entering ? fadeLayer : null;
  const enterStyle = {
    opacity: enter,
    transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
  };

  if (pack) {
    // BQuestion v2: the periwinkle head (close, a segment per question, the clock
    // ring, "Question 3 of 5"), the question on a white card over its edge, and
    // the answers as lipped tiles on the sheet.
    const results = quiz.questions.map((q, i) =>
      i === index ? (answered ? isCorrect : null) : answers?.[i] == null ? null : answers[i] === q.correctIndex
    );
    return (
      <View style={styles.pScreen}>
        <StatusBar style="light" />
        <ScrollView style={styles.flex} contentContainerStyle={styles.pScroll} showsVerticalScrollIndicator={false}>
          <LinearGradient colors={[...HEAD_GRADIENT]} locations={[0, 0.62, 1]} style={[styles.pHead, { paddingTop: topInset + 16 }]}>
            <View style={styles.pDeco} pointerEvents="none">
              <View style={styles.pDecoInner} />
            </View>
            <View style={styles.pTop}>
              <CircleButton onPress={onExit} label="Exit quiz" glyph="close" tone="onColor" />
              <Segments total={total} index={index} results={results} />
              {clock ? <ClockRing leftMs={timeLeftMs} totalMs={timeTotalMs} paused={clockPaused} /> : null}
            </View>
            <Text style={styles.pEyebrow} numberOfLines={1}>
              {quiz.title}
            </Text>
            <View>
              <Text style={styles.pTitle} accessibilityLabel={`Question ${index + 1} of ${total}`}>
                Question {index + 1}
                <Text style={styles.pOf}> of {total}</Text>
              </Text>
              {onReport && question.id ? (
                <View style={styles.pFlag}>
                  <CircleButton
                    onPress={onReport}
                    label={reported ? 'Reported' : 'Report this question'}
                    glyph="flag"
                    tone={reported ? 'white' : 'onColor'}
                    disabled={reported}
                  />
                </View>
              ) : null}
            </View>
          </LinearGradient>

          <View style={styles.pSheet}>
            <Animated.View {...enterLayer} style={[styles.pBody, enterStyle]}>
              <View style={styles.pCard}>
                <View style={styles.pCardArt} pointerEvents="none">
                  <View style={styles.pBlob} />
                  <View style={styles.pBlobSmall} />
                </View>
                <QuestionChips question={question} />
                {question.image ? <QuestionFigure key={`fig-${index}`} image={question.image} /> : null}
                <Text style={styles.pPrompt} accessibilityRole="header">
                  {questionStem(question)}
                </Text>
              </View>
              <QuestionDetailBlock question={question} />
              <View style={styles.pChoices} accessibilityRole="radiogroup" accessibilityLabel="Answers">
                {question.choices.map((choice, i) => renderOption(choice, i))}
              </View>
              {answered ? (
                slip ? (
                  <FadeIn>
                    <SlipCard slip={slip} explanation={question.explanation} />
                  </FadeIn>
                ) : (
                  <Explanation correct={isCorrect} text={question.explanation} />
                )
              ) : null}
            </Animated.View>
          </View>
        </ScrollView>

        {answered ? (
          <View style={[styles.pFoot, { paddingBottom: bottomInset + 16 }]}>
            <FadeIn>
              <PrimaryButton
                label={waiting ? 'Writing the next ones…' : isLast ? 'See how you did' : 'Next'}
                onPress={onNext}
                loading={waiting}
                disabled={waiting}
                trailing={waiting ? null : <Glyph name="arrowRight" size={18} color="#FFFFFF" strokeWidth={2.2} />}
              />
            </FadeIn>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <View style={[styles.topb, { paddingTop: topInset + 20 }]}>
        <CircleButton onPress={onExit} label="Exit quiz" glyph="close" />
        <ProgressLine
          progress={(index + (answered ? 1 : 0)) / Math.max(1, total)}
          label={`${index + 1} / ${total}`}
          accessibilityLabel={`Question ${index + 1} of ${total}`}
          color={pack ? look.periwinkle : undefined}
        />
        {pack ? (
          clock ? (
            <TimerChip seconds={secs} accessibilityLabel={`${formatDuration(secs * 1000)} left`} />
          ) : null
        ) : (
          <>
            <TimerChip
              seconds={secs}
              accessibilityLabel={`${formatDuration(secs * 1000)} left${clockPaused ? ', paused while questions are written' : ''}`}
            />
            <StreakChip streak={streak} />
          </>
        )}
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, pack && { paddingTop: 18, paddingBottom: 120 + bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View {...enterLayer} style={[styles.block, enterStyle]}>
          <QuestionChips question={question} />
          {question.image ? <QuestionFigure key={`fig-${index}`} image={question.image} /> : null}
          <QuestionDetailBlock question={question} />
          <Text style={[styles.prompt, pack && styles.promptPack]} accessibilityRole="header">
            {questionStem(question)}
          </Text>
          {pack ? (
            <View style={styles.choicesInline} accessibilityRole="radiogroup" accessibilityLabel="Answers">
              {question.choices.map((choice, i) => renderOption(choice, i))}
            </View>
          ) : null}
          {answered ? (
            slip ? (
              <FadeIn>
                <SlipCard slip={slip} explanation={question.explanation} />
              </FadeIn>
            ) : (
              <Explanation correct={isCorrect} text={question.explanation} />
            )
          ) : null}
        </Animated.View>
      </ScrollView>

      {pack ? (
        answered ? (
          <BottomBar bottomInset={bottomInset}>
            <PrimaryButton
              label={isLast ? 'See how you did' : 'Next'}
              onPress={onNext}
              trailing={<Glyph name="arrowRight" size={18} color="#FFFFFF" strokeWidth={2.2} />}
              style={styles.flex}
            />
          </BottomBar>
        ) : null
      ) : (
      /* Choices sit in the thumb zone; one tap answers. */
      <Animated.View
        {...enterLayer}
        style={[styles.choices, { paddingBottom: bottomInset + 26 }, enterStyle]}
        accessibilityRole="radiogroup"
        accessibilityLabel="Answers"
      >
        {question.choices.map((choice, i) => renderOption(choice, i))}
        {answered ? (
          <FadeIn>
            <PrimaryButton
              label={waiting ? 'Writing the next ones…' : isLast ? 'See results' : 'Next question'}
              onPress={onNext}
              loading={waiting}
              disabled={waiting}
              trailing={waiting ? null : <Glyph name="arrowRight" size={20} color="#FFFFFF" strokeWidth={2.4} />}
              style={styles.next}
            />
          </FadeIn>
        ) : null}
      </Animated.View>
      )}
    </View>
  );

  function renderOption(choice: string, i: number) {
    const isRight = i === question.correctIndex;
    const state: OptionState = !answered ? 'idle' : isRight ? 'right' : selected === i ? 'wrong' : 'dim';
    return (
      <OptionRow
        key={`${index}-${i}`}
        letter={KEYS[i] ?? String(i + 1)}
        label={choiceLabel(question, choice)}
        state={state}
        lipped={pack}
        disabled={answered}
        onPress={() => onAnswer(i)}
      />
    );
  }
}

function StreakChip({ streak }: { streak: number }) {
  const reduce = useReduceMotion();
  const lit = streak > 0;
  const pop = useRef(new Animated.Value(1)).current;
  const last = useRef(streak);
  useEffect(() => {
    if (streak > last.current && !reduce) {
      pop.setValue(1.18);
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 12 }).start();
    }
    last.current = streak;
  }, [streak, pop, reduce]);

  return (
    <Animated.View
      accessible
      accessibilityLabel={`${streak} in a row`}
      style={[styles.streak, lit ? styles.streakLit : styles.streakOff, { transform: [{ scale: pop }] }]}
    >
      {lit ? <Flame size={15} /> : <Icon name="flame" size={14} color={colors.faint} strokeWidth={1.8} />}
      <Text style={[styles.streakText, { color: lit ? colors.yellowText : colors.faint }]}>{streak}</Text>
    </Animated.View>
  );
}

/**
 * The why, right after an answer. No book page here: during a test the page
 * shows nowhere; the result's "What you missed" gives it under each wrong
 * question (his call, 6 Dec).
 */
function Explanation({ correct, text }: { correct: boolean; text: string }) {
  return (
    <FadeIn>
      <View role="status" style={[styles.explain, { backgroundColor: correct ? colors.mint : colors.redSoft }]}>
        <View style={[styles.explainMark, { backgroundColor: correct ? colors.green : colors.red }]}>
          <Glyph name={correct ? 'check' : 'close'} size={12} color="#FFFFFF" strokeWidth={3.2} />
        </View>
        <Text style={[styles.explainText, { color: correct ? colors.mintText : colors.redText }]}>{text}</Text>
      </View>
    </FadeIn>
  );
}

/** BQuestion v2's head: the chapter page's periwinkle. */
const HEAD_GRADIENT = ['#6C80F6', '#7479EE', '#7A70E9'] as const;
/** Done segments on the periwinkle: right and wrong, light enough to read on it. */
const SEG_RIGHT = '#8BE6BF';
const SEG_WRONG = '#FFA79F';

/** A segment per question: right mint, wrong coral, this one white, the rest faint. */
function Segments({ total, index, results }: { total: number; index: number; results: (boolean | null)[] }) {
  return (
    <View style={styles.seg} accessible accessibilityLabel={`Question ${index + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const r = results[i] ?? null;
        const bg =
          r === true
            ? SEG_RIGHT
            : r === false
              ? SEG_WRONG
              : i === index
                ? '#FFFFFF'
                : i < index
                  ? 'rgba(255,255,255,0.6)'
                  : 'rgba(255,255,255,0.24)';
        return <View key={i} style={[styles.segItem, { backgroundColor: bg }]} />;
      })}
    </View>
  );
}

/** The set's clock as a ring: periwinkle, amber under 20 s, coral under 10 s. */
function ClockRing({ leftMs, totalMs, paused = false }: { leftMs: number; totalMs: number; paused?: boolean }) {
  const secs = Math.max(0, Math.ceil(leftMs / 1000));
  const share = totalMs > 0 ? Math.max(0, Math.min(1, leftMs / totalMs)) : 1;
  const arc = secs <= 10 ? colors.red : secs <= 20 ? colors.amber : look.periwinkle;
  const ink = secs <= 10 ? colors.redText : secs <= 20 ? colors.yellowText : look.navy;
  const r = 19;
  const c = 2 * Math.PI * r;
  return (
    <View
      style={styles.ring}
      accessible
      accessibilityLabel={`${formatDuration(secs * 1000)} left${paused ? ', paused while questions are written' : ''}`}
    >
      <Svg width={44} height={44} viewBox="0 0 44 44" style={StyleSheet.absoluteFill}>
        <Circle cx={22} cy={22} r={r} stroke={look.lavender} strokeWidth={3} fill="none" />
        <Circle
          cx={22}
          cy={22}
          r={r}
          stroke={arc}
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - share)}
          transform="rotate(-90 22 22)"
        />
      </Svg>
      <Text style={[styles.ringText, { color: ink }]}>{`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`}</Text>
    </View>
  );
}

type OptionState = 'idle' | 'right' | 'wrong' | 'dim';

/** `.b-opt`: white with a hairline; `.ok` mint with a green ring, `.no` coral with a red ring. */
function OptionRow({
  letter,
  label,
  state,
  lipped = false,
  disabled,
  onPress,
}: {
  letter: string;
  label: string;
  state: OptionState;
  /** BQuestion v2: a lipped tile with a square letter key. */
  lipped?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const reduce = useReduceMotion();
  // A quick press-in, and a small pop or shake when the answer lands.
  const scale = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!reduce) {
      if (state === 'right') {
        scale.setValue(0.97);
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 10 }).start();
      } else if (state === 'wrong') {
        Animated.sequence(
          [6, -6, 4, -4, 0].map((x) =>
            Animated.timing(shake, { toValue: x, duration: 55, easing: Easing.linear, useNativeDriver: true })
          )
        ).start();
      }
    }
    Animated.timing(dim, { toValue: state === 'dim' ? 0.45 : 1, duration: reduce ? 0 : 220, useNativeDriver: true }).start();
  }, [state, scale, shake, dim, reduce]);

  const tone =
    state === 'right'
      ? { box: lipped ? styles.tileOk : styles.optOk, key: colors.green, keyFg: '#FFFFFF', fg: colors.ink }
      : state === 'wrong'
        ? { box: lipped ? styles.tileNo : styles.optNo, key: colors.red, keyFg: '#FFFFFF', fg: colors.ink }
        : lipped
          ? { box: null, key: look.lavender, keyFg: look.lavenderInk, fg: colors.ink }
          : { box: null, key: '#F4F2F8', keyFg: colors.muted, fg: colors.ink };

  return (
    <Animated.View {...fadeLayer} style={[OPTION_ROOM, { opacity: dim, transform: [{ scale }, { translateX: shake }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          if (!reduce) Animated.timing(scale, { toValue: 0.98, duration: 90, useNativeDriver: true }).start();
        }}
        onPressOut={() => {
          if (state === 'idle' && !reduce) Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20 }).start();
        }}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ checked: state === 'right' || state === 'wrong', disabled }}
        accessibilityLabel={
          state === 'right' ? `${label}, correct answer` : state === 'wrong' ? `${label}, your answer, wrong` : label
        }
        style={[styles.opt, lipped && styles.tile, tone.box]}
      >
        <View style={[styles.key, lipped && styles.keySquare, { backgroundColor: tone.key }]}>
          {state === 'right' ? (
            <Glyph name="check" size={15} color="#FFFFFF" strokeWidth={3} />
          ) : state === 'wrong' ? (
            <Glyph name="close" size={14} color="#FFFFFF" strokeWidth={3} />
          ) : (
            <Text style={[styles.keyText, lipped && styles.keyTextTile, { color: tone.keyFg }]}>{letter}</Text>
          )}
        </View>
        <Text style={[styles.optText, { color: tone.fg }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  // BQuestion v2
  pScreen: { flex: 1, backgroundColor: colors.bg },
  pHead: { paddingHorizontal: 20, paddingBottom: 76, overflow: 'hidden' },
  pDeco: {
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
  pDecoInner: { width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(255,255,255,0.07)' },
  pTop: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  seg: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  segItem: { flex: 1, height: 6, borderRadius: 3 },
  ring: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  ringText: { fontFamily: font.semiBold, fontSize: 11.5, lineHeight: 15, fontVariant: ['tabular-nums'] },
  pEyebrow: { marginTop: 18, fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: 'rgba(255,255,255,0.85)' },
  pTitle: { marginTop: 2, fontFamily: font.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.4, color: '#FFFFFF' },
  // Level with "Question 3 of 5", at the head's right edge (board PrepReport).
  pFlag: { position: 'absolute', right: 0, top: -6 },
  pOf: { fontFamily: font.medium, fontSize: 15, letterSpacing: 0, color: 'rgba(255,255,255,0.78)' },
  // The card is as tall as its question; the answers follow it, as on the
  // board. Room under the last tile for its shadow: the scroll view clips.
  pScroll: { flexGrow: 1, paddingBottom: 24 },
  pSheet: { flexGrow: 1, marginTop: -30, backgroundColor: colors.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30 },
  pBody: { marginTop: -26, paddingHorizontal: 20, gap: 16 },
  pCardArt: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 24, overflow: 'hidden' },
  pBlob: { position: 'absolute', right: -38, bottom: -58, width: 124, height: 124, borderRadius: 62, backgroundColor: '#F5F4FF' },
  pBlobSmall: { position: 'absolute', right: 70, bottom: -26, width: 46, height: 46, borderRadius: 23, backgroundColor: '#F8F7FF' },
  pCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 20,
    gap: 14,
    boxShadow: '0 8px 20px rgba(40,36,110,0.10), 0 0 0 0.5px rgba(17,17,17,0.05)',
  },
  pPrompt: { fontFamily: font.medium, fontSize: 19, lineHeight: 27, letterSpacing: -0.2, color: colors.ink },
  pChoices: { gap: 12 },
  // Next, pinned under the scroll once the question is answered.
  pFoot: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.bg },
  tile: { minHeight: 60, borderRadius: 20, boxShadow: '0 3px 0 #E4E1EE, 0 8px 16px rgba(28,22,51,0.05)' },
  tileOk: { backgroundColor: '#E9F8F0', boxShadow: `0 3px 0 #A3DEC3, inset 0 0 0 1.5px ${colors.green}` },
  tileNo: { backgroundColor: colors.redSoft, boxShadow: `0 3px 0 #F4B8B3, inset 0 0 0 1.5px ${colors.red}` },
  keySquare: { width: 36, height: 36, borderRadius: 12 },
  keyTextTile: { fontSize: 14, lineHeight: 18 },
  topb: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 16,
  },
  block: {
    gap: 14,
  },
  prompt: {
    fontFamily: font.medium,
    fontSize: 18,
    lineHeight: 26,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  explain: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  explainMark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -1,
  },
  explainText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  choices: {
    paddingHorizontal: 20,
    gap: 10,
  },
  promptPack: {
    fontSize: 18,
    lineHeight: 25,
    letterSpacing: -0.2,
  },
  choicesInline: {
    gap: 10,
    marginTop: 4,
  },
  opt: {
    minHeight: 58,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 14,
  },
  optOk: {
    backgroundColor: '#E9F8F0',
    boxShadow: `inset 0 0 0 1.5px ${colors.green}`,
  },
  optNo: {
    backgroundColor: colors.redSoft,
    boxShadow: `inset 0 0 0 1.5px ${colors.red}`,
  },
  key: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
  },
  optText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15.5,
    lineHeight: 21,
  },
  next: {
    marginTop: 6,
  },
  streak: {
    marginLeft: 6,
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakLit: {
    backgroundColor: colors.yellowSoft,
  },
  streakOff: {
    backgroundColor: 'rgba(21,21,26,0.05)',
  },
  streakText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
});
