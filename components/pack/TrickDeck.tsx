import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import { FadeUp } from '../agent/askMotion';
import { BottomBar, CircleButton, font, Glyph, PrimaryButton, SoftButton } from '../study/ui';
import { newTrickFor } from '../../state/mistakeTricks';
import { Trick } from '../../state/tricks';
import { colors, look } from '../../theme';

/**
 * Board PrepTrick (his pick 8 Dec): "Remember it", one trick at a time. A
 * peach card: the bulb, where it came from, what it helps you remember, then
 * the line with each first letter coloured and every letter with what it
 * stands for (grouped when the letters share a part: "Part 1", "Part 2").
 * "Got it" moves on; "Again later" puts the card at the back of the deck.
 * A trick made for a mistake has "New trick" (his ask 8 Dec, when one read
 * as confusing): the server writes a different one in its place.
 */

type Making = 'idle' | 'busy' | 'none' | 'failed';

/** Each group's colour: blue, rose, amber-brown, then green and violet for longer lists. */
const INKS = [look.skyInk, look.blushInk, look.peachInk, colors.mintText, look.periwinkleInk];
const PEACH_EDGE = '#FFF3EA';

type Props = {
  tricks: Trick[];
  topInset: number;
  bottomInset: number;
  onClose: () => void;
  /** Every card got. */
  onDone: () => void;
};

export function TrickDeck({ tricks, topInset, bottomInset, onClose, onDone }: Props) {
  // The cards still to go, in order; the first is on screen.
  const [queue, setQueue] = useState(() => tricks.map((_, i) => i));
  const [got, setGot] = useState(0);
  // The cards themselves: "New trick" swaps one in place.
  const [deck, setDeck] = useState(tricks);
  const [making, setMaking] = useState<Making>('idle');
  const [version, setVersion] = useState(0);
  const current = queue.length ? deck[queue[0]] : null;

  function gotIt() {
    const rest = queue.slice(1);
    setGot((n) => n + 1);
    setMaking('idle');
    if (rest.length === 0) onDone();
    else setQueue(rest);
  }

  function later() {
    setMaking('idle');
    if (queue.length <= 1) return onDone();
    setQueue([...queue.slice(1), queue[0]]);
  }

  async function newTrick() {
    const at = queue[0];
    const questionId = current?.questionId;
    if (at === undefined || !questionId || making === 'busy') return;
    setMaking('busy');
    const out = await newTrickFor(questionId);
    if (!out.ok) return setMaking('failed');
    if (!out.data) return setMaking('none');
    const fresh = out.data;
    setDeck((d) => d.map((t, i) => (i === at ? fresh : t)));
    setVersion((v) => v + 1);
    setMaking('idle');
  }

  const progress = tricks.length ? Math.min(1, (got + 1) / tricks.length) : 1;

  return (
    <View style={s.flex}>
      <StatusBar style="dark" />
      <View style={[s.top, { paddingTop: topInset + 16 }]}>
        <CircleButton onPress={onClose} label="Close" glyph="close" />
        <View
          style={s.track}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Trick ${Math.min(got + 1, tricks.length)} of ${tricks.length}`}
        >
          <View style={[s.fill, { width: `${progress * 100}%` }]} />
        </View>
        <View style={s.spacer} />
      </View>

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: bottomInset + 130 }]} showsVerticalScrollIndicator={false}>
        {current ? (
          <FadeUp key={queue[0] + ':' + got + ':' + version}>
            <TrickCard trick={current} onNew={current.questionId ? newTrick : undefined} making={making} />
          </FadeUp>
        ) : null}
      </ScrollView>

      {/* BottomBar is already a row: Again later, then Got it filling the rest. */}
      <BottomBar bottomInset={bottomInset}>
        <SoftButton label="Again later" onPress={later} />
        <PrimaryButton
          label="Got it"
          onPress={gotIt}
          style={s.grow}
          trailing={<Glyph name="arrowRight" size={18} color="#fff" strokeWidth={2.4} />}
        />
      </BottomBar>
    </View>
  );
}

/**
 * A picture-line trick's line in runs: each cue (the words a row explains)
 * marked with its row, the rest plain. First match of each cue, left to
 * right, never overlapping.
 */
function cueRuns(phrase: string, cues: string[]): { text: string; at: number | null }[] {
  const lower = phrase.toLowerCase();
  const hits: { from: number; to: number; at: number }[] = [];
  cues.forEach((cue, at) => {
    const from = lower.indexOf(cue.toLowerCase());
    if (from < 0 || !cue) return;
    const to = from + cue.length;
    if (hits.some((h) => from < h.to && to > h.from)) return;
    hits.push({ from, to, at });
  });
  hits.sort((a, b) => a.from - b.from);
  const runs: { text: string; at: number | null }[] = [];
  let i = 0;
  for (const h of hits) {
    if (h.from > i) runs.push({ text: phrase.slice(i, h.from), at: null });
    runs.push({ text: phrase.slice(h.from, h.to), at: h.at });
    i = h.to;
  }
  if (i < phrase.length) runs.push({ text: phrase.slice(i), at: null });
  return runs;
}

/** Which colour each letter takes, and the group labels when letters share a part. */
function groupsOf(trick: Trick): { label: string | null; ink: string; rows: { letter: string; word: string; detail: string; at: number }[] }[] {
  const details = trick.letters.map((l) => l.detail.trim());
  const named = details.filter(Boolean);
  const shared = named.length === trick.letters.length && new Set(named).size < named.length;
  if (shared) {
    const out: { label: string | null; ink: string; rows: { letter: string; word: string; detail: string; at: number }[] }[] = [];
    trick.letters.forEach((l, at) => {
      const last = out[out.length - 1];
      if (last && last.label === details[at]) last.rows.push({ ...l, at });
      else out.push({ label: details[at], ink: INKS[out.length % INKS.length], rows: [{ ...l, at }] });
    });
    return out;
  }
  return [{ label: null, ink: '', rows: trick.letters.map((l, at) => ({ ...l, at })) }];
}

export function TrickCard({ trick, onNew, making = 'idle' }: { trick: Trick; onNew?: () => void; making?: Making }) {
  const groups = groupsOf(trick);
  const grouped = groups[0]?.label != null;
  // Letter i's colour: its group's, or its own when nothing is shared.
  const inkAt = (at: number) => {
    if (!grouped) return INKS[at % INKS.length];
    return groups.find((g) => g.rows.some((r) => r.at === at))?.ink ?? look.navy;
  };
  const words = trick.phrase.split(/\s+/).filter(Boolean);
  const oneWord = words.length === 1 && trick.letters.length > 1;
  // Word i stands for letter i when the counts match; else the initials stay navy.
  const matched = !oneWord && words.length === trick.letters.length;

  return (
    <View style={s.stack}>
      <View style={s.under} />
      <View style={s.card}>
        <View style={s.cardTop}>
          <View style={s.bulb}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Path
                d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"
                stroke={look.peachInk}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
          {trick.source ? (
            <View style={s.source}>
              <Glyph name="book" size={13} color={colors.muted} strokeWidth={2} />
              <Text style={s.sourceText} numberOfLines={1}>
                {trick.source}
              </Text>
            </View>
          ) : null}
        </View>
        {trick.heading ? (
          <Text style={s.heading} accessibilityRole="header">
            {trick.heading}
          </Text>
        ) : null}

        <View
          style={s.panel}
          accessible
          accessibilityLabel={[trick.phrase, ...trick.letters.map((l, i) => `${trick.cues?.[i] ?? l.letter}, ${l.word}`)].join('. ')}
        >
          <Text style={s.phrase}>
            {trick.cues
              ? cueRuns(trick.phrase, trick.cues).map((run, i) =>
                  run.at === null ? (
                    <Text key={i}>{run.text}</Text>
                  ) : (
                    <Text key={i} style={[s.initial, { color: inkAt(run.at) }]}>
                      {run.text}
                    </Text>
                  )
                )
              : oneWord
              ? [...words[0]].map((ch, i) => (
                  <Text key={i} style={{ color: inkAt(i) }}>
                    {ch}
                  </Text>
                ))
              : words.map((w, i) => {
                  const at = Math.max(0, w.search(/[A-Za-z0-9]/));
                  return (
                    <Text key={i}>
                      {(i > 0 ? ' ' : '') + w.slice(0, at)}
                      <Text style={[s.initial, { color: matched ? inkAt(i) : look.navy }]}>{w.slice(at, at + 1)}</Text>
                      {w.slice(at + 1)}
                    </Text>
                  );
                })}
          </Text>

          {groups.map((g, gi) => (
            <View key={gi} style={s.group}>
              {g.label ? <Text style={[s.groupLabel, { color: g.ink }]}>{g.label}</Text> : null}
              {g.rows.map((r) => (
                <View key={r.at} style={s.row}>
                  <View style={[s.letter, { backgroundColor: inkAt(r.at) }]}>
                    <Text style={s.letterText}>{r.letter.slice(0, 2).toUpperCase()}</Text>
                  </View>
                  <View style={s.rowText}>
                    <Text style={s.word}>{r.word}</Text>
                    {!grouped && r.detail ? <Text style={s.detail}>{r.detail}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>

        {onNew ? (
          <View style={s.newRow}>
            <Pressable
              onPress={onNew}
              disabled={making === 'busy'}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="New trick"
              accessibilityState={{ busy: making === 'busy' }}
              style={({ pressed }) => [s.newButton, pressed && s.pressed]}
            >
              {making === 'busy' ? (
                <ActivityIndicator size="small" color={look.peachInk} />
              ) : (
                <Glyph name="refresh" size={15} color={look.peachInk} strokeWidth={2.2} />
              )}
              <Text style={s.newText}>{making === 'busy' ? 'Making a new one' : 'New trick'}</Text>
            </Pressable>
            {making === 'none' || making === 'failed' ? (
              <Text style={s.newNote} accessibilityLiveRegion="polite">
                {making === 'none' ? 'No clearer one for this' : "Couldn't make one. Try later"}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E4E1EC', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: look.navy },
  spacer: { width: 30 },
  body: { paddingHorizontal: 24, paddingTop: 28 },
  stack: { paddingBottom: 14 },
  under: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
    height: 60,
    borderRadius: 26,
    backgroundColor: PEACH_EDGE,
  },
  card: {
    borderRadius: 28,
    backgroundColor: look.peach,
    padding: 18,
    paddingBottom: 20,
    boxShadow: '0 14px 30px rgba(168,80,26,0.10)',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  bulb: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  source: {
    flexShrink: 1,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255,255,255,0.8)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sourceText: { flexShrink: 1, fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: colors.ink },
  heading: { marginTop: 16, fontFamily: font.semiBold, fontSize: 17, lineHeight: 23, color: colors.ink },
  panel: { marginTop: 14, borderRadius: 20, backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  phrase: { fontFamily: font.medium, fontSize: 16.5, lineHeight: 24, color: colors.ink },
  initial: { fontFamily: font.semiBold },
  group: { marginTop: 12 },
  groupLabel: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32, paddingVertical: 3 },
  letter: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  letterText: { fontFamily: font.semiBold, fontSize: 11.5, lineHeight: 14, color: '#FFFFFF' },
  rowText: { flex: 1, minWidth: 0 },
  word: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, color: colors.ink },
  detail: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: colors.muted },
  grow: { flex: 1 },
  newRow: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  newButton: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255,255,255,0.8)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pressed: { opacity: 0.7 },
  newText: { fontFamily: font.medium, fontSize: 13.5, lineHeight: 18, color: look.peachInk },
  newNote: { flex: 1, fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: colors.muted },
});
