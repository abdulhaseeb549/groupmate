import { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from './home/homeMotion';
import { colors } from '../theme';

/**
 * Android draws the app under the clock and battery (edge to edge), so a
 * page that scrolled slid its words and cards under them, and they mixed
 * with the icons (his 7 Dec screenshot of Study). A band of the page's own
 * colour now sits behind the clock.
 *
 * <StatusScrim />: a plain page, whose top is already the page colour, so
 * the band is always there and only shows once something scrolls under it.
 * Put it right after the ScrollView and before any sheet, so a sheet's
 * dimming still covers it. Nothing on web (no status bar).
 */
export function StatusScrim({ color = colors.bg }: { color?: string }) {
  const { top } = useSafeAreaInsets();
  if (top <= 0) return null;
  return <View pointerEvents="none" style={[styles.band, { height: top, backgroundColor: color }]} />;
}

/**
 * A page with a coloured header under the clock (Home, Study, a chapter):
 * while the header is there the clock stays white on it and there is no
 * band. Once the page has scrolled the header's lower edge up to the clock,
 * the band fades in and the clock turns dark.
 *
 * Spread `scroll` on the ScrollView. Give the header's `onLayout` either
 * `onHeaderLayout` (its lower edge counts) or, when the next block overlaps
 * the header (Home's sheet), give that block `onEdgeLayout` (its top edge
 * counts). Both must be direct children of the ScrollView. Render `node`
 * right after the ScrollView; it also replaces the page's <StatusBar />.
 */
export function useHeaderScrim(color: string = colors.bg) {
  const { top } = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const edge = useRef(Number.POSITIVE_INFINITY);
  const lastY = useRef(0);
  const coveredRef = useRef(false);
  const [covered, setCovered] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;

  const update = (y: number) => {
    lastY.current = y;
    const next = y > 0 && y >= edge.current - top;
    if (next !== coveredRef.current) {
      coveredRef.current = next;
      setCovered(next);
    }
  };

  useEffect(() => {
    if (reduce) {
      opacity.setValue(covered ? 1 : 0);
      return;
    }
    const a = Animated.timing(opacity, { toValue: covered ? 1 : 0, duration: 140, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [covered, reduce, opacity]);

  return {
    scroll: {
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => update(e.nativeEvent.contentOffset.y),
      scrollEventThrottle: 16,
    },
    onHeaderLayout: (e: LayoutChangeEvent) => {
      edge.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
      update(lastY.current);
    },
    onEdgeLayout: (e: LayoutChangeEvent) => {
      edge.current = e.nativeEvent.layout.y;
      update(lastY.current);
    },
    node: (
      <>
        <StatusBar style={covered ? 'dark' : 'light'} />
        {top > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.band, { height: top, backgroundColor: color, opacity }]} />
        ) : null}
      </>
    ),
  };
}

/**
 * A plain page with a glow drawn under the clock (the timetable's reading
 * and ready pages): a band there would cut a straight edge through it, so
 * it stays away until the page scrolls, then fades in. The clock's colour
 * is the page's own <StatusBar />. Spread `scroll` on the ScrollView and
 * render `node` right after it.
 */
export function useScrollScrim(color: string = colors.bg) {
  const { top } = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [covered, setCovered] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduce) {
      opacity.setValue(covered ? 1 : 0);
      return;
    }
    const a = Animated.timing(opacity, { toValue: covered ? 1 : 0, duration: 140, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [covered, reduce, opacity]);

  return {
    scroll: {
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => setCovered(e.nativeEvent.contentOffset.y > 0),
      scrollEventThrottle: 16,
    },
    node:
      top > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.band, { height: top, backgroundColor: color, opacity }]} />
      ) : null,
  };
}

const styles = StyleSheet.create({
  band: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
