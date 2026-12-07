import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { PackNote } from '../../state/studyPack';
import { colors } from '../../theme';
import { BottomBar, CircleButton, font, Glyph, PrimaryButton, SoftButton } from '../study/ui';
import { CHIP_INK, DeckProgress, DeckSide, FaceChip, NoteDeck, SegState } from '../study/NoteDeck';
import { hidesAnswer, NoteCardFace, noteSpeech } from '../study/NoteCards';
import { Art, NotebookPage } from '../books/bookArt';

/**
 * Board FNotes: the pack's short notes as a real deck of butter cards.
 * "Got it" (or a swipe left) throws the card off to the left and puts it
 * away; "Again later" (or a swipe right) throws it to the right and it comes
 * back at the end of the deck. See NoteDeck for the motion.
 * (The board's Listen button waits for a speech library.)
 */

type Props = {
  topInset: number;
  bottomInset: number;
  notes: PackNote[];
  onClose: () => void;
  /** Every card put away. */
  onDone: () => void;
};

export function PackNotes({ topInset, bottomInset, notes, onClose, onDone }: Props) {
  // The order the cards are dealt in: each note once, and again at the end
  // whenever it is sent back. Positions never change, so the deck's keys
  // stay stable while cards are added behind.
  const [deal, setDeal] = useState<number[]>(() => notes.map((_, i) => i));
  const [at, setAt] = useState(0);
  const [known, setKnown] = useState<Set<number>>(new Set());
  // Deal positions that were sent back: those cards leave to the right.
  const sentBack = useRef(new Set<number>()).current;
  // Deal positions whose quick question shows its answer (a card sent back asks again).
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  const reveal = (i: number) => setRevealed((r) => new Set(r).add(i));
  const live = useRef({ deal, at });
  live.current = { deal, at };

  const current = deal[at];
  const note = current !== undefined ? notes[current] : null;
  const left = deal.length - at;

  function gotIt() {
    const { deal: d, at: a } = live.current;
    const n = d[a];
    if (n === undefined) return;
    setKnown((k) => new Set(k).add(n));
    if (a + 1 >= d.length) {
      onDone();
      return;
    }
    live.current = { deal: d, at: a + 1 };
    setAt(a + 1);
  }

  function againLater() {
    const { deal: d, at: a } = live.current;
    if (d.length - a < 2) return;
    sentBack.add(a);
    const next = [...d, d[a]];
    live.current = { deal: next, at: a + 1 };
    setDeal(next);
    setAt(a + 1);
  }

  // A swipe left on the last card is a "nope": "Got it" is how the deck finishes.
  const canSwipe = (side: DeckSide) => {
    const { deal: d, at: a } = live.current;
    return side === 'left' ? a < d.length - 1 : d.length - a >= 2;
  };

  const states: SegState[] = notes.map((_, i) => (known.has(i) ? 'past' : i === current ? 'now' : 'future'));

  return (
    <View style={[s.screen, { paddingTop: topInset + 20 }]}>
      <StatusBar style="dark" />
      <View style={s.topb}>
        <CircleButton onPress={onClose} label="Close" glyph="close" />
        <DeckProgress style={s.segs} label={`${known.size} of ${notes.length} notes done`} states={states} />
        {/* Keeps the segments centred where the board's Listen button sits. */}
        <View style={s.topSpacer} />
      </View>

      {note ? (
        <View style={s.stage}>
          <NoteDeck
            count={deal.length}
            index={at}
            rightSwipe="away"
            exitSide={(i) => (sentBack.has(i) ? 'right' : 'left')}
            canSwipe={canSwipe}
            onSwipe={(side) => (side === 'left' ? gotIt() : againLater())}
            onIncrement={gotIt}
            onDecrement={left > 1 ? againLater : undefined}
            onActivate={hidesAnswer(note, revealed.has(at)) ? () => reveal(at) : undefined}
            accessibilityHint={hidesAnswer(note, revealed.has(at)) ? 'Double tap to show the answer' : undefined}
            accessibilityLabel={noteSpeech(note, revealed.has(at))}
            accessibilityValue={`${left} ${left === 1 ? 'card' : 'cards'} left`}
            renderCard={(i, enter, isTop) => {
              const n = deal[i];
              const c = notes[n];
              return (
                <NoteCardFace
                  card={c}
                  enter={enter}
                  isTop={isTop}
                  revealed={revealed.has(i)}
                  onReveal={() => reveal(i)}
                  chip={<SourceChip note={c} />}
                  footer={<NotebookFooter note={c} />}
                />
              );
            }}
          />
        </View>
      ) : (
        <View style={s.empty}>
          <Glyph name="check" size={22} color={colors.muted} />
        </View>
      )}

      <BottomBar bottomInset={bottomInset} inline>
        {left > 1 ? <SoftButton label="Again later" onPress={againLater} /> : null}
        <PrimaryButton
          label="Got it"
          onPress={gotIt}
          disabled={!note}
          trailing={<Glyph name="arrowRight" size={18} color="#FFFFFF" strokeWidth={2.2} />}
          style={s.flex}
        />
      </BottomBar>
    </View>
  );
}

function SourceChip({ note }: { note: PackNote }) {
  if (note.source && note.source.kind === 'book') {
    const label =
      note.source.label ??
      [note.source.bookTitle, note.source.page ? `p. ${note.source.page}` : null].filter(Boolean).join(' · ');
    return <FaceChip icon={<Art name="doc" size={13} color={CHIP_INK} strokeWidth={2} />} label={label} />;
  }
  return note.eyebrow ? <FaceChip label={note.eyebrow} /> : null;
}

function NotebookFooter({ note }: { note: PackNote }) {
  if (!note.source || note.source.kind !== 'notebook') return null;
  return (
    <View style={s.footer}>
      <View style={s.thumb}>
        <NotebookPage width={38} height={48} />
      </View>
      <Text style={s.footerText} numberOfLines={2}>
        {note.source.label ?? (note.source.page ? `From your notebook, page ${note.source.page}` : 'From your notebook')}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  topb: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
  segs: { marginHorizontal: 14 },
  topSpacer: { width: 44 },
  stage: { flex: 1, marginTop: 26, marginHorizontal: 24 },
  footer: {
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.6)',
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  thumb: { width: 38, height: 48, borderRadius: 8, overflow: 'hidden' },
  footerText: { flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: CHIP_INK },
  empty: { flex: 1, paddingVertical: 60, alignItems: 'center' },
});
