import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, AppState, Easing, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg from 'react-native-svg';
import { useReduceMotion } from '../home/homeMotion';
import { BEE_ART, BeePose, BOX_H, BOX_W, CONFETTI, GROUND_C, POSE_BASE, Slot, SlotProps } from './beeArt';

export type { BeePose } from './beeArt';

/**
 * Syllabee, the bee. The drawing is generated (beeArt.tsx) from the same
 * numbers as the vector poses in "GroupMate design/bee/vector"; the motion
 * copies bee-motion.html timing for timing.
 *
 * - The whole bee floats / jumps / breathes as one View (native driver).
 * - Wings, eyelids, antennae and each pose's own action move inside the
 *   drawing (JS driver: react-native-svg props cannot use the native one).
 * - One Animated value per loop, shared by every part on that loop.
 * - Loops stop when the bee unmounts, when the app leaves the screen, or
 *   when `animate` is false. Reduce motion: the blink only (Break: still).
 *
 * Decorative: hidden from screen readers (the words next to it say it).
 */

type Props = {
  pose: BeePose;
  /** Width in points; the height is 420/470 of it. */
  size: number;
  /** False draws the still pose (use it while the bee is covered). Default true. */
  animate?: boolean;
  /** On a dark screen: no ground shadow, and the Break bee's z z turn light. */
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
};

const NAVY = '#1E2257';
const Z_ON_DARK = 'rgba(255,255,255,0.85)';

export const Bee = memo(function Bee({ pose, size, animate = true, dark = false, style }: Props) {
  const reduce = useReduceMotion();
  const active = useAppActive();
  const mode: Mode = !animate || !active ? 'still' : reduce ? 'blink' : 'full';
  const ink = dark ? Z_ON_DARK : NAVY;
  const motion = useMemo(() => buildMotion(pose, size, mode, ink), [pose, size, mode, ink]);

  useEffect(() => {
    const anims = motion.loops.map(startLoop);
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [motion]);

  const art = BEE_ART[pose];
  const s = motion.slot;
  // The drawing only re-renders when the pose, size or mode changes.
  const ground = useMemo(() => (art.ground ? art.ground(s) : null), [art, s]);
  const bee = useMemo(() => art.bee(s), [art, s]);
  const fx = useMemo(() => (art.fx ? art.fx(s) : null), [art, s]);

  const w = size;
  const h = (size * BOX_H) / BOX_W;
  const box = `0 0 ${BOX_W} ${BOX_H}`;
  return (
    <View
      style={[{ width: w, height: h }, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      {ground && !dark ? (
        <Animated.View style={[StyleSheet.absoluteFill, motion.groundStyle]}>
          <Svg width={w} height={h} viewBox={box}>
            {ground}
          </Svg>
        </Animated.View>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, motion.beeStyle]}>
        <Svg width={w} height={h} viewBox={box}>
          {bee}
        </Svg>
      </Animated.View>
      {fx ? (
        <View style={StyleSheet.absoluteFill}>
          <Svg width={w} height={h} viewBox={box}>
            {fx}
          </Svg>
        </View>
      ) : null}
    </View>
  );
});

// ---------------------------------------------------------------------------
// On screen?
// ---------------------------------------------------------------------------

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setActive(st === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

// ---------------------------------------------------------------------------
// Keyframes → interpolation (sampled, so it also runs on the native driver)
// ---------------------------------------------------------------------------

type Ease = (t: number) => number;
const STD = Easing.bezier(0.45, 0, 0.55, 1);
const SPRING = Easing.bezier(0.34, 1.56, 0.64, 1);
const CSS_EASE = Easing.bezier(0.25, 0.1, 0.25, 1);
const LINEAR: Ease = (t) => t;

/** [time 0..1 of the CSS cycle, value, easing from this stop to the next]. */
type Stop = [number, number, Ease?];

/** A loop: one Animated value running 0 → 1 over `ms`, again and again. */
type Loop = {
  v: Animated.Value;
  ms: number;
  native: boolean;
  /** Blink: run only over a short window, then wait. */
  window?: { runMs: number; waitMs: number; firstMs: number };
};

const NATIVE = Platform.OS !== 'web';

function startLoop(l: Loop): Animated.CompositeAnimation {
  l.v.setValue(0);
  if (l.window) {
    const { runMs, waitMs, firstMs } = l.window;
    return Animated.sequence([
      Animated.delay(firstMs),
      Animated.loop(
        Animated.sequence([
          Animated.timing(l.v, { toValue: 1, duration: runMs, easing: Easing.linear, useNativeDriver: false }),
          Animated.delay(waitMs),
        ])
      ),
    ]);
  }
  return Animated.loop(Animated.timing(l.v, { toValue: 1, duration: l.ms, easing: Easing.linear, useNativeDriver: l.native && NATIVE }));
}

function valueAt(stops: Stop[], c: number, ease: Ease): number {
  if (c <= stops[0][0]) return stops[0][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, v0, e] = stops[i];
    const [t1, v1] = stops[i + 1];
    if (c <= t1) {
      if (t1 === t0) return v1;
      return v0 + (v1 - v0) * (e ?? ease)((c - t0) / (t1 - t0));
    }
  }
  return stops[stops.length - 1][1];
}

/**
 * One CSS animation on a loop value.
 * @param cssMs the CSS duration; `alternate` loops run for twice that.
 * @param delayMs the CSS delay (negative starts part-way in).
 */
function track(
  l: Loop,
  stops: Stop[],
  { cssMs, ease = STD, alternate = false, delayMs = 0 }: { cssMs: number; ease?: Ease; alternate?: boolean; delayMs?: number }
): Animated.AnimatedInterpolation<number> {
  const L = l.ms;
  const n = Math.max(8, Math.min(240, Math.round(L / 16.67)));
  const input: number[] = [];
  const output: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    let tau = (x * L - delayMs) % L;
    if (tau < 0) tau += L;
    let c: number;
    if (alternate) {
      const iter = Math.floor(tau / cssMs);
      const w = (tau - iter * cssMs) / cssMs;
      c = iter % 2 === 0 ? w : 1 - w;
    } else {
      c = tau / cssMs;
    }
    input.push(x);
    output.push(valueAt(stops, Math.min(1, c), ease));
  }
  return l.v.interpolate({ inputRange: input, outputRange: output });
}

// ---------------------------------------------------------------------------
// The motion of each pose (bee-motion.html)
// ---------------------------------------------------------------------------

type Mode = 'full' | 'blink' | 'still';

type Motion = {
  loops: Loop[];
  slot: Slot;
  beeStyle: Animated.WithAnimatedValue<ViewStyle> | null;
  groundStyle: Animated.WithAnimatedValue<ViewStyle> | null;
};

// The blink: every 3.5 s, closed 93.5–94.5 % of the cycle (the lid slides down, a lash shows while shut).
const BLINK_MS = 3500;
const BLINK_FROM = 0.9;
const BLINK_DELAY: Partial<Record<BeePose, number>> = { hello: -300, search: -1900, done: -1200, ohno: -2600 };

/** Still pose: each slot as the drawing has it. */
function stillSlot(ink: string) {
  return (name: string, still?: number | number[]): SlotProps => {
    if (name === 'lid') return { translateY: still as number };
    if (name === 'lash' || name === 'brows') return { opacity: still as number };
    if (name === 'z1' || name === 'z2') return { stroke: ink };
    return {};
  };
}

function buildMotion(pose: BeePose, size: number, mode: Mode, ink: string): Motion {
  const still = stillSlot(ink);
  if (mode === 'still') return { loops: [], slot: still, beeStyle: null, groundStyle: null };

  const k = size / BOX_W; // points per drawing unit
  const loops: Loop[] = [];
  const loop = (ms: number, native = false): Loop => {
    const l: Loop = { v: new Animated.Value(0), ms, native };
    loops.push(l);
    return l;
  };
  const made = new Map<string, SlotProps>();
  const makers: Record<string, (still?: number | number[]) => SlotProps> = {};

  // ---- blink (both modes; the sleeping bee keeps its eyes shut)
  if (BLINK_DELAY[pose] !== undefined) {
    const at = -(BLINK_DELAY[pose] as number); // ms into the cycle at the start
    const blink: Loop = {
      v: new Animated.Value(0),
      ms: BLINK_MS * (1 - BLINK_FROM),
      native: false,
      window: {
        runMs: BLINK_MS * (1 - BLINK_FROM),
        waitMs: BLINK_MS * BLINK_FROM,
        firstMs: (((BLINK_MS * BLINK_FROM - at) % BLINK_MS) + BLINK_MS) % BLINK_MS,
      },
    };
    loops.push(blink);
    // Window 90 % → 100 % of the cycle, as 0 → 1.
    const u = (pct: number) => (pct / 100 - BLINK_FROM) / (1 - BLINK_FROM);
    makers.lid = (still) => ({
      translateY: blink.v.interpolate({
        inputRange: sampleRange(),
        outputRange: sampleRange().map((x) =>
          valueAt(
            [
              [0, still as number],
              [u(93.5), 0],
              [u(94.5), 0],
              [u(98), still as number],
              [1, still as number],
            ],
            x,
            STD
          )
        ),
      }),
    });
    makers.lash = () => ({
      opacity: blink.v.interpolate({
        inputRange: [0, u(92.6), u(93.2), u(95.2), u(95.8), 1],
        outputRange: [0, 0, 1, 1, 0, 0],
      }),
    });
  }

  let beeStyle: Motion['beeStyle'] = null;
  let groundStyle: Motion['groundStyle'] = null;

  if (mode === 'full') {
    // ---- float (the whole bee, native)
    const floatMs = pose === 'ohno' ? 1600 : 1200;
    const amp = pose === 'break' ? 1 : 5;
    const fl = loop(floatMs * 2, true);
    const floatY = track(fl, [[0, amp], [1, -amp]], { cssMs: floatMs, alternate: true });
    const tf: Record<string, Animated.Animated>[] = [{ translateY: Animated.multiply(floatY, k) }];

    // ---- ground shadow (native)
    const gc = GROUND_C[pose];
    if (gc) {
      const origin = [gc[0] * k, gc[1] * k, 0];
      if (pose === 'done') {
        const j = loop(2000, true);
        const st: Stop[] = [[0, 1], [0.14, 1], [0.46, 0.72], [0.62, 1], [1, 1]];
        const op: Stop[] = [[0, 1], [0.14, 1], [0.46, 0.55], [0.62, 1], [1, 1]];
        groundStyle = {
          transformOrigin: origin,
          opacity: track(j, op, { cssMs: 2000 }),
          transform: [{ scale: track(j, st, { cssMs: 2000 }) }],
        };
        // ---- Done!: squash, stretch up, land, settle (2 s), on the same native value
        const B1 = Easing.bezier(0.2, 0.7, 0.3, 1);
        const B2 = Easing.bezier(0.55, 0, 0.8, 0.4);
        const jy: Stop[] = [[0, 0, STD], [0.14, 0, B1], [0.34, -28, STD], [0.46, -33, B2], [0.62, 0, SPRING], [0.76, 0, STD], [0.88, 0], [1, 0]];
        const jx: Stop[] = [[0, 1, STD], [0.14, 1.07, B1], [0.34, 0.95, STD], [0.46, 1, B2], [0.62, 1.07, SPRING], [0.76, 0.98, STD], [0.88, 1], [1, 1]];
        const jsy: Stop[] = [[0, 1, STD], [0.14, 0.91, B1], [0.34, 1.07, STD], [0.46, 1, B2], [0.62, 0.92, SPRING], [0.76, 1.02, STD], [0.88, 1], [1, 1]];
        tf.push(
          { translateY: Animated.multiply(track(j, jy, { cssMs: 2000 }), k) },
          { scaleX: track(j, jx, { cssMs: 2000 }) },
          { scaleY: track(j, jsy, { cssMs: 2000 }) }
        );
      } else {
        const g = loop(2400, true);
        groundStyle = {
          transformOrigin: origin,
          opacity: track(g, [[0, 1], [1, 0.75]], { cssMs: 1200, alternate: true }),
          transform: [{ scale: track(g, [[0, 1], [1, 0.9]], { cssMs: 1200, alternate: true }) }],
        };
      }
    }
    if (pose === 'break') {
      // breathing: scaleY 1 → 1.03 from the bottom, 3 s each way
      const br = loop(6000, true);
      tf.push({ scaleY: track(br, [[0, 1], [1, 1.03]], { cssMs: 3000, alternate: true }) });
    }
    const base = POSE_BASE[pose];
    const transform = tf as unknown as NonNullable<Motion['beeStyle']>['transform'];
    beeStyle = base ? { transformOrigin: [base[0] * k, base[1] * k, 0], transform } : { transform };

    // ---- wings: a fast flicker (Break: a slow, eased beat)
    const slow = pose === 'break';
    const fw = loop(slow ? 1000 : 120);
    const wingOpts = { cssMs: slow ? 500 : 60, alternate: true, ease: slow ? STD : LINEAR };
    const wing = { rotation: track(fw, [[0, 0], [1, -7]], wingOpts), scaleY: track(fw, [[0, 1], [1, 0.84]], wingOpts) };
    makers.wing = () => wing;

    // ---- antennae: the stalk sways, the tip follows a beat later
    const an = loop(2400);
    const sway = (a: number): Stop[] => [[0, a], [0.5, -a], [1, a]];
    const TIP = Easing.bezier(0.34, 0, 0.3, 1);
    const tipL = { rotation: track(an, sway(7), { cssMs: 2400, ease: TIP, delayMs: -750 }) };
    const tipR = { rotation: track(an, sway(-7), { cssMs: 2400, ease: TIP, delayMs: -750 }) };
    makers.tipL = () => tipL;
    makers.tipR = () => tipR;
    if (pose === 'ohno') {
      // Oh no: the antennae sag, the face droops (4 s each way); a tear every 2 s
      const dr = loop(8000);
      const o = { cssMs: 4000, alternate: true };
      const antL = { rotation: track(dr, [[0, 0], [1, -9]], o) };
      const antR = { rotation: track(dr, [[0, 0], [1, 9]], o) };
      const face = { translateY: track(dr, [[0, 0], [1, 4]], o), rotation: track(dr, [[0, 0], [1, 1.2]], o) };
      makers.antL = () => antL;
      makers.antR = () => antR;
      makers.face = () => face;
      const te = loop(2000);
      const B = Easing.bezier(0.55, 0, 0.9, 0.5);
      const drop = (delayMs: number) => ({
        translateY: track(te, [[0, -14, STD], [0.42, 0, B], [0.82, 34, CSS_EASE], [0.92, 44], [1, 44]], { cssMs: 2000, delayMs }),
        scaleX: track(te, [[0, 0.3, STD], [0.42, 1, B], [0.82, 0.92, CSS_EASE], [0.92, 0.8], [1, 0.8]], { cssMs: 2000, delayMs }),
        scaleY: track(te, [[0, 0.3, STD], [0.42, 1, B], [0.82, 1.06, CSS_EASE], [0.92, 0.8], [1, 0.8]], { cssMs: 2000, delayMs }),
        opacity: track(te, [[0, 0], [0.12, 1], [0.82, 1], [0.92, 0], [1, 0]], { cssMs: 2000, delayMs, ease: LINEAR }),
      });
      const d0 = drop(0);
      const d1 = drop(-1000);
      makers.drop0 = () => d0;
      makers.drop1 = () => d1;
    } else {
      const antL = { rotation: track(an, sway(2.5), { cssMs: 2400, delayMs: -950 }) };
      const antR = { rotation: track(an, sway(-2.5), { cssMs: 2400, delayMs: -950 }) };
      makers.antL = () => antL;
      makers.antR = () => antR;
    }

    if (pose === 'hello') {
      // three waves from the shoulder, a pause (2.8 s), the head tilts in
      const a = loop(2800);
      const armR = {
        rotation: track(a, [[0, 0], [0.09, 13], [0.18, -5], [0.27, 13], [0.36, -5], [0.45, 13], [0.56, 0], [1, 0]], { cssMs: 2800 }),
      };
      const face = {
        rotation: track(a, [[0, 0], [0.25, -3.5], [0.45, -3.5], [0.62, 0.6], [0.72, 0], [1, 0]], { cssMs: 2800 }),
        translateX: track(a, [[0, 0], [0.25, -2], [0.45, -2], [0.62, 0], [1, 0]], { cssMs: 2800 }),
      };
      makers.armR = () => armR;
      makers.face = () => face;
      const sp = loop(1400);
      const spark = (delayMs: number, o: number[]) => ({
        originX: o[0],
        originY: o[1],
        scale: track(sp, [[0, 0.4], [0.25, 1.1], [0.45, 1], [0.7, 1], [1, 0.8]], { cssMs: 1400, ease: SPRING, delayMs }),
        opacity: track(sp, [[0, 0], [0.25, 1], [0.7, 1], [1, 0]], { cssMs: 1400, ease: SPRING, delayMs }),
      });
      makers.spark0 = (o) => spark(0, o as number[]);
      makers.spark1 = (o) => spark(100, o as number[]);
    }

    if (pose === 'search') {
      // sweep left, right, back; the big eye follows; "found it" (4 s)
      const a = loop(4000);
      const o = { cssMs: 4000 };
      const armL = { rotation: track(a, [[0, 0], [0.08, 0], [0.3, -6], [0.52, 8], [0.64, -1], [0.7, 0], [1, 0]], o) };
      const eyeL = {
        translateX: track(a, [[0, 0], [0.08, 0], [0.3, -8], [0.52, 11], [0.64, -1], [0.7, 0], [1, 0]], o),
        translateY: track(a, [[0, 0], [0.08, 0], [0.3, -2], [0.52, 3], [0.64, 0], [1, 0]], o),
        scale: track(a, [[0, 1], [0.52, 1], [0.64, 1.07], [0.7, 1.05], [0.86, 1], [1, 1]], o),
      };
      const pupilR = {
        translateX: track(a, [[0, 0], [0.08, 0], [0.3, -4], [0.52, 4], [0.66, 0], [1, 0]], o),
        translateY: track(a, [[0, 0], [0.3, 0], [0.52, 1], [0.66, 0], [1, 0]], o),
      };
      const so = { cssMs: 4000, ease: SPRING };
      const brows = {
        opacity: track(a, [[0, 0], [0.58, 0], [0.64, 1], [0.8, 1], [0.9, 0], [1, 0]], so),
        translateY: track(a, [[0, 4], [0.58, 4], [0.64, -5], [0.8, -3], [0.9, 2], [1, 2]], so),
      };
      makers.armL = () => armL;
      makers.eyeL = () => eyeL;
      makers.pupilR = () => pupilR;
      makers.brows = () => brows;
      makers.sparkle = (or) => ({
        originX: (or as number[])[0],
        originY: (or as number[])[1],
        opacity: track(a, [[0, 0], [0.58, 0], [0.66, 1], [0.84, 1], [0.94, 0], [1, 0]], so),
        scale: track(a, [[0, 0.5], [0.58, 0.5], [0.66, 1.1], [0.74, 1], [0.84, 1], [0.94, 0.9], [1, 0.9]], so),
      });
    }

    if (pose === 'done') {
      // arms pump with the jump; confetti bursts out, then falls (2 s)
      const a = loop(2000);
      const o = { cssMs: 2000 };
      const armL = { rotation: track(a, [[0, 10], [0.14, 10], [0.4, -8], [0.62, 6], [0.8, 0], [1, 0]], o) };
      const armR = { rotation: track(a, [[0, -10], [0.14, -10], [0.4, 8], [0.62, -6], [0.8, 0], [1, 0]], o) };
      makers.armL = () => armL;
      makers.armR = () => armR;
      const E1 = Easing.bezier(0.2, 0.8, 0.2, 1);
      const E2 = Easing.bezier(0.4, 0, 0.8, 0.6);
      CONFETTI.forEach(([dx, dy, spin, delay], i) => {
        const co = { cssMs: 2000, delayMs: delay * 1000 };
        const piece = {
          translateX: track(a, [[0, dx], [0.24, dx, E1], [0.46, 0, E2], [1, 0]], co),
          translateY: track(a, [[0, dy], [0.24, dy, E1], [0.46, 0, E2], [1, 46]], co),
          scale: track(a, [[0, 0.2], [0.24, 0.2, E1], [0.46, 1, E2], [1, 0.9]], co),
          rotation: track(a, [[0, 0], [0.46, 0, E2], [1, spin]], co),
          opacity: track(a, [[0, 0], [0.24, 0], [0.3, 1], [0.88, 1], [1, 0]], { ...co, ease: LINEAR }),
        };
        makers[`cf${i}`] = () => piece;
      });
    }

    if (pose === 'break') {
      // z z rise and fade in turn (3 s)
      const a = loop(3000);
      const Z = Easing.bezier(0.33, 0, 0.4, 1);
      const z = (delayMs: number, or: number[]) => {
        const o = { cssMs: 3000, ease: Z, delayMs };
        return {
          stroke: ink,
          originX: or[0],
          originY: or[1],
          opacity: track(a, [[0, 0], [0.2, 1], [0.65, 1], [1, 0]], o),
          translateX: track(a, [[0, -4], [0.65, 2], [1, 6]], o),
          translateY: track(a, [[0, 10], [0.65, -10], [1, -24]], o),
          scale: track(a, [[0, 0.6], [0.65, 1], [1, 1.1]], o),
        };
      };
      makers.z1 = (or) => z(0, or as number[]);
      makers.z2 = (or) => z(900, or as number[]);
    }
  }

  const slot: Slot = (name, value) => {
    const key = `${name}:${Array.isArray(value) ? value.join(',') : (value ?? '')}`;
    let p = made.get(key);
    if (!p) {
      p = makers[name] ? makers[name](value) : still(name, value);
      made.set(key, p);
    }
    return p;
  };
  return { loops, slot, beeStyle, groundStyle };
}

/** 0 → 1 in 24 steps, for the blink window. */
function sampleRange(): number[] {
  return Array.from({ length: 25 }, (_, i) => i / 24);
}
