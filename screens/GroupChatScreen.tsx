import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BubbleFace, BUBBLE_AVATAR, bubbleCorners, MessageEntry, otherBubble, TextBubble } from '../components/chat/bubbles';
import { TeamHeaderArt } from '../components/chat/ChatArt';
import { TeamPresence } from '../components/chat/TeamPresence';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Glass, GlassScene, GlassTarget } from '../components/Glass';
import { GroupInfo, GroupInfoSheet } from '../components/groups/GroupInfoSheet';
import { ActionRow, BlockMark, g, ReportMark, sendOnWhatsApp, SheetHead } from '../components/groups/groupParts';
import { ReportSheet } from '../components/groups/ReportSheet';
import { PressScale } from '../components/home/homeMotion';
import { Icon } from '../components/Icon';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { WhatsAppMark } from '../components/share/ShareSetSheet';
import { Sheet } from '../components/Sheet';
import { difficultyWord } from '../components/books/SetPanel';
import { font, Glyph } from '../components/study/ui';
import { useAuth } from '../state/AuthProvider';
import { setOpenGroup } from '../state/chatSignals';
import { groupApi, groupInviteMessage, GroupMember, GroupMessage, ReportKind } from '../state/groups';
import { useNavigation } from '../state/NavigationProvider';
import { firstName } from '../state/sharedSets';
import { colors, gradients, layout, look, type } from '../theme';
import { formatTime } from '../utils/dates';
import { useHardwareBackHandler } from '../utils/hardwareBack';

/**
 * One study group's chat (migration 0043; his ask, 7 Dec: "like a chat
 * app like whatsapp … chat without any project"). The project chat's look
 * (screens/ChatScreen): the periwinkle header with its drawing, the same
 * bubbles, the glass composer. v1 holds text and shared MCQ sets; hold a
 * message to copy, unsend, report or block. ··· holds Invite, the people,
 * Mute and Leave.
 */

/** Messages from one person within this long of each other share one bubble stack. */
const GROUP_WINDOW_MS = 10 * 60 * 1000;
const COMPOSER_H = 52;
const SEND_OFF_ICON = '#A996F2';
const DAY_INK = '#5A5FD6';
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** "Today", "Yesterday", "Mon 10 Nov", or "10 Nov 2025" for another year. */
function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const key = dayKey(iso);
  if (key === dayKey(today.toISOString())) return 'Today';
  if (key === dayKey(yesterday.toISOString())) return 'Yesterday';
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === today.getFullYear() ? `${WEEKDAYS[d.getDay()]} ${base}` : `${base} ${d.getFullYear()}`;
}

/** True when b continues a's stack: same person, same day, close in time. A set always stands alone. */
function sameStack(a: GroupMessage | undefined, b: GroupMessage | undefined): boolean {
  if (!a || !b) return false;
  if (a.authorId !== b.authorId || a.set || b.set) return false;
  if (dayKey(a.createdAt) !== dayKey(b.createdAt)) return false;
  return Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < GROUP_WINDOW_MS;
}

function byTime(a: GroupMessage, b: GroupMessage) {
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
}

type Held = { message: GroupMessage; mine: boolean };
type Report = { kind: ReportKind; targetId: string; title: string; author: { userId: string; name: string } | null };
type Confirm =
  | { kind: 'leave' }
  | { kind: 'unsend'; id: string }
  | { kind: 'delete'; id: string }
  | { kind: 'block'; userId: string; name: string };

export function GroupChatScreen({ groupId }: { groupId: string }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const me = session?.user.id;
  const { openPack } = useNavigation();

  const [info, setInfo] = useState<GroupInfo | null>(null);
  const [members, setMembers] = useState<GroupMember[] | null>(null);
  const [messages, setMessages] = useState<GroupMessage[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [headerHeight, setHeaderHeight] = useState(180);
  const [composerHeight, setComposerHeight] = useState(80);
  const [held, setHeld] = useState<Held | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [newIds] = useState(() => new Set<string>());

  const listRef = useRef<FlatList<GroupMessage>>(null);
  const messagesRef = useRef<GroupMessage[] | null>(null);
  messagesRef.current = messages;
  const membersRef = useRef<GroupMember[] | null>(null);
  membersRef.current = members;
  const nearBottom = useRef(true);
  const userScrolled = useRef(false);
  const lastBottomId = useRef<string | null>(null);

  const membersById = useMemo(() => {
    const map: Record<string, GroupMember> = {};
    for (const m of members ?? []) map[m.userId] = m;
    return map;
  }, [members]);

  const loadInfo = useCallback(async () => {
    const [list, people] = await Promise.all([groupApi.list(), groupApi.members(groupId)]);
    if (list.ok) {
      const it = list.data.find((x) => x.groupId === groupId);
      if (it) setInfo({ groupId, name: it.name, inviteCode: it.inviteCode, role: it.role, muted: it.muted });
      else setLoadError('You are not in this group any more.');
    }
    if (people.ok) setMembers(people.data);
  }, [groupId]);

  const loadLatest = useCallback(async () => {
    const out = await groupApi.thread(groupId);
    if (!out.ok) {
      setLoadError(out.error);
      return;
    }
    setLoadError(null);
    setHasMore(out.data.hasMore);
    // Keeps anything that arrived live meanwhile.
    setMessages((now) => {
      const fresh = out.data.messages;
      if (!now) return fresh;
      const ids = new Set(fresh.map((m) => m.id));
      return [...fresh, ...now.filter((m) => !ids.has(m.id) && !m.id.startsWith('tmp-'))].sort(byTime);
    });
  }, [groupId]);

  useEffect(() => {
    void loadInfo();
    void loadLatest();
    groupApi.markRead(groupId);
    return () => groupApi.markRead(groupId);
  }, [groupId, loadInfo, loadLatest]);

  const addMessage = useCallback((message: GroupMessage, animate: boolean) => {
    setMessages((now) => {
      const list = now ?? [];
      if (list.some((m) => m.id === message.id)) return list;
      if (animate) newIds.add(message.id);
      return [...list, message].sort(byTime);
    });
  }, [newIds]);

  // Live: new and deleted messages.
  // While this chat is on screen, its messages don't also pop a notification.
  useEffect(() => setOpenGroup(groupId), [groupId]);

  useEffect(() => {
    return groupApi.subscribe(groupId, {
      onInsert: (row) => {
        if (messagesRef.current?.some((m) => m.id === row.id)) return;
        const author = membersRef.current?.find((m) => m.userId === row.author_id);
        if (row.body && author && !row.shared_quiz_id) {
          addMessage(
            { id: row.id, authorId: row.author_id, authorName: author.name, initials: author.initials, bg: author.bg, fg: author.fg, body: row.body, createdAt: row.created_at, set: null },
            true
          );
        } else {
          void groupApi.message(groupId, row.id).then((out) => {
            if (out.ok && out.data) addMessage(out.data, true);
          });
          // Someone new: their name for the next lines.
          if (!author) void groupApi.members(groupId).then((out) => out.ok && setMembers(out.data));
        }
        groupApi.markRead(groupId);
      },
      onDelete: (id) => setMessages((now) => (now && now.some((m) => m.id === id) ? now.filter((m) => m.id !== id) : now)),
    });
  }, [groupId, addMessage]);

  async function loadOlder() {
    const list = messagesRef.current;
    if (!hasMore || loadingOlder || !list || list.length === 0) return;
    setLoadingOlder(true);
    const out = await groupApi.thread(groupId, list[0].createdAt);
    setLoadingOlder(false);
    if (!out.ok) return;
    setHasMore(out.data.hasMore);
    setMessages((now) => {
      const ids = new Set((now ?? []).map((m) => m.id));
      return [...out.data.messages.filter((m) => !ids.has(m.id)), ...(now ?? [])];
    });
  }

  async function send() {
    const text = input.trim();
    if (!text || !me) return;
    const self = membersById[me];
    const tmp: GroupMessage = {
      id: `tmp-${Date.now()}`,
      authorId: me,
      authorName: self?.name ?? 'You',
      initials: self?.initials ?? '',
      bg: self?.bg ?? null,
      fg: self?.fg ?? null,
      body: text,
      createdAt: new Date().toISOString(),
      set: null,
    };
    setInput('');
    setSendError(null);
    nearBottom.current = true;
    addMessage(tmp, true);
    const out = await groupApi.send(groupId, me, text);
    setMessages((now) => {
      const list = now ?? [];
      if (!out.ok) return list.filter((m) => m.id !== tmp.id);
      // The live insert may have landed first.
      if (list.some((m) => m.id === out.data.id)) return list.filter((m) => m.id !== tmp.id);
      return list.map((m) => (m.id === tmp.id ? { ...tmp, id: out.data.id, createdAt: out.data.createdAt } : m));
    });
    if (!out.ok) {
      setInput(text);
      setSendError(out.error);
    }
  }

  async function removeMessage(id: string) {
    const before = messagesRef.current;
    setMessages((now) => (now ? now.filter((m) => m.id !== id) : now));
    const out = await groupApi.remove(id);
    if (!out.ok) {
      setMessages(before);
      setSendError(out.error);
    }
  }

  async function block(userId: string) {
    const out = await groupApi.block(userId);
    if (!out.ok) {
      setSendError(out.error);
      return;
    }
    onBlockChange(userId, true);
  }

  function onBlockChange(userId: string, blocked: boolean) {
    setMembers((now) => (now ? now.map((m) => (m.userId === userId ? { ...m, blocked } : m)) : now));
    // Their messages go at once; unblocking brings them back from the server.
    if (blocked) setMessages((now) => (now ? now.filter((m) => m.authorId !== userId) : now));
    else void loadLatest();
  }

  async function leave() {
    const out = await groupApi.leave(groupId);
    if (!out.ok) {
      setSendError(out.error);
      return;
    }
    openPack({ name: 'groups' });
  }

  const back = useCallback(() => openPack({ name: 'groups' }), [openPack]);
  useHardwareBackHandler(back, !held && !infoOpen && !report && !confirm);

  const openSet = useCallback(
    (quizId: string) => openPack({ name: 'sharedSet', quizId, back: { name: 'group', groupId } }),
    [openPack, groupId]
  );

  const onSettled = useCallback((id: string) => newIds.delete(id), [newIds]);

  const renderItem = useCallback(
    ({ item, index }: { item: GroupMessage; index: number }) => {
      const list = messagesRef.current ?? [];
      const prev = list[index - 1];
      const next = list[index + 1];
      const first = !sameStack(prev, item);
      const last = !sameStack(item, next);
      const newDay = !prev || dayKey(prev.createdAt) !== dayKey(item.createdAt);
      const mine = item.authorId === me;
      const row = (
        <MessageRow
          message={item}
          mine={mine}
          first={first}
          last={last}
          spacing={index === 0 || newDay ? 0 : first ? 16 : 4}
          isNew={newIds.has(item.id)}
          onSettled={onSettled}
          onHold={(m) => setHeld({ message: m, mine })}
          onOpenSet={openSet}
        />
      );
      if (!newDay) return row;
      return (
        <View>
          <View style={[s.dayRow, index === 0 && s.dayRowFirst]} accessibilityRole="header">
            <View style={s.dayChip}>
              <Text style={s.dayText}>{dayLabel(item.createdAt)}</Text>
            </View>
          </View>
          {row}
        </View>
      );
    },
    [me, newIds, onSettled, openSet]
  );

  // The scroll view's own end, not the list's: the list guesses the height
  // of a row it hasn't measured yet and can land on the top instead.
  function toEnd(animated: boolean) {
    const list = listRef.current;
    if (!list) return;
    const scroller = list.getNativeScrollRef() as unknown as { scrollToEnd?: (o: { animated: boolean }) => void } | null;
    if (scroller?.scrollToEnd) scroller.scrollToEnd({ animated });
    else list.scrollToEnd({ animated });
  }

  function onContentSize() {
    const current = messagesRef.current;
    if (!current?.length) return;
    const last = current[current.length - 1];
    if (!userScrolled.current) {
      // Opening (until you scroll yourself): stay on the newest message
      // without sliding through history, as the header and composer measure.
      lastBottomId.current = last.id;
      toEnd(false);
      return;
    }
    if (last.id === lastBottomId.current) return;
    lastBottomId.current = last.id;
    // A new message at the bottom: follow it if you were reading there, or sent it.
    if (nearBottom.current || last.authorId === me) toEnd(true);
  }

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    nearBottom.current = contentSize.height - (contentOffset.y + layoutMeasurement.height) < 120;
    // Only once you've scrolled yourself: the list starts at the top for a
    // frame before it jumps to the bottom, which must not count.
    if (userScrolled.current && contentOffset.y < layoutMeasurement.height) void loadOlder();
  }

  const headerTop = Math.max(insets.top, 24) + 8;
  const faces = useMemo(
    () =>
      (members ?? [])
        .filter((m) => m.userId !== me)
        .slice(0, 3)
        .map((m) => ({ id: m.userId, initials: m.initials, bg: m.bg ?? colors.purpleSoft, fg: m.fg ?? colors.purple })),
    [members, me]
  );
  const count = members?.length ?? 0;
  const canSend = input.trim().length > 0;
  const isAdmin = info?.role === 'admin';
  const listContent = useMemo(() => [s.list, { paddingTop: headerHeight + 12, paddingBottom: composerHeight + 12 }], [headerHeight, composerHeight]);

  return (
    <>
      <StatusBar style="light" />
      <KeyboardAvoider style={s.screen}>
        <GlassScene>
          <GlassTarget>
            {messages === null && loadError ? (
              <View style={[s.centerBox, { paddingTop: headerHeight, paddingBottom: composerHeight }]}>
                <Icon name="exclamation" size={20} color={colors.redText} strokeWidth={2.2} />
                <Text style={[type.body, s.muted, s.centerText]}>{loadError}</Text>
              </View>
            ) : messages === null ? (
              <View style={[s.centerBox, { paddingTop: headerHeight, paddingBottom: composerHeight }]}>
                <ActivityIndicator color={colors.purple} />
              </View>
            ) : messages.length === 0 ? (
              <View style={[s.centerBox, { paddingTop: headerHeight, paddingBottom: composerHeight }]}>
                <View style={s.emptyTile}>
                  <Icon name="chat" size={22} color={colors.purple} strokeWidth={1.8} />
                </View>
                <Text style={[type.taskTitle, s.ink]}>No messages yet</Text>
                {info && count <= 1 ? (
                  <Pressable
                    onPress={() => void sendOnWhatsApp(groupInviteMessage(info.name, info.inviteCode))}
                    accessibilityRole="button"
                    accessibilityLabel="Invite on WhatsApp"
                    style={({ pressed }) => [g.whatsapp, s.emptyInvite, pressed && s.pressedLift]}
                  >
                    <WhatsAppMark />
                    <Text style={g.whatsappText}>Invite on WhatsApp</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <FlatList
                ref={listRef}
                data={messages}
                keyExtractor={(m) => m.id}
                contentContainerStyle={listContent}
                onContentSizeChange={onContentSize}
                onScroll={onScroll}
                onScrollBeginDrag={() => {
                  userScrolled.current = true;
                }}
                scrollEventThrottle={64}
                maintainVisibleContentPosition={MAINTAIN_POSITION}
                renderItem={renderItem}
                ListHeaderComponent={loadingOlder ? <ActivityIndicator color={colors.purple} style={s.older} /> : null}
              />
            )}
          </GlassTarget>

          <LinearGradient
            pointerEvents="none"
            colors={[colors.bg, colors.bg, 'rgba(250,249,247,0)']}
            locations={[0, 0.8, 1]}
            style={[s.topFade, { height: headerHeight + 40 }]}
          />

          <View style={[s.header, { paddingTop: headerTop }]} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
            <View style={[s.headerArt, { top: headerTop + 22 }]} pointerEvents="none">
              <TeamHeaderArt />
            </View>
            <View style={s.headerButtons}>
              <PressScale onPress={back} accessibilityRole="button" accessibilityLabel="Back to groups" to={0.94} style={s.circleBtn}>
                <Icon name="chevronLeft" size={20} color="#fff" strokeWidth={2.2} />
              </PressScale>
              <PressScale
                onPress={() => setInfoOpen(true)}
                disabled={!info}
                accessibilityRole="button"
                accessibilityLabel="Group info"
                to={0.94}
                style={s.circleBtn}
              >
                <Glyph name="more" size={20} color="#fff" />
              </PressScale>
            </View>
            <Text style={s.headerKicker} numberOfLines={1}>
              Study group
            </Text>
            <Text style={s.headerTitle} numberOfLines={1} accessibilityRole="header">
              {info?.name ?? ' '}
            </Text>
            <View style={s.headerPresence}>
              <TeamPresence faces={faces} label={members ? `${count} ${count === 1 ? 'person' : 'people'}` : ' '} live={false} />
            </View>
          </View>

          <LinearGradient
            pointerEvents="none"
            colors={['rgba(250,249,247,0)', colors.bg, colors.bg]}
            locations={[0, 0.55, 1]}
            style={[s.bottomFade, { height: composerHeight + 18 }]}
          />

          <View
            pointerEvents="box-none"
            style={[s.bottomDock, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}
            onLayout={(e) => setComposerHeight(e.nativeEvent.layout.height)}
          >
            {sendError ? (
              <View style={s.errorBox}>
                <Icon name="exclamation" size={14} color={colors.redText} strokeWidth={2.2} />
                <Text style={[type.caption, s.errorText]} numberOfLines={2}>
                  {sendError}
                </Text>
              </View>
            ) : null}
            <View style={s.composer}>
              <Glass radius={COMPOSER_H / 2} style={s.inputCapsule}>
                <View style={s.inputRow}>
                  <TextInput
                    value={input}
                    onChangeText={(t) => {
                      setInput(t);
                      if (sendError) setSendError(null);
                    }}
                    placeholder="Message"
                    placeholderTextColor={colors.faint}
                    multiline
                    maxLength={2000}
                    numberOfLines={1}
                    style={s.input}
                    accessibilityLabel="Message"
                  />
                  <Pressable
                    onPress={() => void send()}
                    disabled={!canSend}
                    accessibilityRole="button"
                    accessibilityLabel="Send"
                    accessibilityState={{ disabled: !canSend }}
                    style={({ pressed }) => [s.sendButton, canSend && s.sendButtonOn, pressed && canSend && s.sendButtonPressed]}
                  >
                    {canSend ? (
                      <LinearGradient colors={gradients.purpleDeep} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={s.sendFill}>
                        <Icon name="arrowUp" size={18} color={colors.onInk} strokeWidth={2} />
                      </LinearGradient>
                    ) : (
                      <View style={[s.sendFill, s.sendFillOff]}>
                        <Icon name="arrowUp" size={18} color={SEND_OFF_ICON} strokeWidth={2} />
                      </View>
                    )}
                  </Pressable>
                </View>
              </Glass>
            </View>
          </View>
        </GlassScene>
      </KeyboardAvoider>

      {/* Hold a message. */}
      <Sheet visible={held !== null} onClose={() => setHeld(null)}>
        <View style={{ paddingBottom: Math.max(insets.bottom, 0) + 28 }}>
          <SheetHead title={held?.mine ? 'Your message' : held ? `${firstName(held.message.authorName)}'s message` : ' '} onClose={() => setHeld(null)} />
          {held ? (
            <View style={g.card}>
              {held.message.body ? (
                <ActionRow
                  first
                  icon={<Icon name="clipboard" size={18} color={look.lavenderInk} strokeWidth={2} />}
                  label="Copy"
                  onPress={() => {
                    void Clipboard.setStringAsync(held.message.body ?? '');
                    setHeld(null);
                  }}
                />
              ) : null}
              {held.mine ? (
                <ActionRow
                  first={!held.message.body}
                  icon={<Icon name="trash" size={18} color={colors.redText} strokeWidth={2} />}
                  danger
                  label="Unsend"
                  onPress={() => {
                    setConfirm({ kind: 'unsend', id: held.message.id });
                    setHeld(null);
                  }}
                />
              ) : (
                <>
                  <ActionRow
                    first={!held.message.body}
                    icon={<ReportMark />}
                    danger
                    label="Report"
                    onPress={() => {
                      setReport({
                        kind: 'group_message',
                        targetId: held.message.id,
                        title: 'Report this message',
                        author: { userId: held.message.authorId, name: held.message.authorName },
                      });
                      setHeld(null);
                    }}
                  />
                  {membersById[held.message.authorId]?.blocked ? null : (
                    <ActionRow
                      icon={<BlockMark />}
                      danger
                      label={`Block ${firstName(held.message.authorName)}`}
                      onPress={() => {
                        setConfirm({ kind: 'block', userId: held.message.authorId, name: held.message.authorName });
                        setHeld(null);
                      }}
                    />
                  )}
                  {isAdmin ? (
                    <ActionRow
                      icon={<Icon name="trash" size={18} color={colors.redText} strokeWidth={2} />}
                      danger
                      label="Delete for everyone"
                      onPress={() => {
                        setConfirm({ kind: 'delete', id: held.message.id });
                        setHeld(null);
                      }}
                    />
                  ) : null}
                </>
              )}
            </View>
          ) : null}
        </View>
      </Sheet>

      {info ? (
        <GroupInfoSheet
          visible={infoOpen}
          onClose={() => setInfoOpen(false)}
          info={info}
          members={members}
          me={me}
          onChanged={(patch) => {
            setInfo((now) => (now ? { ...now, ...patch } : now));
            void groupApi.members(groupId).then((out) => out.ok && setMembers(out.data));
          }}
          onLeave={() => {
            setInfoOpen(false);
            setConfirm({ kind: 'leave' });
          }}
          onReport={(m) => {
            setInfoOpen(false);
            setReport({ kind: 'user', targetId: m.userId, title: `Report ${firstName(m.name)}`, author: m.blocked ? null : { userId: m.userId, name: m.name } });
          }}
          onBlockChange={onBlockChange}
        />
      ) : null}

      <ReportSheet
        visible={report !== null}
        onClose={() => setReport(null)}
        kind={report?.kind ?? 'group_message'}
        targetId={report?.targetId ?? null}
        title={report?.title ?? 'Report'}
        author={report?.author ?? null}
        onBlocked={(userId) => onBlockChange(userId, true)}
      />

      <ConfirmDialog
        visible={confirm !== null}
        title={
          confirm?.kind === 'leave'
            ? 'Leave this group?'
            : confirm?.kind === 'unsend'
              ? 'Unsend this message?'
              : confirm?.kind === 'delete'
                ? 'Delete this message?'
                : confirm?.kind === 'block'
                  ? `Block ${firstName(confirm.name)}?`
                  : ' '
        }
        message={
          confirm?.kind === 'leave'
            ? 'You can join again with the link.'
            : confirm?.kind === 'block'
              ? 'Their messages stop showing for you, in every group.'
              : "It's removed for everyone in this group."
        }
        confirmLabel={confirm?.kind === 'leave' ? 'Leave' : confirm?.kind === 'unsend' ? 'Unsend' : confirm?.kind === 'block' ? 'Block' : 'Delete'}
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          if (!c) return;
          if (c.kind === 'leave') void leave();
          else if (c.kind === 'unsend' || c.kind === 'delete') void removeMessage(c.id);
          else if (c.kind === 'block') void block(c.userId);
        }}
      />
    </>
  );
}

const MAINTAIN_POSITION = { minIndexForVisible: 1 };

/** One message: the name line over the first of someone's stack, then the bubble or the set card. */
const MessageRow = memo(function MessageRow({
  message,
  mine,
  first,
  last,
  spacing,
  isNew,
  onSettled,
  onHold,
  onOpenSet,
}: {
  message: GroupMessage;
  mine: boolean;
  first: boolean;
  last: boolean;
  spacing: number;
  isNew: boolean;
  onSettled: (id: string) => void;
  onHold: (message: GroupMessage) => void;
  onOpenSet: (quizId: string) => void;
}) {
  const time = formatTime(new Date(message.createdAt));
  const name = firstName(message.authorName || 'Someone');
  const face = { initials: message.initials || '··', bg: message.bg ?? colors.purpleSoft, fg: message.fg ?? colors.purple };
  const pending = message.id.startsWith('tmp-');
  const content = message.set ? (
    <SetCard message={message} mine={mine} onOpen={onOpenSet} onHold={() => onHold(message)} />
  ) : (
    <Pressable onLongPress={() => !pending && onHold(message)} delayLongPress={300} style={({ pressed }) => pressed && s.bubblePressed}>
      <TextBubble body={message.body ?? ''} isOwn={mine} first={first} />
    </Pressable>
  );

  return (
    <MessageEntry animate={isNew} onSettled={() => onSettled(message.id)}>
      <View style={{ marginTop: spacing }}>
        {first && !mine ? (
          <View style={s.who}>
            <Text style={s.whoName} numberOfLines={1}>
              {message.set ? `${name} shared ${message.set.subject ? `${message.set.subject} ` : ''}MCQs` : name}
            </Text>
            <Text style={[s.whoTime, s.faint]}>{time}</Text>
          </View>
        ) : null}
        <View style={[s.line, mine && s.lineOwn]}>
          {mine ? null : last ? <BubbleFace member={face} /> : <View style={s.avatarSpacer} />}
          <View style={s.bubbleWrap}>{content}</View>
        </View>
        {mine && last ? <Text style={[s.ownTime, s.faint]}>{pending ? 'Sending…' : time}</Text> : null}
      </View>
    </MessageEntry>
  );
});

/** A shared set in the chat: its title and size, who took it, and Play (or your score). */
function SetCard({ message, mine, onOpen, onHold }: { message: GroupMessage; mine: boolean; onOpen: (quizId: string) => void; onHold: () => void }) {
  const set = message.set!;
  const played = set.myScore != null;
  const meta = `${set.count} MCQs · ${difficultyWord(set.difficulty)}`;
  const took = set.took === 0 ? 'No tries yet' : `${set.took} took it${set.best != null ? ` · Best ${set.best}/${set.count}` : ''}`;
  return (
    <Pressable
      onPress={() => onOpen(set.quizId)}
      onLongPress={onHold}
      delayLongPress={300}
      accessibilityRole="button"
      accessibilityLabel={`${set.title}, ${meta}. ${took}. ${played ? `You got ${set.myScore} of ${set.count}` : 'Play'}`}
      style={({ pressed }) => [otherBubble, s.setCard, bubbleCorners(mine, true), pressed && s.bubblePressed]}
    >
      <View style={s.setTop}>
        <View style={s.setIcon}>
          <Glyph name="doc" size={20} color={look.lavenderInk} strokeWidth={1.9} />
        </View>
        <View style={s.setText}>
          <Text style={s.setTitle} numberOfLines={2}>
            {set.title}
          </Text>
          <Text style={s.setMeta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </View>
      <View style={s.setFoot}>
        <Text style={s.setTook} numberOfLines={1}>
          {took}
        </Text>
        {played ? (
          <View style={s.setScore}>
            <Text style={s.setScoreText}>
              You {set.myScore}/{set.count}
            </Text>
          </View>
        ) : (
          <View style={s.setPlay}>
            <Text style={s.setPlayText}>Play</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { paddingHorizontal: 16 },
  older: { marginVertical: 10 },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 40 },
  emptyTile: {
    width: layout.iconTile,
    height: layout.iconTile,
    borderRadius: layout.iconTileRadius,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyInvite: { marginTop: 10, alignSelf: 'stretch', paddingHorizontal: 20 },
  pressedLift: { transform: [{ scale: 0.98 }] },
  ink: { color: colors.ink },
  muted: { color: colors.muted },
  faint: { color: colors.faint },
  centerText: { textAlign: 'center' },
  topFade: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottomFade: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingBottom: 18,
    backgroundColor: look.periwinkle,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: 'hidden',
  },
  headerArt: { position: 'absolute', right: -6 },
  headerButtons: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -4 },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerKicker: {
    marginTop: 14,
    maxWidth: '70%',
    fontFamily: 'InclusiveSans_500Medium',
    fontSize: 14,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.85)',
  },
  headerTitle: {
    marginTop: 2,
    maxWidth: '72%',
    fontFamily: 'CabinetGrotesk-Bold',
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: '#fff',
  },
  headerPresence: { marginTop: 18 },
  bottomDock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 8 },
  errorBox: {
    marginHorizontal: layout.screenPadding,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: colors.redSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: { flex: 1, color: colors.redText },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: layout.screenPadding },
  inputCapsule: { flex: 1, minHeight: COMPOSER_H },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 6, paddingBottom: 6, paddingLeft: 18, paddingRight: 6 },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    paddingHorizontal: 0,
    paddingTop: 9,
    paddingBottom: 10,
    color: colors.ink,
    fontFamily: type.metadata.fontFamily,
    fontSize: 15,
    lineHeight: 21,
  },
  sendButton: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden' },
  sendButtonOn: { shadowColor: '#5836D6', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  sendButtonPressed: { transform: [{ scale: 0.92 }] },
  sendFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sendFillOff: { backgroundColor: look.lavender },
  dayRow: { alignItems: 'center', marginTop: 16, marginBottom: 6 },
  dayRowFirst: { marginTop: 0 },
  dayChip: { height: 28, paddingHorizontal: 14, borderRadius: 14, backgroundColor: look.lavender, justifyContent: 'center' },
  dayText: { fontFamily: 'InclusiveSans_500Medium', fontSize: 12, lineHeight: 16, color: DAY_INK },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: BUBBLE_AVATAR + 10, marginBottom: 5 },
  whoName: { fontFamily: 'InclusiveSans_500Medium', fontSize: 12, lineHeight: 16, color: colors.ink, flexShrink: 1 },
  whoTime: { fontFamily: type.caption.fontFamily, fontSize: 12, lineHeight: 16 },
  ownTime: { alignSelf: 'flex-end', fontFamily: type.caption.fontFamily, fontSize: 11, lineHeight: 14, marginTop: 3 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  lineOwn: { justifyContent: 'flex-end' },
  avatarSpacer: { width: BUBBLE_AVATAR },
  bubbleWrap: { flexShrink: 1 },
  bubblePressed: { transform: [{ scale: 0.98 }] },
  setCard: { width: 256, padding: 14, gap: 12 },
  setTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  setIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: look.lavender, alignItems: 'center', justifyContent: 'center' },
  setText: { flex: 1, minWidth: 0, gap: 2 },
  setTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  setMeta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  setFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 0.5,
    borderTopColor: look.hairline,
  },
  setTook: { flex: 1, minWidth: 0, fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  setPlay: { height: 32, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.purple, alignItems: 'center', justifyContent: 'center' },
  setPlayText: { fontFamily: font.medium, fontSize: 13.5, lineHeight: 18, color: '#FFFFFF' },
  setScore: { height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: look.lavender, alignItems: 'center', justifyContent: 'center' },
  setScoreText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: look.lavenderInk, fontVariant: ['tabular-nums'] },
});
