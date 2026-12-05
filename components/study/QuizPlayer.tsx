import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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

/**
 * The MCQ question, in the new look of FWritten: close, the pink progress
 * line with "3 / 10", the clock and the streak. Tapping an answer checks it
 * at once; the choices sit in the thumb zone (`.b-opt`).
 *
 * Study-agent questions (board BQuestion) add a level chip, the source page,
 * the statements / lists / passage of their kind, and "Your slip" after a
 * wrong answer. `variant="pack"` is BQuestion itself: no clock or streak, a
 * periwinkle line, the choices under the question and Next at the bottom.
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
  /** 'timed' (Study quizzes, the default) or 'pack' (BQuestion: no clock). */
  variant?: 'timed' | 'pack';
  /** Why the chosen wrong option was tempting, from record_answer. Falls back to the question's own slips. */
  slip?: string | null;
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
  slip: slipFromServer,
}: Props) {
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
        {pack ? null : (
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
        mine={pack && state === 'wrong'}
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

type OptionState = 'idle' | 'right' | 'wrong' | 'dim';

/** `.b-opt`: white with a hairline; `.ok` mint with a green ring, `.no` coral with a red ring. */
function OptionRow({
  letter,
  label,
  state,
  mine,
  disabled,
  onPress,
}: {
  letter: string;
  label: string;
  state: OptionState;
  /** BQuestion's "Yours" on the wrong pick. */
  mine?: boolean;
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
      ? { box: styles.optOk, key: colors.green, keyFg: '#FFFFFF', fg: colors.ink }
      : state === 'wrong'
        ? { box: styles.optNo, key: colors.red, keyFg: '#FFFFFF', fg: colors.ink }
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
        style={[styles.opt, tone.box]}
      >
        <View style={[styles.key, { backgroundColor: tone.key }]}>
          {state === 'right' ? (
            <Glyph name="check" size={15} color="#FFFFFF" strokeWidth={3} />
          ) : state === 'wrong' ? (
            <Glyph name="close" size={14} color="#FFFFFF" strokeWidth={3} />
          ) : (
            <Text style={[styles.keyText, { color: tone.keyFg }]}>{letter}</Text>
          )}
        </View>
        <Text style={[styles.optText, { color: tone.fg }]}>{label}</Text>
        {mine ? <Text style={styles.yours}>Yours</Text> : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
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
  yours: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.redText,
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
