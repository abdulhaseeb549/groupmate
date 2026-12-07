import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { fade, FadeUp, PopIn, thoughtLabel, useClock, wordsIn, wordsMs } from './askMotion';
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
 * block. Parts come in one after another (askMotion: words come into focus,
 * panels fade up, the source pops, follow-ups follow; none under reduce motion).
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

export { thoughtLabel };

/** How long a part takes to come in (ms): words by count, a panel at once, worked steps one by one. */
function partMs(g: Group) {
  if (g.kind === 'steps') return g.steps.length * STEP_MS + 120;
  if (g.block.type === 'text' || g.block.type === 'definition') return wordsMs(g.block.text) + 160;
  return 320;
}
const STEP_MS = 180;
/** The card shows first; its first part starts this long after. */
const FIRST_MS = 180;
/** After the last part: the source chip, then each follow-up this far apart. */
const CHIP_MS = 90;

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

  // When each part starts, and when the source and follow-ups come.
  const plan = useMemo(() => {
    let t = FIRST_MS;
    const starts = groups.map((g) => {
      const at = t;
      t += partMs(g);
      return at;
    });
    return { starts, end: t };
  }, [groups]);
  const reduce = useReduceMotion();
  const moving = animate && !reduce;
  const total = plan.end + 150 + followUps.length * CHIP_MS + 400;
  // ms since the card appeared; Infinity once everything is in (or when it doesn't move).
  const ms = useClock(moving, total);
  const due = (at: number) => ms >= at;

  const rich = (text: string, i: number, style: object, since = Infinity) => {
    const mine = words.filter((w) => owner.get(w) === i);
    if (since !== Infinity) {
      // Coming in: the words so far, the newest still faint; key words marked as they land.
      return (
        <Text style={style} accessibilityLabel={text}>
          {wordsIn(segments(text, mine), since, (s, alpha, key) => (
            <Text key={key} style={s.kw ? [styles.kw, { color: fade(look.periwinkleInk, alpha) }] : alpha < 1 ? { color: fade(colors.ink, alpha) } : undefined}>
              {s.text}
            </Text>
          ))}
        </Text>
      );
    }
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

  return (
    <View style={styles.wrap}>
      {/* The loader's last line, already on screen when the card takes over. */}
      <View style={styles.thought}>
        <Sparkle size={12} color={look.navy} />
        <Text style={styles.thoughtText}>{thoughtLabel(thoughtMs)}</Text>
      </View>
      <FadeUp still={!moving}>
        <View style={styles.card}>
          {groups.map((g, i) => {
            const at = plan.starts[i];
            if (!due(at)) return null;
            const since = ms === Infinity ? Infinity : ms - at;
            const wordy = g.kind === 'one' && (g.block.type === 'text' || g.block.type === 'definition');
            return (
              <FadeUp key={i} still={!moving || wordy} from={6}>
                <View style={i > 0 && styles.gap}>
                  {g.kind === 'steps' ? (
                    <Steps steps={g.steps} count={since === Infinity ? g.steps.length : Math.floor(since / STEP_MS) + 1} moving={moving} />
                  ) : (
                    <One block={g.block} rich={(t, st) => rich(t, i, st, since)} />
                  )}
                  {open && open.at === i && meaning ? (
                    <View style={styles.meaning} accessibilityLiveRegion="polite">
                      <Text style={styles.meaningWord}>{open.word}</Text>
                      <Text style={styles.meaningText}>{meaning}</Text>
                    </View>
                  ) : null}
                </View>
              </FadeUp>
            );
          })}
          {explain.source && due(plan.end) ? (
            <PopIn still={!moving}>
              <SourceChips sources={[{ kind: 'book', label: [explain.source.book, explain.source.pages].filter(Boolean).join(' ') }]} />
            </PopIn>
          ) : null}
        </View>
      </FadeUp>
      {followUps.length && due(plan.end + 150) ? (
        <View style={styles.follow}>
          {followUps.map((s, k) =>
            due(plan.end + 150 + k * CHIP_MS) ? (
              <FadeUp key={s} still={!moving}>
                <PressScale onPress={() => onFollowUp(s)} accessibilityRole="button" accessibilityLabel={s} style={styles.chip}>
                  <Text style={styles.chipText}>{s}</Text>
                </PressScale>
              </FadeUp>
            ) : null,
          )}
        </View>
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

/** Worked steps; while coming in, `count` of them show, each fading up. */
function Steps({ steps, count, moving }: { steps: ExplainBlock[]; count: number; moving: boolean }) {
  return (
    <View>
      {steps.slice(0, count).map((s, i) => (
        <FadeUp key={i} still={!moving} from={6}>
          <View style={[styles.step, i < steps.length - 1 && styles.stepGap]} accessible accessibilityLabel={`Step ${i + 1}. ${s.label}. ${s.text}`}>
            {i < steps.length - 1 && i < count - 1 ? <View style={styles.rule} /> : null}
            <View style={styles.num}>
              <Text style={styles.numText}>{i + 1}</Text>
            </View>
            <View style={styles.flex}>
              {s.label ? <Text style={styles.stepLabel}>{s.label}</Text> : null}
              <Text style={styles.stepMath}>{s.text}</Text>
            </View>
          </View>
        </FadeUp>
      ))}
    </View>
  );
}

/** The send button's stop state: a plain white square (the Thinking line already shows progress). */
export function StopMark() {
  return <View style={styles.square} />;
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
  square: { width: 14, height: 14, borderRadius: 3.5, backgroundColor: '#fff' },
});
