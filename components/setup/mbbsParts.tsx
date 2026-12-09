import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { PressScale } from '../home/homeMotion';
import { colors, gradients, look } from '../../theme';

/**
 * Pieces of the MBBS setup boards (MAbout, MYear, MSyllabus, LBooks, LSnap,
 * from learnbuild.py): the periwinkle header with its step bar, the cream
 * sheet over it, the 54-high button, the line icons and the flat drawings.
 * Same header and sheet as the Study tab (StudyFront), so it reads as one app.
 */

export const font = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
  display: 'CabinetGrotesk-Bold',
} as const;

/** Board colours with no token. */
export const tint = {
  head: ['#6C80F6', '#7479EE', '#7A70E9'] as const,
  periwinkle: '#7479EE',
  /** .n-later, .n-more, the add-slot plus. */
  action: '#5836D6',
  /** Row meta on cards (#4A4757 on the boards). */
  meta: '#4A4757',
  hairline: '#ECEAF0',
  plank: '#5A60DA',
  pastelBorder: '#E2DFEA',
} as const;

/* ------------------------------------------------------------------ */
/* Icons (the boards' 24-grid strokes)                                 */
/* ------------------------------------------------------------------ */

const P = {
  back: 'M14.5 5.5 8 12l6.5 6.5',
  arrow: 'M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5',
  check: 'm5.5 12.5 4 4 9-9',
  chev: 'm9.5 5.5 6.5 6.5-6.5 6.5',
  plus: 'M12 5.5v13M5.5 12h13',
  upRight: 'M7 17 17 7M9 7h8v8',
  steth: 'M6 3.5v5a4.5 4.5 0 0 0 9 0v-5M10.5 13v2.5a4.5 4.5 0 0 0 9 0V13M21.5 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  cap: 'M2.5 9.5 12 5l9.5 4.5L12 14zM6.5 11.8v4c1.5 1.5 3.3 2.2 5.5 2.2s4-.7 5.5-2.2v-4M21.5 9.5v5',
  book: 'M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13',
  team: 'M12.2 8.5a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0zM3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M19.2 9.6a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0zM15.6 14.6c2.6-.3 4.6 1.3 5 4.4',
  camera: 'M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2zM15.4 13a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0z',
  bell: 'M18 8.5a6 6 0 1 0-12 0c0 5-2.5 6.5-2.5 6.5h17S18 13.5 18 8.5zM13.7 19a2 2 0 0 1-3.4 0',
  heart: 'M12 19.5s-7.5-4.5-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.5-7.5 10-7.5 10z',
  flask: 'M9.5 3.5h5M10.5 3.5v5.2L5.2 18a2 2 0 0 0 1.8 3h10a2 2 0 0 0 1.8-3l-5.3-9.3V3.5M7.6 14h8.8',
  pill: 'M10.6 4.9a4.4 4.4 0 0 1 6.2 6.2l-5.7 5.7a4.4 4.4 0 0 1-6.2-6.2zM7.8 7.7l6.2 6.2',
  microbe: 'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0zM12 7.5V4M12 20v-3.5M16.5 12H20M4 12h3.5M15.2 8.8l2.4-2.4M6.4 17.6l2.4-2.4M15.2 15.2l2.4 2.4M6.4 6.4l2.4 2.4',
  eye: 'M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12zM14.8 12a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0z',
  ear: 'M7 9.5a5 5 0 0 1 10 0c0 3-2.5 3.8-2.5 6.3a3.2 3.2 0 0 1-5.9 1.7M10 10a2 2 0 0 1 4 0c0 1-1 1.5-1.5 2.2',
  drop: 'M12 3.8s6 6.4 6 10.4a6 6 0 0 1-12 0c0-4 6-10.4 6-10.4z',
  leaf: 'M5.5 18.5C5.5 10.5 10 5.8 19 5.2c-.4 8.8-5.2 13.3-13.5 13.3zM5.5 18.5l7.5-7.5',
  scale: 'M12 4.5v15M8 19.5h8M5 7.5h14M5 7.5l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7.5l-2.5 6a2.5 2.5 0 0 0 5 0z',
  brain: 'M9 4.8a2.8 2.8 0 0 0-2.8 2.8 3 3 0 0 0-1.9 5.2 3 3 0 0 0 2.2 4.9A2.8 2.8 0 0 0 12 18.6V6.5A2.2 2.2 0 0 0 9 4.8zM15 4.8a2.8 2.8 0 0 1 2.8 2.8 3 3 0 0 1 1.9 5.2 3 3 0 0 1-2.2 4.9A2.8 2.8 0 0 1 12 18.6',
  baby: 'M18 11.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM10 11h.01M14 11h.01M10.3 14.2c1 .8 2.4.8 3.4 0M12 5.5c-.8-1-.4-2 .6-2',
  skin: 'M5 19.5V9a7 7 0 0 1 14 0v10.5M9 19.5v-4M15 19.5v-4M9.5 9.5h.01M14 12h.01M11.5 14h.01',
  joint: 'M8.5 4.5 11 9l-2 4.5 2.5 6M15.5 4.5 13 9l2 4.5-2.5 6M9 9h6M9 13.5h6',
  mask: 'M4.5 9.5h15v3a7.5 5 0 0 1-15 0zM4.5 10.5 2.5 9M19.5 10.5l2-1.5M9 13.5h6',
  ray: 'M4.5 4.5h15v15h-15zM12 7.5v9M9 9.5h6M9.5 12h5M9 14.5h6',
  cut: 'M9.5 7.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM9.5 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.8 9 19.5 18M8.8 15 19.5 6',
} as const;

export type MIconName = keyof typeof P | 'bone' | 'atom';

const BONE =
  'M15.38 10.6A2.2 2.2 0 1 1 18.42 12A2.2 2.2 0 1 1 15.38 13.4H8.62A2.2 2.2 0 1 1 5.58 12A2.2 2.2 0 1 1 8.62 10.6Z';

export function MIcon({
  name,
  size = 20,
  color = colors.ink,
  strokeWidth = 2,
}: {
  name: MIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const s = { fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'bone' ? (
        <G transform="rotate(-45 12 12) translate(12 12) scale(1.22) translate(-12 -12)">
          <Path d={BONE} {...s} strokeWidth={strokeWidth / 1.22} />
        </G>
      ) : name === 'atom' ? (
        <>
          <Circle cx={12} cy={12} r={1.6} {...s} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} {...s} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} transform="rotate(60 12 12)" {...s} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} transform="rotate(120 12 12)" {...s} />
        </>
      ) : (
        <Path d={P[name]} {...s} />
      )}
    </Svg>
  );
}

const SUBJECT_ICON: Record<string, MIconName> = {
  AN: 'bone',
  PY: 'heart',
  BC: 'flask',
  PA: 'drop',
  PH: 'pill',
  MI: 'microbe',
  CM: 'team',
  FM: 'scale',
  EN: 'ear',
  OP: 'eye',
  GM: 'steth',
  SU: 'cut',
  OG: 'heart',
  PE: 'baby',
  PS: 'brain',
  DR: 'skin',
  OR: 'joint',
  AS: 'mask',
  RD: 'ray',
  // BAMS (NCISM codes)
  RS: 'bone',
  KS: 'heart',
  PV: 'book',
  DG: 'leaf',
  RB: 'flask',
  AT: 'scale',
  RN: 'microbe',
  SW: 'team',
  KC: 'steth',
  PK: 'drop',
  ST: 'cut',
  SL: 'eye',
  PT: 'heart',
  KB: 'baby',
  EM: 'mask',
  // BHMS (NCH, with the year)
  AN1: 'bone',
  PH1: 'heart',
  HP1: 'flask',
  PA2: 'microbe',
  FM2: 'scale',
  PC3: 'pill',
  CM3: 'team',
  CM4: 'team',
  PM2: 'steth',
  PM3: 'steth',
  PM4: 'steth',
  SU2: 'cut',
  SU3: 'cut',
  OG2: 'baby',
  OG3: 'baby',
  YG2: 'leaf',
  YG3: 'leaf',
  YG4: 'leaf',
};

/** A subject's line icon by its NMC code (Anatomy a bone, Physiology a heart…). */
export function subjectIcon(code: string | null | undefined): MIconName {
  return (code && SUBJECT_ICON[code]) || 'book';
}

/* ------------------------------------------------------------------ */
/* Header, sheet, buttons                                              */
/* ------------------------------------------------------------------ */

/** .n-gb: the 44 glass back button on the header. */
export function GlassBack({ onPress, label = 'Back' }: { onPress: () => void; label?: string }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} to={0.94} style={s.glassBtn}>
      <MIcon name="back" size={20} color="#FFFFFF" strokeWidth={2.2} />
    </PressScale>
  );
}

/**
 * .n-head: the periwinkle gradient with its soft circle, the back button and
 * the step bar ("2 of 5"). `total` 0 leaves the bar out (a page on its own).
 */
export function SetupHead({
  topInset,
  step,
  total,
  onBack,
  backLabel,
  children,
  style,
}: {
  topInset: number;
  step: number;
  total: number;
  onBack?: () => void;
  backLabel?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <LinearGradient colors={tint.head} locations={[0, 0.62, 1]} style={[s.head, { paddingTop: topInset + 16 }, style]}>
      <View style={s.headDeco} pointerEvents="none">
        <View style={s.headDecoInner} />
      </View>
      <View style={s.top}>
        {onBack ? <GlassBack onPress={onBack} label={backLabel} /> : <View style={s.backSpace} />}
        {total > 0 ? (
          <>
            <View style={s.steps} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {Array.from({ length: total }, (_, i) => (
                <View key={i} style={[s.seg, i < step && s.segOn]} />
              ))}
            </View>
            <Text style={s.of} accessibilityLabel={`Step ${step} of ${total}`}>{`${step} of ${total}`}</Text>
          </>
        ) : null}
      </View>
      {children}
    </LinearGradient>
  );
}

/** .n-h: the page's one Cabinet title, white on the header. */
export function HeadTitle({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={s.h} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

/** .n-sheet: the cream sheet over the header's foot, 30 radius. */
export function Sheet({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.sheet, style]}>{children}</View>;
}

/** .n-lab: a 16/500 section head with an optional count on the right. */
export function SectionHead({ title, count, style }: { title: string; count?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.lab, style]}>
      <Text style={s.h2} accessibilityRole="header">
        {title}
      </Text>
      {count ? <Text style={s.cnt}>{count}</Text> : null}
    </View>
  );
}

/**
 * .n-btn: 54 high, the purple gradient, 15/600 label and an arrow. While
 * `progress` is set (0–1) a lighter fill grows from the left behind the label.
 */
export function SetupButton({
  label,
  onPress,
  arrow = true,
  busy,
  progress,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  arrow?: boolean;
  busy?: boolean;
  progress?: number | null;
  accessibilityLabel?: string;
}) {
  return (
    <PressScale
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      style={s.btn}
    >
      <LinearGradient colors={gradients.purpleDeep} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={s.btnFill}>
        {progress != null ? (
          <View pointerEvents="none" style={[s.btnProgress, { width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%` }]} />
        ) : null}
        <View pointerEvents="none" style={s.btnSheen} />
        <Text style={s.btnLabel} numberOfLines={1}>
          {label}
        </Text>
        {arrow && !busy ? <MIcon name="arrow" size={18} color="#FFFFFF" strokeWidth={2.4} /> : null}
      </LinearGradient>
    </PressScale>
  );
}

/** .n-later: the quiet 44-high word under the button ("Later", "Not now"). */
export function LaterLink({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={s.later}>
      <Text style={s.laterText}>{label}</Text>
    </PressScale>
  );
}

/** .fadeB + .n-bottom: the page fades out under the button(s), above the home bar. */
export function BottomZone({ bottomInset, children }: { bottomInset: number; children: ReactNode }) {
  return (
    <>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', colors.bg, colors.bg]}
        locations={[0, 0.55, 1]}
        style={[s.fade, { height: 130 + bottomInset }]}
      />
      <View style={[s.bottom, { bottom: 24 + bottomInset }]}>{children}</View>
    </>
  );
}

/** The space a page's content keeps clear under it for BottomZone (one button, or a button and a link). */
export function bottomRoom(bottomInset: number, withLink: boolean): number {
  return bottomInset + 24 + 54 + (withLink ? 46 : 0) + 24;
}

/** .n-tick: the navy 24 circle with a white tick. */
export function NavyTick({ size = 24 }: { size?: number }) {
  return (
    <View style={[s.tick, { width: size, height: size, borderRadius: size / 2 }]}>
      <MIcon name="check" size={size / 2} color="#FFFFFF" strokeWidth={3.2} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Drawings (flat; no characters)                                      */
/* ------------------------------------------------------------------ */

const spark = (x: number, y: number, z: number) =>
  `M${x} ${y - z}q0 ${z} ${z} ${z}q-${z} 0-${z} ${z}q0-${z}-${z}-${z}q${z} 0 ${z}-${z}z`;

function DrawnBook({ x, y, w, h, fill, line, band }: { x: number; y: number; w: number; h: number; fill: string; line: string; band: string }) {
  return (
    <>
      <Rect x={x} y={y} width={w} height={h} rx={6} fill={fill} />
      <Rect x={x + 7} y={y + 4.5} width={w - 22} height={h - 9} rx={3} fill="#FFFFFF" />
      <Path d={`M${x + 13} ${y + 10}h${w - 42}M${x + 13} ${y + 15.5}h${w - 64}`} stroke={line} strokeWidth={1.5} strokeLinecap="round" />
      <Rect x={x + w - 12} y={y} width={6} height={h} fill={band} />
    </>
  );
}

/** art_study(): three first-year books in their subject colours, a stethoscope on top. 188 × 158. */
export function StudyArt() {
  return (
    <Svg width={188} height={158} viewBox="0 0 188 158">
      <Circle cx={100} cy={86} r={70} fill="#FFFFFF" opacity={0.08} />
      <Circle cx={100} cy={86} r={46} fill="#FFFFFF" opacity={0.09} />
      <G fill="#FFFFFF" opacity={0.4}>
        <Circle cx={16} cy={74} r={2.2} />
        <Circle cx={176} cy={118} r={2.2} />
        <Circle cx={160} cy={6} r={1.8} />
      </G>
      <Ellipse cx={96} cy={150} rx={70} ry={4} fill="#4C52C9" opacity={0.45} />
      <DrawnBook x={22} y={120} w={140} h={27} fill="#E46A9A" line="#F5BED3" band="#C94F80" />
      <DrawnBook x={34} y={95} w={122} h={25} fill="#4A86E0" line="#BCD4F6" band="#3569BF" />
      <DrawnBook x={26} y={72} w={112} h={23} fill="#20A875" line="#B2E3CB" band="#178A5F" />
      <Path d="M123 14v9c0 12 6 21 17 21s17-9 17-21v-9" fill="none" stroke={look.navy} strokeWidth={4.2} strokeLinecap="round" />
      <Circle cx={123} cy={12} r={4.4} fill={look.sun} />
      <Circle cx={157} cy={12} r={4.4} fill={look.sun} />
      <Path d="M140 44c0 16-9 23-24 23H86c-6 0-11 .4-15 1.6" fill="none" stroke={look.navy} strokeWidth={4.2} strokeLinecap="round" />
      <Circle cx={60} cy={68} r={13} fill="#FFFFFF" />
      <Circle cx={60} cy={68} r={8.5} fill="#E9E8FF" stroke="#C3C5F7" strokeWidth={1.6} />
      <Path d={spark(30, 30, 8)} fill="#FFFFFF" />
      <Path d={spark(178, 58, 5)} fill={look.sun} />
      <Path d={spark(84, 20, 4)} fill="#FFFFFF" opacity={0.85} />
    </Svg>
  );
}

/** art_clip(): the syllabus as a checklist on a clipboard. Drawn at `size` (board: 112 at .84). */
export function ClipArt({ size = 94 }: { size?: number }) {
  const line = (y: number, w: number, done: boolean) => (
    <G key={y}>
      {done ? (
        <>
          <Circle cx={33} cy={y} r={5.5} fill={colors.green} />
          <Path d={`M30.6 ${y}l1.7 1.7 3.1-3.3`} fill="none" stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <Circle cx={33} cy={y} r={5} fill="none" stroke="#CFCBDA" strokeWidth={1.6} />
      )}
      <Rect x={44} y={y - 2.5} width={w} height={5} rx={2.5} fill="#E7E5F0" />
    </G>
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 112 112">
      <Circle cx={58} cy={58} r={50} fill="#FFFFFF" opacity={0.08} />
      <G transform="rotate(6 56 58)">
        <Rect x={16} y={16} width={76} height={90} rx={13} fill={look.navy} />
        <Rect x={23} y={23} width={62} height={77} rx={8} fill="#FFFFFF" />
        <Rect x={40} y={9} width={28} height={14} rx={7} fill={look.sun} />
        {line(40, 32, true)}
        {line(56, 26, true)}
        {line(72, 30, false)}
        <Rect x={28} y={84} width={24} height={8} rx={4} fill="#FDE6EF" />
        <Rect x={56} y={84} width={20} height={8} rx={4} fill="#E1EEFF" />
      </G>
      <Path d={spark(102, 22, 6)} fill={look.sun} />
      <Path d={spark(8, 64, 4)} fill="#FFFFFF" opacity={0.8} />
    </Svg>
  );
}

/** A small seeded random, so a drawn page has the same handwriting every time. */
function seeded(seed: number) {
  let t = seed * 7919 + 1;
  return (lo: number, hi: number) => {
    t = (t * 16807) % 2147483647;
    return lo + Math.floor(((t - 1) / 2147483646) * (hi - lo + 1));
  };
}

/** note_page(): a ruled notebook page with handwriting (76 × 98 drawn at width × height). */
export function NotePage({ seed, width, height }: { seed: number; width: number; height: number }) {
  const r = seeded(seed);
  const lines: ReactNode[] = [];
  for (let i = 0; i < 9; i++) {
    const y = 14 + i * 9.5;
    lines.push(<Path key={`r${i}`} d={`M0 ${(y + 3).toFixed(1)}h76`} stroke="#D8E3F2" strokeWidth={0.8} />);
    if (i === 0) {
      lines.push(<Path key="t" d={`M20 ${y}q6-5 12 0t12 0`} fill="none" stroke="#1E3FA8" strokeWidth={1.8} strokeLinecap="round" />);
      continue;
    }
    let x = 18;
    const end = r(48, 70);
    const d: string[] = [];
    while (x < end) {
      const w = r(5, 11);
      d.push(`M${x} ${y.toFixed(1)}q${(w / 4).toFixed(1)}-${r(2, 4)} ${(w / 2).toFixed(1)} 0t${(w / 2).toFixed(1)} 0`);
      x += w + r(2, 4);
    }
    lines.push(<Path key={`w${i}`} d={d.join(' ')} fill="none" stroke="#2B4BB5" strokeWidth={1.1} strokeLinecap="round" />);
  }
  return (
    <Svg width={width} height={height} viewBox="0 0 76 98" preserveAspectRatio="none">
      <Rect width={76} height={98} fill="#FFFDF4" />
      <Path d="M14 0v98" stroke="#F3A9A4" strokeWidth={1} />
      {lines}
    </Svg>
  );
}

/** LBooks' PDF sheet: a white page with a turned corner and a red PDF label. 62 × 78. */
export function PdfSheet() {
  return (
    <Svg width={62} height={78} viewBox="0 0 62 78">
      <Path d="M8 0h34l20 20v50a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8z" fill="#FFFFFF" />
      <Path d="M42 0v14a6 6 0 0 0 6 6h14" fill="#D6E6FC" />
      <Rect x={10} y={30} width={30} height={13} rx={4} fill="#E46A6A" />
      <SvgText x={25} y={40} textAnchor="middle" fontFamily={font.semiBold} fontSize={8.5} fill="#FFFFFF">
        PDF
      </SvgText>
      <Path d="M10 52h40M10 60h30" stroke="#E1EAF7" strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * cover(): a book drawn flat in its subject's colours: a pale cover, a deeper
 * spine, a white label, the subject's icon, and "VOL 1" when the title says so.
 */
export function ShelfCover({
  pale,
  spine,
  ink,
  icon,
  vol,
  width = 84,
  height = 114,
}: {
  pale: string;
  spine: string;
  ink: string;
  icon: MIconName;
  vol: string | null;
  width?: number;
  height?: number;
}) {
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} viewBox="0 0 88 120" style={StyleSheet.absoluteFill}>
        <Path d="M4 0h70a14 14 0 0 1 14 14v92a14 14 0 0 1-14 14H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z" fill={pale} />
        <Path d="M4 0h8v120H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z" fill={spine} opacity={0.55} />
        <Rect x={12} y={0} width={1.6} height={120} fill="#FFFFFF" opacity={0.7} />
        <Rect x={24} y={18} width={50} height={28} rx={6} fill="#FFFFFF" />
        <Path d="M31 28h36M31 36h22" stroke={spine} strokeOpacity={0.35} strokeWidth={2.6} strokeLinecap="round" />
        <Path d="M60 0h10v24l-5-4-5 4z" fill={look.sun} />
        {vol ? (
          <SvgText x={49} y={104} textAnchor="middle" fontFamily={font.semiBold} fontSize={9} letterSpacing={0.8} fill={ink}>
            {vol}
          </SvgText>
        ) : null}
      </Svg>
      <View style={[s.coverIcon, { top: (58 / 120) * height, left: (35 / 88) * width - 1 }]} pointerEvents="none">
        <MIcon name={icon} size={Math.round(width * 0.32)} color={ink} strokeWidth={2} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  head: {
    paddingHorizontal: 20,
    paddingBottom: 50,
    overflow: 'hidden',
  },
  headDeco: {
    position: 'absolute',
    right: -158,
    top: -188,
    width: 396,
    height: 396,
    borderRadius: 198,
    backgroundColor: 'rgba(255,255,255,0.035)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headDecoInner: {
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  top: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backSpace: {
    width: 44,
    height: 44,
  },
  glassBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  steps: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
  },
  seg: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  segOn: {
    backgroundColor: '#FFFFFF',
  },
  of: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  h: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.4,
    color: '#FFFFFF',
  },
  sheet: {
    flexGrow: 1,
    marginTop: -28,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  lab: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginHorizontal: 2,
    marginBottom: 10,
  },
  h2: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  cnt: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  btn: {
    height: 54,
    borderRadius: 27,
    boxShadow: '0 12px 24px rgba(88,54,214,0.28)',
  },
  btnFill: {
    flex: 1,
    borderRadius: 27,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  btnProgress: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  btnSheen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 27,
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  btnLabel: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  later: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    paddingHorizontal: 16,
  },
  laterText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
    gap: 2,
  },
  tick: {
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverIcon: {
    position: 'absolute',
  },
});
