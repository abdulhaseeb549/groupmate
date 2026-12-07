import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NotePage } from '../../state/studyQuiz';
import { look } from '../../theme';
import { DeckSide, FaceChip, NoteDeck } from './NoteDeck';
import { hidesAnswer, NoteCardFace, noteSpeech } from './NoteCards';
import { Glyph, PrimaryButton, SoftButton } from './ui';

type Props = {
  pages: NotePage[];
  /** Tells the parent which card is showing (the reader's "2 / 6"). */
  onIndexChange?: (index: number) => void;
  /** "Done" on the last card. */
  onDone?: () => void;
};

/**
 * Points to remember (board FNotes): the chapter's cards as a real deck.
 * Next (or a swipe left) throws the top card off and the stack rises;
 * Previous (or a swipe right) brings the last card back in from the left.
 * "Done" on the last card finishes. See NoteDeck for the motion, NoteCards
 * for the four kinds of card (a quick question keeps its answer shown when
 * you come back to it).
 */
export function NotePager({ pages, onIndexChange, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  indexRef.current = index;
  // Quick questions whose answer is showing.
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());

  if (pages.length === 0) return null;
  const total = pages.length;
  const hasMore = index < total - 1;
  const at = Math.min(index, total - 1);
  const page = pages[at];
  const hidden = hidesAnswer(page, revealed.has(at));

  function go(delta: number) {
    const next = indexRef.current + delta;
    if (next < 0 || next >= total) return;
    indexRef.current = next;
    setIndex(next);
    onIndexChange?.(next);
  }

  const reveal = (i: number) => setRevealed((r) => new Set(r).add(i));

  const canSwipe = (side: DeckSide) => (side === 'left' ? indexRef.current < total - 1 : indexRef.current > 0);

  return (
    <View style={styles.outer}>
      <View style={styles.stage}>
        <NoteDeck
          count={total}
          index={index}
          canSwipe={canSwipe}
          onSwipe={(side) => go(side === 'left' ? 1 : -1)}
          onIncrement={() => go(1)}
          onDecrement={() => go(-1)}
          onActivate={hidden ? () => reveal(at) : undefined}
          accessibilityHint={hidden ? 'Double tap to show the answer' : undefined}
          accessibilityLabel={noteSpeech(page, revealed.has(at))}
          accessibilityValue={`Card ${index + 1} of ${total}`}
          renderCard={(i, enter, isTop) => {
            const p = pages[i];
            return (
              <NoteCardFace
                card={p}
                enter={enter}
                isTop={isTop}
                revealed={revealed.has(i)}
                onReveal={() => reveal(i)}
                chip={
                  p.eyebrow ? (
                    <FaceChip
                      icon={<Glyph name="book" size={13} color={look.butterInk} strokeWidth={2} />}
                      label={p.eyebrow}
                    />
                  ) : null
                }
              />
            );
          }}
        />
      </View>
      <View style={styles.actions}>
        <SoftButton label="Previous" onPress={() => go(-1)} disabled={index === 0} />
        <PrimaryButton
          label={hasMore ? 'Next' : 'Done'}
          onPress={() => (hasMore ? go(1) : onDone?.())}
          trailing={hasMore ? <Glyph name="arrowRight" size={20} color="#FFFFFF" strokeWidth={2.4} /> : null}
          style={styles.flex}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    gap: 20,
  },
  stage: {
    flex: 1,
    marginHorizontal: 4,
  },
  flex: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
});
