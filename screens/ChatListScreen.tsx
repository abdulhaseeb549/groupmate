import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { BackToStudy } from '../components/BackToStudy';
import { BottomNav, NAV_HEIGHT, NavTab, navBottom } from '../components/BottomNav';
import { GlassScene, GlassTarget } from '../components/Glass';
import { InviteModal } from '../components/InviteModal';
import { TeamCardArt } from '../components/chat/ChatArt';
import { ChatFace } from '../components/chat/ChatFace';
import { TeamPresence } from '../components/chat/TeamPresence';
import { PressScale, Rise } from '../components/home/homeMotion';
import { Member } from '../data/member';
import { Conversation, ConversationSummary, conversationKey } from '../state/messages';
import { useAuth } from '../state/AuthProvider';
import { useChatUnread } from '../state/chatUnread';
import { useProject } from '../state/ProjectRepository';
import { colors, look } from '../theme';
import { formatTime } from '../utils/dates';
import { StatusScrim } from '../components/StatusScrim';

type Props = {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenConversation: (conversation: Conversation) => void;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Today: the time. This week: the weekday. Older: the date. Like every chat app. */
function chatTime(iso: string | undefined, now: Date): string {
  if (!iso) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(at)) / 86400000);
  if (days <= 0) return formatTime(at);
  if (days < 7) return WEEKDAYS[at.getDay()];
  return `${at.getDate()} ${MONTHS[at.getMonth()]}`;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** "You: Thanks", "Rohan shared a task", "Ayaan: Survey's in" — who said it, in one line. */
function previewLine(
  summary: ConversationSummary,
  currentUserId: string | undefined,
  membersById: Record<string, Member>,
  isGroup: boolean
): string {
  const sharedTask = summary.preview === 'Shared a task';
  if (summary.lastAuthorId === currentUserId) return sharedTask ? 'You shared a task' : `You: ${summary.preview}`;
  if (!isGroup) return summary.preview;
  const who = firstName(membersById[summary.lastAuthorId]?.name ?? 'Someone');
  return sharedTask ? `${who} shared a task` : `${who}: ${summary.preview}`;
}

const MANROPE = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
};
const CABINET = { bold: 'CabinetGrotesk-Bold' };

// Board values with no token (theme/colors.ts is not edited for these).
const COUNT_GREY = '#BDB9CB';
const INVITE_DASH = '#C3B6F7';
const NEW_PILL = '#FFC94A';

/**
 * The Chat tab's landing (board RChats): your team as big faces (a green
 * ring = here now; tap one to message them, + to invite), the team thread
 * as the periwinkle card, then the one-to-one threads as white cards.
 */
export function ChatListScreen({ activeTab, onSelectTab, onOpenConversation }: Props) {
  const insets = useSafeAreaInsets();
  const { project, members, membersById, onlineUserIds } = useProject();
  const { session } = useAuth();
  const { summaries, isUnread, hasUnread } = useChatUnread();
  const currentUserId = session?.user.id;
  const [inviteOpen, setInviteOpen] = useState(false);
  const now = new Date();

  const others = members.filter((m) => m.id !== currentUserId);

  // The faces: who's here first, then by name.
  const faces = others.slice().sort((a, b) => {
    const aOn = onlineUserIds.has(a.id) ? 0 : 1;
    const bOn = onlineUserIds.has(b.id) ? 0 : 1;
    return aOn - bOn || a.name.localeCompare(b.name);
  });

  // The list: most recently active first, like any chat app. Ties (nobody
  // has messaged yet) fall back to name so the order stays stable.
  const threads = others.slice().sort((a, b) => {
    const aAt = summaries[conversationKey({ type: 'dm', otherUserId: a.id })]?.lastAt ?? '';
    const bAt = summaries[conversationKey({ type: 'dm', otherUserId: b.id })]?.lastAt ?? '';
    if (aAt !== bAt) return bAt.localeCompare(aAt);
    return a.name.localeCompare(b.name);
  });

  const hereNow = others.filter((m) => onlineUserIds.has(m.id)).length;
  const groupSummary = summaries[conversationKey({ type: 'group' })];
  const groupUnread = isUnread({ type: 'group' });
  const groupLine = groupSummary
    ? `${previewLine(groupSummary, currentUserId, membersById, true)} · ${chatTime(groupSummary.lastAt, now)}`
    : 'Say hi';

  return (
    <GlassScene style={styles.screen}>
      <StatusBar style="dark" />
      <GlassTarget>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + 12, paddingBottom: navBottom(insets.bottom) + NAV_HEIGHT + 24 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Rise>
            <View style={styles.topRow}>
              <BackToStudy />
              <View style={styles.titleBlock}>
                <Text style={styles.kicker} numberOfLines={1}>
                  Chat · {project.name}
                </Text>
                <Text style={styles.h1} accessibilityRole="header">
                  Your team <Text style={styles.count}>{members.length}</Text>
                </Text>
              </View>
            </View>
          </Rise>

          <Rise delay={50}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.facesScroll}
              contentContainerStyle={styles.faces}
            >
              {faces.map((member) => {
                const online = onlineUserIds.has(member.id);
                return (
                  <PressScale
                    key={member.id}
                    onPress={() => onOpenConversation({ type: 'dm', otherUserId: member.id })}
                    accessibilityRole="button"
                    accessibilityLabel={`Message ${member.name}${online ? ', here now' : ''}`}
                    style={styles.mate}
                  >
                    <View style={styles.ringSlot}>
                      {online ? <View style={styles.hereRing} /> : null}
                      <ChatFace {...member} size={58} fontSize={16} />
                    </View>
                    <Text style={[styles.mateName, !online && styles.muted]} numberOfLines={1}>
                      {firstName(member.name)}
                    </Text>
                  </PressScale>
                );
              })}
              {/* The only way anyone else gets into this project, and so into this list. */}
              <PressScale
                onPress={() => setInviteOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Invite teammates"
                style={styles.mate}
              >
                <View style={[styles.ringSlot, styles.inviteRing]}>
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                    <Path d="M12 5.5v13M5.5 12h13" stroke={colors.purple} strokeWidth={2.2} strokeLinecap="round" />
                  </Svg>
                </View>
                <Text style={[styles.mateName, styles.inviteText]}>Invite</Text>
              </PressScale>
            </ScrollView>
          </Rise>

          <Rise delay={100}>
            <PressScale
              onPress={() => onOpenConversation({ type: 'group' })}
              accessibilityRole="button"
              accessibilityLabel={`Team chat${groupUnread ? ', new messages' : ''}`}
              containerStyle={styles.teamCardSpace}
              style={styles.teamCardShadow}
            >
              <View style={styles.teamCard}>
                <View style={styles.teamArt} pointerEvents="none">
                  <TeamCardArt />
                </View>
                {groupUnread ? (
                  <View style={styles.newPill}>
                    <Text style={styles.newPillText}>New</Text>
                  </View>
                ) : null}
                <Text style={[styles.teamTitle, groupUnread && styles.teamTitleUnderPill]}>Team chat</Text>
                <Text style={styles.teamLine} numberOfLines={1}>
                  {groupLine}
                </Text>
                {others.length > 0 ? (
                  <View style={styles.teamBottom}>
                    <TeamPresence
                      faces={faces.slice(0, 3)}
                      live={hereNow > 0}
                      label={hereNow > 0 ? `${hereNow} here now` : `${members.length} members`}
                    />
                  </View>
                ) : null}
              </View>
            </PressScale>
          </Rise>

          {threads.length > 0 ? (
            <Rise delay={150}>
              <Text style={styles.lead} accessibilityRole="header">
                Direct
              </Text>
              <View style={styles.list}>
                {threads.map((member) => {
                  const conversation: Conversation = { type: 'dm', otherUserId: member.id };
                  const summary = summaries[conversationKey(conversation)];
                  const unread = isUnread(conversation);
                  const online = onlineUserIds.has(member.id);
                  return (
                    <PressScale
                      key={member.id}
                      onPress={() => onOpenConversation(conversation)}
                      accessibilityRole="button"
                      accessibilityLabel={`${member.name}${unread ? ', new message' : ''}${summary ? '' : ', say hi'}`}
                      style={styles.dm}
                    >
                      <View>
                        <ChatFace {...member} size={54} radius={18} fontSize={16} />
                        {online ? <View style={styles.onDot} /> : null}
                      </View>
                      <View style={styles.dmText}>
                        {summary ? (
                          <>
                            <View style={styles.dmLine}>
                              <Text style={styles.dmName} numberOfLines={1}>
                                {member.name}
                              </Text>
                              <Text style={[styles.time, unread && styles.timeUnread]}>{chatTime(summary.lastAt, now)}</Text>
                            </View>
                            <View style={styles.dmLine}>
                              <Text style={[styles.preview, unread && styles.previewUnread]} numberOfLines={1}>
                                {previewLine(summary, currentUserId, membersById, false)}
                              </Text>
                              {unread ? <View style={styles.unreadDot} /> : null}
                            </View>
                          </>
                        ) : (
                          <>
                            <Text style={[styles.dmName, styles.dmNameSolo]} numberOfLines={1}>
                              {member.name}
                            </Text>
                            <Text style={styles.sayHi}>Say hi 👋</Text>
                          </>
                        )}
                      </View>
                    </PressScale>
                  );
                })}
              </View>
            </Rise>
          ) : null}
        </ScrollView>
      </GlassTarget>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />

      <BottomNav active={activeTab} onSelect={onSelectTab} chatUnread={hasUnread} />
      <InviteModal visible={inviteOpen} onClose={() => setInviteOpen(false)} />
    </GlassScene>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: 20,
  },
  // Chat is a page under Study: back, then the title.
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  titleBlock: {
    flex: 1,
  },
  kicker: {
    fontFamily: MANROPE.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.muted,
  },
  h1: {
    marginTop: 2,
    fontFamily: CABINET.bold,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  count: {
    fontFamily: CABINET.bold,
    color: COUNT_GREY,
  },
  muted: {
    color: colors.muted,
  },
  // Bleeds to the screen edges so faces scroll past the gutter, not under it.
  facesScroll: {
    marginTop: 18,
    marginHorizontal: -20,
  },
  faces: {
    paddingHorizontal: 20,
    // Room for the here-now ring, which sits outside the 64px slot.
    paddingVertical: 3,
    gap: 16,
  },
  mate: {
    width: 66,
    alignItems: 'center',
    gap: 6,
  },
  ringSlot: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The board's `box-shadow: 0 0 0 2.5px` ring: drawn just outside the slot.
  hereRing: {
    position: 'absolute',
    top: -2.5,
    left: -2.5,
    right: -2.5,
    bottom: -2.5,
    borderRadius: 34.5,
    borderWidth: 2.5,
    borderColor: colors.green,
  },
  inviteRing: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: INVITE_DASH,
  },
  mateName: {
    fontFamily: MANROPE.medium,
    fontSize: 13,
    lineHeight: 16,
    color: colors.ink,
  },
  inviteText: {
    fontFamily: MANROPE.medium,
    color: colors.purple,
  },
  teamCardSpace: {
    marginTop: 22,
  },
  teamCardShadow: {
    borderRadius: 28,
    backgroundColor: look.periwinkle,
    shadowColor: look.periwinkle,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 14 },
    elevation: 6,
  },
  teamCard: {
    height: 176,
    borderRadius: 28,
    padding: 20,
    overflow: 'hidden',
  },
  teamArt: {
    position: 'absolute',
    right: -4,
    top: 8,
  },
  newPill: {
    alignSelf: 'flex-start',
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: NEW_PILL,
    justifyContent: 'center',
  },
  newPillText: {
    fontFamily: MANROPE.medium,
    fontSize: 12,
    lineHeight: 16,
    color: look.navy,
  },
  teamTitle: {
    fontFamily: MANROPE.semiBold,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.3,
    color: '#fff',
  },
  teamTitleUnderPill: {
    marginTop: 10,
  },
  // Kept clear of the drawing on the right.
  teamLine: {
    marginTop: 4,
    maxWidth: 200,
    fontFamily: MANROPE.medium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.9)',
  },
  teamBottom: {
    marginTop: 'auto',
  },
  lead: {
    marginTop: 22,
    fontFamily: MANROPE.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  list: {
    marginTop: 12,
    gap: 10,
  },
  dm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(17,17,17,0.06)',
    shadowColor: '#1C1633',
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 2,
  },
  onDot: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.green,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  dmText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  dmLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dmName: {
    flex: 1,
    fontFamily: MANROPE.medium,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: colors.ink,
  },
  // In a column on its own: no flex, or it would collapse to nothing.
  dmNameSolo: {
    flex: 0,
  },
  time: {
    fontFamily: MANROPE.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  timeUnread: {
    fontFamily: MANROPE.medium,
    color: colors.purple,
  },
  preview: {
    flex: 1,
    fontFamily: MANROPE.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  previewUnread: {
    fontFamily: MANROPE.medium,
    color: colors.ink,
  },
  // Stands where the board's count badge is: the app knows a thread is new, not how many.
  unreadDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.purple,
  },
  sayHi: {
    fontFamily: MANROPE.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.purple,
  },
});
