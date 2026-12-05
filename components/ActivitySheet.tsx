import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale, Rise } from './home/homeMotion';
import { Glyph } from './settings/glyphs';
import { PageModal } from './settings/PageModal';
import { font, grey, Group, PageTitle, RowDivider, TopBar } from './settings/parts';
import { ActivityItem, fetchActivity } from '../state/activity';
import { Conversation } from '../state/messages';
import { useAuth } from '../state/AuthProvider';
import { useChatUnread } from '../state/chatUnread';
import { useProject } from '../state/ProjectRepository';
import { colors, look } from '../theme';
import { formatRelative } from '../utils/dates';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Opening a message entry should land in that conversation, not just close the page. */
  onOpenConversation: (conversation: Conversation) => void;
};

/**
 * Board NActivity: what the bell on Home opens, as a whole page.
 *
 * Unread conversations come from the chat state that already tracks them,
 * rather than being refetched here, so this page and the Chat tab can never
 * disagree about what you have read. Unread ones carry the purple dot and
 * are counted in the "N new" chip; "Mark all read" stamps them read the
 * same way opening each chat would. Rows marked read here stay on the page
 * (without their dot) until it closes, so nothing jumps away under a thumb.
 *
 * Not drawn from the board, because nothing records them yet: "Due
 * tomorrow" deadline rows and "Study moved" plan rows.
 */
export function ActivitySheet({ visible, onClose, onOpenConversation }: Props) {
  const insets = useSafeAreaInsets();
  const { project, membersById } = useProject();
  const { session } = useAuth();
  const { summaries, isUnread, markRead } = useChatUnread();
  const userId = session?.user.id;
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState<ActivityItem[]>([]);

  useEffect(() => {
    if (!visible || !userId) return;
    let cancelled = false;
    setItems(null);
    setError(null);
    setKept([]);
    fetchActivity(project.id, userId, membersById)
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load activity.');
      });
    return () => {
      cancelled = true;
    };
  }, [visible, project.id, userId, membersById]);

  // Unread threads are merged in at render rather than fetched: they are
  // already live in ChatUnreadProvider, and a message that arrives while
  // this page is open should appear without a refetch.
  const unread: ActivityItem[] = Object.values(summaries)
    .filter((summary) => isUnread(summary.conversation))
    .map((summary) => {
      const author = membersById[summary.lastAuthorId];
      const first = author ? author.name.split(' ')[0] : 'Someone';
      return {
        id: 'msg:' + summary.key,
        kind: 'message' as const,
        at: summary.lastAt,
        title: summary.conversation.type === 'group' ? `${first} in Team chat` : `${first} messaged you`,
        detail: summary.preview,
        member: author,
      };
    });
  const unreadIds = new Set(unread.map((item) => item.id));
  const keptStill = kept.filter((item) => !unreadIds.has(item.id));

  const merged = [...unread, ...keptStill, ...(items ?? [])].sort((a, b) => b.at.localeCompare(a.at));

  function markAllRead() {
    setKept((prev) => [...prev.filter((item) => !unreadIds.has(item.id)), ...unread]);
    for (const summary of Object.values(summaries)) {
      if (isUnread(summary.conversation)) markRead(summary.conversation);
    }
  }

  function handlePress(item: ActivityItem) {
    if (item.kind !== 'message') return;
    const summary = Object.values(summaries).find((s) => 'msg:' + s.key === item.id);
    if (!summary) return;
    onClose();
    onOpenConversation(summary.conversation);
  }

  return (
    <PageModal visible={visible} onRequestClose={onClose}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }]}
        showsVerticalScrollIndicator={false}
      >
        <TopBar
          onBack={onClose}
          right={
            unread.length > 0 ? (
              <PressScale onPress={markAllRead} accessibilityRole="button" hitSlop={6} style={styles.markAll}>
                <Text style={styles.markAllText}>Mark all read</Text>
              </PressScale>
            ) : undefined
          }
        />

        <View style={styles.titleRow}>
          <PageTitle>Activity</PageTitle>
          {unread.length > 0 ? (
            <View style={styles.chip}>
              <Text style={styles.chipText}>{unread.length} new</Text>
            </View>
          ) : null}
        </View>

        {items === null && !error ? (
          <Group style={styles.card}>
            <View accessible accessibilityLabel="Loading activity">
              {[0, 1, 2].map((i) => (
                <View key={i}>
                  {i > 0 ? <RowDivider /> : null}
                  <View style={styles.row}>
                    <View style={[styles.face, styles.ghost]} />
                    <View style={styles.text}>
                      <View style={[styles.ghostBar, { width: '55%' }]} />
                      <View style={[styles.ghostBar, { width: '80%' }]} />
                    </View>
                  </View>
                </View>
              ))}
            </View>
          </Group>
        ) : error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : merged.length === 0 ? (
          <Rise>
            <Group style={styles.card}>
              <View style={styles.empty}>
                <Text style={styles.emptyText}>Nothing new</Text>
              </View>
            </Group>
          </Rise>
        ) : (
          <Rise>
            <Group style={styles.card}>
              {merged.map((item, i) => (
                <Row
                  key={item.id}
                  item={item}
                  first={i === 0}
                  fresh={unreadIds.has(item.id)}
                  projectName={project.name}
                  onPress={() => handlePress(item)}
                />
              ))}
            </Group>
          </Rise>
        )}
      </ScrollView>
    </PageModal>
  );
}

const TASK_TITLE = /^New task(?: for you)?: ([\s\S]*)$/;

/** Board wording: "Rohan joined / Energy Report", "New task / Write the conclusion". */
function words(item: ActivityItem, projectName: string): { title: string; sub: string } {
  if (item.kind === 'join') {
    const first = item.member ? item.member.name.split(' ')[0] : 'Someone';
    return { title: `${first} joined`, sub: projectName };
  }
  if (item.kind === 'task') {
    const match = TASK_TITLE.exec(item.title);
    const taskTitle = match ? match[1] : item.title;
    const mine = item.title.startsWith('New task for you');
    if (mine) return { title: 'New task for you', sub: taskTitle };
    const who = item.member ? item.member.name.split(' ')[0] : 'unclaimed';
    return { title: 'New task', sub: `${taskTitle} · ${who}` };
  }
  return { title: item.title, sub: item.detail };
}

function Row({
  item,
  first,
  fresh,
  projectName,
  onPress,
}: {
  item: ActivityItem;
  first: boolean;
  fresh: boolean;
  projectName: string;
  onPress: () => void;
}) {
  const pressable = item.kind === 'message';
  const when = formatRelative(item.at);
  const { title, sub } = words(item, projectName);

  return (
    <View>
      {first ? null : <RowDivider />}
      <Pressable
        onPress={onPress}
        disabled={!pressable}
        accessibilityRole={pressable ? 'button' : undefined}
        accessibilityLabel={`${title}: ${sub}, ${when}${fresh ? ', new' : ''}${pressable ? '. Open chat' : ''}`}
        style={({ pressed }) => [styles.row, pressed && pressable && styles.rowPressed]}
      >
        {item.kind === 'task' ? (
          <View style={[styles.tile, { backgroundColor: look.blush }]}>
            <Glyph name="taskCheck" size={20.16} color={look.blushInk} />
          </View>
        ) : item.member ? (
          <View style={[styles.face, { backgroundColor: item.member.bg }]}>
            <Text style={[styles.faceText, { color: item.member.fg }]}>{item.member.initials}</Text>
          </View>
        ) : (
          <View style={[styles.face, { backgroundColor: look.field }]}>
            <Glyph name="person" size={20} color={colors.muted} />
          </View>
        )}
        <View style={styles.text}>
          <Text style={[styles.title, fresh && styles.titleFresh]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        <View style={styles.end}>
          <Text style={styles.when}>{when}</Text>
          {fresh ? <View style={styles.dot} /> : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
  },
  markAll: {
    height: 44,
    justifyContent: 'center',
  },
  markAllText: {
    fontFamily: font.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.purple,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  // .a-chip, purple: 26 high, 12/600 white.
  chip: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.purple,
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: font.semiBold,
    fontSize: 12,
    lineHeight: 16,
    color: '#FFFFFF',
  },
  card: {
    marginTop: 18,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
    paddingVertical: 11,
  },
  rowPressed: {
    backgroundColor: grey.pressed,
  },
  face: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceText: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  tile: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  // Unread rows lead with 600, as drawn; everything else stays 500.
  titleFresh: {
    fontFamily: font.semiBold,
  },
  sub: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  end: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  when: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: grey.time,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.purple,
  },
  ghost: {
    backgroundColor: 'rgba(21,21,26,0.05)',
  },
  ghostBar: {
    height: 12,
    borderRadius: 6,
    marginVertical: 3,
    backgroundColor: 'rgba(21,21,26,0.05)',
  },
  empty: {
    minHeight: 64,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  emptyText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.muted,
  },
  errorBox: {
    marginTop: 18,
    backgroundColor: colors.redSoft,
    borderRadius: 16,
    padding: 16,
  },
  errorText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.redText,
  },
});
