import { useMemo, useRef, useState } from 'react';
import { GestureResponderEvent, PanResponder, StyleSheet, View } from 'react-native';
import { look } from '../../../theme';

/**
 * KReader's page slider (`.k-range`): a 4px track, navy up to the page, a
 * 20px white thumb. Dragging shows the page in the top bar (`onPreview`);
 * letting go turns to it (`onCommit`). RN has no slider of its own.
 */
export function PageSlider({
  page,
  total,
  onPreview,
  onCommit,
}: {
  page: number;
  total: number;
  onPreview: (page: number | null) => void;
  onCommit: (page: number) => void;
}) {
  const track = useRef<View>(null);
  const box = useRef({ x: 0, w: 1 });
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const last = Math.max(1, total);
  const shown = drag ?? page;
  const pct = last > 1 ? (Math.min(Math.max(1, shown), last) - 1) / (last - 1) : 0;

  const latest = useRef({ last, onPreview, onCommit });
  latest.current = { last, onPreview, onCommit };

  const responder = useMemo(() => {
    const pageAt = (e: GestureResponderEvent) => {
      const { x, w } = box.current;
      const f = Math.min(1, Math.max(0, (e.nativeEvent.pageX - x) / Math.max(1, w)));
      return Math.round(1 + f * (latest.current.last - 1));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        // Where the track is on screen, measured afresh (the bars slide).
        track.current?.measureInWindow((x, _y, w) => {
          if (w > 0) box.current = { x, w };
        });
        const n = pageAt(e);
        setDrag(n);
        latest.current.onPreview(n);
      },
      onPanResponderMove: (e) => {
        const n = pageAt(e);
        setDrag(n);
        latest.current.onPreview(n);
      },
      onPanResponderRelease: (e) => {
        const n = pageAt(e);
        setDrag(null);
        latest.current.onPreview(null);
        latest.current.onCommit(n);
      },
      onPanResponderTerminate: () => {
        setDrag(null);
        latest.current.onPreview(null);
      },
    });
  }, []);

  return (
    <View
      style={s.wrap}
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Page"
      accessibilityValue={{ min: 1, max: last, now: shown, text: `Page ${shown} of ${last}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const step = Math.max(1, Math.round(last / 20));
        const n = e.nativeEvent.actionName === 'increment' ? Math.min(last, page + step) : Math.max(1, page - step);
        onCommit(n);
      }}
    >
      <View
        ref={track}
        style={s.track}
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
          track.current?.measureInWindow((x, _y, w) => {
            if (w > 0) box.current = { x, w };
          });
        }}
      >
        <View style={[s.fill, { width: `${pct * 100}%` }]} />
      </View>
      <View pointerEvents="none" style={[s.thumb, { left: Math.max(0, Math.min(width - 20, pct * width - 10)) }]} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { height: 36, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: '#DEDBE6', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: look.navy, borderRadius: 2 },
  thumb: {
    position: 'absolute',
    top: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 2px 6px rgba(28,22,51,0.25), 0 0 0 0.5px rgba(17,17,17,0.1)',
  },
});
