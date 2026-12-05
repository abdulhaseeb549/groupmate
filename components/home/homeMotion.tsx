import { ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { fadeLayer, shadowRoom } from '../fadeLayer';

/**
 * Small motion pieces for Home B. React Native Animated only (no reanimated
 * in this project), native driver throughout, and every one of them goes
 * still when the phone asks for reduced motion.
 */

/** True while the system "reduce motion" setting is on. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (alive) setReduce(on);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

// The boards' `rise` keyframe: 8px up and in, .35s, cubic-bezier(.2,.8,.3,1).
const RISE_EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

const ROOM = shadowRoom();

/**
 * Fades a block up into place on mount, or again whenever `replayKey`
 * changes (the day list does this when another day is picked). Like
 * FadeIn, the block fades as one layer on Android while it moves, so card
 * shadows don't show through as grey boxes; keep margins off this wrapper.
 */
export function Rise({
  children,
  delay = 0,
  replayKey,
  style,
}: {
  children: ReactNode;
  delay?: number;
  replayKey?: string | number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      setSettled(true);
      return;
    }
    progress.setValue(0);
    setSettled(false);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 350,
      delay,
      easing: RISE_EASE,
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) setSettled(true);
    });
    return () => anim.stop();
    // `delay` is read once per run on purpose: changing it must not replay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress, replayKey, reduce]);

  return (
    <Animated.View
      {...(settled ? null : fadeLayer)}
      style={[
        ROOM,
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

type PressScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  /** Applied to the scaling wrapper (size, radius, shadow). */
  style?: StyleProp<ViewStyle>;
  /** Applied to the Pressable itself (flex in a row or column). */
  containerStyle?: StyleProp<ViewStyle>;
  /** Pressed size, the boards' `.press:active` is 0.97. */
  to?: number;
};

/** A pressable that shrinks a touch while held (boards' `.press`). */
export function PressScale({ children, style, containerStyle, to = 0.97, onPressIn, onPressOut, ...rest }: PressScaleProps) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;

  function animate(toValue: number) {
    if (reduce) return;
    Animated.timing(scale, {
      toValue,
      duration: 180,
      easing: RISE_EASE,
      useNativeDriver: true,
    }).start();
  }

  return (
    <Pressable
      {...rest}
      style={containerStyle}
      onPressIn={(e) => {
        animate(to);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        animate(1);
        onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** The tick's `pop`: .6 → 1.15 → 1 over .35s. Call `pop()` when it turns on. */
export function usePop() {
  const reduce = useReduceMotion();
  const value = useRef(new Animated.Value(1)).current;
  function pop() {
    if (reduce) return;
    value.setValue(0.6);
    Animated.sequence([
      Animated.timing(value, { toValue: 1.15, duration: 210, easing: RISE_EASE, useNativeDriver: true }),
      Animated.timing(value, { toValue: 1, duration: 140, easing: RISE_EASE, useNativeDriver: true }),
    ]).start();
  }
  return { scale: value, pop };
}
