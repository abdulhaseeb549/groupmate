import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { Explain, ExplainBlock } from '../../state/studyAgent';
import { colors, look } from '../../theme';
import { F, Glyph, Sparkle } from './parts';

/**
 * A subject question explained in the ask box (6 Dec; preview boards in
 * GroupMate design/motion/ai-answers.html and ai-motion.html):
 *   formula  its own grey panel, never inside a sentence
 *   step     numbered working lines joined by a thin rule
 *   answer   the final value with its unit, in a mint box
 *   definition  the exam wording in its own card
 *   tip / mistake  one amber line
 * Key words are tinted and underlined; a tap shows their meaning under the
 * block. Parts come in one after another (none under reduce motion).
 */

const PANEL = '#F4F2F8';
const AMBER_INK = colors.yellowText;
/** `.n-src` ink (board LAsk). */
const SRC_INK = '#4A4757';

type Group = { kind: 'steps'; steps: ExplainBlock[] } | { kind: 'one'; block: ExplainBlock };

function groupBlocks(blocks: ExplainBlock[]): Group[] {
  const out: Group[] = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (b.type === 'step' && last?.kind === 'steps') last.steps.push(b);
    else if (b.type === 'step') out.push({ kind: 'steps', steps: [b] });
    else out.push({ kind: 'one', block: b });
  }
  return out;
}

type Seg = { text: string; kw?: string };

/** Splits text at the first place each key word appears (case ignored). */
function segments(text: string, words: string[]): Seg[] {
  const lower = text.toLowerCase();
  const hits: { at: number; end: number; kw: string }[] = [];
  for (const w of words) {
    const at = lower.indexOf(w.toLowerCase());
    if (at < 0) continue;
    const end = at + w.length;
    if (hits.some((h) => at < h.end && end > h.at)) continue;
    hits.push({ at, end, kw: w });
  }
  hits.sort((a, b) => a.at - b.at);
  const out: Seg[] = [];
  let i = 0;
  for (const h of hits) {
    if (h.at > i) out.push({ text: text.slice(i, h.at) });
    out.push({ text: text.slice(h.at, h.end), kw: h.kw });
    i = h.end;
  }
  if (i < text.length) out.push({ text: text.slice(i) });
  return out;
}

export function thoughtLabel(ms: number) {
  const s = Math.max(1, Math.round(ms / 1000));
  return `Thought for ${s} second${s === 1 ? '' : 's'}`;
}

/** Follow-ups Ask can't do: it answers in words only. */
export const NOT_IN_WORDS = /diagram|draw|sketch|picture|image|graph|chart|figure|video|photo/i;

export function ExplainCard({
  explain,
  thoughtMs,
  animate,
  onFollowUp,
}: {
  explain: Explain;
  thoughtMs: number;
  /** Only the newest answer comes in; older ones are drawn as they are. */
  animate: boolean;
  onFollowUp: (text: string) => void;
}) {
  const groups = useMemo(() => groupBlocks(explain.blocks), [explain.blocks]);
  const followUps = explain.suggestions.filter((s) => !NOT_IN_WORDS.test(s));
  const words = useMemo(() => explain.keywords.map((k) => k.word), [explain.keywords]);
  // One key word open at a time, shown under the block it was tapped in.
  const [open, setOpen] = useState<{ word: string; at: number } | null>(null);
  const meaning = open ? explain.keywords.find((k) => k.word === open.word)?.meaning : undefined;
  // Each key word is marked once: in the first block that has it.
  const owner = useMemo(() => {
    const m = new Map<string, number>();
    groups.forEach((g, i) => {
      if (g.kind !== 'one' || (g.block.type !== 'text' && g.block.type !== 'definition')) return;
      const low = g.block.text.toLowerCase();
      for (const w of words) if (!m.has(w) && low.includes(w.toLowerCase())) m.set(w, i);
    });
    return m;
  }, [groups, words]);

  const rich = (text: string, i: number, style: object) => {
    const mine = words.filter((w) => owner.get(w) === i);
    return (
      <Text style={style}>
        {segments(text, mine).map((s, k) =>
          s.kw ? (
            <Text
              key={k}
              suppressHighlighting
              accessibilityRole="button"
              accessibilityHint="Shows what it means"
              onPress={() => setOpen((o) => (o?.word === s.kw ? null : { word: s.kw!, at: i }))}
              style={[styles.kw, open?.word === s.kw && styles.kwOn]}
            >
              {s.text}
            </Text>
          ) : (
            s.text
          )
        )}
      </Text>
    );
  };

  const n = groups.length;
  return (
    <View style={styles.wrap}>
      <Reveal index={0} animate={animate}>
        <View style={styles.thought}>
          <Sparkle size={12} color={look.navy} />
          <Text style={styles.thoughtText}>{thoughtLabel(thoughtMs)}</Text>
        </View>
      </Reveal>
      <Reveal index={1} animate={animate}>
        <View style={styles.card}>
          {groups.map((g, i) => (
            <Reveal key={i} index={i + 2} animate={animate}>
              <View style={i > 0 && styles.gap}>
                {g.kind === 'steps' ? <Steps steps={g.steps} /> : <One block={g.block} rich={(t, st) => rich(t, i, st)} />}
                {open && open.at === i && meaning ? (
                  <View style={styles.meaning} accessibilityLiveRegion="polite">
                    <Text style={styles.meaningWord}>{open.word}</Text>
                    <Text style={styles.meaningText}>{meaning}</Text>
                  </View>
                ) : null}
              </View>
            </Reveal>
          ))}
          {explain.source ? (
            <Reveal index={n + 2} animate={animate}>
              <SourceChips sources={[{ kind: 'book', label: [explain.source.book, explain.source.pages].filter(Boolean).join(' ') }]} />
            </Reveal>
          ) : null}
        </View>
      </Reveal>
      {followUps.length ? (
        <Reveal index={n + 3} animate={animate}>
          <View style={styles.follow}>
            {followUps.map((s) => (
              <PressScale key={s} onPress={() => onFollowUp(s)} accessibilityRole="button" accessibilityLabel={s} style={styles.chip}>
                <Text style={styles.chipText}>{s}</Text>
              </PressScale>
            ))}
          </View>
        </Reveal>
      ) : null}
    </View>
  );
}

/**
 * Board LAsk: where an answer came from, as small grey chips under it
 * ("BD Chaurasia p. 52"). Only what the response carries: today that is the
 * student's book (`source`); a notebook chip needs the server to say which
 * day's notes it used, which it doesn't yet.
 */
export function SourceChips({ sources }: { sources: { kind: 'book' | 'notes'; label: string }[] }) {
  if (sources.length === 0) return null;
  return (
    <View style={styles.sources}>
      {sources.map((s) => (
        <View
          key={s.kind + s.label}
          style={styles.src}
          accessible
          accessibilityLabel={s.kind === 'book' ? `From your book: ${s.label}` : `From ${s.label}`}
        >
          <Glyph name={s.kind === 'book' ? 'book' : 'camera'} size={14} color={SRC_INK} strokeWidth={2} />
          <Text style={styles.srcText} numberOfLines={1}>
            {s.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

function One({ block, rich }: { block: ExplainBlock; rich: (text: string, style: object) => React.ReactNode }) {
  switch (block.type) {
    case 'formula':
      return (
        <View style={styles.formula} accessibilityLabel={`Formula: ${block.text}${block.meta ? `. ${block.meta}` : ''}`}>
          <Text style={styles.formulaText}>{block.text}</Text>
          {block.meta ? <Text style={styles.formulaMeta}>{block.meta}</Text> : null}
        </View>
      );
    case 'answer':
      return (
        <View style={styles.answer} accessibilityLabel={`Answer: ${block.text}`}>
          <View style={styles.flex}>
            <Text style={styles.answerLabel}>Answer</Text>
            <Text style={styles.answerValue}>{block.text}</Text>
          </View>
          <View style={styles.tick}>
            <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
              <Path d="m5.5 12.5 4 4 9-9" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
        </View>
      );
    case 'definition':
      return (
        <View style={styles.definition}>
          <Text style={styles.defLabel}>Definition</Text>
          {rich(block.text, styles.defText)}
        </View>
      );
    case 'tip':
    case 'mistake':
      return (
        <View style={styles.tip}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" style={styles.tipIcon}>
            {block.type === 'tip' ? (
              <Path
                d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"
                stroke={AMBER_INK}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <Path d="M12 3.5 2.8 19.5h18.4zM12 10v4.2M12 17h.01" stroke={AMBER_INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            )}
          </Svg>
          <Text style={styles.tipText}>
            <Text style={styles.tipLabel}>{block.type === 'tip' ? 'Exam tip' : 'Common mistake'} · </Text>
            {block.text}
          </Text>
        </View>
      );
    default:
      return <>{rich(block.text, styles.p)}</>;
  }
}

function Steps({ steps }: { steps: ExplainBlock[] }) {
  return (
    <View>
      {steps.map((s, i) => (
        <View key={i} style={[styles.step, i < steps.length - 1 && styles.stepGap]} accessible accessibilityLabel={`Step ${i + 1}. ${s.label}. ${s.text}`}>
          {i < steps.length - 1 ? <View style={styles.rule} /> : null}
          <View style={styles.num}>
            <Text style={styles.numText}>{i + 1}</Text>
          </View>
          <View style={styles.flex}>
            {s.label ? <Text style={styles.stepLabel}>{s.label}</Text> : null}
            <Text style={styles.stepMath}>{s.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Fades a part up into place, one after another. */
function Reveal({ index, animate, children }: { index: number; animate: boolean; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const still = !animate || reduce;
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    const a = Animated.timing(v, { toValue: 1, duration: 340, delay: index * 90, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [still, index, v]);
  if (still) return <>{children}</>;
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

/**
 * While the agent works: a 3×3 dot wave, "Thinking" breathing, and a live
 * timer, so the wait reads as work (board AAsk, motion preview step 1).
 */
export function AskLoader() {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setMs(Date.now() - t0), 100);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (reduce) return;
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1050, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [reduce, v, pulse]);
  return (
    <View style={styles.loader} accessible accessibilityRole="progressbar" accessibilityLabel="Thinking">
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
                  : { opacity: v.interpolate({ inputRange: [0, d, d + 0.28, d + 0.6, 1], outputRange: [0.15, 0.15, 1, 0.15, 0.15], extrapolate: 'clamp' }) },
              ]}
            />
          );
        })}
      </View>
      <Animated.Text style={[styles.loaderText, !reduce && { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }]}>Thinking</Animated.Text>
      <Text style={styles.timer}>{(ms / 1000).toFixed(1)}s</Text>
    </View>
  );
}

/** The send button's stop state: a square with a ring turning round it. */
export function StopMark({ spinning }: { spinning: boolean }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!spinning || reduce) return;
    v.setValue(0);
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [spinning, reduce, v]);
  return (
    <>
      {spinning && !reduce ? (
        <Animated.View style={[styles.ring, { transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
          <Svg width={54} height={54} viewBox="0 0 54 54">
            <Circle cx={27} cy={27} r={25.5} stroke="#8468F0" strokeWidth={2} fill="none" strokeDasharray="40 200" strokeLinecap="round" />
          </Svg>
        </Animated.View>
      ) : null}
      <View style={styles.square} />
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: 8 },
  flex: { flex: 1 },
  thought: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 20, paddingLeft: 2 },
  thoughtText: { fontFamily: F.regular, fontSize: 13.5, lineHeight: 18, color: colors.muted },
  card: {
    alignSelf: 'flex-start',
    width: '100%',
    maxWidth: 350,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
    borderBottomLeftRadius: 6,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
    paddingTop: 14,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  gap: { marginTop: 12 },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  src: { height: 30, paddingLeft: 9, paddingRight: 11, borderRadius: 15, backgroundColor: PANEL, flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  srcText: { fontFamily: F.medium, fontSize: 12, lineHeight: 16, color: SRC_INK, flexShrink: 1 },
  p: { fontFamily: F.regular, fontSize: 15, lineHeight: 23, color: colors.ink },
  kw: { fontFamily: F.medium, color: look.periwinkleInk, textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: look.periwinkle },
  kwOn: { backgroundColor: look.lavender },
  meaning: { marginTop: 10, borderRadius: 14, backgroundColor: look.navy, paddingVertical: 10, paddingHorizontal: 13 },
  meaningWord: { fontFamily: F.medium, fontSize: 12, lineHeight: 16, color: look.sun },
  meaningText: { fontFamily: F.regular, fontSize: 13.5, lineHeight: 20, color: '#fff', marginTop: 2 },
  formula: { borderRadius: 14, backgroundColor: PANEL, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center' },
  formulaText: { fontFamily: F.medium, fontSize: 18, lineHeight: 26, color: colors.ink, textAlign: 'center', fontVariant: ['tabular-nums'] },
  formulaMeta: { fontFamily: F.regular, fontSize: 12, lineHeight: 16, color: colors.muted, marginTop: 3, textAlign: 'center' },
  step: { flexDirection: 'row', gap: 12 },
  stepGap: { paddingBottom: 12 },
  rule: { position: 'absolute', left: 10.5, top: 26, bottom: 2, width: 1, backgroundColor: '#E4E1EA' },
  num: { width: 22, height: 22, borderRadius: 11, backgroundColor: PANEL, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: F.semiBold, fontSize: 12, lineHeight: 16, color: look.navy },
  stepLabel: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: colors.muted, paddingTop: 2 },
  stepMath: { fontFamily: F.medium, fontSize: 16, lineHeight: 24, color: colors.ink, marginTop: 2, fontVariant: ['tabular-nums'] },
  answer: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: colors.mint, paddingVertical: 11, paddingHorizontal: 14 },
  answerLabel: { fontFamily: F.medium, fontSize: 12, lineHeight: 16, color: colors.mintText },
  answerValue: { fontFamily: F.semiBold, fontSize: 20, lineHeight: 28, color: colors.ink, fontVariant: ['tabular-nums'] },
  tick: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  definition: { borderRadius: 14, backgroundColor: PANEL, paddingTop: 12, paddingBottom: 13, paddingHorizontal: 14 },
  defLabel: { fontFamily: F.medium, fontSize: 12, lineHeight: 16, color: colors.muted, marginBottom: 6 },
  defText: { fontFamily: F.medium, fontSize: 15.5, lineHeight: 24, color: colors.ink },
  tip: { flexDirection: 'row', gap: 9, borderRadius: 14, backgroundColor: colors.yellowSoft, paddingVertical: 10, paddingHorizontal: 12 },
  tipIcon: { marginTop: 1 },
  tipText: { flex: 1, fontFamily: F.regular, fontSize: 13.5, lineHeight: 20, color: colors.ink },
  tipLabel: { fontFamily: F.medium, color: AMBER_INK },
  follow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1), 0 4px 10px rgba(28,22,51,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 18, color: colors.ink },
  loader: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 24, paddingLeft: 2 },
  grid: { width: 15, flexDirection: 'row', flexWrap: 'wrap', gap: 1.5 },
  px: { width: 4, height: 4, borderRadius: 1, backgroundColor: look.navy },
  loaderText: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  timer: { fontFamily: F.regular, fontSize: 12.5, lineHeight: 16, color: look.soft, fontVariant: ['tabular-nums'] },
  ring: { position: 'absolute', left: -4, top: -4, width: 54, height: 54 },
  square: { width: 14, height: 14, borderRadius: 3.5, backgroundColor: '#fff' },
});
