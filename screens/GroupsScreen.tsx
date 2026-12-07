import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BellOffMark, g, GroupTile, listTime, SheetHead } from '../components/groups/groupParts';
import { PressScale, Rise } from '../components/home/homeMotion';
import { Sheet } from '../components/Sheet';
import { useHeaderScrim } from '../components/StatusScrim';
import { BottomBar, CircleButton, ErrorNote, font, Glyph, PrimaryButton, SoftButton } from '../components/study/ui';
import { useAuth } from '../state/AuthProvider';
import { groupApi, GroupPreview, GroupSummary } from '../state/groups';
import { useNavigation } from '../state/NavigationProvider';
import { firstName } from '../state/sharedSets';
import { colors, look } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';

/**
 * Study groups (migration 0043; his ask, 7 Dec: "chat without any
 * project"). Your groups, newest talk first, each with its last line and
 * how many are new; New group and Join with a code at the bottom. An
 * invite link (groupmate://group/CODE) opens here with the join sheet up.
 */

const HEAD_GRADIENT = ['#6C80F6', '#7479EE', '#7A70E9'] as const;

export function GroupsScreen({ join }: { join: string | null }) {
  const insets = useSafeAreaInsets();
  const scrim = useHeaderScrim();
  const { closePack, openPack } = useNavigation();
  const { session } = useAuth();
  const me = session?.user.id;
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(!!join);

  const load = useCallback(async () => {
    const out = await groupApi.list();
    if (out.ok) {
      setGroups(out.data);
      setError(null);
    } else {
      setGroups((now) => now ?? []);
      setError(out.error);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const back = useCallback(() => closePack(), [closePack]);
  useHardwareBackHandler(back, !newOpen && !joinOpen);

  const open = (groupId: string) => openPack({ name: 'group', groupId });
  const count = groups?.length ?? 0;

  return (
    <View style={s.flex}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 130 }} showsVerticalScrollIndicator={false} {...scrim.scroll}>
        <LinearGradient colors={[...HEAD_GRADIENT]} locations={[0, 0.62, 1]} style={[s.head, { paddingTop: insets.top + 16 }]}>
          <View style={s.headDeco} pointerEvents="none">
            <View style={s.headDecoInner} />
          </View>
          <View style={s.topRow}>
            <CircleButton onPress={back} label="Back" glyph="back" tone="onColor" />
          </View>
          <Rise>
            <Text style={s.eyebrow} numberOfLines={1}>
              {groups === null ? ' ' : count === 0 ? 'Study' : `${count} ${count === 1 ? 'group' : 'groups'}`}
            </Text>
            <Text style={s.title} accessibilityRole="header">
              Groups
            </Text>
          </Rise>
        </LinearGradient>

        <View onLayout={scrim.onEdgeLayout} style={s.sheet}>
          {error ? <ErrorNote text={error} style={s.error} /> : null}
          {groups === null ? (
            <View style={s.loading}>
              <ActivityIndicator color={colors.purple} />
            </View>
          ) : groups.length === 0 ? (
            error ? null : (
              <Rise delay={80}>
                <View style={s.empty}>
                  <View style={s.emptyTile}>
                    <Glyph name="users" size={28} color={look.lavenderInk} strokeWidth={1.8} />
                  </View>
                  <Text style={s.emptyTitle}>No groups yet</Text>
                </View>
              </Rise>
            )
          ) : (
            <Rise delay={80}>
              <View style={s.card}>
                {groups.map((it, i) => (
                  <GroupRow key={it.groupId} group={it} me={me} first={i === 0} onPress={() => open(it.groupId)} />
                ))}
              </View>
            </Rise>
          )}
        </View>
      </ScrollView>
      {scrim.node}

      <BottomBar bottomInset={insets.bottom}>
        <SoftButton label="Join" onPress={() => setJoinOpen(true)} style={s.join} />
        <PrimaryButton label="New group" onPress={() => setNewOpen(true)} leading={<Glyph name="users" size={18} color="#FFFFFF" strokeWidth={2} />} style={s.grow} />
      </BottomBar>

      <NewGroupSheet
        visible={newOpen}
        onClose={() => setNewOpen(false)}
        onMade={(groupId) => {
          setNewOpen(false);
          open(groupId);
        }}
      />
      <JoinGroupSheet
        visible={joinOpen}
        code={join}
        onClose={() => setJoinOpen(false)}
        onJoined={(groupId) => {
          setJoinOpen(false);
          open(groupId);
        }}
      />
    </View>
  );
}

/** One group: its tile, name, last line; the time and how many are new on the right. */
function GroupRow({ group, me, first, onPress }: { group: GroupSummary; me: string | undefined; first: boolean; onPress: () => void }) {
  const who = group.lastAuthorId ? (group.lastAuthorId === me ? 'You' : firstName(group.lastAuthorName ?? 'Someone')) : null;
  const line =
    group.lastKind === 'set'
      ? `${who ?? 'Someone'} shared ${group.lastText ?? 'MCQs'}`
      : group.lastKind === 'text'
        ? `${who}: ${group.lastText ?? ''}`
        : `${group.members} ${group.members === 1 ? 'person' : 'people'}`;
  const unread = group.unread > 0;
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${group.name}. ${line}.${unread ? ` ${group.unread} new.` : ''}`}
      style={[s.row, !first && s.rule]}
    >
      <GroupTile name={group.name} />
      <View style={s.rowText}>
        <Text style={s.rowName} numberOfLines={1}>
          {group.name}
        </Text>
        <Text style={[s.rowLine, unread && s.rowLineNew]} numberOfLines={1}>
          {line}
        </Text>
      </View>
      <View style={s.rowSide}>
        {group.lastAt ? <Text style={[s.rowTime, unread && s.rowTimeNew]}>{listTime(group.lastAt)}</Text> : null}
        {unread ? (
          <View style={s.badge}>
            <Text style={s.badgeText}>{group.unread > 99 ? '99+' : group.unread}</Text>
          </View>
        ) : group.muted ? (
          <BellOffMark />
        ) : null}
      </View>
    </PressScale>
  );
}

/** "New group": a name, then straight into the chat (Invite is waiting there). */
function NewGroupSheet({ visible, onClose, onMade }: { visible: boolean; onClose: () => void; onMade: (groupId: string) => void }) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName('');
    setBusy(false);
    setError(null);
  }, [visible]);

  async function make() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    const out = await groupApi.create(name);
    setBusy(false);
    if (!out.ok) {
      setError(out.error);
      return;
    }
    onMade(out.data.groupId);
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingBottom: Math.max(insets.bottom, 0) + 28 }}>
        <SheetHead title="New group" onClose={onClose} />
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Group name"
          placeholderTextColor={colors.faint}
          maxLength={60}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => void make()}
          accessibilityLabel="Group name"
          style={g.field}
        />
        {error ? <ErrorNote text={error} style={g.error} /> : null}
        <View style={g.actions}>
          <PrimaryButton label="Make group" onPress={() => void make()} disabled={!name.trim()} loading={busy} />
        </View>
      </View>
    </Sheet>
  );
}

/** "Join a group": the code (or the link's code), the group it opens, then Join. */
function JoinGroupSheet({
  visible,
  code: linkCode,
  onClose,
  onJoined,
}: {
  visible: boolean;
  code: string | null;
  onClose: () => void;
  onJoined: (groupId: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState(linkCode ?? '');
  const [preview, setPreview] = useState<GroupPreview | null>(null);
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef('');

  useEffect(() => {
    if (!visible) return;
    setCode(linkCode ?? '');
    setPreview(null);
    setError(null);
    setBusy(false);
    asked.current = '';
  }, [visible, linkCode]);

  // Looks the group up as soon as the code is whole (8 letters and numbers).
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  useEffect(() => {
    if (!visible || clean.length < 6 || asked.current === clean) return;
    asked.current = clean;
    setLooking(true);
    setError(null);
    void groupApi.lookup(clean).then((out) => {
      if (asked.current !== clean) return;
      setLooking(false);
      if (out.ok) setPreview(out.data);
      else {
        setPreview(null);
        setError(out.error);
      }
    });
  }, [visible, clean]);

  async function join() {
    if (!preview) return;
    if (preview.isMember) {
      onJoined(preview.groupId);
      return;
    }
    setBusy(true);
    setError(null);
    const out = await groupApi.join(clean);
    setBusy(false);
    if (!out.ok) {
      setError(out.error);
      return;
    }
    onJoined(out.data);
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingBottom: Math.max(insets.bottom, 0) + 28 }}>
        <SheetHead title="Join a group" onClose={onClose} />
        <TextInput
          value={code}
          onChangeText={(t) => {
            setCode(t);
            if (preview) setPreview(null);
          }}
          placeholder="Code"
          placeholderTextColor={colors.faint}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
          autoFocus={!linkCode}
          accessibilityLabel="Group code"
          style={[g.field, s.code]}
        />
        {looking ? <ActivityIndicator color={colors.purple} style={s.looking} /> : null}
        {preview ? (
          <View style={s.preview}>
            <GroupTile name={preview.name} size={52} />
            <View style={s.rowText}>
              <Text style={s.previewName} numberOfLines={2}>
                {preview.name}
              </Text>
              <Text style={s.previewMeta}>
                {preview.members} {preview.members === 1 ? 'person' : 'people'}
              </Text>
            </View>
          </View>
        ) : null}
        {error ? <ErrorNote text={error} style={g.error} /> : null}
        <View style={g.actions}>
          <PrimaryButton label={preview?.isMember ? 'Open group' : 'Join group'} onPress={() => void join()} disabled={!preview} loading={busy} />
        </View>
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  grow: { flex: 1 },
  join: { flex: 0.62 },
  head: { paddingHorizontal: 20, paddingBottom: 48, overflow: 'hidden' },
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
  headDecoInner: { width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(255,255,255,0.07)' },
  topRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { marginTop: 12, fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: 'rgba(255,255,255,0.85)' },
  title: { marginTop: 2, fontFamily: font.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.4, color: '#FFFFFF' },
  sheet: {
    marginTop: -30,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  error: { marginBottom: 14 },
  loading: { paddingVertical: 30, alignItems: 'center' },
  empty: {
    paddingVertical: 34,
    borderRadius: 24,
    backgroundColor: look.lavender,
    alignItems: 'center',
    gap: 12,
  },
  emptyTile: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: look.lavenderInk },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  row: {
    minHeight: 76,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rule: { borderTopWidth: 0.5, borderTopColor: look.hairline },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontFamily: font.medium, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  rowLine: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  rowLineNew: { color: colors.ink },
  rowSide: { alignItems: 'flex-end', gap: 6, minWidth: 44 },
  rowTime: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.faint, fontVariant: ['tabular-nums'] },
  rowTimeNew: { color: colors.purple },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: font.semiBold, fontSize: 12, lineHeight: 16, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  code: { letterSpacing: 2, fontFamily: font.medium },
  looking: { marginTop: 18 },
  preview: {
    marginTop: 14,
    marginHorizontal: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: look.lavender,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  previewName: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  previewMeta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: look.lavenderInk },
});
