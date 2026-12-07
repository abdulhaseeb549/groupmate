import { ReactNode, useEffect, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Rise } from './homeMotion';
import { look } from '../../theme';

/**
 * Board PlanSwipe (his idea, 7 Dec): Home's cards side by side in one swipe
 * row: the yellow card, To do and (his ask, 7 Dec) the group project. Each
 * card is a little narrower than the screen, so the next one's edge shows;
 * a dot per card says which is showing. The cards keep one height (the
 * tallest sets it).
 *
 * `show` changing (to anything but 0) scrolls to card `showPage` (To do):
 * the header's "3 to do today", or a day picked in the week strip.
 */

const SIDE = 20;
const GAP = 12;
// How much of the other card shows at the side.
const PEEK = 24;
const DOT_OFF = '#D3CFDD';

export function HeroSwipe({
  pages,
  show,
  showPage,
  style,
}: {
  pages: ReactNode[];
  show: number;
  showPage: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const n = pages.length;
  const cardW = Math.round(Math.min(width - 2 * SIDE - PEEK, 440));
  // The farthest it scrolls: the last card sits SIDE from the right edge.
  const end = Math.max(0, n * cardW + (n - 1) * GAP + 2 * SIDE - width);
  // Where each card comes to rest: the first and the last against their
  // side of the screen, one between them in the middle (both neighbours peek).
  const offsets = pages.map((_, i) => {
    if (i === 0) return 0;
    if (i === n - 1) return end;
    return Math.min(end, Math.max(0, Math.round(SIDE + i * (cardW + GAP) + cardW / 2 - width / 2)));
  });
  const ref = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const current = Math.min(page, n - 1);

  useEffect(() => {
    if (show > 0) ref.current?.scrollTo({ x: offsets[Math.min(showPage, n - 1)] ?? 0, animated: true });
    // Only a new request scrolls; a resize keeps the card it is on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = e.nativeEvent.contentOffset.x;
    let near = 0;
    offsets.forEach((o, i) => {
      if (Math.abs(o - x) < Math.abs(offsets[near] - x)) near = i;
    });
    setPage(near);
  }

  return (
    <View style={[s.wrap, style]}>
      <Rise>
        <ScrollView
          ref={ref}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToOffsets={offsets}
          decelerationRate="fast"
          disableIntervalMomentum
          onScroll={onScroll}
          scrollEventThrottle={32}
          contentContainerStyle={s.row}
        >
          {pages.map((card, i) => (
            <View key={i} style={[s.page, { width: cardW }]}>
              {card}
            </View>
          ))}
        </ScrollView>
      </Rise>
      {/* Outside the Rise: its Android shadow room would move an absolute child. */}
      <View style={s.dots} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {pages.map((_, i) => (
          <View key={i} style={[s.dot, current === i && s.dotOn]} />
        ))}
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
