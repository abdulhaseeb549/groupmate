import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { FlatList, Image, NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors } from '../../../theme';
import { font } from '../../study/ui';

/**
 * A photo book's pages (board KPhoto): the page photos saved on the phone
 * (utils/bookFiles), full width, one under the other. Every photo gets the
 * first photo's shape, so the list knows where each page is without
 * measuring them all. A tap shows or hides the reader's bars.
 */

export type PhotoPagesHandle = { goto: (page: number) => void };

type Props = {
  uris: (string | null)[];
  startPage: number;
  topPad: number;
  bottomPad: number;
  onPage: (page: number) => void;
  onTap: () => void;
};

const GAP = 8;

export const PhotoPages = forwardRef<PhotoPagesHandle, Props>(function PhotoPages(
  { uris, startPage, topPad, bottomPad, onPage, onTap },
  ref
) {
  const { width, height } = useWindowDimensions();
  const [ratio, setRatio] = useState(4 / 3);
  const list = useRef<FlatList<number>>(null);
  const current = useRef(startPage);
  const placed = useRef(false);

  useEffect(() => {
    const first = uris.find(Boolean);
    if (!first) return;
    Image.getSize(
      first,
      (w, h) => {
        if (w > 0 && h > 0) setRatio(Math.min(2.2, Math.max(0.5, h / w)));
      },
      () => {}
    );
  }, [uris]);

  const itemH = Math.round(width * ratio);
  const step = itemH + GAP;
  const data = useMemo(() => uris.map((_, i) => i), [uris]);

  useImperativeHandle(
    ref,
    () => ({
      goto: (page: number) => {
        const i = Math.min(Math.max(0, Math.round(page) - 1), uris.length - 1);
        // Page i sits at topPad + i * step: just under the top bar.
        list.current?.scrollToOffset({ offset: i * step, animated: false });
      },
    }),
    [uris.length, step]
  );

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      const line = y + topPad + (height - topPad) * 0.3;
      const n = Math.min(uris.length, Math.max(1, Math.floor((line - topPad) / step) + 1));
      if (n !== current.current) {
        current.current = n;
        onPage(n);
      }
    },
    [height, topPad, step, uris.length, onPage]
  );

  return (
    <FlatList
      ref={list}
      style={styles.list}
      data={data}
      keyExtractor={(i) => String(i)}
      ListHeaderComponent={<View style={{ height: topPad }} />}
      ListFooterComponent={<View style={{ height: bottomPad }} />}
      getItemLayout={(_, index) => ({ length: step, offset: topPad + step * index, index })}
      initialScrollIndex={Math.min(Math.max(0, startPage - 1), Math.max(0, uris.length - 1))}
      onScroll={onScroll}
      onLayout={() => {
        // initialScrollIndex puts the page at the very top, under the bar;
        // move it to just below the bar once, as goto() does.
        if (placed.current) return;
        placed.current = true;
        const i = Math.min(Math.max(0, startPage - 1), Math.max(0, uris.length - 1));
        if (i > 0) requestAnimationFrame(() => list.current?.scrollToOffset({ offset: i * step, animated: false }));
      }}
      scrollEventThrottle={32}
      windowSize={3}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      removeClippedSubviews
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) => {
        const uri = uris[item];
        return (
          <Pressable onPress={onTap} style={{ width, height: itemH, marginBottom: GAP }} accessibilityLabel={`Page ${item + 1}`}>
            {uri ? (
              <Image source={{ uri }} style={styles.photo} resizeMode="contain" />
            ) : (
              <View style={styles.missing}>
                <Text style={styles.missingText}>No photo of page {item + 1} on this phone</Text>
              </View>
            )}
          </Pressable>
        );
      }}
    />
  );
});

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: '#E9E7E2' },
  photo: { width: '100%', height: '100%' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F2EDE1' },
  missingText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
});
