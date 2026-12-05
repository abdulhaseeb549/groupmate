import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Avatar } from '../Avatar';
import { Icon } from '../Icon';
import { PressScale } from './homeMotion';
import { Member } from '../../data/member';
import { colors, look } from '../../theme';

/**
 * Board RHomeB bento: the project tall on the left, Study and Team chat
 * stacked on the right. Each tile opens its own full screen.
 */

const MANROPE = {
  regular: 'Manrope_400Regular',
  semiBold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
};
const CABINET_XB = 'CabinetGrotesk-Extrabold';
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
        <Text style={styles.projectName} numberOfLines={2}>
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

type StudyTileProps = {
  /** "3 quizzes to go over" / "Make a quiz" */
  line: string;
  /** "5-min review" / "From your notes" */
  caption: string;
  onOpen: () => void;
};

/** Study, without the streak road: what Study really holds today, one tap in. */
export function StudyTileB({ line, caption, onOpen }: StudyTileProps) {
  return (
    <PressScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Study. ${line}`}
      accessibilityHint="Opens Study"
      style={styles.study}
    >
      <View style={styles.tileTop}>
        <Text style={styles.studyTitle}>Study</Text>
        <View style={styles.iconTileWhite}>
          <Icon name="book" size={18} color={CHAT_ICON} strokeWidth={1.9} />
        </View>
      </View>
      <View style={styles.tileBottom}>
        <Text style={styles.tileLine} numberOfLines={1}>
          {line}
        </Text>
        <Text style={styles.studyCaption} numberOfLines={1}>
          {caption}
        </Text>
      </View>
    </PressScale>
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
    fontFamily: MANROPE.bold,
    fontSize: 11,
    lineHeight: 14,
    color: '#fff',
  },
  projectName: {
    marginTop: 10,
    fontFamily: CABINET_XB,
    fontSize: 25,
    lineHeight: 26,
    letterSpacing: -0.7,
    color: '#fff',
  },
  context: {
    marginTop: 4,
    fontFamily: MANROPE.semiBold,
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
    fontFamily: CABINET_XB,
    fontSize: 14,
    lineHeight: 17,
    color: '#fff',
  },
  ringText: {
    flex: 1,
    gap: 1,
  },
  toGo: {
    fontFamily: MANROPE.semiBold,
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
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  studyCaption: {
    fontFamily: MANROPE.regular,
    fontSize: 12,
    lineHeight: 16,
    color: look.lavenderInk,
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
  iconTileWhite: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.surface,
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
    fontFamily: MANROPE.bold,
    fontSize: 11,
    lineHeight: 14,
    color: '#fff',
  },
  tileLine: {
    fontFamily: MANROPE.semiBold,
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
