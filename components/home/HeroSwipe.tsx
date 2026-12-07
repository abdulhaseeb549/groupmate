import { ReactNode, useEffect, useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Rise } from './homeMotion';
import { look } from '../../theme';

/**
 * Board PlanSwipe (his idea, 7 Dec): the yellow card and To do side by side
 * in one swipe row. Each card is a little narrower than the screen, so the
 * next one's edge shows; two dots under them say which is showing. The two
 * cards keep one height (the taller one sets it).
 *
 * `showTodo` changing (to anything but 0) scrolls to To do: the header's
 * "3 to do today", or a day picked in the week strip.
 */

const SIDE = 20;
const GAP = 12;
// How much of the other card shows at the side.
const PEEK = 24;
const DOT_OFF = '#D3CFDD';

export function HeroSwipe({ hero, todo, showTodo }: { hero: ReactNode; todo: ReactNode; showTodo: number }) {
  const { width } = useWindowDimensions();
  const cardW = Math.round(Math.min(width - 2 * SIDE - PEEK, 440));
  // The farthest it scrolls: To do sits SIDE from the right edge, the yellow card's edge on the left.
  const end = Math.max(0, 2 * cardW + GAP + 2 * SIDE - width);
  const ref = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (showTodo > 0) ref.current?.scrollTo({ x: end, animated: true });
    // Only a new request scrolls; a resize keeps the page it is on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTodo]);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    setPage(e.nativeEvent.contentOffset.x > end / 2 ? 1 : 0);
  }

  return (
    <View style={s.wrap}>
      <Rise>
        <ScrollView
          ref={ref}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToOffsets={[0, end]}
          decelerationRate="fast"
          disableIntervalMomentum
          onScroll={onScroll}
          scrollEventThrottle={32}
          contentContainerStyle={s.row}
        >
          <View style={[s.page, { width: cardW }]}>{hero}</View>
          <View style={[s.page, { width: cardW }]}>{todo}</View>
        </ScrollView>
      </Rise>
      {/* Outside the Rise: its Android shadow room would move an absolute child. */}
      <View style={s.dots} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[s.dot, page === 0 && s.dotOn]} />
        <View style={[s.dot, page === 1 && s.dotOn]} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  // Out to the screen's edges, and up into the sheet's top padding: the
  // yellow card's drawing pops 20 above it, and a scroll row cuts at its edges.
  wrap: {
    marginTop: -24,
    marginHorizontal: -SIDE,
    marginBottom: -12,
    zIndex: 1,
  },
  row: {
    paddingHorizontal: SIDE,
    paddingTop: 24,
    paddingBottom: 26,
    gap: GAP,
  },
  page: {
    flexDirection: 'column',
  },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 9,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: DOT_OFF,
  },
  dotOn: {
    width: 18,
    backgroundColor: look.navy,
  },
});
