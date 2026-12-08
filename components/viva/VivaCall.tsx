import { MutableRefObject, ReactNode, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Animated, AppState, Easing, Linking, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useKeepAwake } from 'expo-keep-awake';
import Svg, { Circle } from 'react-native-svg';
import { ConfirmDialog } from '../ConfirmDialog';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { font, Glyph, PlayMark } from '../study/ui';
import {
  askForMic,
  canListen,
  canRecord,
  createListener,
  deleteRecordings,
  ListenProblem,
  Listener,
  speak,
  Speaking,
  stopSpeaking,
  vivaLanguage,
  warmVoice,
} from '../../lib/voice';
import { CallAnswer, callStep, isLive, lineFor, questionAt, saidAnything, startCall, Turn, wordCount } from '../../state/vivaCall';
import { vivaApi, VivaQuestion } from '../../state/viva';
import { colors, look } from '../../theme';
import { HangUp, VGlyph } from './vivaGlyphs';
import { useRecordScreen } from '../../state/appEvents';

/**
 * The viva call (boards VivaCall, VivaCallYou, VivaCallFollow, approved
 * 8 Dec): the cap asks out loud, the student answers out loud, one
 * follow-up per question built on what they said; no marks during the call.
 * The steps are state/vivaCall; the voice is lib/voice (the phone's own,
 * free). VivaCallView draws one moment of it (the preview draws it alone).
 */

/** The result screen's ground (QuizResult `m.ground`). */
const GROUND = ['#6C80F6', '#7479EE', '#7A70E9'] as const;

const CAP = {
  talk: require('../../assets/viva/talk.webp'),
  listen: require('../../assets/viva/listen.webp'),
  follow: require('../../assets/viva/follow.webp'),
};
/** The cap pictures are 562 × 340 (2x), the cap centred. */
const CAP_W = 281;
const CAP_H = 170;
const RING_BOX = 340;
const METER_BARS = 34;

/** Words, then this long quiet: the answer is over. */
const QUIET_END_MS = 8_000;
/** No words at all this long: "Take your time." */
const NUDGE_MS = 12_000;
/** Still none this long after it: on to the next one. */
const SKIP_AFTER_NUDGE_MS = 20_000;
const MAX_ANSWER_MS = 90_000;
const MAX_FOLLOW_MS = 60_000;
/** The words card shows the end of a long answer. */
const WORDS_SHOWN = 190;

export type VivaRecording = { uri: string; ms: number | null };

export type CallOver = { answers: CallAnswer[]; durationMs: number; endedEarly: boolean };

/* ------------------------------------------------------------------ */
/* One moment of the call                                              */
/* ------------------------------------------------------------------ */

export type CallFace = 'talk' | 'listen' | 'follow';
export type ChipIcon = 'speaker' | 'follow' | 'live' | 'pause' | 'mic' | null;

export type CallProblem = { text: string; action: { label: string; onPress: () => void } | null };

type ViewProps = {
  topInset: number;
  bottomInset: number;
  title: string;
  clock: string;
  face: CallFace;
  /** The cap is speaking (the rings move). */
  talking: boolean;
  /** Your turn: the cap moves back. */
  small: boolean;
  chip: string;
  chipIcon: ChipIcon;
  /** The cap's words: what it has said, and the words still to come. */
  caption: { said: string; next: string } | null;
  /** Your words: what it has heard, and what it is still hearing. */
  heard: { text: string; pending: string } | null;
  levels: number[];
  problem: CallProblem | null;
  paused: boolean;
  onDone: (() => void) | null;
  onRepeat: (() => void) | null;
  onPause: () => void;
  onEnd: () => void;
};

export function VivaCallView(v: ViewProps) {
  const reduce = useReduceMotion();
  const { height } = useWindowDimensions();
  // Smaller phones: a smaller cap, so the words keep their room.
  const base = height < 740 ? 0.82 : 1;
  return (
    <View style={c.page}>
      <StatusBar style="light" />
      <LinearGradient colors={GROUND} locations={[0, 0.58, 1]} style={StyleSheet.absoluteFill} />

      <View style={[c.top, { paddingTop: v.topInset + 18 }]} accessible accessibilityLabel={`${v.title}, ${v.clock}`}>
        <Text style={c.title} numberOfLines={1}>
          {v.title}
        </Text>
        <Text style={c.clock}>{v.clock}</Text>
      </View>

      <View style={c.middle}>
        <Examiner face={v.face} talking={v.talking && !reduce} small={v.small} base={base} reduce={reduce} />
        <View style={c.state}>
          {v.chipIcon === 'live' ? (
            <View style={c.liveDot} />
          ) : v.chipIcon === 'pause' ? (
            <VGlyph name="pause" size={14} color="#FFFFFF" strokeWidth={2.6} />
          ) : v.chipIcon ? (
            <VGlyph name={v.chipIcon} size={14} color="#FFFFFF" strokeWidth={2.2} />
          ) : null}
          <Text style={c.stateText}>{v.chip}</Text>
        </View>

        {v.problem ? (
          <View style={c.words}>
            <Text style={c.problemText} accessibilityLiveRegion="polite">
              {v.problem.text}
            </Text>
            {v.problem.action ? (
              <PressScale onPress={v.problem.action.onPress} accessibilityRole="button" containerStyle={c.problemActBox} style={c.problemAct}>
                <Text style={c.problemActText}>{v.problem.action.label}</Text>
              </PressScale>
            ) : null}
          </View>
        ) : v.heard ? (
          <View style={c.words}>
            <Text style={c.wordsText} accessibilityLiveRegion="polite">
              {v.heard.text}
              {v.heard.pending ? <Text style={c.wordsNext}>{`${v.heard.text ? ' ' : ''}${v.heard.pending}`}</Text> : null}
              {!v.heard.text && !v.heard.pending ? <Text style={c.wordsNext}>Listening…</Text> : null}
            </Text>
            <View style={c.meter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {v.levels.map((h, i) => (
                <View key={i} style={[c.bar, { height: 4 + Math.round(h * 22), opacity: 0.35 + (0.65 * i) / (v.levels.length - 1) }]} />
              ))}
            </View>
          </View>
        ) : v.caption ? (
          <Text style={c.caption} numberOfLines={7} adjustsFontSizeToFit minimumFontScale={0.72} accessibilityLiveRegion="polite">
            {v.caption.said}
            <Text style={c.captionNext}>{v.caption.next}</Text>
          </Text>
        ) : null}
      </View>

      <View style={[c.bottom, { paddingBottom: v.bottomInset + 24 }]}>
        {v.onDone ? (
          <PressScale onPress={v.onDone} accessibilityRole="button" accessibilityLabel="Done, that is my answer" style={c.done}>
            <Glyph name="check" size={20} color={colors.purple} strokeWidth={2.6} />
            <Text style={c.doneText}>Done</Text>
          </PressScale>
        ) : null}
        <View style={c.controls}>
          <CallButton label="Repeat" a11y="Hear the question again" onPress={v.onRepeat}>
            <VGlyph name="replay" size={24} color="#FFFFFF" strokeWidth={2.1} />
          </CallButton>
          <CallButton label={v.paused ? 'Resume' : 'Pause'} a11y={v.paused ? 'Go on with the viva' : 'Pause the viva'} onPress={v.onPause}>
            {v.paused ? <PlayMark size={20} color="#FFFFFF" /> : <VGlyph name="pause" size={24} color="#FFFFFF" strokeWidth={2.6} />}
          </CallButton>
          <CallButton label="End" a11y="End the call" onPress={v.onEnd} end>
            <HangUp />
          </CallButton>
        </View>
      </View>
    </View>
  );
}

/** The cap on the call: matte rings around it while it talks, one quiet disc while it listens. */
function Examiner({ face, talking, small, base, reduce }: { face: CallFace; talking: boolean; small: boolean; base: number; reduce: boolean }) {
  const target = base * (small ? 0.7 : 1);
  const size = useRef(new Animated.Value(target)).current;
  useEffect(() => {
    if (reduce) {
      size.setValue(target);
      return;
    }
    const a = Animated.timing(size, { toValue: target, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [target, reduce, size]);

  // While it talks, the rings breathe a little.
  const breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!talking) {
      breath.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [talking, breath]);

  const rings: [number, number][] =
    face === 'listen'
      ? [[98, 0.12]]
      : [
          [164, 0.05],
          [131, 0.07],
          [98, 0.1],
        ];
  const box = size.interpolate({ inputRange: [0, 1], outputRange: [0, RING_BOX] });
  return (
    <Animated.View
      style={[e.outer, { width: box, height: box }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[e.inner, { transform: [{ scale: size }] }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) }] }]}>
          <Svg width={RING_BOX} height={RING_BOX}>
            {rings.map(([r, o]) => (
              <Circle key={r} cx={RING_BOX / 2} cy={RING_BOX / 2} r={r} fill="#FFFFFF" opacity={o} />
            ))}
          </Svg>
        </Animated.View>
        <Image source={CAP[face]} style={e.cap} contentFit="contain" transition={140} />
      </Animated.View>
    </Animated.View>
  );
}

function CallButton({
  label,
  a11y,
  end,
  onPress,
  children,
}: {
  label: string;
  a11y: string;
  end?: boolean;
  onPress: (() => void) | null;
  children: ReactNode;
}) {
  const off = !onPress;
  return (
    <View style={[c.callCol, off && c.off]}>
      <PressScale
        onPress={onPress ?? undefined}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityState={{ disabled: off }}
        to={0.94}
        style={[c.callBtn, end && c.callEnd]}
      >
        {children}
      </PressScale>
      <Text style={c.callLabel}>{label}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* The call                                                            */
/* ------------------------------------------------------------------ */

type Problem = ListenProblem | 'denied' | 'blocked';

/** "0:41", "12:05" */
export function clockText(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${m}:${String(seconds % 60).padStart(2, '0')}`;
}

/** What's left of the line to say: whole words, so the caption never splits one. */
function splitAt(line: string, chars: number): { said: string; next: string } {
  if (chars >= line.length) return { said: line, next: '' };
  if (chars <= 0) return { said: '', next: line };
  const end = line.indexOf(' ', chars);
  const at = end < 0 ? line.length : end;
  return { said: line.slice(0, at), next: line.slice(at) };
}

/** The end of a long answer, from a word. */
function tail(text: string, pending: string): { text: string; pending: string } {
  const room = WORDS_SHOWN - pending.length;
  if (text.length <= room) return { text, pending };
  const cut = text.slice(text.length - Math.max(40, room));
  const sp = cut.indexOf(' ');
  return { text: `…${sp >= 0 ? cut.slice(sp + 1) : cut}`, pending };
}

type Props = {
  topInset: number;
  bottomInset: number;
  /** "Brachial plexus · Axilla": the header says "… · Viva"; the cap says the topics. */
  title: string;
  questions: VivaQuestion[];
  /** The answers' recordings, kept by the flow (it deletes them when it closes). */
  recordings: MutableRefObject<(VivaRecording | null)[]>;
  /** Hardware back: the screen's own End. */
  backRef: MutableRefObject<(() => void) | null>;
  onOver: (over: CallOver) => void;
  /** Ended with nothing said: back to the prep. */
  onLeave: () => void;
};

export function VivaCall({ topInset, bottomInset, title, questions, recordings, backRef, onOver, onLeave }: Props) {
  useRecordScreen('viva:call');
  useKeepAwake();
  const [s, dispatch] = useReducer(callStep, questions.length, startCall);
  const sRef = useRef(s);
  sRef.current = s;
  const prompts = useMemo(() => questions.map((q) => q.prompt), [questions]);
  const lang = useMemo(() => vivaLanguage(prompts.join(' ')), [prompts]);

  const [caption, setCaption] = useState<{ line: string; chars: number } | null>(null);
  const [heard, setHeard] = useState({ text: '', pending: '' });
  const [levels, setLevels] = useState<number[]>(() => Array(METER_BARS).fill(0));
  const [problem, setProblem] = useState<Problem | null>(null);
  const [seconds, setSeconds] = useState(0);
  /** The cap's voice is on (the rings move). */
  const [voiceOn, setVoiceOn] = useState(false);

  const speaking = useRef<Speaking | null>(null);
  const listener = useRef<Listener | null>(null);
  const listenKey = useRef('');
  const words = useRef(0);
  const lastWordsAt = useRef(0);
  const turnStart = useRef(0);
  const finishing = useRef(false);
  const recTurn = useRef<{ q: number; turn: Turn } | null>(null);
  const followAsked = useRef(new Set<number>());
  const reported = useRef(false);
  const alive = useRef(true);

  const live = isLive(s) && !problem;

  /* ------------------------- connecting ------------------------- */

  const connect = useCallback(async () => {
    setProblem(null);
    warmVoice('en-IN');
    warmVoice(lang);
    if (!canListen()) return setProblem('unavailable');
    const access = await askForMic();
    if (!alive.current) return;
    if (access !== 'granted') return setProblem(access);
    if (!listener.current) {
      listener.current = createListener({
        lang,
        hints: () => {
          const q = questionAt(sRef.current.phase);
          return q === null ? [] : (questions[q]?.keyTerms ?? []);
        },
        record: canRecord(),
        onText: (text, pending) => {
          const n = wordCount(text);
          if (n > words.current) {
            words.current = n;
            lastWordsAt.current = Date.now();
          }
          setHeard({ text, pending });
          if (sRef.current.phase.at === 'listen') dispatch({ type: 'heard', text });
        },
        onLevel: (v) => setLevels((l) => [...l.slice(1), v]),
        onRecording: (uri, ms) => {
          // The longest stretch of each answer is kept for "Your answer"; the rest go at once.
          const t = recTurn.current;
          if (!t || t.turn !== 'answer') return deleteRecordings([uri]);
          const cur = recordings.current[t.q] ?? null;
          if (!cur || (ms ?? 0) > (cur.ms ?? 0)) {
            if (cur) deleteRecordings([cur.uri]);
            recordings.current[t.q] = { uri, ms };
          } else deleteRecordings([uri]);
        },
        onProblem: (p) => setProblem(p),
      });
    }
    if (sRef.current.phase.at === 'connecting') dispatch({ type: 'ready' });
  }, [lang, questions, recordings]);

  useEffect(() => {
    void connect();
    return () => {
      alive.current = false;
      speaking.current?.stop();
      listener.current?.dispose();
      stopSpeaking();
    };
    // Once: the call connects when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Away from the app: the call waits. Back from Settings with the microphone on: it connects.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') {
        if (isLive(sRef.current)) dispatch({ type: 'pause' });
      } else if (problem === 'blocked' || problem === 'mic') void connect();
    });
    return () => sub.remove();
  }, [problem, connect]);

  /* ------------------------- each step ------------------------- */

  const finishTurn = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    const text = (await listener.current?.stop()) ?? '';
    dispatch({ type: 'done', text });
  }, []);

  useEffect(() => {
    speaking.current?.stop();
    speaking.current = null;
    setVoiceOn(false);
    if (!live) {
      listener.current?.pause();
      return;
    }
    const p = s.phase;
    if (p.at === 'connecting' || p.at === 'over') return;

    if (p.at === 'listen') {
      const key = `${p.q}:${p.turn}`;
      if (listenKey.current !== key) {
        // A new turn: new words. (Repeat, Pause and Keep going come back to the same turn, words kept.)
        listenKey.current = key;
        listener.current?.reset();
        setHeard({ text: '', pending: '' });
        words.current = 0;
      }
      setCaption(null);
      turnStart.current = Date.now();
      lastWordsAt.current = Date.now();
      finishing.current = false;
      recTurn.current = { q: p.q, turn: p.turn };
      listener.current?.start();
      return;
    }

    // The cap speaks. Never while the microphone is on.
    listener.current?.pause();
    const line = lineFor(s, prompts, title) ?? '';
    setCaption({ line, chars: 0 });
    if (p.at === 'thinking' && !followAsked.current.has(p.q)) {
      followAsked.current.add(p.q);
      const said = s.answers[p.q]?.said ?? '';
      if (wordCount(said) < 4) dispatch({ type: 'followUp', text: null });
      else void vivaApi.follow(questions[p.q], said).then((text) => dispatch({ type: 'followUp', text: text || null }));
    }
    const beat = s.beat;
    setVoiceOn(true);
    speaking.current = speak(line, {
      lang: p.at === 'ask' || p.at === 'askFollow' ? vivaLanguage(line) : 'en-IN',
      onProgress: (chars) => setCaption({ line, chars }),
      onDone: () => {
        setVoiceOn(false);
        if (sRef.current.beat === beat && isLive(sRef.current)) dispatch({ type: 'spoken' });
      },
    });
    // Runs once per step (beat) and again when the call goes on after a pause.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.beat, live]);

  // Your turn: quiet after words ends it; no words at all gets "Take your time.", then the next question.
  useEffect(() => {
    const p = s.phase;
    if (!live || p.at !== 'listen') return;
    const max = p.turn === 'answer' ? MAX_ANSWER_MS : MAX_FOLLOW_MS;
    const t = setInterval(() => {
      const now = Date.now();
      const since = now - turnStart.current;
      if (words.current > 0) {
        if (now - lastWordsAt.current >= QUIET_END_MS || since >= max) void finishTurn();
      } else if (!sRef.current.nudged && since >= NUDGE_MS) dispatch({ type: 'silent' });
      else if (sRef.current.nudged && since >= SKIP_AFTER_NUDGE_MS) dispatch({ type: 'skip' });
    }, 400);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.beat, live]);

  // The call's clock (it stops while the call waits).
  const counting = live && s.phase.at !== 'connecting';
  useEffect(() => {
    if (!counting) return;
    const t = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [counting]);

  // The end: the marks come after the call.
  useEffect(() => {
    if (s.phase.at !== 'over' || reported.current) return;
    reported.current = true;
    speaking.current?.stop();
    void (async () => {
      await listener.current?.stop();
      const st = sRef.current;
      if (st.endedEarly && !saidAnything(st)) return onLeave();
      onOver({ answers: st.answers, durationMs: seconds * 1000, endedEarly: st.endedEarly });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase.at]);

  useEffect(() => {
    backRef.current = () => dispatch({ type: sRef.current.ending ? 'keepGoing' : 'end' });
    return () => {
      backRef.current = null;
    };
  }, [backRef]);

  /* ------------------------- drawing ------------------------- */

  const p = s.phase;
  const q = questionAt(p);
  const listening = p.at === 'listen' && !problem;
  const speakingNow = live && voiceOn && !listening;

  let chip = `Question ${(q ?? 0) + 1} of ${s.n}`;
  let chipIcon: ChipIcon = 'speaker';
  if (problem) {
    chip = 'Microphone';
    chipIcon = 'mic';
  } else if (s.paused) {
    chip = 'Paused';
    chipIcon = 'pause';
  } else if (p.at === 'connecting') {
    chip = 'Calling';
    chipIcon = null;
  } else if (p.at === 'greet') chip = s.n === 1 ? '1 question' : `${s.n} questions`;
  else if (p.at === 'listen' || p.at === 'nudge') {
    chip = 'Your turn';
    chipIcon = p.at === 'listen' ? 'live' : 'speaker';
  } else if (p.at === 'askFollow') {
    chip = 'Follow-up';
    chipIcon = 'follow';
  } else if (p.at === 'close' || p.at === 'over') chip = 'All done';

  // Between lines ("Okay." said, the follow-up still coming) the cap listens.
  const face: CallFace = p.at === 'askFollow' && live ? 'follow' : speakingNow ? 'talk' : 'listen';

  let problemView: CallProblem | null = null;
  if (problem === 'denied') {
    problemView = { text: 'GroupMate needs the microphone to hear your answers.', action: { label: 'Allow microphone', onPress: () => void connect() } };
  } else if (problem === 'blocked' || problem === 'mic') {
    problemView = { text: 'Turn on the microphone for GroupMate in Settings.', action: { label: 'Open settings', onPress: () => void Linking.openSettings() } };
  } else if (problem === 'network') {
    problemView = { text: "Couldn't hear you. Check your internet.", action: { label: 'Try again', onPress: () => setProblem(null) } };
  } else if (problem === 'language') {
    problemView = { text: "This phone can't listen in this language yet.", action: null };
  } else if (problem === 'unavailable') {
    problemView = { text: "This phone can't listen to answers. Update the Google app, then try again.", action: { label: 'Try again', onPress: () => void connect() } };
  }

  const canRepeat = !problem && !s.paused && (p.at === 'ask' || p.at === 'askFollow' || p.at === 'listen' || p.at === 'nudge');
  const said = saidAnything(s);

  return (
    <>
      <VivaCallView
        topInset={topInset}
        bottomInset={bottomInset}
        title={`${title} · Viva`}
        clock={clockText(seconds)}
        face={face}
        talking={speakingNow}
        small={listening && !s.paused}
        chip={chip}
        chipIcon={chipIcon}
        caption={!s.paused && !listening && caption ? splitAt(caption.line, caption.chars) : null}
        heard={!s.paused && listening ? tail(heard.text, heard.pending) : null}
        levels={levels}
        problem={problemView}
        paused={s.paused}
        onDone={listening && !s.paused ? () => void finishTurn() : null}
        onRepeat={canRepeat ? () => dispatch({ type: 'repeat' }) : null}
        onPause={() => dispatch({ type: s.paused ? 'resume' : 'pause' })}
        onEnd={() => dispatch({ type: 'end' })}
      />
      <ConfirmDialog
        visible={s.ending}
        title="End the viva?"
        confirmLabel={said ? 'Mark my answers' : 'End the call'}
        cancelLabel="Keep going"
        onConfirm={() => dispatch({ type: 'endNow' })}
        onCancel={() => dispatch({ type: 'keepGoing' })}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Styles (boards VivaCall …; QuizResult's top, chip and ground)        */
/* ------------------------------------------------------------------ */

const e = StyleSheet.create({
  outer: { alignItems: 'center', justifyContent: 'center' },
  inner: { width: RING_BOX, height: RING_BOX },
  cap: { position: 'absolute', width: CAP_W, height: CAP_H, left: (RING_BOX - CAP_W) / 2, top: (RING_BOX - CAP_H) / 2 },
});

const c = StyleSheet.create({
  page: { flex: 1, backgroundColor: look.periwinkle, overflow: 'hidden' },
  top: { alignItems: 'center', paddingHorizontal: 64, gap: 2 },
  title: { fontFamily: font.semiBold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  clock: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.8)', fontVariant: ['tabular-nums'] },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 8 },
  state: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  stateText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  caption: {
    marginTop: 20,
    paddingHorizontal: 30,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 22,
    lineHeight: 30,
    letterSpacing: -0.2,
    color: '#FFFFFF',
    textShadowColor: 'rgba(30,20,120,0.16)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  captionNext: { color: 'rgba(255,255,255,0.42)' },
  words: {
    alignSelf: 'stretch',
    marginTop: 16,
    marginHorizontal: 20,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 14px 30px rgba(30,20,120,0.18)',
  },
  wordsText: { fontFamily: font.regular, fontSize: 17, lineHeight: 26, color: colors.ink },
  wordsNext: { color: look.soft },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 28, marginTop: 12 },
  bar: { width: 3, borderRadius: 1.5, backgroundColor: look.skyInk },
  problemText: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.ink },
  problemActBox: { alignSelf: 'flex-start', marginTop: 12 },
  problemAct: { height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.purpleSoft, justifyContent: 'center' },
  problemActText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.purple },
  bottom: { paddingHorizontal: 20, gap: 22 },
  done: {
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    boxShadow: '0 12px 24px rgba(30,20,120,0.16)',
  },
  doneText: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: colors.purple },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 30 },
  callCol: { width: 72, alignItems: 'center', gap: 8 },
  off: { opacity: 0.45 },
  callBtn: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  callEnd: { backgroundColor: look.navy, boxShadow: '0 10px 22px rgba(20,16,80,0.28)' },
  callLabel: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: 'rgba(255,255,255,0.9)' },
});
