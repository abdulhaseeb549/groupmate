import { useMemo, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PackNote } from '../../state/studyPack';
import { colors } from '../../theme';
import { font, Glyph } from '../study/ui';
import { Art } from './bookArt';

/**
 * The Revise tab's key points: every point of the chapter's notes on its own
 * pastel card in the subject's colour, swiped sideways. What to remember is
 * marked like a highlighter: the note's own name where the point says it, and
 * numbers ("75%", "2nd", "C5"). Each card says where it came from.
 */

export type KeyTone = { strong: string; pale: string; ink: string };

type KeyPoint = { text: string; heading: string; source: string | null; notebook: boolean };

/** A note's name on one line, and where it came from: "Your notes · page 1", "BD Chaurasia · p. 47". */
export function noteMeta(n: PackNote): { heading: string; source: string | null; notebook: boolean } {
  const heading = n.heading.replace(/\s*\n\s*/g, ' ').trim();
  const src = n.source;
  const notebook = src?.kind === 'notebook';
  let source: string | null = null;
  if (src && notebook) source = src.page ? `Your notes · page ${src.page}` : 'Your notes';
  else if (src) source = src.label?.trim() || (src.bookTitle ? (src.page ? `${src.bookTitle} · p. ${src.page}` : src.bookTitle) : null);
  return { heading, source, notebook };
}

export function keyPointsOf(notes: PackNote[]): KeyPoint[] {
  return notes.flatMap((n) => {
    const meta = noteMeta(n);
    return n.points
      .map((p) => p.trim())
      .filter(Boolean)
      .map((text) => ({ text, ...meta }));
  });
}

/** Numbers worth remembering: 75%, 2nd, 6th, C5, T1, 0.5. */
const NUMBER = /\b[A-Z]?\d+(?:[.,]\d+)?(?:%|st|nd|rd|th)?/g;

/** Where the point names its note ("Pectoralis major…"), or its first two words. */
function termOf(heading: string, text: string): [number, number] | null {
  const base = heading.replace(/^(the|a|an)\s+/i, '').trim();
  const firstTwo = base.split(/\s+/).slice(0, 2).join(' ');
  const lower = text.toLowerCase();
  for (const t of [base, firstTwo]) {
    if (t.length < 4) continue;
    const at = lower.indexOf(t.toLowerCase());
    if (at >= 0) return [at, at + t.length];
  }
  return null;
}

export function marked(text: string, heading: string): { t: string; on: boolean }[] {
  const ranges: [number, number][] = [];
  const term = termOf(heading, text);
  if (term) ranges.push(term);
  const re = new RegExp(NUMBER.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) ranges.push([m.index, m.index + m[0].length]);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  const out: { t: string; on: boolean }[] = [];
  let at = 0;
  for (const [a, b] of merged) {
    if (a > at) out.push({ t: text.slice(at, a), on: false });
    out.push({ t: text.slice(a, b), on: true });
    at = b;
  }
  if (at < text.length) out.push({ t: text.slice(at), on: false });
  return out;
}

/** #RRGGBB `a` moved toward `b` by `t` (0–1). */
export function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

const GAP = 12;

export function KeyPoints({ notes, tone }: { notes: PackNote[]; tone: KeyTone }) {
  const points = useMemo(() => keyPointsOf(notes), [notes]);
  const { width } = useWindowDimensions();
  // One card and the edge of the next.
  const cardW = Math.round(Math.min(340, Math.max(240, width - 40 - 30)));
  const step = cardW + GAP;
  const [at, setAt] = useState(0);

  if (points.length === 0) return null;

  const top = mix(tone.pale, '#FFFFFF', 0.55);
  const lip = mix(tone.strong, tone.pale, 0.25);
  const highlight = mix(tone.strong, tone.pale, 0.62);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.round(e.nativeEvent.contentOffset.x / step);
    setAt(Math.max(0, Math.min(points.length - 1, i)));
  }

  return (
    <View>
      <View style={k.lab}>
        <Text style={k.h2} accessibilityRole="header">
          Key points
        </Text>
        <Text style={k.cnt}>
          {at + 1} of {points.length}
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        onScroll={onScroll}
        scrollEventThrottle={32}
        style={k.rail}
        contentContainerStyle={k.railIn}
      >
        {points.map((p, i) => (
          <View
            key={i}
            style={[k.card, { width: cardW, boxShadow: `0 3px 0 ${lip}, 0 8px 14px rgba(28,22,51,0.07)` }]}
            accessible
            accessibilityLabel={`Key point ${i + 1} of ${points.length}. ${p.heading}. ${p.text}${p.source ? `. From ${p.source}` : ''}`}
          >
            <LinearGradient colors={[top, tone.pale]} style={k.fill}>
              <View style={k.top}>
                <View style={k.no}>
                  <Text style={[k.noText, { color: tone.ink }]}>{String(i + 1).padStart(2, '0')}</Text>
                </View>
                <Text style={[k.heading, { color: tone.ink }]} numberOfLines={1}>
                  {p.heading}
                </Text>
              </View>
              <Text style={k.text}>
                {marked(p.text, p.heading).map((m, j) => (
                  <Text key={j} style={m.on ? { backgroundColor: highlight } : undefined}>
                    {m.t}
                  </Text>
                ))}
              </Text>
              {p.source ? (
                <View style={k.src}>
                  {p.notebook ? (
                    <Art name="camera" size={14} color={tone.ink} strokeWidth={2} />
                  ) : (
                    <Glyph name="book" size={14} color={tone.ink} strokeWidth={2} />
                  )}
                  <Text style={[k.srcText, { color: tone.ink }]} numberOfLines={1}>
                    {p.source}
                  </Text>
                </View>
              ) : null}
            </LinearGradient>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** Board-only colour: the point's text, a touch softer than ink. */
const KP_INK = '#2A2836';

const k = StyleSheet.create({
  lab: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginHorizontal: 2, marginBottom: 12 },
  h2: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  cnt: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  // The rail clips: room for the cards' shadow, taken back with negative margins.
  rail: { marginHorizontal: -20, marginTop: -8, marginBottom: -14 },
  railIn: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28, gap: GAP },
  card: { borderRadius: 24 },
  fill: { flex: 1, minHeight: 188, borderRadius: 24, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  no: {
    height: 26,
    minWidth: 36,
    paddingHorizontal: 8,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noText: { fontFamily: font.semiBold, fontSize: 12.5, lineHeight: 16, fontVariant: ['tabular-nums'] },
  heading: { flex: 1, fontFamily: font.medium, fontSize: 13, lineHeight: 17 },
  text: { fontFamily: font.medium, fontSize: 15.5, lineHeight: 23, color: KP_INK },
  src: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  srcText: { flexShrink: 1, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
});
