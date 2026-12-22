import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, G, Path, Rect, RadialGradient, Stop } from 'react-native-svg';
import { useReduceMotion } from '../../home/homeMotion';
import { colors, look } from '../../../theme';
import { EASE, font } from './parts';

/**
 * Board "Screen time rings card", option A (GroupMate navy), his pick 8 Dec
 * 2026. Idea from "Vitals Widget" by Emirhan Albayrak on 21st.dev (MIT),
 * redrawn: three matte rings around one hub in the bottom-right corner,
 * clipped by the card. Green = focus against the daily goal, amber = phone
 * time against the daily limit, blue = today's study path. A tap shows the
 * next ring's number in the hub.
 *
 * Drawn in the board's own 830 x 389 space and scaled to the card ("slice",
 * pinned bottom-right), so the hub and badges are placed with the same maths.
 */

const VB_W = 830;
const VB_H = 389;
const CX = 760;
const CY = 300;
const STROKE = 42;
const SWEEP = 200; // degrees for a full ring, from 6 o'clock clockwise
const CARD_H = 164;

const RING = {
  focus: { r: 220, color: '#3DDC97', badgeBg: '#9AEBC7', badgeInk: '#12422D' },
  phone: { r: 170, color: '#FFC53D', badgeBg: '#FFDF93', badgeInk: '#4D3B12' },
  path: { r: 120, color: '#4AA9EA', badgeBg: '#9ACCF3', badgeInk: '#163246' },
} as const;
type RingKey = keyof typeof RING;
const ORDER: RingKey[] = ['focus', 'phone', 'path'];
const HUB_WORD: Record<RingKey, string> = { focus: 'FOCUS', phone: 'PHONE', path: 'STREAK' };

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type RingsCardProps = {
  /** "Today · 8 Dec" */
  title: string;
  focusMs: number;
  phoneMs: number;
  focusGoalMin: number;
  phoneLimitMin: number;
  /** Today's study path, 0–1 (1 = today's pack done or a long enough focus). */
  path: number;
  /** "2/3", or "✓" when done. */
  pathBadge: string;
  /** "12% ↑" under focus, only when today already beats all of yesterday. */
  focusUp: number | null;
  /** Phone time against yesterday up to now, in %. */
  phoneChange: number | null;
  /** "2h 10m" */
  span: (ms: number) => string;
};

export function RingsCard(p: RingsCardProps) {
  const reduce = useReduceMotion();
  const [w, setW] = useState(0);
  const [hub, setHub] = useState<RingKey>('focus');
  const grow = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const badges = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  // The rings stop at full; the numbers don't (4 h on a 3 h limit reads 136%).
  const raw: Record<RingKey, number> = {
    focus: p.focusMs / (p.focusGoalMin * 60_000),
    phone: p.phoneMs / (p.phoneLimitMin * 60_000),
    path: p.path,
  };
  const share: Record<RingKey, number> = { focus: clamp(raw.focus), phone: clamp(raw.phone), path: clamp(raw.path) };
  const pct = (k: RingKey) => (Number.isFinite(raw[k]) ? Math.max(0, Math.round(raw[k] * 100)) : 0);
  const badgeText: Record<RingKey, string> = {
    focus: String(pct('focus')),
    phone: `${Math.max(0, Math.round(p.phoneMs / 3_600_000))}h`,
    path: p.pathBadge,
  };

  useEffect(() => {
    if (reduce) return;
    Animated.sequence([
      Animated.delay(250),
      Animated.timing(grow, { toValue: 1, duration: 900, easing: EASE, useNativeDriver: false }),
      Animated.timing(badges, { toValue: 1, duration: 220, easing: EASE, useNativeDriver: false }),
    ]).start();
  }, [reduce, grow, badges]);

  // viewBox -> card, the same way "xMaxYMax slice" places it.
  const map = useMemo(() => {
    const s = w > 0 ? Math.max(w / VB_W, CARD_H / VB_H) : 0;
    const offX = w - VB_W * s;
    const offY = CARD_H - VB_H * s;
    return { s, at: (x: number, y: number) => ({ x: offX + x * s, y: offY + y * s }) };
  }, [w]);

  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const next = () => setHub((h) => ORDER[(ORDER.indexOf(h) + 1) % ORDER.length]);

  const hubC = map.at(CX, CY);
  const hubR = 88 * map.s;
  const label =
    `${p.title}. Focused ${p.span(p.focusMs)}, ${pct('focus')}% of your ${Math.round(p.focusGoalMin / 60)} hour goal. ` +
    `On the phone ${p.span(p.phoneMs)}, ${pct('phone')}% of your ${Math.round(p.phoneLimitMin / 60)} hour limit. ` +
    `Today's part of your streak ${pct('path')}%.`;

  return (
    <Pressable onPress={next} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Shows the next ring in the middle" style={s.shadow}>
      <View style={s.card} onLayout={onLayout}>
        <LinearGradient colors={['#1E2257', '#10133A']} style={StyleSheet.absoluteFill} />
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
          <Defs>
            <RadialGradient id="ringsLit" cx="0" cy="0" rx="0.9" ry="1.2" fx="0" fy="0" gradientUnits="objectBoundingBox">
              <Stop offset="0" stopColor="#2C3283" stopOpacity={1} />
              <Stop offset="0.6" stopColor="#2C3283" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#ringsLit)" />
        </Svg>

        {w > 0 ? (
          <Svg style={StyleSheet.absoluteFill} width={w} height={CARD_H} viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMaxYMax slice">
            {[120, 170, 220, 270].map((r) => (
              <Circle key={r} cx={CX} cy={CY} r={r} fill="none" stroke="#FFFFFF" strokeOpacity={r === 270 ? 0.018 : 0.035} strokeWidth={STROKE} />
            ))}
            <G rotation={90} origin={`${CX}, ${CY}`}>
              {ORDER.map((k) => {
                const { r, color } = RING[k];
                const C = 2 * Math.PI * r;
                const full = (SWEEP / 360) * C * share[k];
                if (full < 1) return null;
                return (
                  <AnimatedCircle
                    key={k}
                    cx={CX}
                    cy={CY}
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeWidth={STROKE}
                    strokeLinecap="round"
                    strokeDasharray={`${full} ${C}`}
                    strokeDashoffset={grow.interpolate({ inputRange: [0, 1], outputRange: [full, 0] })}
                    opacity={grow.interpolate({ inputRange: [0, 0.04, 1], outputRange: [0, 1, 1] })}
                  />
                );
              })}
            </G>
            <Circle cx={CX} cy={CY} r={88} fill="#F4F4F7" />
          </Svg>
        ) : null}

        {w > 0
          ? ORDER.map((k) => {
              if (share[k] * SWEEP < 1) return null;
              const a = ((90 + SWEEP * share[k]) * Math.PI) / 180;
              // Kept inside the card: a ring past its goal ends right at the edge.
              const c = map.at(CX + RING[k].r * Math.cos(a), CY + RING[k].r * Math.sin(a));
              return (
                <Animated.View
                  key={k}
                  pointerEvents="none"
                  style={[s.badge, { left: Math.min(c.x - 10, w - 24), top: Math.min(c.y - 10, CARD_H - 24), backgroundColor: RING[k].badgeBg, opacity: badges }]}
                >
                  <Text style={[s.badgeText, { color: RING[k].badgeInk }]} numberOfLines={1}>
                    {badgeText[k]}
                  </Text>
                </Animated.View>
              );
            })
          : null}

        {w > 0 ? (
          <View pointerEvents="none" style={[s.hub, { left: hubC.x - hubR, top: hubC.y - hubR, width: hubR * 2, height: hubR * 2 }]}>
            <Text style={s.hubNum}>
              {pct(hub)}
              <Text style={s.hubPct}>%</Text>
            </Text>
            <Text style={s.hubWord}>{HUB_WORD[hub]}</Text>
          </View>
        ) : null}

        <Text style={s.title} numberOfLines={1}>
          {p.title}
        </Text>
        <Stat top={62} icon="focus" value={p.span(p.focusMs)} label="Focused" delta={p.focusUp !== null ? { text: `${p.focusUp}% ↑`, good: true } : null} />
        <Stat
          top={108}
          icon="phone"
          value={p.span(p.phoneMs)}
          label="On the phone"
          delta={p.phoneChange !== null && p.phoneChange !== 0 ? { text: `${Math.abs(p.phoneChange)}% ${p.phoneChange < 0 ? '↓' : '↑'}`, good: p.phoneChange < 0 } : null}
        />
        <View pointerEvents="none" style={s.edge} />
      </View>
    </Pressable>
  );
}

function Stat({ top, icon, value, label, delta }: { top: number; icon: 'focus' | 'phone'; value: string; label: string; delta: { text: string; good: boolean } | null }) {
  const c = icon === 'focus' ? RING.focus.color : RING.phone.color;
  return (
    <View style={[s.stat, { top }]} pointerEvents="none">
      <View style={[s.icon, { shadowColor: c }]}>
        <Svg width={21} height={21} viewBox="0 0 24 24">
          {icon === 'focus' ? (
            <>
              <Circle cx={12} cy={13} r={8} fill={c} opacity={0.22} />
              <Circle cx={12} cy={13} r={8} fill="none" stroke={c} strokeWidth={1.9} />
              <PathLine d="M12 9v4l2.6 2M9.5 2.8h5" color={c} />
            </>
          ) : (
            <>
              <Rect x={6.2} y={2.5} width={11.6} height={19} rx={2.8} fill={c} opacity={0.22} />
              <Rect x={6.2} y={2.5} width={11.6} height={19} rx={2.8} fill="none" stroke={c} strokeWidth={1.9} />
              <PathLine d="M10.5 18.2h3" color={c} />
            </>
          )}
        </Svg>
      </View>
      <View>
        <View style={s.valueRow}>
          <Text style={s.value}>{value}</Text>
          {delta ? <Text style={[s.delta, { color: delta.good ? RING.focus.color : RING.phone.color }]}>{delta.text}</Text> : null}
        </View>
        <Text style={s.label}>{label}</Text>
      </View>
    </View>
  );
}

// A stroked line in the icon's colour (kept apart so both icons read the same).
function PathLine({ d, color }: { d: string; color: string }) {
  return <Path d={d} fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />;
}

function clamp(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
}

const s = StyleSheet.create({
  shadow: {
    marginTop: 14,
    borderRadius: 27,
    boxShadow: '0 30px 60px -28px rgba(0,0,0,0.6), 0 6px 14px rgba(0,0,0,0.16)',
  },
  card: { height: CARD_H, borderRadius: 27, overflow: 'hidden', backgroundColor: look.navy },
  edge: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 27,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  title: {
    position: 'absolute',
    left: 20,
    top: 20,
    fontFamily: font.semiBold,
    fontSize: 17,
    lineHeight: 20,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
  stat: { position: 'absolute', left: 20, flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.55, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  valueRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  value: { fontFamily: font.medium, fontSize: 16, lineHeight: 18, letterSpacing: -0.1, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  delta: { fontFamily: font.semiBold, fontSize: 10.5, lineHeight: 12 },
  label: { marginTop: 2, fontFamily: font.medium, fontSize: 11.5, lineHeight: 14, color: 'rgba(235,235,245,0.45)' },
  badge: { position: 'absolute', width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: font.semiBold, fontSize: 9, lineHeight: 11 },
  hub: { position: 'absolute', alignItems: 'center', justifyContent: 'center', paddingRight: 6, paddingBottom: 4 },
  hubNum: { fontFamily: font.semiBold, fontSize: 24, lineHeight: 26, letterSpacing: -0.5, color: colors.ink, fontVariant: ['tabular-nums'] },
  hubPct: { fontSize: 13 },
  hubWord: { marginTop: 1, fontFamily: font.semiBold, fontSize: 8.5, lineHeight: 10, letterSpacing: 0.6, color: colors.ink },
});
