import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { FadeIn } from '../FadeIn';
import { fadeLayer, shadowRoom } from '../fadeLayer';
import { useReduceMotion } from '../home/homeMotion';
import { ExtractedQuestion, ExtractedQuiz, formatDuration } from '../../state/studyQuiz';
import { colors } from '../../theme';
import { QuestionFigure } from './QuestionFigure';
import { BottomBar, CircleButton, font, Glyph, PrimaryButton, ProgressLine, TimerChip } from './ui';
import { choiceLabel, QuestionChips, QuestionDetailBlock, questionStem } from './QuestionParts';
import { look } from '../../theme';
import { useRecordScreen } from '../../state/appEvents';

/**
 * The MCQ question, in the new look of FWritten: close, the pink progress
 * line with "3 / 10" and the clock. Tapping an answer only picks it (it can
 * be changed); Next locks it in. Nothing shows right or wrong during the
 * test: the result page after the marks shows every answer (owner, 8 Dec:
 * "dont show the choosen option is correct or not, show them at the end").
 *
 * Study-agent questions (board BQuestion) add a level chip, the source page,
 * the statements / lists / passage of their kind ("Your slip" waits for the
 * result's review now). `variant="pack"` is BQuestion itself: no clock or streak, a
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
  onReport,
  reported = false,
}: Props) {
  useRecordScreen('quiz');
  const pack = variant === 'pack';
  const reduce = useReduceMotion();
  const question: ExtractedQuestion = quiz.questions[index];
  // While parts are still writing, count against what was asked for.
  const total = moreComing ? Math.max(expectedTotal, quiz.questions.length) : quiz.questions.length;
  // `pending`: the option picked but not locked in yet; Next locks it in.
  const [pending, setPending] = useState<number | null>(null);
  const locked = selected !== null;
  const picked = locked ? selected : pending;
  const answered = picked !== null;
  const waiting = moreComing && index + 1 >= quiz.questions.length;
  const isLast = !moreComing && index + 1 >= total;
  const secs = Math.ceil(timeLeftMs / 1000);

  // A new question starts with nothing picked.
  useEffect(() => setPending(null), [index]);
  // Next: lock the pick in, then move on once the screen has it (its score
  // must count before the last question ends the test).
  const advance = useRef(false);
  useEffect(() => {
    if (advance.current && selected !== null) {
      advance.current = false;
      onNext();
    }
  }, [selected, onNext]);
  function goNext() {
    if (!locked && pending !== null) {
      advance.current = true;
      onAnswer(pending);
    } else if (locked) {
      onNext();
    }
  }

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
              <Segments total={total} index={index} />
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
            </Animated.View>
          </View>
        </ScrollView>

        {answered ? (
          <View style={[styles.pFoot, { paddingBottom: bottomInset + 16 }]}>
            <FadeIn>
              <PrimaryButton
                label={locked && waiting ? 'Writing the next ones…' : isLast ? 'See how you did' : 'Next'}
                onPress={goNext}
                loading={locked && waiting}
                disabled={locked && waiting}
                trailing={locked && waiting ? null : <Glyph name="arrowRight" size={18} color="#FFFFFF" strokeWidth={2.2} />}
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
          progress={(index + (locked ? 1 : 0)) / Math.max(1, total)}
          label={`${index + 1} / ${total}`}
          accessibilityLabel={`Question ${index + 1} of ${total}`}
          color={pack ? look.periwinkle : undefined}
        />
        {pack ? (
          clock ? (
            <TimerChip seconds={secs} accessibilityLabel={`${formatDuration(secs * 1000)} left`} />
          ) : null
        ) : (
          <TimerChip
            seconds={secs}
            accessibilityLabel={`${formatDuration(secs * 1000)} left${clockPaused ? ', paused while questions are written' : ''}`}
          />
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
        </Animated.View>
      </ScrollView>

      {pack ? (
        answered ? (
          <BottomBar bottomInset={bottomInset}>
            <PrimaryButton
              label={isLast ? 'See how you did' : 'Next'}
              onPress={goNext}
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
              label={locked && waiting ? 'Writing the next ones…' : isLast ? 'See results' : 'Next question'}
              onPress={goNext}
              loading={locked && waiting}
              disabled={locked && waiting}
              trailing={locked && waiting ? null : <Glyph name="arrowRight" size={20} color="#FFFFFF" strokeWidth={2.4} />}
              style={styles.next}
            />
          </FadeIn>
        ) : null}
      </Animated.View>
      )}
    </View>
  );

  function renderOption(choice: string, i: number) {
    return (
      <OptionRow
        key={`${index}-${i}`}
        letter={KEYS[i] ?? String(i + 1)}
        label={choiceLabel(question, choice)}
        chosen={picked === i}
        lipped={pack}
        disabled={locked}
        onPress={() => setPending(i)}
      />
    );
  }
}

/** BQuestion v2's head: the chapter page's periwinkle. */
const HEAD_GRADIENT = ['#6C80F6', '#7479EE', '#7A70E9'] as const;
/** A segment per question: this one white, done ones half white, the rest faint. No right or wrong during the test. */
function Segments({ total, index }: { total: number; index: number }) {
  return (
    <View style={styles.seg} accessible accessibilityLabel={`Question ${index + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const bg = i === index ? '#FFFFFF' : i < index ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.24)';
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

/** `.b-opt`: white with a hairline; the picked one gets a periwinkle ring and key. */
function OptionRow({
  letter,
  label,
  chosen,
  lipped = false,
  disabled,
  onPress,
}: {
  letter: string;
  label: string;
  chosen: boolean;
  /** BQuestion v2: a lipped tile with a square letter key. */
  lipped?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const reduce = useReduceMotion();
  // A quick press-in, and a small pop when it is picked.
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (chosen && !reduce) {
      scale.setValue(0.97);
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 10 }).start();
    }
  }, [chosen, scale, reduce]);

  const key = chosen
    ? { bg: look.periwinkle, fg: '#FFFFFF' }
    : lipped
      ? { bg: look.lavender, fg: look.lavenderInk }
      : { bg: '#F4F2F8', fg: colors.muted };

  return (
    <Animated.View {...fadeLayer} style={[OPTION_ROOM, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          if (!reduce) Animated.timing(scale, { toValue: 0.98, duration: 90, useNativeDriver: true }).start();
        }}
        onPressOut={() => {
          if (!reduce) Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20 }).start();
        }}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ checked: chosen, disabled }}
        accessibilityLabel={chosen ? `${label}, your answer` : label}
        style={[styles.opt, lipped && styles.tile, chosen && (lipped ? styles.tileChosen : styles.optChosen)]}
      >
        <View style={[styles.key, lipped && styles.keySquare, { backgroundColor: key.bg }]}>
          <Text style={[styles.keyText, lipped && styles.keyTextTile, { color: key.fg }]}>{letter}</Text>
        </View>
        <Text style={[styles.optText, { color: colors.ink }]}>{label}</Text>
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
  tileChosen: { backgroundColor: '#F1F2FF', boxShadow: `0 3px 0 #C9CEF8, inset 0 0 0 1.5px ${look.periwinkle}` },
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
  optChosen: {
    backgroundColor: '#F1F2FF',
    boxShadow: `inset 0 0 0 1.5px ${look.periwinkle}`,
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
});
