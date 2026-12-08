import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, StyleSheet, Text, TextStyle, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useReduceMotion } from '../home/homeMotion';
import type { AskStage } from '../../state/studyAgent';
import { colors, look } from '../../theme';
import { F, Sparkle } from './parts';

/**
 * Ask's motion (8 Dec, his pick "Both"; preview GroupMate design/motion/ai-motion.html):
 *   1  the question rises into place, send turns into Stop
 *   2  the agent's steps tick off one after another, then fold into "Thought for N seconds"
 *   3  the answer's words come into focus, newest words still faint
 *   4  sources pop in, follow-ups follow one by one, Stop turns back into send
 * Reduce motion: everything is drawn at once.
 */

const OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** One word of an answer every this many ms; a block never takes longer than WORDS_MAX_MS. */
export const WORD_MS = 26;
const WORDS_MAX_MS = 1600;
/** The newest words, newest first: how strong their ink is while they come in. */
const TAIL = [0.2, 0.45, 0.75];

export function thoughtLabel(ms: number) {
  const s = Math.max(1, Math.round(ms / 1000));
  return `Thought for ${s} second${s === 1 ? '' : 's'}`;
}

/** `#RRGGBB` at `alpha` strength: a faint word's ink (nested text can't take opacity on Android). */
export function fade(hex: string, alpha: number) {
  if (alpha >= 1 || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

const PLAN_WORDS = /\b(move|shift|reschedule|postpone|add|remove|delete|cancel|set|remind|put|change|missed|free)\b/i;
const PLAN_INTENTS = ['add_exam', 'add_deadline', 'add_session', 'move_session', 'busy', 'free_time', 'skip_day', 'missed_class', 'cancelled_class'];
const DAYS: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
const QUESTION_LINE: Record<string, string> = {
  due: "Checking what's due",
  free_time: 'Finding your free time',
  attendance: 'Counting your attendance',
  exam: 'Looking at your exams',
  syllabus: 'Opening your chapter list',
  topics: 'Opening the chapter',
};

/**
 * The lines under "Thinking" (8 Dec, his ask: they follow the question). The first is all
 * that is known when it is sent; the rest come from what the agent has really worked out
 * (`stage`, streamed from study-agent): the chapter and topic it found, or the day of the
 * plan it is changing. No stage (an old server, a reply with nothing to look up): the
 * first line alone, until the answer.
 */
export function stepsFor(asked: string, stage?: AskStage | null): string[] {
  const first = PLAN_WORDS.test(asked) ? 'Reading what you said' : 'Reading your question';
  if (!stage) return [first];
  const { intent, topic, chapter, book, question, day } = stage;
  if (intent === 'explain') {
    if (!chapter) return topic ? [first, `Looking for ${topic} in your books`] : [first];
    return [first, `Found it in ${chapter}${book ? ` · ${book}` : ''}`, topic ? `Writing about ${topic}` : 'Writing the answer'];
  }
  if (intent === 'question') {
    const line = question ? QUESTION_LINE[question] : undefined;
    return line ? [first, line] : [first];
  }
  if (intent === 'app_help') return [first, 'Finding it in the app'];
  if (PLAN_INTENTS.includes(intent)) {
    const when = day ? (DAYS[day] ?? day) : null;
    const look =
      intent === 'missed_class' || intent === 'cancelled_class'
        ? `Checking your classes ${when === 'today' || when === 'tomorrow' ? when : when ? `on ${when}` : 'today'}`
        : when
          ? `Checking your plan for ${when}`
          : 'Checking your plan';
    return [first, look, 'Getting the change ready'];
  }
  return [first];
}

/** A line the agent has found (the chapter) stays running this long before it ticks. */
const FOUND_MS = 450;

/** How long a block of words takes to come in. */
export function wordsMs(text: string) {
  const n = (text.match(/\S+/g) ?? []).length;
  return Math.min(n * WORD_MS, WORDS_MAX_MS);
}

/** Milliseconds since `active` turned on, ticking until `total`; Infinity when still. */
export function useClock(active: boolean, total: number): number {
  const [ms, setMs] = useState(active ? 0 : Infinity);
  useEffect(() => {
    if (!active) {
      setMs(Infinity);
      return;
    }
    const t0 = Date.now();
    setMs(0);
    const id = setInterval(() => {
      const e = Date.now() - t0;
      if (e >= total) {
        setMs(Infinity);
        clearInterval(id);
      } else setMs(e);
    }, 32);
    return () => clearInterval(id);
  }, [active, total]);
  return ms;
}

type Piece = { text: string; kw?: string };

/**
 * The first `ms / WORD_MS` words of `pieces` (key words keep their marks),
 * the newest few still faint. `ms` Infinity draws it all.
 */
export function wordsIn(pieces: Piece[], ms: number, render: (p: Piece, alpha: number, key: string) => ReactNode): ReactNode[] {
  const full = pieces.map((p) => p.text).join('');
  const spans: { start: number; end: number }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(full))) spans.push({ start: m.index, end: m.index + m[0].length });
  const shown = ms === Infinity ? spans.length : Math.min(spans.length, Math.floor(ms / WORD_MS) + 1);
  const cut = shown >= spans.length ? full.length : shown > 0 ? spans[shown - 1].end : 0;
  // Where each faint word starts and how strong it is.
  const faint: { start: number; end: number; alpha: number }[] = [];
  if (shown < spans.length) {
    for (let k = 0; k < TAIL.length && shown - 1 - k >= 0; k++) faint.push({ ...spans[shown - 1 - k], alpha: TAIL[k] });
  }
  const out: ReactNode[] = [];
  let at = 0;
  pieces.forEach((p, i) => {
    const start = at;
    const end = Math.min(at + p.text.length, cut);
    at += p.text.length;
    if (end <= start) return;
    // Split the piece where faint words begin and end.
    const marks = new Set<number>([start, end]);
    for (const f of faint) {
      if (f.start > start && f.start < end) marks.add(f.start);
      if (f.end > start && f.end < end) marks.add(f.end);
    }
    const cuts = [...marks].sort((a, b) => a - b);
    for (let c = 0; c < cuts.length - 1; c++) {
      const a = cuts[c];
      const b = cuts[c + 1];
      const f = faint.find((x) => a >= x.start && a < x.end);
      out.push(render({ text: full.slice(a, b), kw: p.kw }, f ? f.alpha : 1, `${i}-${a}`));
    }
  });
  return out;
}

/** Plain words coming in (a short reply). */
export function WordsIn({ text, style, animate }: { text: string; style: object; animate: boolean }) {
  const reduce = useReduceMotion();
  const ms = useClock(animate && !reduce, wordsMs(text) + 200);
  if (ms === Infinity) return <Text style={style}>{text}</Text>;
  const ink = String((StyleSheet.flatten(style) as TextStyle).color ?? colors.ink);
  return (
    <Text style={style} accessibilityLabel={text}>
      {wordsIn([{ text }], ms, (p, alpha, key) => (
        <Text key={key} style={alpha < 1 ? { color: fade(ink, alpha) } : undefined}>
          {p.text}
        </Text>
      ))}
    </Text>
  );
}

/** Fades a part up into place as it mounts. */
export function FadeUp({ children, still, from = 8, duration = 340 }: { children: ReactNode; still?: boolean; from?: number; duration?: number }) {
  const reduce = useReduceMotion();
  const off = still || reduce;
  const v = useRef(new Animated.Value(off ? 1 : 0)).current;
  useEffect(() => {
    if (off) return;
    const a = Animated.timing(v, { toValue: 1, duration, easing: OUT, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [off, v, duration]);
  if (off) return <>{children}</>;
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }}>{children}</Animated.View>;
}

/** Pops a small thing in (a source chip): grows past its size and settles. */
export function PopIn({ children, still }: { children: ReactNode; still?: boolean }) {
  const reduce = useReduceMotion();
  const off = still || reduce;
  const v = useRef(new Animated.Value(off ? 1 : 0)).current;
  useEffect(() => {
    if (off) return;
    const a = Animated.timing(v, { toValue: 1, duration: 350, easing: OUT, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [off, v]);
  if (off) return <>{children}</>;
  return (
    <Animated.View
      style={{
        opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.4, 1.15, 1] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** The question just sent: rises from the box into place. */
export function RiseIn({ children, active }: { children: ReactNode; active: boolean }) {
  const reduce = useReduceMotion();
  const off = !active || reduce;
  const v = useRef(new Animated.Value(off ? 1 : 0)).current;
  useEffect(() => {
    if (off) return;
    const a = Animated.timing(v, { toValue: 1, duration: 450, easing: OUT, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [off, v]);
  if (off) return <>{children}</>;
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** Send and Stop trade places in the button: the arrow and the square cross-fade. */
export function SendStop({ sending, arrow, square }: { sending: boolean; arrow: ReactNode; square: ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(sending ? 1 : 0)).current;
  useEffect(() => {
    const a = Animated.timing(v, { toValue: sending ? 1 : 0, duration: reduce ? 0 : 200, easing: OUT, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [sending, reduce, v]);
  return (
    <>
      <Animated.View style={[styles.swap, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) }] }]}>{arrow}</Animated.View>
      <Animated.View style={[styles.swap, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>{square}</Animated.View>
    </>
  );
}

/** "Thinking", its light moving across the letters. */
function Shimmer({ text }: { text: string }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [reduce, v]);
  const letters = [...text];
  return (
    <View style={styles.shimmer} accessible accessibilityLabel={text}>
      {letters.map((ch, k) => {
        // The light sweeps left to right, then waits off the end of the word.
        const at = (k / letters.length) * 0.7;
        return (
          <Animated.Text
            key={k}
            style={[
              styles.loaderText,
              reduce
                ? null
                : { opacity: v.interpolate({ inputRange: [0, at, at + 0.12, at + 0.3, 1], outputRange: [0.5, 0.5, 1, 0.5, 0.5], extrapolate: 'clamp' }) },
            ]}
          >
            {ch}
          </Animated.Text>
        );
      })}
    </View>
  );
}

/** A step's mark: a turning ring while it runs, a mint tick that pops in when it's done. */
function StepMark({ done }: { done: boolean }) {
  const reduce = useReduceMotion();
  const spin = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(done ? 1 : 0)).current;
  useEffect(() => {
    if (done || reduce) return;
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [done, reduce, spin]);
  useEffect(() => {
    if (!done) return;
    const a = Animated.timing(pop, { toValue: 1, duration: reduce ? 0 : 350, easing: OUT, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [done, reduce, pop]);
  return (
    <View style={styles.mark}>
      {done ? (
        <Animated.View
          style={[
            styles.tick,
            {
              opacity: pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.4, 1.15, 1] }) }],
            },
          ]}
        >
          <Svg width={11} height={11} viewBox="0 0 24 24" fill="none">
            <Path d="m5.5 12.5 4 4 9-9" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.ring, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} />
      )}
    </View>
  );
}

/** One step: rises in, runs, ticks, then its words go quiet. */
function Step({ label, done }: { label: string; done: boolean }) {
  return (
    <FadeUp>
      <View style={styles.step}>
        <StepMark done={done} />
        <Text style={[styles.stepText, done && styles.stepDone]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </FadeUp>
  );
}

/**
 * While the agent works (board AAsk, motion steps 1-2): a 3×3 dot wave,
 * "Thinking" with light moving across it, a live timer, and the agent's
 * steps ticking off. When the answer is in (`done`), the last steps tick,
 * the list folds away and, for an explanation, the line becomes
 * "Thought for N seconds", the same line the answer card starts with, so
 * the card takes over without a jump. `onFolded` says the answer can show.
 */
export function AskLoader({
  asked,
  stage,
  done,
  thought,
  onFolded,
}: {
  asked: string;
  /** What the agent has worked out so far (streamed); null until then. */
  stage?: AskStage | null;
  /** null while the agent works; then the time it took. */
  done: number | null;
  /** Whether the answer will start with "Thought for N seconds". */
  thought: boolean;
  onFolded: () => void;
}) {
  const reduce = useReduceMotion();
  const steps = stepsFor(asked, stage);
  const wave = useRef(new Animated.Value(0)).current;
  const fold = useRef(new Animated.Value(1)).current;
  const swap = useRef(new Animated.Value(0)).current;
  const [ms, setMs] = useState(0);
  // How many steps have ticked; the next one runs.
  const [ticked, setTicked] = useState(0);
  const [h, setH] = useState(0);
  const folded = useRef(false);

  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setMs(Date.now() - t0), 100);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (reduce) return;
    const a = Animated.loop(Animated.timing(wave, { toValue: 1, duration: 1050, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [reduce, wave]);

  // The agent has understood the question: the first line ticks, a line it has found
  // (the chapter) ticks a beat later, and the last waits for the answer.
  useEffect(() => {
    if (done !== null || !stage) return;
    setTicked((n) => Math.max(n, 1));
    if (steps.length < 3) return;
    const id = setTimeout(() => setTicked((n) => Math.max(n, 2)), FOUND_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, done]);

  // The answer is in: the steps still running tick one after another, then the list folds.
  useEffect(() => {
    if (done === null) return;
    if (reduce) {
      if (!folded.current) {
        folded.current = true;
        onFolded();
      }
      return;
    }
    let n = ticked;
    const ids: ReturnType<typeof setTimeout>[] = [];
    let at = 0;
    while (n < steps.length) {
      n++;
      const k = n;
      at += 160;
      ids.push(setTimeout(() => setTicked((m) => Math.max(m, k)), at));
    }
    ids.push(
      setTimeout(() => {
        Animated.parallel([
          Animated.timing(fold, { toValue: 0, duration: 380, easing: OUT, useNativeDriver: false }),
          Animated.timing(swap, { toValue: 1, duration: 250, easing: OUT, useNativeDriver: false }),
        ]).start(() => {
          if (folded.current) return;
          folded.current = true;
          onFolded();
        });
      }, at + 220),
    );
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  // Steps appear as the one before them ticks.
  const visible = Math.min(steps.length, ticked + 1);
  const seconds = done === null ? ms : done;
  const label = thought ? thoughtLabel(seconds) : '';

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={done === null ? `Thinking. ${steps[Math.min(ticked, steps.length - 1)]}` : 'Done'}>
      <View style={styles.head}>
        <Animated.View style={[styles.headRow, { opacity: swap.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
          <View style={styles.grid}>
            {Array.from({ length: 9 }, (_, k) => {
              const r = Math.floor(k / 3);
              const c = k % 3;
              const d = ((c + Math.abs(r - 1)) * 90) / 1050;
              return (
                <Animated.View
                  key={k}
                  style={[
                    styles.px,
                    reduce
                      ? { opacity: 0.5 }
                      : { opacity: wave.interpolate({ inputRange: [0, d, d + 0.28, d + 0.6, 1], outputRange: [0.15, 0.15, 1, 0.15, 0.15], extrapolate: 'clamp' }) },
                  ]}
                />
              );
            })}
          </View>
          <Shimmer text="Thinking" />
          <Text style={styles.timer}>{(seconds / 1000).toFixed(1)}s</Text>
        </Animated.View>
        {label ? (
          <Animated.View style={[styles.headRow, styles.thought, { opacity: swap }]}>
            <Sparkle size={12} color={look.navy} />
            <Text style={styles.thoughtText}>{label}</Text>
          </Animated.View>
        ) : null}
      </View>
      <Animated.View
        style={[
          styles.stepsClip,
          h > 0 && { height: fold.interpolate({ inputRange: [0, 1], outputRange: [0, h] }), opacity: fold },
        ]}
      >
        <View style={styles.steps} onLayout={(e: LayoutChangeEvent) => (done === null ? setH(e.nativeEvent.layout.height) : undefined)}>
          {steps.slice(0, visible).map((s, k) => (
            <Step key={s} label={s} done={k < ticked} />
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  swap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  head: { height: 20, justifyContent: 'center' },
  headRow: { position: 'absolute', left: 2, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  thought: { gap: 7, left: 2 },
  thoughtText: { fontFamily: F.regular, fontSize: 13.5, lineHeight: 18, color: colors.muted },
  grid: { width: 15, flexDirection: 'row', flexWrap: 'wrap', gap: 1.5 },
  px: { width: 4, height: 4, borderRadius: 1, backgroundColor: look.navy },
  shimmer: { flexDirection: 'row' },
  loaderText: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  timer: { fontFamily: F.regular, fontSize: 12.5, lineHeight: 16, color: look.soft, fontVariant: ['tabular-nums'] },
  stepsClip: { overflow: 'hidden' },
  steps: { paddingTop: 4 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 32, paddingLeft: 1 },
  stepText: { flex: 1, fontFamily: F.regular, fontSize: 14, lineHeight: 20, color: colors.ink },
  stepDone: { color: look.soft },
  mark: { width: 18, height: 18 },
  ring: { position: 'absolute', top: 0, left: 0, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#E4E1EC', borderTopColor: look.navy },
  tick: { position: 'absolute', top: 0, left: 0, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
});
