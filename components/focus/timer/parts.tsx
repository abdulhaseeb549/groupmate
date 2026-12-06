import { ReactNode, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  LayoutChangeEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { fadeLayer, shadowRoom } from '../../fadeLayer';
import { PressScale, useReduceMotion } from '../../home/homeMotion';
import { font, night } from '../parts';
import { colors, look } from '../../../theme';

/**
 * Pieces of the focus timer and room screens (boards TStart, TTimer, TBreak,
 * TDone, QClass, QRoom, QBoard; agentbuild6.py). Type follows the owner's
 * rule (5 Dec): one Cabinet Bold title (26) or hero number (≤ 40) per
 * screen, card titles 16/600, rows 15/500, body 14, meta 12-13/400, no
 * Inclusive Sans 700/800, nothing else over 18.
 *
 * Motion (regain-motion-notes.md): soft-out cubic-bezier(.2,.8,.3,1),
 * pieces 400-500 ms, rows 60 ms apart (8 at most), one loop per screen.
 * With Reduce motion on, every move becomes a 150 ms fade and loops stand
 * still.
 */

export { font };

export const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

/** Board colours with no token. */
export const fx = {
  mint: night.mint,
  glowFocus: night.glowFocus,
  glowBreak: '#1F4A55',
  coralFill: 'rgba(233,91,87,0.35)',
  glass06: 'rgba(255,255,255,0.06)',
  glass07: 'rgba(255,255,255,0.07)',
  glass08: 'rgba(255,255,255,0.08)',
  glass10: 'rgba(255,255,255,0.1)',
  glass16: 'rgba(255,255,255,0.16)',
  dim: 'rgba(255,255,255,0.66)',
  soft: 'rgba(255,255,255,0.8)',
  pathLine: '#E4E1EC',
  pathRing: '#DAD6E4',
  barTrack: '#F1EFF5',
  switchOff: '#E3E0EA',
} as const;

// ---------------------------------------------------------------------------
// Glyphs (24 grid, round caps, no fill)
// ---------------------------------------------------------------------------

const GLYPHS = {
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  down: 'M6 9.5l6 6 6-6',
  next: 'm9.5 5.5 6.5 6.5-6.5 6.5',
  arrow: 'M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5',
  minus: 'M6 12h12',
  plus: 'M12 6v12M6 12h12',
  flask: 'M9.5 3.5h5M10.5 3.5v6L5 18.5A1.6 1.6 0 0 0 6.4 21h11.2a1.6 1.6 0 0 0 1.4-2.5l-5.5-9v-6',
  room: 'M15.3 9a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0zM5.5 19.5c.8-3.3 3.3-5 6.5-5s5.7 1.7 6.5 5',
  share: 'M12 15V4.5M7.5 8.5 12 4l4.5 4.5M5.5 13v4.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V13',
  phone: 'M6.5 4.5h2.6l1.4 3.6-1.9 1.3a10 10 0 0 0 6 6l1.3-1.9 3.6 1.4v2.6a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.7a2 2 0 0 1 2-2.2z',
  pin: 'M9 4.5h6M10 4.5v5.2L7 13.5h10l-3-3.8V4.5M12 13.5v6',
  water: 'M12 3.5s-6 6.6-6 10.8a6 6 0 0 0 12 0C18 10.1 12 3.5 12 3.5z',
  stretch: 'M14 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM5 9.5h14M12 9.5v5l-3.5 5.5M12 14.5l3.5 5.5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM14.8 12a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0z',
  clock: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7.5V12l3 2',
  check: 'm5.5 12.5 4 4 9-9',
  timer: 'M10 2.8h4M12 2.8v2.4M19 13a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM12 9.5V13l2.2 1.6M18.2 6.2l1.3-1.3',
  flame:
    'M12 21c-4 0-7-2.7-7-6.6 0-3.2 2.2-5.3 3.6-7 .4 1.8 1.4 2.9 2.4 3.3C11 7.4 12.6 4.6 15 3c-.2 2.6.9 4.4 2.2 6 1.1 1.4 1.8 3 1.8 5 0 4-3 7-7 7z',
  refresh: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5',
  lock: 'M8 10.5h8a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
  shield: 'M12 3.5 5 6.5v5c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9v-5zM9 12l2.2 2.2L15.5 10',
  search: 'M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l4 4',
  chart: 'M5 19.5V11M10 19.5V5.5M15 19.5v-6M20 19.5v-10',
  checkc: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM8.5 12.3l2.4 2.4 4.6-4.9',
} as const;

export type GlyphName = keyof typeof GLYPHS | 'pause' | 'play';

export function Glyph({ name, size = 20, color, strokeWidth = 2 }: { name: GlyphName; size?: number; color: string; strokeWidth?: number }) {
  if (name === 'pause') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M6 6.5A1.5 1.5 0 0 1 7.5 5h1A1.5 1.5 0 0 1 10 6.5v11A1.5 1.5 0 0 1 8.5 19h-1A1.5 1.5 0 0 1 6 17.5zM14 6.5A1.5 1.5 0 0 1 15.5 5h1A1.5 1.5 0 0 1 18 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5z" fill={color} />
      </Svg>
    );
  }
  if (name === 'play') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M8 5.8v12.4a.9.9 0 0 0 1.4.8l9.6-6.2a.9.9 0 0 0 0-1.5L9.4 5a.9.9 0 0 0-1.4.8z" fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={GLYPHS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      {name === 'room' ? <Circle cx={12} cy={12} r={10} stroke={color} strokeWidth={strokeWidth * 0.9} strokeDasharray="2.5 3" /> : null}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------

/**
 * Fades a block in while it moves into place (`from`: up 10, or from the
 * right like the board rows). Reduce motion: a 150 ms fade, no move.
 * Keep margins off this wrapper (Android fades it as one layer).
 */
export function Appear({
  children,
  delay = 0,
  from = 'below',
  replayKey,
  style,
}: {
  children: ReactNode;
  delay?: number;
  from?: 'below' | 'right' | 'none';
  replayKey?: string | number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReduceMotion();
  const p = useRef(new Animated.Value(0)).current;
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    p.setValue(0);
    setSettled(false);
    const anim = Animated.timing(p, {
      toValue: 1,
      duration: reduce ? 150 : 450,
      delay: reduce ? 0 : delay,
      easing: EASE,
      useNativeDriver: true,
    });
    anim.start(({ finished }) => finished && setSettled(true));
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayKey, reduce]);
  const move =
    reduce || from === 'none'
      ? []
      : from === 'right'
        ? [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }]
        : [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }];
  return (
    <Animated.View {...(settled ? null : fadeLayer)} style={[shadowRoom(), style, { opacity: p, transform: move }]}>
      {children}
    </Animated.View>
  );
}

/** 0 → 1 over `ms`, then again, forever (the screen's one loop). Still at `rest` with Reduce motion. */
export function useLoop(ms: number, rest = 0, on = true): Animated.Value {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(rest)).current;
  useEffect(() => {
    if (reduce || !on) {
      v.setValue(rest);
      return;
    }
    v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduce, on, ms, rest, v]);
  return v;
}

/** A number that counts up to `to` once (TDone's minutes). Reduce motion: shows `to`. */
export function useCountUp(to: number, delay = 300, ms = 1400): number {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) {
      setShown(to);
      return;
    }
    const v = new Animated.Value(0);
    const id = v.addListener(({ value }) => setShown(Math.round(value)));
    const anim = Animated.timing(v, { toValue: to, duration: ms, delay, easing: EASE, useNativeDriver: false });
    anim.start();
    return () => {
      anim.stop();
      v.removeListener(id);
    };
  }, [to, reduce, delay, ms]);
  return shown;
}

/** Announces a phase change to screen readers ("Break time", "Round 3"). */
export function announce(text: string) {
  try {
    AccessibilityInfo.announceForAccessibility(text);
  } catch {
    // Not on this platform.
  }
}

// ---------------------------------------------------------------------------
// Rings, faces, dots
// ---------------------------------------------------------------------------

/** A progress ring (`.z-ring`): track, then the run from 12 o'clock. */
export function Ring({
  size,
  stroke,
  fraction,
  color = look.sun,
  track = fx.glass10,
  children,
}: {
  size: number;
  stroke: number;
  fraction: number;
  color?: string;
  track?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {f > 0.001 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - f)}
          />
        ) : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.mid]}>{children}</View>
    </View>
  );
}

/** `.z-face`: initials on the person's colour, or their photo. */
export function Face({
  initials,
  bg,
  fg,
  size,
  ring,
  avatarUrl,
  label,
}: {
  initials: string;
  bg: string;
  fg: string;
  size: number;
  ring?: string;
  avatarUrl?: string | null;
  label?: string;
}) {
  const fontSize = Math.round(Math.min(17, Math.max(10, size * 0.34)));
  return (
    <View
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={[
        styles.face,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        ring ? { borderWidth: 2, borderColor: ring } : null,
      ]}
    >
      {avatarUrl ? (
        <Image source={{ uri: avatarUrl }} style={{ width: size, height: size }} resizeMode="cover" />
      ) : (
        <Text style={{ fontFamily: font.medium, fontSize, lineHeight: fontSize + 4, color: fg }}>{initials}</Text>
      )}
    </View>
  );
}

/** Faces stacked 6 over each other (`stack()` on the boards). */
export function FaceRow({ people, size, ring }: { people: { id: string; initials: string; bg: string; fg: string }[]; size: number; ring: string }) {
  return (
    <View style={styles.faceRow} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {people.map((p, i) => (
        <View key={p.id} style={[i > 0 && { marginLeft: -6 }, { zIndex: 10 - i }]}>
          <Face initials={p.initials} bg={p.bg} fg={p.fg} size={size} ring={ring} />
        </View>
      ))}
    </View>
  );
}

/** `.z-dot`: the green "live" dot with a slow halo (2.4 s). */
export function LiveDot({ color = colors.green, loop = true }: { color?: string; loop?: boolean }) {
  const v = useLoop(2400, 1, loop);
  return (
    <View style={styles.dotWrap}>
      <Animated.View
        style={[
          styles.dotHalo,
          {
            backgroundColor: color,
            opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.35, 0, 0] }),
            transform: [{ scale: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.96, 2, 2] }) }],
          },
        ]}
      />
      <View style={[styles.dot, { backgroundColor: color }]} />
    </View>
  );
}

/** `.z-live`: a soft ring that swells and fades every 4 s around a face. `loop` is the screen's shared one. */
export function PulseRing({ loop, offset, size, color }: { loop: Animated.Value; offset: number; size: number; color: string }) {
  const phase = Animated.modulo(Animated.add(loop, offset), 1);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderColor: color,
        opacity: phase.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.8, 0, 0] }),
        transform: [{ scale: phase.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.96, 1.18, 1.18] }) }],
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

/** `.circle-btn` on a dark page: 44 round, 16% white. */
export function GlassCircle({ glyph, label, onPress, tone = 'glass' }: { glyph: GlyphName; label: string; onPress: () => void; tone?: 'glass' | 'white' }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={[styles.circle, tone === 'glass' ? styles.circleGlass : styles.circleWhite]}
    >
      <Glyph name={glyph} size={20} color={tone === 'glass' ? '#FFFFFF' : colors.ink} strokeWidth={2.2} />
    </PressScale>
  );
}

/** `.z-yel`: the sun-yellow 56 main button of the dark pages. */
export function SunAction({
  label,
  onPress,
  leading,
  arrow,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  leading?: ReactNode;
  arrow?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      containerStyle={styles.stretch}
      style={styles.sun}
    >
      {leading}
      <Text style={styles.sunText} numberOfLines={1}>
        {label}
      </Text>
      {arrow ? <Glyph name="arrow" size={18} color={look.navy} strokeWidth={2.4} /> : null}
    </PressScale>
  );
}

/** A quiet text button under the main one ("+5 min"). */
export function QuietText({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={styles.quiet}>
      <Text style={styles.quietText}>{label}</Text>
    </PressScale>
  );
}

/**
 * `.z-hold`: "Hold to end early". A coral fill runs across while held
 * (1.6 s); let go early and it runs back. Screen readers get a plain
 * action instead of the hold.
 */
export function HoldButton({ label, onDone, hint }: { label: string; onDone: () => void; hint?: string }) {
  const reduce = useReduceMotion();
  const fill = useRef(new Animated.Value(0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  function press() {
    anim.current?.stop();
    anim.current = Animated.timing(fill, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: true });
    anim.current.start(({ finished }) => {
      if (finished) doneRef.current();
    });
  }
  function release() {
    anim.current?.stop();
    anim.current = Animated.timing(fill, { toValue: 0, duration: reduce ? 150 : 300, easing: EASE, useNativeDriver: true });
    anim.current.start();
  }

  return (
    <Pressable
      onPressIn={press}
      onPressOut={release}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => doneRef.current()}
      style={styles.hold}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.holdFill, { transform: [{ scaleX: fill }] }]} />
      <Text style={styles.holdText}>{label}</Text>
    </Pressable>
  );
}

/**
 * `.z-seg`: a segmented control whose white pill slides to the picked
 * segment. `dark` is the TStart version on navy.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  dark,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  dark?: boolean;
  label: string;
}) {
  const reduce = useReduceMotion();
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    if (reduce) {
      x.setValue(index);
      return;
    }
    Animated.timing(x, { toValue: index, duration: 280, easing: EASE, useNativeDriver: true }).start();
  }, [index, reduce, x]);
  const segW = w > 0 ? (w - 8) / options.length : 0;
  return (
    <View
      style={[styles.seg, dark ? styles.segDark : styles.segLight]}
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {segW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segPill,
            { width: segW, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, segW] }) }] },
          ]}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            accessibilityLabel={o.label}
            style={styles.segItem}
          >
            <Text style={[styles.segText, on ? styles.segTextOn : dark ? styles.segTextDark : null]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** `.z-sw`: the switch on the dark card (sun when on). */
export function NightSwitch({ on }: { on: boolean }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) v.setValue(on ? 1 : 0);
    else Animated.timing(v, { toValue: on ? 1 : 0, duration: 220, easing: EASE, useNativeDriver: false }).start();
  }, [on, reduce, v]);
  return (
    <Animated.View
      style={[
        styles.sw,
        { backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [fx.glass16, look.sun] }) },
      ]}
    >
      <Animated.View style={[styles.knob, { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]} />
    </Animated.View>
  );
}

/** `.v-sw`: the switch on a light card (purple when on). */
export function DaySwitch({ on }: { on: boolean }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) v.setValue(on ? 1 : 0);
    else Animated.timing(v, { toValue: on ? 1 : 0, duration: 220, easing: EASE, useNativeDriver: false }).start();
  }, [on, reduce, v]);
  return (
    <Animated.View style={[styles.sw, { backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [fx.switchOff, colors.purple] }) }]}>
      <Animated.View style={[styles.knob, styles.knobDay, { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]} />
    </Animated.View>
  );
}

/** `.z-chip` on a dark page. */
export function DarkChip({
  children,
  leading,
  trailing,
  height = 32,
}: {
  children: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  height?: number;
}) {
  return (
    <View style={[styles.chip, { height, borderRadius: height / 2 }, trailing ? styles.chipWide : null]}>
      {leading}
      <Text style={styles.chipText} numberOfLines={1}>
        {children}
      </Text>
      {trailing}
    </View>
  );
}

/** Round dots (`round_dots()`): done, the one now (a quarter filled), the rest. */
export function RoundDots({ total, done, now, color = look.sun }: { total: number; done: number; now: number | null; color?: string }) {
  if (total > 8 || total < 2) return null;
  return (
    <View style={styles.dots}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.roundDot, i < done && { backgroundColor: color }]}>
          {i === now && i >= done ? <View style={[styles.roundDotNow, { backgroundColor: color }]} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  mid: { alignItems: 'center', justifyContent: 'center' },
  face: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  faceRow: { flexDirection: 'row', alignItems: 'center' },
  dotWrap: { width: 8, height: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotHalo: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  circleGlass: { backgroundColor: fx.glass16 },
  circleWhite: { backgroundColor: '#FFFFFF', boxShadow: '0 4px 12px rgba(28,22,51,0.08), 0 0 0 0.5px rgba(17,17,17,0.06)' },
  stretch: { alignSelf: 'stretch' },
  sun: {
    height: 56,
    borderRadius: 28,
    backgroundColor: look.sun,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    boxShadow: '0 12px 26px rgba(255,205,77,0.18)',
  },
  sunText: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: look.navy },
  quiet: { height: 46, minWidth: 88, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  quietText: { fontFamily: font.medium, fontSize: 14.5, lineHeight: 19, color: fx.dim },
  hold: {
    height: 48,
    minWidth: 180,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: fx.glass06,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  holdFill: { backgroundColor: fx.coralFill, transformOrigin: 'left center' },
  holdText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.7)' },
  seg: { flexDirection: 'row', borderRadius: 24, padding: 4 },
  segDark: { backgroundColor: fx.glass08 },
  segLight: { backgroundColor: look.field },
  segPill: {
    position: 'absolute',
    top: 4,
    left: 4,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 4px 10px rgba(28,22,51,0.1)',
  },
  segItem: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
  segText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.muted },
  segTextDark: { color: 'rgba(255,255,255,0.78)' },
  segTextOn: { color: colors.ink },
  sw: { width: 46, height: 28, borderRadius: 14, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', boxShadow: '0 2px 5px rgba(0,0,0,0.25)' },
  knobDay: { boxShadow: '0 2px 5px rgba(0,0,0,0.18)' },
  chip: { paddingHorizontal: 12, backgroundColor: fx.glass10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipWide: { gap: 10 },
  chipText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: '#FFFFFF' },
  dots: { flexDirection: 'row', gap: 4 },
  roundDot: { width: 22, height: 6, borderRadius: 3, backgroundColor: fx.glass16, overflow: 'hidden' },
  roundDotNow: { width: '25%', height: '100%', borderRadius: 3 },
});
