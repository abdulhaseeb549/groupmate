import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { InviteModal } from '../InviteModal';
import { StudyGroupsCard } from '../groups/StudyGroupsCard';
import { PressScale } from '../home/homeMotion';
import { SHEEN, Sheen } from '../home/Sheen';
import { useAuth } from '../../state/AuthProvider';
import { useChatUnread } from '../../state/chatUnread';
import { conversationKey } from '../../state/messages';
import { useNavigation } from '../../state/NavigationProvider';
import { useOptionalProject } from '../../state/ProjectRepository';
import { daysUntil } from '../../state/deadlines';
import { colors, look } from '../../theme';
import { FrontIcon, FrontIconName } from './frontIcons';
import { Ring } from './frontParts';
import { card, font } from './ui';

/**
 * Board TStudy2's "Group work": with a group project, the project (ring,
 * course · team · days left) and the team chat (newest line, unread badge),
 * then Invite / New project / Join; without one, start or join a project.
 * Under it either way: your study groups (chat without a project, 0043).
 *
 * The project card wears Home's project card look (his yes, 7 Dec: "do
 * study card too"): the header's periwinkle with its quiet gradient and
 * faint circles, white words, see-through white squares, a white ring.
 */

// On the periwinkle (no tokens: white at a few strengths), as on Home's project card.
const ON = '#FFFFFF';
const ON_SOFT = 'rgba(255,255,255,0.82)';
const GLASS = 'rgba(255,255,255,0.18)';
const ON_LINE = 'rgba(255,255,255,0.2)';
const ON_CHEVRON = 'rgba(255,255,255,0.72)';
export function GroupWork() {
  const repo = useOptionalProject();
  const { setActiveTab, goToChat, openNewProject, openJoinProject } = useNavigation();
  const [inviteOpen, setInviteOpen] = useState(false);

  if (!repo) {
    return (
      <>
        <View style={[card, styles.card]}>
          <Row icon="plus" title="Start a group project" onPress={openNewProject} />
          <Row icon="key" title="Join with a code" onPress={() => openJoinProject()} divider />
        </View>
        <StudyGroupsCard />
      </>
    );
  }

  return (
    <>
      <View style={[card, styles.card, styles.projectCard]}>
        <Sheen fill={SHEEN.project} radius={24} />
        <Svg width={190} height={190} viewBox="0 0 190 190" style={styles.circles} pointerEvents="none">
          <Circle cx={95} cy={95} r={93} fill={ON} opacity={0.08} />
          <Circle cx={95} cy={95} r={56} fill={ON} opacity={0.07} />
        </Svg>
        <ProjectRows onProject={() => setActiveTab('projects')} onChat={() => goToChat()} />
      </View>
      <View style={styles.pills}>
        <Pill icon="userPlus" label="Invite" a11y="Invite teammates" onPress={() => setInviteOpen(true)} />
        <Pill icon="plus" label="New project" a11y="Start another group project" onPress={openNewProject} />
        <Pill icon="key" label="Join" a11y="Join a project with a code" onPress={() => openJoinProject()} />
      </View>
      <StudyGroupsCard />
      <InviteModal visible={inviteOpen} onClose={() => setInviteOpen(false)} />
    </>
  );
}

/** "Past due", "Due today", "5 days left". */
export function dueWords(daysLeft: number): string {
  if (daysLeft < 0) return 'Past due';
  if (daysLeft === 0) return 'Due today';
  return `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`;
}

/**
 * The team chat at a glance, here and on Home's project card: the team
 * thread's newest line, and how many of the team's threads have something
 * new. Needs a group project.
 */
export function useTeamChatGlance(): { unread: number; line: string } {
  const { members, membersById } = useOptionalProject()!;
  const { session } = useAuth();
  const currentUserId = session?.user.id;
  const { summaries, isUnread } = useChatUnread();

  const memberIds = new Set(members.map((m) => m.id));
  const unread = Object.values(summaries).filter(
    (s) => (s.conversation.type === 'group' || memberIds.has(s.conversation.otherUserId)) && isUnread(s.conversation)
  ).length;
  const team = summaries[conversationKey({ type: 'group' })];
  const author = team
    ? team.lastAuthorId === currentUserId
      ? 'You'
      : membersById[team.lastAuthorId]?.name.split(' ')[0]
    : undefined;
  const line = team ? (author ? `${author}: ${team.preview}` : team.preview) : 'Say hi to your team';
  return { unread, line };
}

/** The project and team chat rows: the project page's ring number and the team chat's newest line. */
function ProjectRows({ onProject, onChat }: { onProject: () => void; onChat: () => void }) {
  const { project, projectState } = useOptionalProject()!;
  const { unread, line: chatLine } = useTeamChatGlance();

  const due = dueWords(daysUntil(project.dueDate, new Date()));
  // The same number as the project page's big ring (tasks done), one tap away, so the two never disagree.
  const percent = Math.round(projectState.taskProgress.pct * 100);
  const meta = [project.course, project.team, due].filter(Boolean).join(' · ');

  return (
    <>
      <PressScale
        onPress={onProject}
        accessibilityRole="button"
        accessibilityLabel={`${project.name}, ${percent} percent done, ${meta}`}
        style={styles.row}
      >
        <Ring size={40} percent={percent} mark={ON} track="rgba(255,255,255,0.28)" ink={ON} />
        <View style={styles.text}>
          <Text style={[styles.title, styles.onTitle]} numberOfLines={1}>
            {project.name}
          </Text>
          <Text style={[styles.meta, styles.onMeta]} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <FrontIcon name="chevron" size={18} color={ON_CHEVRON} strokeWidth={2.2} />
      </PressScale>
      <PressScale
        onPress={onChat}
        accessibilityRole="button"
        accessibilityLabel={`Team chat, ${chatLine}${unread > 0 ? `, ${unread} new` : ''}`}
        style={styles.row}
      >
        <View style={[styles.divider, styles.onDivider]} />
        <View style={[styles.square, styles.glass]}>
          <FrontIcon name="chat" size={20} color={ON} strokeWidth={1.9} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, styles.onTitle]} numberOfLines={1}>
            Team chat
          </Text>
          <Text style={[styles.meta, styles.onMeta]} numberOfLines={1}>
            {chatLine}
          </Text>
        </View>
        {unread > 0 ? (
          <View style={[styles.badge, styles.onBadge]}>
            <Text style={[styles.badgeText, styles.onBadgeText]}>{unread}</Text>
          </View>
        ) : (
          <FrontIcon name="chevron" size={18} color={ON_CHEVRON} strokeWidth={2.2} />
        )}
      </PressScale>
    </>
  );
}

function Row({ icon, title, onPress, divider }: { icon: FrontIconName; title: string; onPress: () => void; divider?: boolean }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={styles.row}>
      {divider ? <View style={styles.divider} /> : null}
      <View style={styles.square}>
        <FrontIcon name={icon} size={20} color="#5A5FD6" strokeWidth={2} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <FrontIcon name="chevron" size={18} color="#B5B1C2" strokeWidth={2.2} />
    </PressScale>
  );
}

function Pill({ icon, label, a11y, onPress }: { icon: FrontIconName; label: string; a11y: string; onPress: () => void }) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={styles.pill}>
      <FrontIcon name={icon} size={16} color={colors.purple} strokeWidth={2} />
      <Text style={styles.pillText}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
  // Home's project card: periwinkle under a quiet gradient, a periwinkle-tinted shadow.
  projectCard: {
    backgroundColor: look.periwinkle,
    boxShadow: '0 12px 24px rgba(84,90,225,0.22)',
  },
  circles: {
    position: 'absolute',
    top: -78,
    right: -62,
  },
  onTitle: {
    color: ON,
  },
  onMeta: {
    color: ON_SOFT,
  },
  glass: {
    backgroundColor: GLASS,
  },
  onDivider: {
    backgroundColor: ON_LINE,
  },
  onBadge: {
    backgroundColor: ON,
  },
  onBadgeText: {
    color: look.periwinkleInk,
  },
  row: {
    minHeight: 64,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  divider: {
    position: 'absolute',
    left: 64,
    right: 14,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
  },
  square: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: 12,
    backgroundColor: colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: font.semiBold,
    fontSize: 12,
    lineHeight: 16,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  pill: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 1px #ECEAF0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
});
