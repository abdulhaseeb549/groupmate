import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { look } from '../../theme';

/**
 * Board TToday3's flat drawings (homebuild3.py / homebuild2.py / agentbuild2.py),
 * redrawn with react-native-svg. No characters, no 3D: paper, ink and a few marks.
 */

// Board drawing colours (no tokens).
const MINT_MARK = '#20A875';
const MINT_LINE = '#BFE8D3';
const LINE = '#ECEAF0';
const RING = '#CFCBDA';
const HEAD = '#DCD9E6';
const CARD_BACK = '#FFE3A3';
const CARD_MID = '#FFF3CF';
const CHIP = '#ECEBFF';
const CHIP_INK = '#5A5FD6';
const FLASK_LIQUID = '#5CCB97';
const PAGE_PAPER = '#FFFDF4';
const PAGE_MARGIN = '#F3A9A4';
const PAGE_RULE = '#D8E3F2';
const PAGE_INK = '#2B4BB5';
const PAGE_INK_HEAD = '#1E3FA8';
const FLAME_OUTER = '#FF8A3D';
const FLAME_INNER = '#FFC94A';

/** Three question cards, the front one with four options, one ticked (homebuild3 `qcards`). */
export function QuestionCards() {
  const opts: [number, number, boolean][] = [
    [72, 44, false],
    [84, 52, true],
    [96, 38, false],
    [108, 48, false],
  ];
  return (
    <Svg width={128} height={140} viewBox="0 0 128 140">
      <Rect x={26} y={16} width={82} height={106} rx={12} fill={CARD_BACK} transform="rotate(-14 67 69)" />
      <Rect x={26} y={16} width={82} height={106} rx={12} fill={CARD_MID} transform="rotate(7 67 69)" />
      <G transform="rotate(-4 67 69)">
        <Rect x={24} y={12} width={86} height={114} rx={14} fill="#fff" />
        <Rect x={34} y={24} width={28} height={15} rx={7.5} fill={CHIP} />
        <SvgText x={48} y={35} textAnchor="middle" fontFamily="InclusiveSans_600SemiBold" fontSize={9} fill={CHIP_INK}>
          Q3
        </SvgText>
        <Rect x={34} y={47} width={64} height={5} rx={2.5} fill={HEAD} />
        <Rect x={34} y={56} width={46} height={5} rx={2.5} fill={HEAD} />
        {opts.map(([y, w, ok]) => (
          <G key={y}>
            {ok ? (
              <>
                <Circle cx={38} cy={y} r={4.4} fill={MINT_MARK} />
                <Path d={`M35.9 ${y}l1.5 1.5 2.9-3`} fill="none" stroke="#fff" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
              </>
            ) : (
              <Circle cx={38} cy={y} r={4} fill="none" stroke={RING} strokeWidth={1.4} />
            )}
            <Rect x={47} y={y - 2.2} width={w} height={4.4} rx={2.2} fill={ok ? MINT_LINE : LINE} />
          </G>
        ))}
      </G>
    </Svg>
  );
}

/** A page behind a page, lines and a mint corner: an assignment or a task. */
export function PageArt() {
  return (
    <Svg width={112} height={128} viewBox="0 0 112 128">
      <Rect x={22} y={16} width={70} height={94} rx={12} fill={CARD_MID} transform="rotate(8 57 63)" />
      <G transform="rotate(-5 57 63)">
        <Path d="M30 10h38l20 20v80a8 8 0 0 1-8 8H30a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8z" fill="#fff" />
        <Path d="M68 10l20 20H74a6 6 0 0 1-6-6z" fill={FLASK_LIQUID} />
        <Rect x={34} y={44} width={40} height={5} rx={2.5} fill={look.periwinkle} />
        <Rect x={34} y={58} width={44} height={5} rx={2.5} fill={HEAD} />
        <Rect x={34} y={70} width={36} height={5} rx={2.5} fill={HEAD} />
        <Rect x={34} y={82} width={42} height={5} rx={2.5} fill={HEAD} />
        <Rect x={34} y={94} width={24} height={5} rx={2.5} fill={HEAD} />
      </G>
    </Svg>
  );
}

/** The lab flask (UpNextBar's), larger, on a pale card. */
export function FlaskArt() {
  return (
    <Svg width={112} height={128} viewBox="0 0 112 128">
      <Rect x={20} y={18} width={76} height={96} rx={16} fill={CARD_MID} transform="rotate(-8 58 66)" />
      <G transform="translate(26 22) scale(1.55)">
        <Path d="M14 2h12v4h-2v11l11 19a4 4 0 0 1-3.5 6h-23A4 4 0 0 1 5 36l11-19V6h-2z" fill="#fff" />
        <Path d="M9.6 28h20.8l4.6 8a4 4 0 0 1-3.5 6h-23A4 4 0 0 1 5 36z" fill={FLASK_LIQUID} />
        <Circle cx={16} cy={35} r={2} fill="#fff" />
        <Circle cx={23} cy={32} r={1.4} fill="#fff" />
      </G>
    </Svg>
  );
}

/** A closed book with a bookmark: a class. */
export function BookArt() {
  return (
    <Svg width={112} height={128} viewBox="0 0 112 128">
      <G transform="rotate(-8 56 64)">
        <Rect x={26} y={20} width={64} height={88} rx={10} fill={CARD_BACK} />
        <Rect x={30} y={16} width={64} height={88} rx={10} fill="#fff" />
        <Rect x={30} y={16} width={12} height={88} rx={6} fill={CHIP} />
        <Rect x={50} y={34} width={34} height={6} rx={3} fill={look.periwinkle} />
        <Rect x={50} y={46} width={26} height={5} rx={2.5} fill={HEAD} />
        <Path d="M72 16h12v26l-6-5-6 5z" fill={FLASK_LIQUID} />
        <Ellipse cx={67} cy={82} rx={12} ry={12} fill={CARD_MID} />
        <Path d="M67 74q0 8 8 8q-8 0-8 8q0-8-8-8q8 0 8-8z" fill={look.sun} />
      </G>
    </Svg>
  );
}

/** A photo of a ruled notebook page with handwriting (agentbuild2 `note_page`, seed 7). */
export function NotePage() {
  const paths = useMemo(() => notePagePaths(7), []);
  return (
    <Svg width={76} height={98} viewBox="0 0 76 98">
      <Rect width={76} height={98} rx={6} fill={PAGE_PAPER} />
      <Path d="M14 0v98" stroke={PAGE_MARGIN} strokeWidth={1} />
      {paths.rules.map((d, i) => (
        <Path key={`r${i}`} d={d} stroke={PAGE_RULE} strokeWidth={0.8} />
      ))}
      <Path d={paths.head} fill="none" stroke={PAGE_INK_HEAD} strokeWidth={1.8} strokeLinecap="round" />
      {paths.lines.map((d, i) => (
        <Path key={`l${i}`} d={d} fill="none" stroke={PAGE_INK} strokeWidth={1.1} strokeLinecap="round" />
      ))}
    </Svg>
  );
}

/** A small seeded random (the board used Python's; any steady scribble will do). */
function notePagePaths(seed: number) {
  let s = seed * 9301 + 49297;
  const rand = (lo: number, hi: number) => {
    s = (s * 9301 + 49297) % 233280;
    return lo + Math.floor((s / 233280) * (hi - lo + 1));
  };
  const rules: string[] = [];
  const lines: string[] = [];
  let head = '';
  for (let i = 0; i < 9; i++) {
    const y = 14 + i * 9.5;
    rules.push(`M0 ${(y + 3).toFixed(1)}h76`);
    if (i === 0) {
      head = `M20 ${y.toFixed(1)}q6-5 12 0t12 0`;
      continue;
    }
    let x = 18;
    const d: string[] = [];
    const end = rand(48, 70);
    while (x < end) {
      const w = rand(5, 11);
      d.push(`M${x} ${y.toFixed(1)}q${(w / 4).toFixed(1)}-${rand(2, 4)} ${(w / 2).toFixed(1)} 0t${(w / 2).toFixed(1)} 0`);
      x += w + rand(2, 4);
    }
    lines.push(d.join(' '));
  }
  return { rules, lines, head };
}

/** The timetable photo (AddSheet's SnapCard drawing), big enough for a tile. */
export function TimetableArt() {
  return (
    <Svg width={84} height={80} viewBox="0 0 42 40">
      <Rect x={4} y={5} width={30} height={31} rx={5} fill="#fff" />
      <Path d="M4 13h30M14 13v23M24 13v23M4 21h30M4 29h30" stroke="#E7E3F3" strokeWidth={1.2} />
      <Rect x={15.5} y={14.5} width={7} height={5} rx={1.5} fill={look.periwinkle} />
      <Rect x={5.5} y={22.5} width={7} height={5} rx={1.5} fill={FLASK_LIQUID} />
      <Rect x={25.5} y={30.5} width={7} height={4} rx={1.5} fill="#FF8FB3" />
    </Svg>
  );
}

/** Line icons on a 24 grid (board `ico`), stroked. */
const ICON = {
  clock: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5V12l3 2',
  camera:
    'M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2zM12 9.6a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8z',
  upRight: 'M7 17 17 7M9 7h8v8',
  arrow: 'M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5',
  tick: 'm5.5 12.5 4 4 9-9',
  paper: 'M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5zM14.5 3.5v5h5M8.5 13h7M8.5 16.5h4.5',
  note: 'M6.5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM8.5 8.5h7M8.5 12h7M8.5 15.5h4',
  flag: 'M5.5 20.5v-16M5.5 4.5h11l-2 4 2 4h-11',
  mic: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3.5',
  slides: 'M4.5 5.5h15v10h-15zM12 15.5v4M8.5 19.5h7',
  team: 'M9 5.3a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zM3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16.6 7a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2zM15.6 14.6c2.6-.3 4.6 1.3 5 4.4',
  plus: 'M12 5.5v13M5.5 12h13',
} as const;

export type LineIconName = keyof typeof ICON;

export function LineIcon({ name, size = 20, color, strokeWidth = 2 }: { name: LineIconName; size?: number; color: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={ICON[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The board's filled play triangle. */
export function PlayMark({ size = 14, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill={color} />
    </Svg>
  );
}

/** The four-point sparkle. */
export function SparkMark({ size = 16, color = look.sun }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z" fill={color} />
    </Svg>
  );
}

/** homebuild2's two-tone flame; `dim` for a streak of 0. */
export function Flame({ size = 24, dim }: { size?: number; dim?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" opacity={dim ? 0.35 : 1}>
      <Path
        d="M12.5 2.5c.6 3.3-1 5-2.6 6.6C8.3 10.7 7 12.2 7 14.6a5 5 0 0 0 10 0c0-1.7-.7-3-1.6-4.1.1 1.4-.4 2.4-1.4 2.9.5-3.7-.4-8.3-1.5-10.9z"
        fill={FLAME_OUTER}
      />
      <Path
        d="M12 21.2a3 3 0 0 1-3-3c0-1.6 1.3-2.4 2.1-3.4.3 1.1 1 1.6 1.7 1.8.2-.8.2-1.6 0-2.4 1.3 1 2.2 2.3 2.2 4a3 3 0 0 1-3 3z"
        fill={FLAME_INNER}
      />
    </Svg>
  );
}

// ---- Number tiles' marks (homebuild3 `week_bars`, `mini_ring`).

const BAR_TODAY = look.periwinkle;
const BAR = '#DCDDFB';

/**
 * This week's focus, Monday to Sunday: today's bar in colour, other days
 * pale, a dot for a day with none so far. Days still to come are left blank.
 */
export function WeekBars({ minutes, todayIndex }: { minutes: number[] | null; todayIndex: number }) {
  const max = Math.max(1, ...(minutes ?? []));
  return (
    <Svg width={53} height={32} viewBox="0 0 53 32">
      {Array.from({ length: 7 }, (_, i) => {
        const x = i * 8;
        if (i > todayIndex) return null;
        const m = minutes?.[i] ?? 0;
        if (m <= 0) return <Circle key={i} cx={x + 2.5} cy={30} r={2} fill={i === todayIndex ? BAR_TODAY : BAR} />;
        const h = Math.max(4, Math.round((m / max) * 32));
        return <Rect key={i} x={x} y={32 - h} width={5} height={h} rx={2.5} fill={i === todayIndex ? BAR_TODAY : BAR} />;
      })}
    </Svg>
  );
}

/** A 32 px ring; `percent` null draws the track only. */
export function MiniRing({ percent, color, track }: { percent: number | null; color: string; track: string }) {
  const r = 13;
  const c = 2 * Math.PI * r;
  const p = percent === null ? 0 : Math.min(Math.max(percent, 0), 100);
  return (
    <Svg width={32} height={32} viewBox="0 0 32 32">
      <Circle cx={16} cy={16} r={r} fill="none" stroke={track} strokeWidth={5} />
      {p > 0 ? (
        <Circle
          cx={16}
          cy={16}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={`${((c * p) / 100).toFixed(1)} ${c.toFixed(1)}`}
          transform="rotate(-90 16 16)"
        />
      ) : null}
    </Svg>
  );
}

// ---- Study path's short road (homebuild2 `mini_road`), with the real days.

const ROAD_PTS: [number, number][] = [
  [-8, 30],
  [12, 28],
  [38, 18],
  [64, 16],
  [96, 24],
  [122, 16],
  [150, 8],
];
const ROAD_W = 171;
const MISSED = 'rgba(142,138,153,0.45)';
const NEXT_RING = '#DCD9F7';

function catmull(pts: [number, number][]): string {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/**
 * Three days before today (a navy tick when studied, a grey dot when not),
 * today big and yellow (play, or a tick once done), tomorrow a hollow ring.
 */
export function MiniRoad({ width, past, todayDone }: { width: number; past: boolean[]; todayDone: boolean }) {
  const k = width / ROAD_W;
  const pts = ROAD_PTS.map(([x, y]) => [x * k, y] as [number, number]);
  const d = catmull(pts);
  const days = past.slice(-3);
  while (days.length < 3) days.unshift(false);
  const [tx, ty] = pts[4];
  const [nx, ny] = pts[5];
  return (
    <View style={{ width, height: 44 }}>
      <Svg width={width} height={44} viewBox={`0 0 ${width} 44`}>
        <Path d={d} fill="none" stroke="#fff" strokeWidth={12} strokeLinecap="round" />
        {days.map((done, i) => {
          const [x, y] = pts[i + 1];
          return done ? (
            <G key={i}>
              <Circle cx={x} cy={y} r={11.25} fill="#fff" />
              <Circle cx={x} cy={y} r={10} fill={look.navy} />
              <Path d={`M${x - 3.6} ${y + 0.3}l2.6 2.6 4.8-5`} fill="none" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
            </G>
          ) : (
            <Circle key={i} cx={x} cy={y} r={5} fill={MISSED} />
          );
        })}
        <Circle cx={tx} cy={ty} r={19} fill="#fff" />
        <Circle cx={tx} cy={ty} r={16} fill={look.sun} />
        {todayDone ? (
          <Path d={`M${tx - 5.5} ${ty + 0.5}l3.6 3.6 7.4-7.8`} fill="none" stroke={look.navy} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <Path d={`M${tx - 2.6} ${ty - 5}v10a.6.6 0 0 0 .9.5l7.6-5a.6.6 0 0 0 0-1l-7.6-5a.6.6 0 0 0-.9.5z`} fill={look.navy} />
        )}
        <Circle cx={nx} cy={ny} r={7} fill="#fff" />
        <Circle cx={nx} cy={ny} r={5} fill="#fff" stroke={NEXT_RING} strokeWidth={2} />
      </Svg>
    </View>
  );
}
