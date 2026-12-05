import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NotePage } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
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
        <View style={styles.segs} accessible accessibilityLabel={`Card ${index + 1} of ${total}`}>
          {pages.map((_, i) => (
            <View
              key={i}
              style={[styles.seg, i < index && styles.segPast, i === index && styles.segNow]}
            />
          ))}
        </View>
        <Text style={styles.count}>
          {index + 1} / {total}
        </Text>
      </View>
      <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.body}>
        <NotePager pages={pages} full onIndexChange={setIndex} onDone={onClose} />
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
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    marginHorizontal: 14,
  },
  seg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E4E1EC',
  },
  segPast: {
    backgroundColor: look.periwinkle,
  },
  segNow: {
    backgroundColor: look.navy,
  },
  count: {
    minWidth: 36,
    textAlign: 'right',
    fontFamily: font.semiBold,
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
