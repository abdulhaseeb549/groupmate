import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NotePage } from '../../state/studyQuiz';
import { colors } from '../../theme';
import { DeckProgress } from './NoteDeck';
import { NotePager } from './NotePager';
import { CircleButton, font } from './ui';

type Props = {
  topInset: number;
  bottomInset: number;
  title: string;
  pages: NotePage[];
  onClose: () => void;
};

/**
 * Board FNotes: the chapter's points to remember, one butter card at a time.
 * A segment per card along the top; Previous / Next sit in the thumb zone
 * and "Done" on the last card goes back to the chapter.
 */
export function NotesReader({ topInset, bottomInset, title, pages, onClose }: Props) {
  const [index, setIndex] = useState(0);
  const total = pages.length;

  return (
    <View style={[styles.root, { paddingTop: topInset + 20, paddingBottom: bottomInset + 20 }]}>
      <View style={styles.top}>
        <CircleButton onPress={onClose} label="Close" glyph="close" />
        <DeckProgress
          style={styles.segs}
          label={`Card ${index + 1} of ${total}`}
          states={pages.map((_, i) => (i < index ? 'past' : i === index ? 'now' : 'future'))}
        />
        <Text style={styles.count}>
          {index + 1} / {total}
        </Text>
      </View>
      <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.body}>
        <NotePager pages={pages} onIndexChange={setIndex} onDone={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: 20,
  },
  top: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  segs: {
    marginHorizontal: 14,
  },
  count: {
    minWidth: 36,
    textAlign: 'right',
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  title: {
    marginTop: 18,
    marginHorizontal: 2,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  body: {
    flex: 1,
    marginTop: 14,
  },
});
