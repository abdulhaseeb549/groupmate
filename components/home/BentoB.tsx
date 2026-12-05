import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { Avatar } from '../Avatar';
import { Icon } from '../Icon';
import { Bee } from '../mascot/Bee';
import { PressScale } from './homeMotion';
import { Member } from '../../data/member';
import { colors, look } from '../../theme';

/**
 * Board RHomeB bento: the project tall on the left, Study path and Team chat
 * stacked on the right. Each tile opens its own full screen.
 */

const MANROPE = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
};
// The chat tile's icon stroke on the board (no token).
const CHAT_ICON = '#5A5FD6';
const WHITE_80 = 'rgba(255,255,255,0.8)';
const MAX_FACES = 3;

type ProjectTileProps = {
  name: string;
  /** "ENV201 · Team 4" */
  context: string;
  /** "19 days left" */
  chip: string;
  percent: number;
  /** "3 to go" */
  toGo: string;
  /** "5 of 8 met" */
  met: string;
  faces: Member[];
  onlineIds: Set<string>;
  accessibilityLabel: string;
  onOpen: () => void;
};

export function ProjectTileB({ name, context, chip, percent, toGo, met, faces, onlineIds, accessibilityLabel, onOpen }: ProjectTileProps) {
  return (
    <PressScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens the project"
      containerStyle={styles.cell}
      style={styles.projectShadow}
    >
      <View style={styles.project}>
        <View style={styles.projectCircles} pointerEvents="none">
          <Svg width={160} height={160} viewBox="0 0 160 160">
            <Circle cx={80} cy={80} r={78} fill="#fff" opacity={0.08} />
            <Circle cx={80} cy={80} r={48} fill="#fff" opacity={0.07} />
          </Svg>
        </View>
        <View style={styles.chip}>
          <Text style={styles.chipText}>{chip}</Text>
        </View>
        <Text style={styles.projectName} numberOfLines={3}>
          {name}
        </Text>
        {context ? (
          <Text style={styles.context} numberOfLines={1}>
            {context}
          </Text>
        ) : null}

        <View style={styles.faces}>
          {faces.slice(0, MAX_FACES).map((m) => (
            <View key={m.id}>
              <Avatar initials={m.initials} bg={m.bg} fg={m.fg} size={26} borderColor={look.periwinkle} />
              {onlineIds.has(m.id) ? <View style={styles.online} /> : null}
            </View>
          ))}
        </View>

        <View style={styles.ringRow}>
          <Ring percent={percent} />
          <View style={styles.ringText}>
            <Text style={styles.toGo}>{toGo}</Text>
            <Text style={styles.met}>{met}</Text>
          </View>
        </View>
      </View>
    </PressScale>
  );
}

const RING = 52;
const RING_W = 7;

function Ring({ percent }: { percent: number }) {
  const r = (RING - RING_W) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(Math.max(percent, 0), 100);
  return (
    <View style={styles.ring}>
      <Svg width={RING} height={RING}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={RING_W} />
        {p > 0 ? (
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={r}
            fill="none"
            stroke="#fff"
            strokeWidth={RING_W}
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - p / 100)}
            transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
          />
        ) : null}
      </Svg>
      <Text style={styles.ringLabel}>{p}%</Text>
    </View>
  );
}

type StudyPathTileProps = {
  /** Days in a row with a finished pack; null while it loads (nothing shown). */
  streak: number | null;
  /** The three days before today, oldest first: finished a pack or not. */
  past: boolean[];
  todayDone: boolean;
  /** Today's pack exists, so a tap opens it (else Study). */
  hasPack: boolean;
  /** Yesterday was missed and today isn't done: the Oh no bee and "Start again today". */
  broken?: boolean;
  /** False while Home is covered (the bee holds still). */
  animate?: boolean;
  onOpen: () => void;
};

/**
 * Study path (board RHomeB): the streak flame, and a road rising left to
 * right — the last three days (navy check if a pack was finished, a grey dot
 * if not), today big and yellow, tomorrow a hollow ring. Real days only.
 */
export function StudyPathTileB({ streak, past, todayDone, hasPack, broken = false, animate = true, onOpen }: StudyPathTileProps) {
  const [width, setWidth] = useState(0);
  // A broken streak: no flame, a small sad bee and one calm line.
  const sad = broken && streak !== null && !todayDone;
  const streakText = sad
    ? 'Start again today'
    : streak === null
      ? ''
      : streak > 0
        ? `${streak} day streak`
        : 'No streak yet';
  const todayText = todayDone ? "Today's pack done" : hasPack ? "Today's pack ready" : 'No pack yet today';
  return (
    <PressScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={['Study path', streakText, todayText].filter(Boolean).join('. ')}
      accessibilityHint={hasPack ? "Opens today's pack" : 'Opens Study'}
      style={styles.study}
    >
      {sad ? (
        <>
          <Bee pose="ohno" size={40} animate={animate} style={styles.sadBee} />
          <Text style={styles.sadText} numberOfLines={2}>
            Start again today
          </Text>
        </>
      ) : null}
      <View style={styles.tileTop}>
        <Text style={styles.studyTitle}>Study path</Text>
        {streak !== null && !sad ? (
          <View style={styles.streak}>
            <Icon
              name="flame"
              size={16}
              color={streak > 0 ? FLAME_INK : look.soft}
              fill={streak > 0 ? look.sun : 'none'}
              strokeWidth={1.7}
            />
            <Text style={[styles.streakText, streak === 0 && styles.streakZero]}>{streak}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.road} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        {width > 0 ? <Road width={width} past={past} todayDone={todayDone} /> : null}
      </View>
    </PressScale>
  );
}

// The flame's outline on the sun fill (no token).
const FLAME_INK = '#E08A1E';
// A day without a finished pack.
const MISSED = 'rgba(142,138,153,0.45)';
const ROAD_H = 62;

type Pt = { x: number; y: number };

/** The road: x as a share of the width, y in points from the top. */
const NODES = [
  { x: 0.07, y: 50 },
  { x: 0.26, y: 45 },
  { x: 0.45, y: 37 },
  { x: 0.68, y: 27 }, // today
  { x: 0.92, y: 14 }, // tomorrow
];

/** A Catmull-Rom curve through the points, as cubic Béziers. */
function smoothPath(pts: Pt[]): string {
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function Road({ width, past, todayDone }: { width: number; past: boolean[]; todayDone: boolean }) {
  const pts = NODES.map((n) => ({ x: n.x * width, y: n.y }));
  // Starts just inside the left edge and ends under tomorrow's ring.
  const line = smoothPath([{ x: 3, y: 55 }, ...pts]);
  const today = pts[3];
  const next = pts[4];
  return (
    <Svg width={width} height={ROAD_H}>
      <Path d={line} stroke="#fff" strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.9} />
      {past.slice(-3).map((done, i) => {
        const p = pts[i];
        return done ? (
          <G key={i}>
            <Circle cx={p.x} cy={p.y} r={9} fill={look.navy} />
            <Path
              d={`M${p.x - 4} ${p.y + 0.3} l2.8 2.8 l5.2 -5.6`}
              stroke="#fff"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </G>
        ) : (
          <Circle key={i} cx={p.x} cy={p.y} r={5} fill={MISSED} />
        );
      })}
      <Circle cx={today.x} cy={today.y} r={21} fill="#fff" opacity={0.75} />
      <Circle cx={today.x} cy={today.y} r={16} fill={look.sun} />
      {todayDone ? (
        <Path
          d={`M${today.x - 6} ${today.y + 0.5} l4 4 l8 -8.5`}
          stroke={look.navy}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ) : (
        <Path
          d={`M${today.x - 3.5} ${today.y - 6} L${today.x + 6.5} ${today.y} L${today.x - 3.5} ${today.y + 6} Z`}
          fill={look.navy}
          stroke={look.navy}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      )}
      <Circle cx={next.x} cy={next.y} r={6.5} fill={look.lavender} stroke="#fff" strokeWidth={2.5} />
    </Svg>
  );
}

type ChatTileProps = {
  /** Conversations with something new; the badge shows when above 0. */
  unread: number;
  /** "Rohan: shared a task" */
  line: string;
  /** "Team chat · 10:20" */
  caption: string;
  onOpen: () => void;
};

export function ChatTileB({ unread, line, caption, onOpen }: ChatTileProps) {
  return (
    <PressScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Team chat${unread > 0 ? `, ${unread} new` : ''}. ${line}`}
      accessibilityHint="Opens the team chat"
      style={styles.chat}
    >
      <View style={styles.tileTop}>
        <View style={styles.iconTile}>
          <Icon name="chat" size={18} color={CHAT_ICON} strokeWidth={1.9} />
        </View>
        {unread > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.tileBottom}>
        <Text style={styles.tileLine} numberOfLines={1}>
          {line}
        </Text>
        <Text style={styles.chatCaption} numberOfLines={1}>
          {caption}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  cell: {
    flex: 1,
  },
  projectShadow: {
    height: 244,
    borderRadius: 26,
    backgroundColor: look.periwinkle,
    shadowColor: look.periwinkle,
    shadowOpacity: 0.24,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 14 },
    elevation: 6,
  },
  project: {
    flex: 1,
    borderRadius: 26,
    overflow: 'hidden',
    padding: 16,
  },
  projectCircles: {
    position: 'absolute',
    right: -60,
    top: -54,
  },
  chip: {
    alignSelf: 'flex-start',
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: MANROPE.medium,
    fontSize: 11,
    lineHeight: 14,
    color: '#fff',
  },
  projectName: {
    marginTop: 10,
    fontFamily: MANROPE.medium,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.3,
    color: '#fff',
  },
  context: {
    marginTop: 4,
    fontFamily: MANROPE.regular,
    fontSize: 12,
    lineHeight: 16,
    color: WHITE_80,
  },
  faces: {
    marginTop: 'auto',
    flexDirection: 'row',
    gap: 7,
  },
  online: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: colors.green,
    borderWidth: 2,
    borderColor: look.periwinkle,
  },
  ringRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ring: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: {
    position: 'absolute',
    fontFamily: MANROPE.semiBold,
    fontSize: 14,
    lineHeight: 17,
    color: '#fff',
  },
  ringText: {
    flex: 1,
    gap: 1,
  },
  toGo: {
    fontFamily: MANROPE.medium,
    fontSize: 14,
    lineHeight: 19,
    color: '#fff',
  },
  met: {
    fontFamily: MANROPE.regular,
    fontSize: 12,
    lineHeight: 16,
    color: WHITE_80,
  },
  study: {
    height: 116,
    borderRadius: 26,
    backgroundColor: look.lavender,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 14,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  studyTitle: {
    fontFamily: MANROPE.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  streakText: {
    fontFamily: MANROPE.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: look.navy,
  },
  streakZero: {
    color: look.soft,
  },
  road: {
    height: ROAD_H,
  },
  // The Oh no bee sits in the top-right corner, where the flame was.
  sadBee: {
    position: 'absolute',
    top: 8,
    right: 10,
  },
  // Two short lines, clear of today's stop on the road.
  sadText: {
    position: 'absolute',
    top: 38,
    left: 14,
    width: 76,
    fontFamily: MANROPE.medium,
    fontSize: 12,
    lineHeight: 15,
    color: colors.muted,
  },
  chat: {
    height: 116,
    borderRadius: 26,
    backgroundColor: colors.surface,
    padding: 14,
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(17,17,17,0.06)',
    shadowColor: '#1C1633',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileBottom: {
    gap: 1,
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: MANROPE.medium,
    fontSize: 11,
    lineHeight: 14,
    color: '#fff',
  },
  tileLine: {
    fontFamily: MANROPE.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  chatCaption: {
    fontFamily: MANROPE.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
});
