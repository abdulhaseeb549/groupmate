import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { ChangeCard } from '../components/agent/ChangeCard';
import { AskLoader, ExplainCard, NOT_IN_WORDS, StopMark } from '../components/agent/ExplainCard';
import { AgentMark, CircleButton, ErrorLine, F, Glyph } from '../components/agent/parts';
import { PressScale } from '../components/home/homeMotion';
import { useNavigation } from '../state/NavigationProvider';
import { AgentChange, askAgent, AskResult, clearAgentNotice, showAgentNotice } from '../state/studyAgent';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors, gradients, look } from '../theme';

type Turn =
  | { id: number; who: 'me'; text: string }
  | { id: number; who: 'agent'; result: AskResult; ms: number }
  | { id: number; who: 'error'; text: string }
  | { id: number; who: 'stopped' }
  | { id: number; who: 'typing' };

const SUGGESTIONS = ["What's due?", 'Explain a topic', 'Add a test', 'I missed class', 'Free time today'];
const MAX_CHARS = 300;

/** Kept for the app session, so stepping out to an exam and back keeps the talk. */
let saved: Turn[] = [];
let nextId = 1;
/** The last subject question explained, sent along so "Simpler, please" knows what it follows. */
let lastExplained: { question: string; followUps: string[] } | null = null;

/**
 * Board AAsk: the ask box. The student says what changed ("Physics test on
 * Monday, units 1 to 3", "I'm free only after 9 tonight"); the agent makes
 * the change and shows it as a card with Undo. Since 6 Dec it also explains
 * a subject question (ExplainCard: formula panel, steps, answer box,
 * definition, key words, exam tip); it still never writes work to hand in.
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

export function AskScreen() {
  const insets = useSafeAreaInsets();
  const { closeAgent, openAgent, openPack, setActiveTab } = useNavigation();
  const [turns, setTurns] = useState<Turn[]>(saved);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  // Only the answer that just arrived comes in part by part.
  const [fresh, setFresh] = useState<number | null>(null);
  const scroll = useRef<ScrollView>(null);
  const input = useRef<TextInput>(null);
  // Bumped by Stop: an answer for an older request is dropped.
  const request = useRef(0);
  useHardwareBackHandler(() => closeAgent());

  useEffect(() => {
    saved = turns.filter((t) => t.who !== 'typing');
  }, [turns]);

  async function send(raw: string) {
    const said = raw.trim().slice(0, MAX_CHARS);
    if (!said || sending) return;
    setText('');
    setSending(true);
    const mine = ++request.current;
    const t0 = Date.now();
    const talk = lastTalk(turns);
    setTurns((t) => [...t, { id: nextId++, who: 'me', text: said }, { id: nextId++, who: 'typing' }]);
    const { result, error } = await askAgent(said, lastExplained?.question, talk);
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
    setFresh(id);
    setTurns((t) => {
      const rest = t.filter((x) => x.who !== 'typing');
      if (error || !result) return [...rest, { id, who: 'error', text: error?.message ?? "Couldn't reach GroupMate. Try again." }];
      return [...rest, { id, who: 'agent', result, ms: Date.now() - t0 }];
    });
    if (result?.type === 'change' && result.change.status === 'applied') showAgentNotice(result.change);
  }

  function stop() {
    request.current++;
    setSending(false);
    setTurns((t) => [...t.filter((x) => x.who !== 'typing'), { id: nextId++, who: 'stopped' }]);
  }

  function suggestion(s: string) {
    if (s === 'Explain a topic') {
      setText('Explain ');
      input.current?.focus();
      return;
    }
    if (s === 'Add a test') {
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

  function changed(c: AgentChange) {
    // Home's card follows the newest change the student made here.
    if (c.status === 'applied') showAgentNotice(c);
    else clearAgentNotice(c.id);
  }

  return (
    <KeyboardAvoider style={styles.screen}>
      <View style={[styles.topb, { paddingTop: insets.top + 20 }]}>
        <CircleButton label="Back" onPress={() => closeAgent()}>
          <Glyph name="back" size={20} strokeWidth={2.2} />
        </CircleButton>
        <View style={styles.titleRow}>
          <AgentMark />
          <Text style={styles.title} accessibilityRole="header">
            Ask GroupMate
          </Text>
        </View>
        <View style={styles.spacer} />
      </View>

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
              <View key={t.id} style={[styles.me, i > 0 && styles.meAfter]}>
                <Text style={styles.meText}>{t.text}</Text>
              </View>
            );
          }
          if (t.who === 'typing') return <AskLoader key={t.id} />;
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
          // The starter chips sit under the input before the talk starts; never again under a reply.
          const sugs = r.suggestions.filter((s) => !SUGGESTIONS.includes(s) && !NOT_IN_WORDS.test(s));
          return (
            <View key={t.id} style={styles.replyWrap}>
              {r.reply ? (
                <View style={styles.it}>
                  <Text style={styles.replyText}>{r.reply}</Text>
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

      {turns.length === 0 ? (
        <ScrollView
          horizontal
          style={styles.sugRow}
          contentContainerStyle={styles.sugs}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {SUGGESTIONS.map((s) => (
            <Sug key={s} label={s} onPress={() => suggestion(s)} />
          ))}
        </ScrollView>
      ) : null}

      <View style={[styles.bar, { marginBottom: Math.max(insets.bottom, 0) + 24 }]}>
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
        <PressScale
          onPress={() => (sending ? stop() : void send(text))}
          disabled={!sending && !text.trim()}
          accessibilityRole="button"
          accessibilityLabel={sending ? 'Stop' : 'Send'}
          accessibilityState={{ disabled: !sending && !text.trim() }}
          style={[styles.send, !sending && !text.trim() && styles.sendOff]}
        >
          <LinearGradient colors={gradients.purpleDeep} style={styles.sendFill}>
            {sending ? <StopMark spinning /> : <Glyph name="up" size={20} color="#fff" strokeWidth={2.4} />}
          </LinearGradient>
        </PressScale>
      </View>
    </KeyboardAvoider>
  );
}

function Sug({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.sug}>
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
  topb: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    minHeight: 44,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  sugRow: {
    flexGrow: 0,
  },
  sugs: {
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
    paddingTop: 4,
  },
  sug: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1), 0 4px 10px rgba(28,22,51,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sugText: {
    fontFamily: F.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.ink,
  },
  bar: {
    marginHorizontal: 16,
    height: 62,
    borderRadius: 31,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 20,
    paddingRight: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.85)',
    boxShadow: '0 12px 32px rgba(28,22,51,0.13)',
  },
  input: {
    flex: 1,
    fontFamily: F.regular,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 10,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    boxShadow: '0 8px 16px rgba(88,54,214,0.3)',
  },
  sendOff: {
    opacity: 0.5,
  },
  sendFill: {
    flex: 1,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
