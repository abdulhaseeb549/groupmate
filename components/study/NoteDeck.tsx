import { createContext, memo, ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityActionEvent,
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useReduceMotion } from '../home/homeMotion';
import { Art } from '../books/bookArt';
import { KIND_LOOK } from './kindLook';
import { font } from './ui';

/**
 * A real deck of note cards (Points to remember, today's pack notes).
 *
 * The top card sits on the next two, each a little smaller and peeking out
 * at the bottom. Next throws the top card off to the left with a slight
 * turn while the stack springs up one slot; Previous throws the earlier card
 * back in from the left. The card follows a finger, and a short or slow drag
 * springs back.
 *
 * How it stays flicker-free: every card keeps its own place in the list
 * (`i`, stable keys), and two shared values say where the deck is:
 *   - `fly`   - the card leaving or arriving (sideways, turn, a little fade)
 *   - `stack` - the cards beneath (scale, rise, the back card fading in)
 * A card's look is an interpolation of those values against its own `i`, so
 * when the index changes nothing has to be reset: the values simply finish
 * where the new index says they should be. Native driver throughout.
 *
 * The parent owns the index. The deck animates whenever it changes, and asks
 * the parent (onSwipe) when a swipe should move it.
 */

export type DeckSide = 'left' | 'right';

type Props = {
  /** Cards in the deck (the parent's list or timeline). */
  count: number;
  /** The card on top. */
  index: number;
  /** A card's face. Only called for the top card, its neighbours, and the cards in flight. */
  renderCard: (i: number, enter: Animated.Value, isTop: boolean) => ReactNode;
  /** Background of card i: a few tones from the butter family. */
  toneOf?: (i: number) => string;
  /**
   * A swipe the deck has accepted: 'left' moves on, 'right' goes back (or, with
   * rightSwipe="away", also moves on but throws the card to the right).
   */
  onSwipe: (side: DeckSide) => void;
  /** Whether a swipe that way leads anywhere; if not, the card gives a small "nope" pull-back. */
  canSwipe: (side: DeckSide) => boolean;
  /** 'back' = a right swipe brings the previous card in (default); 'away' = it throws the top card to the right. */
  rightSwipe?: 'back' | 'away';
  /** Which way card i leaves when it is put away (default left). */
  exitSide?: (i: number) => DeckSide;
  /** Screen reader: what the deck says, and its two adjust actions. */
  accessibilityLabel: string;
  accessibilityValue?: string;
  onIncrement?: () => void;
  onDecrement?: () => void;
  style?: StyleProp<ViewStyle>;
};

const TONES = ['#FFF1CC', '#FCE9BE', '#FFF5DA'];
export const butterTone = (i: number) => TONES[i % TONES.length];

// How the stack sits: each slot down is 5% smaller and 10px lower.
const SLOT_SCALE = [1, 0.95, 0.9, 0.85];
const SLOT_DROP = [0, 10, 20, 30];
// Room under the top card for the two peeking edges.
const PEEK_ROOM = 22;
// The shortest a card gets, however little it says.
const MIN_CARD = 240;
// The turn of a card at the end of its flight, and how far out that is (x card width).
const FLY_TURN = 12;
const FLY_FAR = 1.25;
// A completed swipe: 30% of the width, or a quick flick.
const SWIPE_SHARE = 0.3;
const FLICK = 0.45;
// How much the card beneath lifts while you drag (in slots).
const LIFT = 0.35;
const SHADOWS = [
  '0 18px 34px rgba(154,100,0,0.16)',
  '0 10px 22px rgba(154,100,0,0.10)',
  '0 6px 14px rgba(154,100,0,0.06)',
];

const FLY_OUT = Easing.out(Easing.quad);
const STACK_SPRING = { stiffness: 240, damping: 31, mass: 1 }; // damping ratio ~1: settles, no wobble

export function NoteDeck({
  count,
  index,
  renderCard,
  toneOf = butterTone,
  onSwipe,
  canSwipe,
  rightSwipe = 'back',
  exitSide,
  accessibilityLabel,
  accessibilityValue,
  onIncrement,
  onDecrement,
  style,
}: Props) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(340);
  // The free space the deck may use, and each card's natural height at this width.
  const [room, setRoom] = useState(0);
  const [heights, setHeights] = useState<{ width: number; byCard: Record<number, number> }>({ width: 0, byCard: {} });
  const fly = useRef(new Animated.Value(index)).current;
  const stack = useRef(new Animated.Value(index)).current;
  const fade = useRef(new Animated.Value(1)).current;

  // Per card: which way it flies (1 = left, -1 = right) and its content's arrival.
  const flips = useRef(new Map<number, Animated.Value>()).current;
  const enters = useRef(new Map<number, Animated.Value>()).current;
  const flipOf = (i: number) => {
    let v = flips.get(i);
    if (!v) flips.set(i, (v = new Animated.Value(1)));
    return v;
  };
  const enterOf = (i: number) => {
    let v = enters.get(i);
    if (!v) enters.set(i, (v = new Animated.Value(1)));
    return v;
  };

  // Latest props for the gesture handlers, which are made once.
  const live = useRef({ index, count, width, reduce, onSwipe, canSwipe, rightSwipe, exitSide });
  live.current = { index, count, width, reduce, onSwipe, canSwipe, rightSwipe, exitSide };

  // Set by a release that completed a swipe: the index change that follows
  // continues from where the finger let go, and skips the content rise.
  const dragShare = useRef<number | null>(null);
  const shown = useRef(index);

  useLayoutEffect(() => {
    const from = shown.current;
    if (from === index) return;
    shown.current = index;
    const forward = index > from;
    const share = dragShare.current;
    dragShare.current = null;

    if (forward) {
      for (let i = from; i < index; i++) flipOf(i).setValue(exitSide?.(i) === 'right' ? -1 : 1);
    } else {
      for (let i = index; i < from; i++) flipOf(i).setValue(1);
    }

    fly.stopAnimation();
    stack.stopAnimation();

    if (reduce) {
      // Reduce motion: a quick cross-fade, nothing flies.
      fade.stopAnimation();
      Animated.timing(fade, { toValue: 0, duration: 90, useNativeDriver: true }).start(() => {
        fly.setValue(index);
        stack.setValue(index);
        Animated.timing(fade, { toValue: 1, duration: 150, useNativeDriver: true }).start();
      });
      return;
    }

    const base = forward ? 260 : 300;
    const duration = share === null ? base : Math.max(120, Math.round(base * (1 - Math.min(share, 0.75))));
    Animated.parallel([
      Animated.timing(fly, { toValue: index, duration, easing: FLY_OUT, useNativeDriver: true }),
      Animated.spring(stack, { toValue: index, ...STACK_SPRING, useNativeDriver: true }),
    ]).start();

    if (share === null) {
      const enter = enterOf(index);
      enter.setValue(0);
      Animated.timing(enter, {
        toValue: 1,
        duration: 320,
        delay: forward ? 0 : 80,
        easing: FLY_OUT,
        useNativeDriver: true,
      }).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Cards that will never come back don't need their values.
  useEffect(() => {
    for (const key of [...flips.keys()]) if (key < index - 3 || key >= count) flips.delete(key);
    for (const key of [...enters.keys()]) if (key < index - 3 || key >= count) enters.delete(key);
  }, [index, count, flips, enters]);

  const springBack = (elastic: boolean) => {
    const k = live.current.index;
    Animated.parallel([
      Animated.spring(fly, elastic
        ? { toValue: k, stiffness: 320, damping: 15, mass: 1, useNativeDriver: true }
        : { toValue: k, ...STACK_SPRING, useNativeDriver: true }),
      Animated.spring(stack, { toValue: k, ...STACK_SPRING, useNativeDriver: true }),
    ]).start();
  };

  /** Where a finger at dx puts the deck. */
  const dragTo = (dx: number) => {
    const { index: k, width: w, canSwipe: can, rightSwipe: right } = live.current;
    const far = w * FLY_FAR;
    const side: DeckSide = dx < 0 ? 'left' : 'right';
    const clamped = Math.max(-w, Math.min(w, dx));
    if (!can(side)) {
      // Nothing that way: the top card gives a little, with rising resistance.
      const give = Math.sign(dx) * Math.min(w * 0.14, Math.abs(dx) * 0.28);
      flipOf(k).setValue(side === 'left' ? 1 : -1);
      fly.setValue(k + Math.abs(give) / far);
      stack.setValue(k);
      return;
    }
    const share = Math.abs(clamped) / w;
    if (side === 'left' || right === 'away') {
      flipOf(k).setValue(side === 'left' ? 1 : -1);
      fly.setValue(k + Math.abs(clamped) / far);
      stack.setValue(k + LIFT * share);
    } else {
      // The previous card slides in from the left under the finger.
      flipOf(k - 1).setValue(1);
      fly.setValue(k - clamped / far);
      stack.setValue(k - LIFT * share);
    }
  };

  const pan = useRef(
    PanResponder.create({
      // Only a mostly sideways move is ours; up and down stay with the card's scroll.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        fly.stopAnimation();
        stack.stopAnimation();
      },
      onPanResponderMove: (_, g) => {
        if (!live.current.reduce) dragTo(g.dx);
      },
      onPanResponderRelease: (_, g) => {
        const { width: w, canSwipe: can, onSwipe: swipe } = live.current;
        const side: DeckSide = g.dx < 0 ? 'left' : 'right';
        const far = Math.abs(g.dx) >= w * SWIPE_SHARE;
        const flick = Math.abs(g.vx) >= FLICK && Math.sign(g.vx) === Math.sign(g.dx) && Math.abs(g.dx) > 16;
        if ((far || flick) && can(side)) {
          dragShare.current = live.current.reduce ? null : Math.min(1, Math.abs(g.dx) / w);
          swipe(side);
          return;
        }
        if (live.current.reduce) return;
        if ((far || flick) && !can(side)) {
          nope(side, Math.abs(g.dx));
          return;
        }
        springBack(false);
      },
      onPanResponderTerminate: () => springBack(false),
    })
  ).current;

  /** The last card (or the first): a small elastic pull-back. */
  function nope(side: DeckSide, dragged: number) {
    const { index: k, width: w } = live.current;
    flipOf(k).setValue(side === 'left' ? 1 : -1);
    if (dragged > w * 0.08) {
      springBack(true);
      return;
    }
    Animated.timing(fly, { toValue: k + 0.06, duration: 90, easing: FLY_OUT, useNativeDriver: true }).start(() =>
      springBack(true)
    );
  }

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    if (w > 0 && w !== width) setWidth(w);
    if (h > 0 && h !== room) setRoom(h);
  };

  const onMeasured = (i: number, h: number) => {
    const height = Math.ceil(h);
    setHeights((prev) => {
      const fresh = prev.width === width ? prev.byCard : {};
      if (prev.width === width && fresh[i] === height) return prev;
      return { width, byCard: { ...fresh, [i]: height } };
    });
  };

  // ONE height for the whole deck: the tallest card, between MIN_CARD and the
  // room there is. Every card matches, so the peeking edges line up and
  // nothing jumps; only a card taller than the room scrolls inside itself.
  const measured = heights.width === width ? heights.byCard : {};
  let tallest = 0;
  let measuredAll = room > 0;
  for (let i = 0; i < count; i++) {
    const h = measured[i];
    if (h === undefined) measuredAll = false;
    else tallest = Math.max(tallest, h);
  }
  const maxCard = Math.max(0, room - PEEK_ROOM);
  const cardHeight = Math.min(maxCard, Math.max(MIN_CARD, tallest));
  const deckHeight = cardHeight + PEEK_ROOM;
  // A little above the middle of the free space: the optical centre.
  const lift = Math.max(0, Math.round((room - deckHeight) * 0.42));

  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') onIncrement?.();
    else if (e.nativeEvent.actionName === 'decrement') onDecrement?.();
  };

  // The top card, the two beneath it, the back card fading in, and the cards
  // still flying off (or ready to fly back in). Back-most first, so the top
  // card draws last.
  const first = Math.max(0, index - 2);
  const last = Math.min(count - 1, index + 3);
  const cards: ReactNode[] = [];
  for (let i = last; i >= first; i--) {
    const slot = i - index;
    const withFace = slot <= 1;
    cards.push(
      <DeckCard
        key={i}
        i={i}
        slot={slot}
        width={width}
        fly={fly}
        stack={stack}
        flip={flipOf(i)}
        tone={toneOf(i)}
      >
        {withFace ? renderCard(i, enterOf(i), slot === 0) : null}
      </DeckCard>
    );
  }

  const measuring: ReactNode[] = [];
  if (room > 0) {
    for (let i = 0; i < count; i++) {
      if (measured[i] !== undefined) continue;
      measuring.push(
        <View key={i} style={styles.measureCard} onLayout={(e) => onMeasured(i, e.nativeEvent.layout.height)}>
          {renderCard(i, STILL, false)}
        </View>
      );
    }
  }

  return (
    <View style={[styles.room, style]} onLayout={onLayout}>
      {measuring.length > 0 ? (
        <View
          pointerEvents="none"
          style={[styles.measure, { width }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Measuring.Provider value>{measuring}</Measuring.Provider>
        </View>
      ) : null}
    <Animated.View
      {...pan.panHandlers}
      // Hidden for the one frame before every card is measured.
      style={[styles.deck, { marginTop: lift, height: deckHeight, opacity: fade }, !measuredAll && styles.hidden]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue ? { text: accessibilityValue } : undefined}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
    >
      {cards}
    </Animated.View>
    </View>
  );
}

// Card faces drawn only to be measured: no scroll view, natural height.
const Measuring = createContext(false);
const STILL = new Animated.Value(1);

type CardProps = {
  i: number;
  slot: number;
  width: number;
  fly: Animated.Value;
  stack: Animated.Value;
  flip: Animated.Value;
  tone: string;
  children: ReactNode;
};

const DeckCard = memo(function DeckCard({ i, slot, width, fly, stack, flip, tone, children }: CardProps) {
  const motion = useMemo(() => {
    const far = width * FLY_FAR;
    // Sideways: 0 while the card is in the deck, -far once it has flown (x flip for a right throw).
    const out = fly.interpolate({ inputRange: [i, i + 1], outputRange: [0, -far], extrapolate: 'clamp' });
    const x = Animated.multiply(out, flip);
    return {
      x,
      turn: x.interpolate({ inputRange: [-far, far], outputRange: [`-${FLY_TURN}deg`, `${FLY_TURN}deg`] }),
      // Fades a little, and only once it is mostly off the deck (no text showing through).
      flyFade: fly.interpolate({ inputRange: [i, i + 0.7, i + 1], outputRange: [1, 1, 0.6], extrapolate: 'clamp' }),
      scale: stack.interpolate({
        inputRange: [i - 3, i - 2, i - 1, i],
        outputRange: [SLOT_SCALE[3], SLOT_SCALE[2], SLOT_SCALE[1], SLOT_SCALE[0]],
        extrapolate: 'clamp',
      }),
      drop: stack.interpolate({
        inputRange: [i - 3, i - 2, i - 1, i],
        outputRange: [SLOT_DROP[3], SLOT_DROP[2], SLOT_DROP[1], SLOT_DROP[0]],
        extrapolate: 'clamp',
      }),
      // The card coming into the back slot fades in; anything further back is hidden.
      backFade: stack.interpolate({ inputRange: [i - 3, i - 2], outputRange: [0, 1], extrapolate: 'clamp' }),
    };
  }, [i, width, fly, stack, flip]);

  return (
    <Animated.View
      pointerEvents={slot === 0 ? 'auto' : 'none'}
      importantForAccessibility={slot === 0 ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={slot !== 0}
      style={[
        styles.card,
        {
          backgroundColor: tone,
          boxShadow: SHADOWS[Math.max(0, Math.min(2, slot))],
          opacity: Animated.multiply(motion.flyFade, motion.backFade),
          transform: [
            { translateX: motion.x },
            { translateY: motion.drop },
            { rotate: motion.turn },
            { scale: motion.scale },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
});

/**
 * The scrolling inside of a card: long cards scroll up and down, and only a
 * mostly sideways drag moves the deck.
 */
export function CardScroll({ isTop, children }: { isTop: boolean; children: ReactNode }) {
  if (useContext(Measuring)) return <View style={styles.scrollInner}>{children}</View>;
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollInner}
      scrollEnabled={isTop}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      {children}
    </ScrollView>
  );
}

/** The arriving card's number, chip and title: a 6px rise and fade, 40ms apart. */
export function Arrive({
  enter,
  order,
  style,
  children,
}: {
  enter: Animated.Value;
  order: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const motion = useMemo(() => {
    // 40ms of the 320ms rise per step.
    const start = Math.min(0.5, order * 0.125);
    return {
      opacity: enter.interpolate({ inputRange: [start, start + 0.5], outputRange: [0, 1], extrapolate: 'clamp' }),
      rise: enter.interpolate({ inputRange: [start, start + 0.5], outputRange: [6, 0], extrapolate: 'clamp' }),
    };
  }, [enter, order]);
  return (
    <Animated.View style={[style, { opacity: motion.opacity, transform: [{ translateY: motion.rise }] }]}>
      {children}
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */
/* The card face both pagers share                                      */
/* ------------------------------------------------------------------ */

const INK = '#3A2C00';
export const GOLD = '#E0A400';
export const CHIP_INK = '#6B5000';

export function NoteFace({
  chip,
  heading,
  formula,
  points,
  footer,
  enter,
  isTop,
}: {
  chip?: ReactNode;
  heading: string;
  formula?: string | null;
  points: string[];
  footer?: ReactNode;
  enter: Animated.Value;
  isTop: boolean;
}) {
  return (
    <CardScroll isTop={isTop}>
      <View style={face.headRow}>
        <Arrive enter={enter} order={0}>
          <View style={face.kind}>
            <Art name={KIND_LOOK.notes.art} size={21} color={KIND_LOOK.notes.icon} />
          </View>
        </Arrive>
        {chip ? (
          <Arrive enter={enter} order={1} style={face.chipWrap}>
            {chip}
          </Arrive>
        ) : null}
      </View>
      <Arrive enter={enter} order={2}>
        <Text style={face.heading} accessibilityRole="header">
          {heading}
        </Text>
      </Arrive>
      {formula ? (
        <View style={face.formula}>
          <Text style={face.formulaText}>{formula}</Text>
        </View>
      ) : null}
      <View style={face.points}>
        {points.map((p, i) => (
          <View key={i} style={face.point}>
            <View style={face.dot} />
            <Text style={face.pointText}>{p}</Text>
          </View>
        ))}
      </View>
      {footer ? <View style={face.footer}>{footer}</View> : null}
    </CardScroll>
  );
}

/** The pale chip at the card's top right. */
export function FaceChip({ icon, label }: { icon?: ReactNode; label: string }) {
  return (
    <View style={face.chip}>
      {icon}
      <Text style={face.chipText} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Progress: a segment per card, filling as the card arrives           */
/* ------------------------------------------------------------------ */

export type SegState = 'past' | 'now' | 'future';

export function DeckProgress({
  states,
  label,
  style,
}: {
  states: SegState[];
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[bar.row, style]} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      {states.map((s, i) => (
        <Segment key={i} state={s} />
      ))}
    </View>
  );
}

function Segment({ state }: { state: SegState }) {
  const filled = state !== 'future';
  const fill = useRef(new Animated.Value(filled ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(fill, {
      toValue: filled ? 1 : 0,
      duration: 280,
      easing: FLY_OUT,
      useNativeDriver: false,
    }).start();
  }, [filled, fill]);
  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View style={bar.seg}>
      <Animated.View style={[bar.fill, state === 'now' ? bar.now : bar.past, { width }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  room: {
    flex: 1,
    // A mouse drag on web would otherwise select the card's text.
    userSelect: 'none',
  },
  hidden: {
    opacity: 0,
  },
  measure: {
    position: 'absolute',
    left: 0,
    top: 0,
    opacity: 0,
  },
  measureCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
  deck: {
    alignSelf: 'stretch',
  },
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: PEEK_ROOM,
    borderRadius: 30,
    // Scale from the bottom edge, so the cards beneath peek out below.
    transformOrigin: 'bottom',
  },
  scroll: {
    flex: 1,
    borderRadius: 30,
    overflow: 'hidden',
  },
  scrollInner: {
    flexGrow: 1,
    padding: 22,
  },
});

const face = StyleSheet.create({
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  // No 01, 02 (his 7 Dec ask): the Notes mark on a pale tile.
  kind: {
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
  chip: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.7)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  chipText: {
    flexShrink: 1,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: CHIP_INK,
  },
  heading: {
    marginTop: 14,
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: INK,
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
    marginTop: 16,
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
  footer: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    paddingTop: 18,
  },
  pointText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
    color: INK,
  },
});

const bar = StyleSheet.create({
  row: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  seg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E4E1EC',
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  past: {
    backgroundColor: '#7479EE',
  },
  now: {
    backgroundColor: '#1E2257',
  },
});
