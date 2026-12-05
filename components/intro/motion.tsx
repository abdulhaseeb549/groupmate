import { ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fadeLayer, shadowRoom } from '../fadeLayer';

/**
 * Motion for the welcome slides and the sign-in screens, copied from the
 * mockup keyframes (agentbuild3.py CSS3): e-rise, e-pop, e-float, e-tw,
 * e-sheet. Opacity and transform only, so everything here runs on the
 * native driver. When the phone asks for reduced motion, every piece
 * renders in its final place and nothing loops.
 */

/** cubic-bezier(.2,.8,.3,1): the mockups' one easing for things arriving. */
export const EASE_ARRIVE = Easing.bezier(0.2, 0.8, 0.3, 1);

// Read once at import, so screens mounted later know the answer on their first frame.
let reduceMotionCache: boolean | null = null;
void AccessibilityInfo.isReduceMotionEnabled()
  .then((value) => {
    reduceMotionCache = value;
  })
  .catch(() => {
    reduceMotionCache = false;
  });

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(reduceMotionCache ?? false);
  useEffect(() => {
    let cancelled = false;
    if (reduceMotionCache === null) {
      void AccessibilityInfo.isReduceMotionEnabled()
        .then((value) => {
          reduceMotionCache = value;
          if (!cancelled) setReduce(value);
        })
        .catch(() => undefined);
    }
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      reduceMotionCache = value;
      setReduce(value);
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);
  return reduce;
}

type RiseProps = {
  children: ReactNode;
  /** Milliseconds, as the mockup's animation-delay. */
  delay?: number;
  /** e-rise lifts 18; e-sheet lifts 60. */
  distance?: number;
  duration?: number;
  /** False holds it hidden (a slide that hasn't come into view yet). */
  play?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Give the Android fade layer room for shadows (only on wrappers without margins of their own). */
  room?: boolean;
};

/** e-rise (.6s, 18px) and e-sheet (.7s, 60px): fade in while lifting into place. */
export function Rise({ children, delay = 0, distance = 18, duration = 600, play = true, style, room = false }: RiseProps) {
  const reduce = useReduceMotion();
  const progress = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const [settled, setSettled] = useState(reduce);

  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      setSettled(true);
      return;
    }
    if (!play) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: EASE_ARRIVE,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setSettled(true);
    });
    return () => animation.stop();
  }, [reduce, play, delay, duration, progress]);

  return (
    <Animated.View
      {...(settled ? null : fadeLayer)}
      style={[
        room ? shadowRoom() : null,
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

type PopProps = {
  children: ReactNode;
  delay?: number;
  /** The resting tilt in degrees (the mockup's --r). */
  rotate?: number;
  play?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * e-pop (.7s): from 60% and clear, overshooting to 106% at 70% of the way,
 * settling at 100%, keeping its tilt the whole time. CSS runs the easing
 * on each keyframe leg, so it runs here as two legs too.
 */
export function Pop({ children, delay = 0, rotate = 0, play = true, style }: PopProps) {
  const reduce = useReduceMotion();
  const progress = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      return;
    }
    if (!play) return;
    const animation = Animated.sequence([
      Animated.timing(progress, { toValue: 0.7, duration: 490, delay, easing: EASE_ARRIVE, useNativeDriver: true }),
      Animated.timing(progress, { toValue: 1, duration: 210, easing: EASE_ARRIVE, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [reduce, play, delay, progress]);

  return (
    // No offscreen layer here: these cards carry boxShadow (drawn with the view,
    // so it fades with it), and a layer would clip that shadow mid-pop.
    <Animated.View
      style={[
        style,
        {
          opacity: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 1] }),
          transform: [
            { scale: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.6, 1.06, 1] }) },
            { rotate: `${rotate}deg` },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** A linear 0→1 clock that loops while `play` is on, started after `delay` ms. */
function useLoopClock(period: number, play: boolean, delay = 0) {
  const reduce = useReduceMotion();
  const clock = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce || !play) return;
    let loop: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      loop = Animated.loop(
        Animated.timing(clock, { toValue: 1, duration: period, easing: Easing.linear, useNativeDriver: true })
      );
      loop.start();
    }, delay);
    return () => {
      clearTimeout(timer);
      loop?.stop();
    };
  }, [reduce, play, period, delay, clock]);
  return { clock, reduce };
}

// Piecewise-linear samples are how a curve rides the native driver.
const SAMPLES = Array.from({ length: 33 }, (_, i) => i / 32);

/**
 * e-float: 3.4s ease-in-out, alternating between 5 up and 6 down. One full
 * there-and-back is 6.8s, which a cosine traces closely. `phase` is the
 * mockup's negative animation-delay in seconds (1.2 for "-1.2s").
 */
export function Float({
  children,
  phase = 0,
  play = true,
  style,
}: {
  children: ReactNode;
  phase?: number;
  play?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { clock, reduce } = useLoopClock(6800, play);
  const shift = phase / 6.8;
  const translateY = clock.interpolate({
    inputRange: SAMPLES,
    outputRange: SAMPLES.map((u) => -5 + (11 * (1 - Math.cos(2 * Math.PI * (u + shift)))) / 2),
  });
  return <Animated.View style={[style, reduce ? null : { transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** The four-point sparkle (ab.sp in the mockups). */
export function Sparkle({ size = 18, fill = '#FFCD4D' }: { size?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z" fill={fill} />
    </Svg>
  );
}

/** e-tw (2.6s): a sparkle that breathes between 70% and 115%, turning 45° at its peak. */
export function Twinkle({
  x,
  y,
  size = 22,
  fill = '#FFCD4D',
  delay = 0,
  play = true,
}: {
  x: number;
  y: number;
  size?: number;
  fill?: string;
  delay?: number;
  play?: boolean;
}) {
  const { clock, reduce } = useLoopClock(2600, play, delay);
  const wave = SAMPLES.map((u) => (1 - Math.cos(2 * Math.PI * u)) / 2);
  const motion = reduce
    ? null
    : {
        opacity: clock.interpolate({ inputRange: SAMPLES, outputRange: wave.map((k) => 0.6 + 0.4 * k) }),
        transform: [
          { scale: clock.interpolate({ inputRange: SAMPLES, outputRange: wave.map((k) => 0.7 + 0.45 * k) }) },
          { rotate: clock.interpolate({ inputRange: SAMPLES, outputRange: wave.map((k) => `${45 * k}deg`) }) },
        ],
      };
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, top: y }, motion]}>
      <Sparkle size={size} fill={fill} />
    </Animated.View>
  );
}

/**
 * e-wig (2.8s): still for 60% of the loop, then a quick ring-ring.
 * The origin sits near the top, where a bell hangs from.
 */
export function Wiggle({ children, play = true, style }: { children: ReactNode; play?: boolean; style?: StyleProp<ViewStyle> }) {
  const { clock, reduce } = useLoopClock(2800, play);
  const rotate = clock.interpolate({
    inputRange: [0, 0.6, 0.68, 0.76, 0.84, 0.92, 1],
    outputRange: ['0deg', '0deg', '-14deg', '12deg', '-8deg', '5deg', '0deg'],
  });
  return (
    <Animated.View style={[style, { transformOrigin: '50% 20%' }, reduce ? null : { transform: [{ rotate }] }]}>
      {children}
    </Animated.View>
  );
}

/** Hides decorative art from screen readers. */
export function Decor({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={style}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </View>
  );
}
