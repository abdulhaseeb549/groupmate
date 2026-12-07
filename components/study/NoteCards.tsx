import { ReactNode, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useReduceMotion } from '../home/homeMotion';
import { NoteCardParts, NoteKind } from '../../state/studyQuiz';
import { colors } from '../../theme';
import { Arrive, CardScroll, CHIP_INK, GOLD, INK } from './NoteDeck';
import { font } from './ui';

/**
 * The note cards, his 7 Dec ask ("short summary and points to remember type
 * cards, important points or a short question answer"), as drawn on the
 * canvas boards NotesShort, NotesRemember, NotesTrick, NotesAsk, NotesAnswer:
 *   - In short: the chapter in a few lines, the key words marked like a highlighter
 *   - Remember: a few points, the key part of each ("Upper trunk:") in bold
 *   - Memory trick: the sentence, its first letters, and what each stands for
 *   - Quick question: the answer hidden until Show answer, then shown in the
 *     same place. The panel is always laid out at the answer's size, so the
 *     card (and the deck, which takes its tallest card's height) never moves.
 * Every card has the same top: the kind's mark on a pale tile, the chip, and
 * the kind's name over the heading. A card made before 7 Dec is a Remember card.
 */

export type NoteCard = { heading: string; points: string[]; formula?: string | null } & NoteCardParts;

/** The kind's name and mark: the Notes icon colour (KIND_LOOK.notes.icon). */
const LABEL = '#9A6400';
/** The memory trick's letters: the approved PrepTrick colour. */
const TRICK = '#B85A1E';
/** A highlighter stroke behind the summary's key words. */
const MARK = 'rgba(255,186,40,0.34)';
/** The answer panel's least height: room for the Show answer button. */
const PANEL_MIN = 132;

const NAMES: Record<NoteKind, string> = {
  short: 'In short',
  remember: 'Remember',
  trick: 'Memory trick',
  question: 'Quick question',
};

/** How a card is shown: a newer card missing its parts falls back to Remember. */
export function kindOf(card: NoteCard): NoteKind {
  if (card.kind === 'short' && card.text?.trim()) return 'short';
  if (card.kind === 'trick' && card.phrase?.trim() && (card.letters?.length ?? 0) >= 2) return 'trick';
  if (card.kind === 'question' && card.answer?.trim()) return 'question';
  return 'remember';
}

/** A quick question whose answer is still hidden (a screen reader's double tap shows it). */
export function hidesAnswer(card: NoteCard, revealed: boolean): boolean {
  return kindOf(card) === 'question' && !revealed;
}

/** What a screen reader says for the card (the deck reads it as one). */
export function noteSpeech(card: NoteCard, revealed: boolean): string {
  const kind = kindOf(card);
  const parts = [NAMES[kind], card.heading.replace(/\s*\n\s*/g, ' ')];
  if (kind === 'short') {
    parts.push(card.text ?? '');
  } else if (kind === 'trick') {
    parts.push(card.phrase ?? '');
    for (const l of card.letters ?? []) parts.push([l.letter, l.word, l.detail].filter(Boolean).join(', '));
  } else if (kind === 'question') {
    if (revealed) parts.push(`Answer: ${card.answer}`, card.explain ?? '');
    else parts.push('Answer hidden');
  } else {
    if (card.formula) parts.push(card.formula);
    parts.push(...card.points);
  }
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (/[.?!:]$/.test(p) ? p : `${p}.`))
    .join(' ');
}

type Props = {
  card: NoteCard;
  chip?: ReactNode;
  footer?: ReactNode;
  enter: Animated.Value;
  isTop: boolean;
  /** Quick question: the answer is showing. */
  revealed?: boolean;
  onReveal?: () => void;
};

export function NoteCardFace({ card, chip, footer, enter, isTop, revealed = false, onReveal }: Props) {
  const kind = kindOf(card);
  return (
    <CardScroll isTop={isTop}>
      <View style={s.headRow}>
        <Arrive enter={enter} order={0}>
          <View style={s.tile}>
            <Line d={KIND_MARK[kind]} size={21} color={LABEL} />
          </View>
        </Arrive>
        {chip ? (
          <Arrive enter={enter} order={1} style={s.chipWrap}>
            {chip}
          </Arrive>
        ) : null}
      </View>
      <Arrive enter={enter} order={2}>
        <Text style={s.kindName}>{NAMES[kind]}</Text>
        <Text style={kind === 'question' ? s.question : s.heading} accessibilityRole="header">
          {card.heading}
        </Text>
      </Arrive>
      {kind === 'short' ? <Summary text={card.text ?? ''} marks={card.marks ?? []} /> : null}
      {kind === 'remember' ? <Points formula={card.formula} points={card.points} /> : null}
      {kind === 'trick' ? <Trick phrase={card.phrase ?? ''} letters={card.letters ?? []} /> : null}
      {kind === 'question' ? (
        <Answer answer={card.answer ?? ''} explain={card.explain ?? ''} revealed={revealed} onReveal={onReveal} />
      ) : null}
      {footer ? <View style={s.footer}>{footer}</View> : null}
    </CardScroll>
  );
}

/* In short -------------------------------------------------------------- */

function Summary({ text, marks }: { text: string; marks: string[] }) {
  return (
    <Text style={s.summary}>
      {markSpans(text, marks).map((p, i) => (
        <Text key={i} style={p.on ? s.mark : undefined}>
          {p.t}
        </Text>
      ))}
    </Text>
  );
}

/** The summary cut where its key words are (each one's first place, case aside), for the highlighter. */
export function markSpans(text: string, marks: string[]): { t: string; on: boolean }[] {
  const lower = text.toLowerCase();
  // A letter whose lower case is longer would shift every place after it.
  const caseless = lower.length === text.length;
  const hits: [number, number][] = [];
  for (const m of marks) {
    const word = m.trim();
    if (word.length < 2) continue;
    const at = caseless ? lower.indexOf(word.toLowerCase()) : text.indexOf(word);
    if (at >= 0) hits.push([at, at + word.length]);
  }
  hits.sort((a, b) => a[0] - b[0]);
  const out: { t: string; on: boolean }[] = [];
  let pos = 0;
  for (const [a, b] of hits) {
    if (a < pos) continue; // inside an earlier mark
    if (a > pos) out.push({ t: text.slice(pos, a), on: false });
    out.push({ t: text.slice(a, b), on: true });
    pos = b;
  }
  if (pos < text.length) out.push({ t: text.slice(pos), on: false });
  return out;
}

/* Remember -------------------------------------------------------------- */

/** "Upper trunk: C5 and C6" → the part before the colon is the key part, shown in bold. */
export function splitLead(point: string): { lead: string; rest: string } {
  const m = /^([^:\n]{2,40}:)\s+(\S[\s\S]*)$/.exec(point);
  return m ? { lead: m[1], rest: m[2] } : { lead: '', rest: point };
}

function Points({ formula, points }: { formula?: string | null; points: string[] }) {
  return (
    <>
      {formula ? (
        <View style={s.formula}>
          <Text style={s.formulaText}>{formula}</Text>
        </View>
      ) : null}
      <View style={s.points}>
        {points.map((p, i) => {
          const { lead, rest } = splitLead(p);
          return (
            <View key={i} style={s.point}>
              <View style={s.dot} />
              <Text style={s.pointText}>
                {lead ? <Text style={s.lead}>{`${lead} `}</Text> : null}
                {rest}
              </Text>
            </View>
          );
        })}
      </View>
    </>
  );
}

/* Memory trick ---------------------------------------------------------- */

const LETTER = /[A-Za-z0-9À-ɏऀ-ॿ]/;
// Marks that belong to the letter before them (accents, Hindi vowel signs).
const JOINED = /[̀-ͯऀ-ःऺ-ॏ॑-ॗॢॣ]/;

function Trick({ phrase, letters }: { phrase: string; letters: NonNullable<NoteCard['letters']> }) {
  const words = phrase.trim().split(/\s+/);
  // One word for the whole list ("LIATE"): every letter of it is a row.
  const acronym = words.length === 1 && letters.length > 1;
  return (
    <View style={s.panel}>
      <Text style={s.phrase}>
        {acronym ? <Text style={s.initial}>{words[0]}</Text> : null}
        {acronym ? null : words.map((w, i) => {
          const at = Math.max(0, w.search(LETTER));
          let end = at + 1;
          while (end < w.length && JOINED.test(w[end])) end++;
          return (
            <Text key={i}>
              {(i > 0 ? ' ' : '') + w.slice(0, at)}
              <Text style={s.initial}>{w.slice(at, end)}</Text>
              {w.slice(end)}
            </Text>
          );
        })}
      </Text>
      <View style={s.rows}>
        {letters.map((l, i) => (
          <View key={i} style={s.row}>
            <View style={s.letter}>
              <Text style={s.letterText}>{l.letter}</Text>
            </View>
            <Text style={s.word}>{l.word}</Text>
            {l.detail ? (
              <View style={s.detail}>
                <Text style={s.detailText} numberOfLines={1}>
                  {l.detail}
                </Text>
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/* Quick question -------------------------------------------------------- */

function Answer({
  answer,
  explain,
  revealed,
  onReveal,
}: {
  answer: string;
  explain: string;
  revealed: boolean;
  onReveal?: () => void;
}) {
  const reduce = useReduceMotion();
  const shown = useRef(new Animated.Value(revealed ? 1 : 0)).current;
  const cover = useMemo(() => shown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), [shown]);
  useEffect(() => {
    const to = revealed ? 1 : 0;
    if (reduce) {
      shown.setValue(to);
      return;
    }
    Animated.timing(shown, { toValue: to, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [revealed, reduce, shown]);

  return (
    <View style={s.answerBox}>
      {/* Always laid out, so showing it moves nothing; hidden from a screen reader until then. */}
      <Animated.View
        style={[s.answer, { opacity: shown }]}
        accessibilityElementsHidden={!revealed}
        importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
      >
        <Text style={s.answerName}>Answer</Text>
        <Text style={s.answerText}>{answer}</Text>
        {explain ? <Text style={s.explain}>{explain}</Text> : null}
      </Animated.View>
      <Animated.View style={[s.cover, { opacity: cover }]} pointerEvents={revealed ? 'none' : 'box-none'}>
        <Pressable
          onPress={onReveal}
          disabled={revealed || !onReveal}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Show answer"
          style={({ pressed }) => [s.show, pressed && s.showPressed]}
        >
          <Line d={EYE} size={18} color={colors.purple} />
          <Text style={s.showText}>Show answer</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/* Marks ----------------------------------------------------------------- */

const KIND_MARK: Record<NoteKind, string> = {
  short: 'M5 7h14M5 12h14M5 17h9',
  remember: 'M7.5 4.5h9a1 1 0 0 1 1 1v14.2l-5.5-3.4-5.5 3.4V5.5a1 1 0 0 1 1-1z',
  trick:
    'M9.2 18.2h5.6M10.2 21h3.6M12 3.2a6 6 0 0 0-3.7 10.7c.7.6 1.1 1.3 1.1 2.1v.3h5.2V16c0-.8.4-1.5 1.1-2.1A6 6 0 0 0 12 3.2z',
  question: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7M12 17.2h.01',
};
const EYE = 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z';

function Line({ d, size, color }: { d: string; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={d} fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const s = StyleSheet.create({
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  // No 01, 02 (his 7 Dec ask): the kind's mark on a pale tile.
  tile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipWrap: {
    flexShrink: 1,
  },
  kindName: {
    marginTop: 14,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: LABEL,
  },
  heading: {
    marginTop: 4,
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: INK,
  },
  question: {
    marginTop: 4,
    fontFamily: font.semiBold,
    fontSize: 19,
    lineHeight: 26,
    letterSpacing: -0.2,
    color: INK,
  },
  summary: {
    marginTop: 12,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 25,
    color: INK,
  },
  mark: {
    fontFamily: font.medium,
    backgroundColor: MARK,
  },
  formula: {
    marginTop: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    padding: 16,
    alignItems: 'center',
  },
  formulaText: {
    fontFamily: 'serif',
    fontStyle: 'italic',
    fontSize: 18,
    lineHeight: 25,
    color: '#1E2257',
    textAlign: 'center',
  },
  points: {
    marginTop: 14,
    gap: 12,
  },
  point: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: GOLD,
    marginTop: 8,
  },
  pointText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
    color: INK,
  },
  lead: {
    fontFamily: font.semiBold,
  },
  panel: {
    marginTop: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  phrase: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
    color: INK,
  },
  initial: {
    color: TRICK,
  },
  rows: {
    marginTop: 8,
    gap: 2,
  },
  row: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  letter: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: TRICK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: {
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 16,
    color: '#FFFFFF',
  },
  word: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
    color: '#15151A',
  },
  detail: {
    minWidth: 28,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#FFF1CC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailText: {
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 16,
    color: CHIP_INK,
    fontVariant: ['tabular-nums'],
  },
  answerBox: {
    marginTop: 18,
    minHeight: PANEL_MIN,
  },
  answer: {
    minHeight: PANEL_MIN,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    padding: 16,
  },
  answerName: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: LABEL,
  },
  answerText: {
    marginTop: 2,
    fontFamily: font.semiBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.2,
    color: INK,
  },
  explain: {
    marginTop: 6,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: INK,
  },
  cover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(154,100,0,0.32)',
    backgroundColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  show: {
    height: 44,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    boxShadow: '0 4px 12px rgba(154,100,0,0.12)',
  },
  showPressed: {
    transform: [{ scale: 0.97 }],
  },
  showText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.purple,
  },
  footer: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    paddingTop: 18,
  },
});
