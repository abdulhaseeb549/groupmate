import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { ChangeCard } from '../components/agent/ChangeCard';
import { ExplainCard, NOT_IN_WORDS, StopMark } from '../components/agent/ExplainCard';
import { AskLoader, RiseIn, SendStop, WordsIn } from '../components/agent/askMotion';
import { AgentMark, CircleButton, ErrorLine, F, Glyph, Sparkle } from '../components/agent/parts';
import { hasYourDay, YourDay } from '../components/agent/YourDay';
import { PressScale, useReduceMotion } from '../components/home/homeMotion';
import { useAuth } from '../state/AuthProvider';
import { useNavigation } from '../state/NavigationProvider';
import { AgentChange, askAgent, AskResult, AskStage, clearAgentNotice, showAgentNotice } from '../state/studyAgent';
import { dayLine, loadSlipQuestions, useYourDay } from '../state/askDay';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors, gradients, look } from '../theme';

type Turn =
  | { id: number; who: 'me'; text: string }
  | { id: number; who: 'agent'; result: AskResult; ms: number }
  | { id: number; who: 'error'; text: string }
  | { id: number; who: 'stopped' }
  /**
   * The agent at work (askMotion's loader). Once the answer is in, `done` holds
   * the time it took and `next` the answer, shown when the steps have folded.
   * `stage` is what the agent has worked out so far (its lines follow it).
   */
  | { id: number; who: 'typing'; asked: string; stage?: AskStage | null; done: number | null; thought: boolean; next?: Turn };

const SUGGESTIONS = ["What's due?", 'Explain a topic', 'Add an exam', 'I missed class', 'Free time today'];
const MAX_CHARS = 300;

/** Kept for the app session, so stepping out to an exam and back keeps the talk. */
let saved: Turn[] = [];
let nextId = 1;
/** The last subject question explained, sent along so "Simpler, please" knows what it follows. */
let lastExplained: { question: string; followUps: string[] } | null = null;

/**
 * DEV_PREVIEW only (dev/agentFixtures.tsx, `?say=`): a first question asked
 * as the screen opens, so the preview can show Ask mid-talk. Nothing in a
 * release build sets it.
 */
export const askPreviewSeed: { say?: string } = {};

/** Board colours with no token (TAsk2). */
const A = {
  orbTop: '#8E97FA',
  orbEnd: '#6B63E5',
  ringNear: 'rgba(116,121,238,0.22)',
  ringFar: 'rgba(116,121,238,0.12)',
  sendOff: ['#B9A9F7', '#A48DF3'] as const,
  chipLine: '#ECEAF0',
  /** `.n-act` (board LAsk): the action colour's deep end on its pale tint. */
  actInk: '#5836D6',
} as const;


/**
 * Board TAsk2 (6 Dec, no bottom bar): the ask box. The student says what
 * changed ("Physics test on Monday, units 1 to 3", "I'm free only after 9
 * tonight"); the agent makes the change and shows it as a card with Undo.
 * Since 6 Dec it also explains a subject question (ExplainCard: formula
 * panel, steps, answer box, definition, key words, exam tip); it still never
 * writes work to hand in. Before the talk starts: the orb, a greeting and
 * the starter chips (the ask can't be limited to one subject's books, so the
 * board's book chips are these starters instead).
 */
/**
 * The last thing the student said and what GroupMate answered, when that
 * answer was a short reply (with its chips) or a list card ("Science
 * chapters: 1. …"), so "what's in it" knows what "it" is.
 */
function lastTalk(turns: Turn[]): { asked: string; replied: string } | null {
  const done = turns.filter((t) => t.who === 'me' || t.who === 'agent');
  const last = done[done.length - 1];
  const before = done[done.length - 2];
  if (!last || last.who !== 'agent' || !before || before.who !== 'me') return null;
  const r = last.result;
  if (r.type === 'reply') {
    return { asked: before.text, replied: r.suggestions.length ? `${r.reply} Options: ${r.suggestions.join(', ')}` : r.reply };
  }
  if (r.type === 'answer') return { asked: before.text, replied: [r.answer.title, ...r.answer.lines].join('; ') };
  return null;
}

/**
 * Board LAsk: the agent couldn't answer a subject question from the
 * student's notes, books or syllabus. The structured sign: the agent read it
 * as `explain` but sent no explanation back. Older replies only say it in
 * words, so those are matched too. Today's replies:
 *   "Add your syllabus first: …" / "Add a book or your syllabus first, then ask me about any chapter in it."
 *     (an `answer`, kind 'syllabus', no lines)
 *   "X isn't in your syllabus." / "X isn't in your books or syllabus. Ask me about a chapter you have."
 *     (a `reply`)
 */
const NOT_COVERED = /(?:add (?:a book or )?your syllabus first|isn['’]t in your (?:books or )?syllabus)/i;

export function notCovered(r: AskResult): boolean {
  if (r.type === 'explain' || r.type === 'change') return false;
  if (r.intent === 'explain') return true;
  if (r.type === 'answer') return r.answer.kind === 'syllabus' && r.answer.lines.length === 0 && NOT_COVERED.test(r.answer.title);
  return NOT_COVERED.test(r.reply);
}

/** "Krebs cycle isn't in your notes or books yet." when the reply names the topic; else "That isn't…". */
export function notCoveredLine(r: AskResult): string {
  const named = r.type === 'reply' ? /^\s*(.{1,60}?)\s+isn['’]t in your (?:books or )?syllabus/i.exec(r.reply) : null;
  const what = named?.[1]?.trim();
  return `${what && !/^(that|this|it)$/i.test(what) ? what : 'That'} isn't in your notes or books yet.`;
}

export function AskScreen() {
  const insets = useSafeAreaInsets();
  const { profile, session } = useAuth();
  const { closeAgent, openAgent, openPack, playQuiz, setActiveTab } = useNavigation();
  const [turns, setTurns] = useState<Turn[]>(saved);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  // Only the answer that just arrived comes in part by part.
  const [fresh, setFresh] = useState<number | null>(null);
  // The question just sent rises into place.
  const [rise, setRise] = useState<number | null>(null);
  const reduce = useReduceMotion();
  // The empty state's room: the orb goes when the keyboard leaves too little.
  const [heroH, setHeroH] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const input = useRef<TextInput>(null);
  // Bumped by Stop: an answer for an older request is dropped.
  const request = useRef(0);
  // Board AskA: today's topic, next exam, what's due, slips; null while it loads.
  const day = useYourDay(true);
  const quizBusy = useRef(false);
  useHardwareBackHandler(() => closeAgent());

  const firstName = (profile?.fullName ?? session?.user.email?.split('@')[0] ?? '').trim().split(' ')[0];

  useEffect(() => {
    // An answer still waiting for the steps to fold is kept as the answer.
    saved = turns.flatMap((t) => (t.who === 'typing' ? (t.next ? [t.next] : []) : [t]));
  }, [turns]);

  useEffect(() => {
    const say = askPreviewSeed.say;
    if (!say || turns.length > 0) return;
    askPreviewSeed.say = undefined;
    void send(say);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(raw: string) {
    const said = raw.trim().slice(0, MAX_CHARS);
    if (!said || sending) return;
    setText('');
    setSending(true);
    const mine = ++request.current;
    const t0 = Date.now();
    const talk = lastTalk(turns);
    const me = nextId++;
    const typing = nextId++;
    setRise(me);
    setTurns((t) => [...t, { id: me, who: 'me', text: said }, { id: typing, who: 'typing', asked: said, done: null, thought: false }]);
    const { result, error } = await askAgent(said, lastExplained?.question, talk, (stage) => {
      if (mine !== request.current) return; // stopped
      setTurns((t) => t.map((x) => (x.id === typing && x.who === 'typing' && x.done === null ? { ...x, stage } : x)));
    });
    if (mine !== request.current) return; // stopped
    setSending(false);
    if (result?.type === 'explain') {
      // A tapped follow-up keeps pointing at the question it follows.
      const followed = lastExplained?.followUps.includes(said) ? lastExplained.question : said;
      lastExplained = { question: followed, followUps: result.explain.suggestions };
    } else if (result) {
      // The talk moved on: "it" no longer means the last explanation.
      lastExplained = null;
    }
    const id = nextId++;
    const ms = Date.now() - t0;
    const answer: Turn =
      error || !result ? { id, who: 'error', text: error?.message ?? "Couldn't reach CapBuddy. Try again." } : { id, who: 'agent', result, ms };
    setFresh(id);
    if (answer.who === 'error' || reduce) {
      setTurns((t) => t.map((x) => (x.id === typing ? answer : x)));
    } else {
      // The last steps tick and fold first (folded() swaps the answer in); an explanation keeps the "Thought for" line.
      const thought = result?.type === 'explain' && !notCovered(result);
      setTurns((t) => t.map((x) => (x.id === typing && x.who === 'typing' ? { ...x, done: ms, thought, next: answer } : x)));
    }
    if (result?.type === 'change' && result.change.status === 'applied') showAgentNotice(result.change);
  }

  /** The loader has folded: its answer takes its place. */
  function folded(id: number) {
    setTurns((t) => t.map((x) => (x.id === id && x.who === 'typing' && x.next ? x.next : x)));
  }

  function stop() {
    request.current++;
    setSending(false);
    // An answer that is already in (its steps still folding) stays; the one still being worked on stops.
    setTurns((t) => [...t.flatMap((x) => (x.who === 'typing' ? (x.next ? [x.next] : []) : [x])), { id: nextId++, who: 'stopped' }]);
  }

  function suggestion(s: string) {
    if (s === 'Explain a topic') {
      setText('Explain ');
      input.current?.focus();
      return;
    }
    // The second is how the server's own chips said it.
    if (s === 'Add an exam' || s === 'Add a test') {
      openAgent({ name: 'examAdd' });
      return;
    }
    if (s === 'Open Study') {
      closeAgent(true);
      setActiveTab('study');
      return;
    }
    if (s === 'Add syllabus') {
      closeAgent(true);
      openPack({ name: 'syllabus' });
      return;
    }
    void send(s);
  }

  /** "Move Lab record to " in the box, for the student to say when. */
  function move(title: string) {
    setText(`Move ${title} to `.slice(0, MAX_CHARS));
    input.current?.focus();
  }

  async function quizSlips() {
    const slips = day?.slips;
    if (!slips || quizBusy.current) return;
    quizBusy.current = true;
    try {
      const questions = await loadSlipQuestions(slips.questionIds);
      if (questions.length) playQuiz({ title: slips.topic ?? 'Mistakes', questions });
    } catch {
      // Stays on Ask; the bar can be tapped again.
    } finally {
      quizBusy.current = false;
    }
  }

  function changed(c: AgentChange) {
    // Home's card follows the newest change the student made here.
    if (c.status === 'applied') showAgentNotice(c);
    else clearAgentNotice(c.id);
  }

  const empty = turns.length === 0;
  const canSend = !!text.trim();
  // Your day once it has loaded with something in it; the orb when it has nothing.
  const showDay = empty && hasYourDay(day);
  const showOrb = empty && day !== null && !showDay;

  return (
    <KeyboardAvoider style={styles.screen}>
      {showOrb ? <Glow /> : null}
      <View style={[styles.topb, { paddingTop: insets.top + 16 }]}>
        <CircleButton label="Back" onPress={() => closeAgent()}>
          <Glyph name="back" size={22} strokeWidth={2.2} />
        </CircleButton>
        <View style={styles.pill}>
          <AgentMark size={28} radius={14} icon={15} />
          <Text style={styles.title} accessibilityRole="header">
            Ask CapBuddy
          </Text>
        </View>
        {/* The talk is kept while the app is open but no list of earlier talks is stored, so no history button. */}
        <View style={styles.spacer} />
      </View>

      {showDay && day ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.day}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.date}>{dayLine()}</Text>
          <Text style={styles.hi}>{firstName ? `Hi ${firstName}` : 'Hi there'}</Text>
          <View style={styles.dayCards}>
            <YourDay
              day={day}
              onExplain={(topic) => void send(`Explain ${topic}`)}
              onPlan={(examId) => openAgent({ name: 'exam', examId })}
              onMove={move}
              onQuiz={() => void quizSlips()}
            />
          </View>
        </ScrollView>
      ) : empty && !showOrb ? (
        // Your day is still loading.
        <View style={styles.flex} />
      ) : empty ? (
        <View style={styles.hero} onLayout={(e: LayoutChangeEvent) => setHeroH(e.nativeEvent.layout.height)}>
          {heroH === 0 || heroH >= 350 ? <Orb /> : null}
          {heroH === 0 || heroH >= 72 ? (
            <Text style={[styles.hello, (heroH === 0 || heroH >= 350) && styles.helloGap]}>
              {firstName ? `Hi ${firstName}, what shall\nwe study today?` : 'What shall we\nstudy today?'}
            </Text>
          ) : null}
        </View>
      ) : (
        <ScrollView
          ref={scroll}
          style={styles.flex}
          contentContainerStyle={styles.talk}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        >
          {turns.map((t, i) => {
            if (t.who === 'me') {
              return (
                <RiseIn key={t.id} active={t.id === rise}>
                  <View style={[styles.me, i > 0 && styles.meAfter]}>
                    <Text style={styles.meText}>{t.text}</Text>
                  </View>
                </RiseIn>
              );
            }
            if (t.who === 'typing') {
              return <AskLoader key={t.id} asked={t.asked} stage={t.stage} done={t.done} thought={t.thought} onFolded={() => folded(t.id)} />;
            }
            if (t.who === 'stopped') {
              return (
                <Text key={t.id} style={styles.stopped}>
                  Stopped
                </Text>
              );
            }
            if (t.who === 'error') {
              return (
                <View key={t.id} style={styles.it}>
                  <ErrorLine text={t.text} />
                </View>
              );
            }
            const r = t.result;
            if (notCovered(r)) {
              // Its own chips (e.g. "Which chapters do I have?") stay under the card; with no syllabus, "Add syllabus" too.
              const own = r.type === 'reply' ? r.suggestions.filter((s) => !SUGGESTIONS.includes(s) && !NOT_IN_WORDS.test(s)) : [];
              const more = r.type === 'answer' ? ['Add syllabus'] : own;
              return (
                <View key={t.id} style={styles.replyWrap}>
                  <View style={styles.it}>
                    <Text style={styles.replyText}>{notCoveredLine(r)}</Text>
                    <View style={styles.acts}>
                      <Act
                        label="Snap your notes"
                        glyph="camera"
                        onPress={() => {
                          closeAgent(true);
                          openPack({ name: 'learned' });
                        }}
                      />
                      <Act
                        label="Add a book"
                        glyph="plus"
                        onPress={() => {
                          closeAgent(true);
                          openPack({ name: 'addBook' });
                        }}
                      />
                    </View>
                  </View>
                  {more.length ? (
                    <View style={styles.replySugs}>
                      {more.map((s) => (
                        <Sug key={s} label={s} onPress={() => suggestion(s)} />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            }
            if (r.type === 'explain') {
              return <ExplainCard key={t.id} explain={r.explain} thoughtMs={t.ms} animate={t.id === fresh} onFollowUp={(s) => void send(s)} />;
            }
            if (r.type === 'change') {
              return (
                <ChangeCard
                  key={t.id}
                  change={r.change}
                  onChanged={changed}
                  onSeePlan={(examId) => openAgent({ name: 'exam', examId })}
                  onSeeAll={(c) => openAgent({ name: 'change', change: c })}
                />
              );
            }
            if (r.type === 'answer') {
              const noSyllabus = r.answer.kind === 'syllabus' && r.answer.lines.length === 0;
              return (
                <View key={t.id} style={styles.replyWrap}>
                  <View style={styles.it}>
                    <Text style={styles.answerTitle}>{r.answer.title}</Text>
                    {r.answer.lines.map((line, k) => (
                      <Text key={k} style={styles.answerLine}>
                        {line}
                      </Text>
                    ))}
                  </View>
                  {noSyllabus ? (
                    <View style={styles.replySugs}>
                      <Sug label="Add syllabus" onPress={() => suggestion('Add syllabus')} />
                    </View>
                  ) : null}
                </View>
              );
            }
            // The starter chips sit over the input before the talk starts; never again under a reply.
            const sugs = r.suggestions.filter((s) => !SUGGESTIONS.includes(s) && !NOT_IN_WORDS.test(s));
            return (
              <View key={t.id} style={styles.replyWrap}>
                {r.reply ? (
                  <View style={styles.it}>
                    <WordsIn text={r.reply} style={styles.replyText} animate={t.id === fresh} />
                  </View>
                ) : null}
                {sugs.length ? (
                  <View style={styles.replySugs}>
                    {sugs.map((s) => (
                      <Sug key={s} label={s} onPress={() => suggestion(s)} />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      )}

      {empty ? (
        <ScrollView
          horizontal
          style={styles.chipRow}
          contentContainerStyle={styles.chips}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {SUGGESTIONS.map((s) => (
            <Sug key={s} label={s} icon={<StarterIcon label={s} />} onPress={() => suggestion(s)} />
          ))}
        </ScrollView>
      ) : null}

      <View style={[styles.box, { marginBottom: Math.max(insets.bottom + 12, 28) }]}>
        <View style={styles.field}>
          <Sparkle size={18} color={look.periwinkle} />
          <TextInput
            ref={input}
            value={text}
            onChangeText={setText}
            placeholder="Tell me anything"
            placeholderTextColor={look.soft}
            style={styles.input}
            maxLength={MAX_CHARS}
            returnKeyType="send"
            onSubmitEditing={() => void send(text)}
            submitBehavior="submit"
            accessibilityLabel="Tell me anything"
          />
        </View>
        <View style={styles.tools}>
          <PressScale
            onPress={() => (sending ? stop() : void send(text))}
            disabled={!sending && !canSend}
            accessibilityRole="button"
            accessibilityLabel={sending ? 'Stop' : 'Send'}
            accessibilityState={{ disabled: !sending && !canSend }}
            style={[styles.send, !sending && !canSend && styles.sendOff]}
          >
            <LinearGradient colors={sending || canSend ? gradients.purpleDeep : A.sendOff} style={styles.sendFill}>
              <SendStop sending={sending} arrow={<Glyph name="up" size={20} color="#fff" strokeWidth={2.4} />} square={<StopMark />} />
            </LinearGradient>
          </PressScale>
        </View>
      </View>
    </KeyboardAvoider>
  );
}

/** `.v-askbg`: a soft periwinkle glow behind the orb. */
function Glow() {
  return (
    <View style={styles.glow} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="ask-glow" cx="50%" cy="36%" rx="80%" ry="60%" fx="50%" fy="36%">
            <Stop offset="0" stopColor={look.periwinkle} stopOpacity={0.2} />
            <Stop offset="0.48" stopColor={look.periwinkle} stopOpacity={0.07} />
            <Stop offset="0.76" stopColor={colors.bg} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#ask-glow)" />
      </Svg>
    </View>
  );
}

/** `.v-orb`: the gradient circle with its sparkle, two faint rings and a small sun sparkle; it pops in once. */
function Orb() {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    const anim = Animated.timing(v, { toValue: 1, duration: reduce ? 150 : 600, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [reduce, v]);
  const scale = reduce ? 1 : v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });
  return (
    <Animated.View
      style={[styles.orbBox, { opacity: v, transform: [{ scale }] }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.ring, styles.ringFar]} />
      <View style={[styles.ring, styles.ringNear]} />
      <View style={styles.orb}>
        <LinearGradient colors={[A.orbTop, look.periwinkle, A.orbEnd]} locations={[0, 0.55, 1]} style={styles.orbFill}>
          <Sparkle size={58} color="#FFFFFF" />
        </LinearGradient>
        <View style={styles.orbSun}>
          <Sparkle size={22} />
        </View>
      </View>
    </Animated.View>
  );
}

const STARTER: Record<string, { color: string; d: string; dot?: boolean }> = {
  "What's due?": {
    color: '#4A86E0',
    d: 'M6.5 5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4.5 9.5h15M8.5 3v4M15.5 3v4',
  },
  'Explain a topic': {
    color: '#20A875',
    d: 'M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13',
  },
  'Add an exam': { color: '#E46A9A', d: 'M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5zM14.5 6.5l3 3' },
  'I missed class': {
    color: '#D98A1E',
    d: 'M6.5 5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4.5 9.5h15M8.5 3v4M15.5 3v4M10 13l4 4M14 13l-4 4',
  },
  'Free time today': { color: '#5A5FD6', d: 'M12 7.5V12l3 2', dot: true },
};

function StarterIcon({ label }: { label: string }) {
  const it = STARTER[label];
  if (!it) return null;
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      {it.dot ? <Circle cx={12} cy={12} r={8.5} stroke={it.color} strokeWidth={2} /> : null}
      <Path d={it.d} stroke={it.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** `.n-act`: a lavender pill under a reply that opens another screen. */
function Act({ label, glyph, onPress }: { label: string; glyph: 'camera' | 'plus'; onPress: () => void }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.act}>
      <Glyph name={glyph} size={16} color={A.actInk} strokeWidth={glyph === 'plus' ? 2.4 : 2} />
      <Text style={styles.actText}>{label}</Text>
    </PressScale>
  );
}

function Sug({ label, icon, onPress }: { label: string; icon?: ReactNode; onPress: () => void }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.sug, icon ? styles.sugIcon : null]}>
      {icon}
      <Text style={styles.sugText}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
  },
  glow: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 600,
  },
  topb: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    minHeight: 44,
  },
  pill: {
    height: 40,
    paddingLeft: 6,
    paddingRight: 16,
    borderRadius: 20,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    boxShadow: '0 6px 18px rgba(28,22,51,0.08), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  title: {
    fontFamily: F.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  spacer: {
    width: 44,
  },
  day: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  date: {
    fontFamily: F.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
    marginTop: 18,
  },
  hi: {
    fontFamily: F.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.5,
    color: colors.ink,
    marginTop: 2,
  },
  dayCards: {
    marginTop: 16,
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  orbBox: {
    width: 256,
    height: 256,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 1,
  },
  ringFar: {
    width: 256,
    height: 256,
    borderRadius: 128,
    borderColor: A.ringFar,
  },
  ringNear: {
    width: 192,
    height: 192,
    borderRadius: 96,
    borderColor: A.ringNear,
  },
  orb: {
    width: 136,
    height: 136,
    borderRadius: 68,
    boxShadow: '0 26px 52px rgba(107,99,229,0.30)',
  },
  orbFill: {
    flex: 1,
    borderRadius: 68,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.4)',
  },
  orbSun: {
    position: 'absolute',
    right: -4,
    top: -8,
  },
  hello: {
    fontFamily: F.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.5,
    color: colors.ink,
    textAlign: 'center',
  },
  helloGap: {
    marginTop: 16,
  },
  talk: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 16,
    gap: 10,
  },
  me: {
    alignSelf: 'flex-end',
    maxWidth: 262,
    backgroundColor: look.periwinkle,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomRightRadius: 6,
    borderBottomLeftRadius: 22,
    paddingVertical: 11,
    paddingHorizontal: 15,
  },
  meAfter: {
    marginTop: 6,
  },
  meText: {
    fontFamily: F.medium,
    fontSize: 15,
    lineHeight: 21,
    color: '#fff',
  },
  it: {
    alignSelf: 'flex-start',
    maxWidth: 300,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
    borderBottomLeftRadius: 6,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 4,
  },
  replyWrap: {
    gap: 8,
  },
  replyText: {
    fontFamily: F.medium,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  acts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  act: {
    height: 44,
    paddingLeft: 11,
    paddingRight: 14,
    borderRadius: 22,
    backgroundColor: colors.purpleSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actText: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 18,
    color: A.actInk,
  },
  replySugs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  answerTitle: {
    fontFamily: F.medium,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.ink,
    marginBottom: 2,
  },
  stopped: {
    alignSelf: 'flex-start',
    fontFamily: F.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    paddingLeft: 2,
  },
  answerLine: {
    fontFamily: F.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.muted,
  },
  chipRow: {
    flexGrow: 0,
  },
  chips: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  sug: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: `0 0 0 1px ${A.chipLine}`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  sugIcon: {
    paddingLeft: 12,
  },
  sugText: {
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  box: {
    marginHorizontal: 16,
    minHeight: 116,
    borderRadius: 28,
    backgroundColor: colors.surface,
    boxShadow: '0 14px 34px rgba(40,36,96,0.10), 0 0 0 0.5px rgba(17,17,17,0.06)',
    paddingTop: 6,
    paddingRight: 10,
    paddingBottom: 10,
    paddingLeft: 18,
    justifyContent: 'space-between',
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    fontFamily: F.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
    paddingVertical: 10,
  },
  tools: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  send: {
    width: 52,
    height: 52,
    borderRadius: 26,
    boxShadow: '0 8px 16px rgba(88,54,214,0.3)',
  },
  sendOff: {
    boxShadow: 'none',
  },
  sendFill: {
    flex: 1,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
