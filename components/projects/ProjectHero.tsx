import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { Icon, IconName } from '../Icon';
import { PressScale, useReduceMotion } from '../home/homeMotion';
import { Member } from '../../data/member';
import { ProjectHealth } from '../../state/projectState';
import { colors, look } from '../../theme';
import { Face, font, whiteCircle } from './look';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);
const MAX_FACES = 4;

const HEALTH: Record<ProjectHealth, { label: string; fg: string; icon: 'tick' | 'exclamation' }> = {
  on_track: { label: 'On track', fg: colors.mintText, icon: 'tick' },
  at_risk: { label: 'At risk', fg: colors.yellowText, icon: 'exclamation' },
  ready: { label: 'Ready to submit', fg: colors.mintText, icon: 'tick' },
};

/** The top bar: course and team over the project's name (opens the switcher), and Invite. */
export function ProjectTopBar({
  context,
  name,
  onSwitch,
  onInvite,
}: {
  context: string;
  name: string;
  onSwitch: () => void;
  onInvite: () => void;
}) {
  return (
    <View style={styles.topBar}>
      <Pressable
        onPress={onSwitch}
        accessibilityRole="button"
        accessibilityLabel={`${name}, switch project`}
        style={({ pressed }) => [styles.titleBlock, pressed && styles.pressed]}
      >
        {context ? (
          <Text style={styles.context} numberOfLines={1}>
            {context}
          </Text>
        ) : null}
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {name}
          </Text>
          <Icon name="chevronDown" size={20} color={colors.ink} strokeWidth={2.4} />
        </View>
      </Pressable>
      <PressScale onPress={onInvite} accessibilityRole="button" accessibilityLabel="Invite teammates" style={whiteCircle}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
          <Circle cx={10} cy={8.5} r={3.4} stroke={colors.ink} strokeWidth={1.9} />
          <Path
            d="M3.5 19.5c.7-3.3 3.1-5 6.5-5 1.4 0 2.6.3 3.6.8M18 13.5v6M15 16.5h6"
            stroke={colors.ink}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </PressScale>
    </View>
  );
}

/**
 * The periwinkle hero (.n-hero): the done ring, the health pill, days left,
 * the team's faces and the hand-in date. Tapping the date changes it.
 */
export function ProjectHero({
  percent,
  health,
  daysLabel,
  members,
  dueLabel,
  onDue,
}: {
  percent: number;
  health: ProjectHealth;
  daysLabel: string;
  members: Member[];
  dueLabel: string;
  onDue: () => void;
}) {
  const h = HEALTH[health];
  return (
    <View style={styles.hero}>
      <View style={styles.circles} pointerEvents="none">
        <Svg width={180} height={180} viewBox="0 0 180 180">
          <Circle cx={90} cy={90} r={88} fill="#fff" opacity={0.08} />
          <Circle cx={90} cy={90} r={54} fill="#fff" opacity={0.08} />
        </Svg>
      </View>
      <BigRing percent={percent} />
      <View style={styles.side}>
        <View style={styles.health}>
          <Icon name={h.icon} size={11} color={h.fg} strokeWidth={3.4} />
          <Text style={[styles.healthText, { color: h.fg }]} numberOfLines={1}>
            {h.label}
          </Text>
        </View>
        <Text style={styles.days} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {daysLabel}
        </Text>
        <View style={styles.faceRow}>
          {members.length > 0 ? (
            <View style={styles.faces} accessible accessibilityLabel={`${members.length} ${members.length === 1 ? 'member' : 'members'}`}>
              {members.slice(0, MAX_FACES).map((m, i) => (
                <Face
                  key={m.id}
                  initials={m.initials}
                  bg={m.bg}
                  fg={m.fg}
                  size={26}
                  ring={look.periwinkle}
                  style={i > 0 ? styles.faceOverlap : undefined}
                />
              ))}
            </View>
          ) : null}
          <Pressable
            onPress={onDue}
            accessibilityRole="button"
            accessibilityLabel={`${dueLabel}, change due date`}
            hitSlop={{ top: 12, bottom: 12, left: 6, right: 10 }}
            style={({ pressed }) => [styles.due, pressed && styles.pressed]}
          >
            <Text style={styles.dueText} numberOfLines={1}>
              {dueLabel}
            </Text>
            <Icon name="edit" size={11} color="rgba(255,255,255,0.85)" strokeWidth={2} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const RING = 92;
const RING_W = 10;
const RING_R = 41;
const CIRC = 2 * Math.PI * RING_R;

/** 92px ring, drawn in on mount (the board's `ring` keyframe). */
function BigRing({ percent }: { percent: number }) {
  const reduce = useReduceMotion();
  const p = Math.min(Math.max(percent, 0), 100);
  const draw = useRef(new Animated.Value(reduce ? p : 0)).current;

  useEffect(() => {
    Animated.timing(draw, {
      toValue: p,
      duration: reduce ? 0 : 700,
      easing: EASE,
      // strokeDashoffset is an SVG prop, not a transform.
      useNativeDriver: false,
    }).start();
  }, [p, reduce, draw]);

  return (
    <View style={styles.ring} accessible accessibilityLabel={`${p} percent done`}>
      <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} style={styles.ringSvg}>
        <Circle cx={RING / 2} cy={RING / 2} r={RING_R} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={RING_W} />
        {p > 0 ? (
          <AnimatedCircle
            cx={RING / 2}
            cy={RING / 2}
            r={RING_R}
            fill="none"
            stroke="#fff"
            strokeWidth={RING_W}
            strokeLinecap="round"
            strokeDasharray={`${CIRC} ${CIRC}`}
            strokeDashoffset={draw.interpolate({ inputRange: [0, 100], outputRange: [CIRC, 0] })}
          />
        ) : null}
      </Svg>
      <View style={styles.ringLabelWrap} pointerEvents="none">
        <Text style={styles.ringLabel}>{p}%</Text>
      </View>
    </View>
  );
}

// The Study tiles' tints: a soft top-to-bottom wash, the colour carried by the icon.
type StatHue = { top: string; bottom: string; ink: string };
const REQ_HUE: StatHue = { top: '#F3F2FF', bottom: look.lavender, ink: look.lavenderInk };
const TASK_HUE: StatHue = { top: '#FFF6DA', bottom: look.butter, ink: '#9A6400' };

/**
 * Two count tiles under the hero, made like the Study tiles (owner, 7 Dec:
 * "fix these"): requirements met (lavender) and tasks done (butter).
 */
export function ProjectStats({
  reqMet,
  reqTotal,
  tasksDone,
  tasksTotal,
}: {
  reqMet: number;
  reqTotal: number;
  tasksDone: number;
  tasksTotal: number;
}) {
  return (
    <View style={styles.stats}>
      <StatTile
        hue={REQ_HUE}
        icon="documentLines"
        value={reqMet}
        total={reqTotal}
        label="Requirements"
        accessibilityLabel={`${reqMet} of ${reqTotal} requirements met`}
      />
      <StatTile
        hue={TASK_HUE}
        icon="clipboard"
        value={tasksDone}
        total={tasksTotal}
        label="Tasks"
        accessibilityLabel={`${tasksDone} of ${tasksTotal} tasks done`}
      />
    </View>
  );
}

function StatTile({
  hue,
  icon,
  value,
  total,
  label,
  accessibilityLabel,
}: {
  hue: StatHue;
  icon: IconName;
  value: number;
  total: number;
  label: string;
  accessibilityLabel: string;
}) {
  return (
    <LinearGradient colors={[hue.top, hue.bottom]} style={styles.stat} accessible accessibilityLabel={accessibilityLabel}>
      <View style={styles.statIcon}>
        <Icon name={icon} size={22} color={hue.ink} strokeWidth={2} />
      </View>
      <Text style={styles.statNum} numberOfLines={1}>
        {value}
        <Text style={styles.statOf}>/{total}</Text>
      </Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.6,
  },
  // .a-topb
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 44,
  },
  titleBlock: {
    flexShrink: 1,
  },
  context: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  // .n-hero
  hero: {
    marginTop: 16,
    borderRadius: 28,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: look.periwinkle,
    overflow: 'hidden',
    boxShadow: '0 14px 26px rgba(116,121,238,0.26)',
  },
  circles: {
    position: 'absolute',
    right: -70,
    top: -70,
  },
  ring: {
    width: RING,
    height: RING,
  },
  ringSvg: {
    transform: [{ rotate: '-90deg' }],
  },
  ringLabelWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    color: '#fff',
  },
  side: {
    flex: 1,
    gap: 6,
  },
  health: {
    alignSelf: 'flex-start',
    minHeight: 26,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 13,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  healthText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  days: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.2,
    color: '#fff',
  },
  faceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  faces: {
    flexDirection: 'row',
  },
  faceOverlap: {
    marginLeft: -7,
  },
  due: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  dueText: {
    flexShrink: 1,
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.85)',
  },
  stats: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  // The Study count tile (owner, 7 Dec): the number and its word in the middle of the left side.
  stat: {
    flex: 1,
    height: 112,
    borderRadius: 24,
    paddingVertical: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  // Top right, 16 in from the corner like the number's left edge.
  statIcon: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Inclusive Sans 600 at 30, never the display face (as the Study tiles).
  statNum: {
    fontFamily: font.semiBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  statOf: {
    fontFamily: font.medium,
    fontSize: 18,
    letterSpacing: 0,
    color: colors.muted,
  },
  statLabel: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: '#3C3A47',
  },
});
