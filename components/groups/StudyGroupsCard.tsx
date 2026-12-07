import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PressScale } from '../home/homeMotion';
import { FrontIcon } from '../study/frontIcons';
import { card, font } from '../study/ui';
import { useAuth } from '../../state/AuthProvider';
import { groupApi, GroupSummary } from '../../state/groups';
import { useNavigation } from '../../state/NavigationProvider';
import { firstName } from '../../state/sharedSets';
import { colors, look } from '../../theme';
import { GroupTile, listTime } from './groupParts';

/**
 * Study → Group work: your study groups (migration 0043), the three with
 * the newest talk, each with its last line and how many are new; then
 * "All groups" (or "Start a study group" when you have none). Hidden while
 * groups aren't on the server yet.
 */
export function StudyGroupsCard() {
  const { openPack, packRoute } = useNavigation();
  const { session } = useAuth();
  const me = session?.user.id;
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [ready, setReady] = useState(true);

  // Again each time a group page closes, so the new counts show.
  const away = packRoute?.name === 'groups' || packRoute?.name === 'group';
  useEffect(() => {
    if (away) return;
    let alive = true;
    void groupApi.list().then((out) => {
      if (!alive) return;
      if (out.ok) setGroups(out.data);
      else if (out.code === 'not_ready') setReady(false);
      else setGroups((now) => now ?? []);
    });
    return () => {
      alive = false;
    };
  }, [away]);

  if (!ready || groups === null) return null;
  const shown = groups.slice(0, 3);

  return (
    <View style={[card, s.card]}>
      {shown.map((it, i) => {
        const who = it.lastAuthorId ? (it.lastAuthorId === me ? 'You' : firstName(it.lastAuthorName ?? 'Someone')) : null;
        const line =
          it.lastKind === 'set'
            ? `${who ?? 'Someone'} shared ${it.lastText ?? 'MCQs'}`
            : it.lastKind === 'text'
              ? `${who}: ${it.lastText ?? ''}`
              : `${it.members} ${it.members === 1 ? 'person' : 'people'}`;
        return (
          <PressScale
            key={it.groupId}
            onPress={() => openPack({ name: 'group', groupId: it.groupId })}
            accessibilityRole="button"
            accessibilityLabel={`${it.name}. ${line}.${it.unread > 0 ? ` ${it.unread} new.` : ''}`}
            style={s.row}
          >
            {i > 0 ? <View style={s.divider} /> : null}
            <GroupTile name={it.name} size={40} />
            <View style={s.text}>
              <Text style={s.title} numberOfLines={1}>
                {it.name}
              </Text>
              <Text style={[s.meta, it.unread > 0 && s.metaNew]} numberOfLines={1}>
                {line}
              </Text>
            </View>
            {it.unread > 0 ? (
              <View style={s.badge}>
                <Text style={s.badgeText}>{it.unread > 99 ? '99+' : it.unread}</Text>
              </View>
            ) : it.lastAt ? (
              <Text style={s.time}>{listTime(it.lastAt)}</Text>
            ) : null}
          </PressScale>
        );
      })}
      <PressScale
        onPress={() => openPack({ name: 'groups' })}
        accessibilityRole="button"
        accessibilityLabel={groups.length > 0 ? `All groups, ${groups.length}` : 'Start a study group'}
        style={s.row}
      >
        {shown.length > 0 ? <View style={s.divider} /> : null}
        <View style={s.square}>
          <FrontIcon name={groups.length > 0 ? 'chat' : 'plus'} size={20} color="#5A5FD6" strokeWidth={2} />
        </View>
        <View style={s.text}>
          <Text style={s.title} numberOfLines={1}>
            {groups.length > 0 ? 'All groups' : 'Start a study group'}
          </Text>
        </View>
        {groups.length > 0 ? <Text style={s.count}>{groups.length}</Text> : null}
        <FrontIcon name="chevron" size={18} color="#B5B1C2" strokeWidth={2.2} />
      </PressScale>
    </View>
  );
}

const s = StyleSheet.create({
  card: { marginTop: 12, overflow: 'hidden' },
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
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  metaNew: { color: colors.ink },
  time: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.faint, fontVariant: ['tabular-nums'] },
  count: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: 12,
    backgroundColor: colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: font.semiBold, fontSize: 12, lineHeight: 16, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
});
