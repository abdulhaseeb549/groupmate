import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatFace } from '../chat/ChatFace';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';
import { WhatsAppMark } from '../share/ShareSetSheet';
import { ErrorNote, font, Glyph, PrimaryButton } from '../study/ui';
import { groupApi, groupInviteMessage, GroupMember, GroupRole } from '../../state/groups';
import { firstName } from '../../state/sharedSets';
import { colors, look } from '../../theme';
import { ActionRow, BellMark, BellOffMark, BlockMark, g, GroupTile, ReportMark, sendOnWhatsApp, SheetHead } from './groupParts';

/**
 * A study group's ··· sheet (migration 0043): Invite on WhatsApp, the
 * people in it, Mute, and Leave; an admin also renames the group and
 * resets its link. Tapping someone: Report, Block, and (an admin) Remove.
 */

export type GroupInfo = {
  groupId: string;
  name: string;
  inviteCode: string;
  role: GroupRole;
  muted: boolean;
};

type Mode = { kind: 'main' } | { kind: 'person'; member: GroupMember } | { kind: 'rename' };

export function GroupInfoSheet({
  visible,
  onClose,
  info,
  members,
  me,
  onChanged,
  onLeave,
  onReport,
  onBlockChange,
}: {
  visible: boolean;
  onClose: () => void;
  info: GroupInfo;
  members: GroupMember[] | null;
  me: string | undefined;
  /** The group's name, mute or link changed, or someone was removed: load it again. */
  onChanged: (patch: Partial<GroupInfo>) => void;
  /** Asks first (the screen's confirm), then leaves. */
  onLeave: () => void;
  onReport: (member: GroupMember) => void;
  onBlockChange: (userId: string, blocked: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>({ kind: 'main' });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(info.name);
  const admin = info.role === 'admin';

  useEffect(() => {
    if (!visible) return;
    setMode({ kind: 'main' });
    setBusy(null);
    setError(null);
    setName(info.name);
  }, [visible, info.name]);

  async function run(key: string, job: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setBusy(key);
    setError(null);
    const out = await job();
    setBusy(null);
    if (!out.ok) {
      setError(out.error ?? 'Something went wrong. Try again.');
      return;
    }
    after?.();
  }

  const person = mode.kind === 'person' ? mode.member : null;

  return (
    <Sheet visible={visible} onClose={onClose}>
      {/* Scrolls as a whole on a short phone, so Leave is always reachable. */}
      <ScrollView style={i.body} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 0) + 28 }} bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {mode.kind === 'rename' ? (
          <>
            <SheetHead title="Rename group" onClose={() => setMode({ kind: 'main' })} />
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Group name"
              placeholderTextColor={colors.faint}
              maxLength={60}
              autoFocus
              accessibilityLabel="Group name"
              style={g.field}
            />
            {error ? <ErrorNote text={error} style={g.error} /> : null}
            <View style={g.actions}>
              <PrimaryButton
                label="Save"
                disabled={!name.trim() || name.trim() === info.name}
                loading={busy === 'rename'}
                onPress={() =>
                  void run('rename', () => groupApi.rename(info.groupId, name), () => {
                    onChanged({ name: name.trim() });
                    setMode({ kind: 'main' });
                  })
                }
              />
            </View>
          </>
        ) : person ? (
          <>
            <View style={i.personHead}>
              <ChatFace initials={person.initials} bg={person.bg ?? colors.purpleSoft} fg={person.fg ?? colors.purple} size={52} radius={18} fontSize={16} />
              <View style={i.personText}>
                <Text style={i.personName} numberOfLines={1}>
                  {person.name}
                </Text>
                {person.role === 'admin' ? <Text style={i.personMeta}>Admin</Text> : null}
              </View>
              <Pressable onPress={() => setMode({ kind: 'main' })} accessibilityRole="button" accessibilityLabel="Back" style={g.close} hitSlop={4}>
                <Glyph name="back" size={18} color={colors.ink} strokeWidth={2.2} />
              </Pressable>
            </View>
            <View style={g.card}>
              <ActionRow first icon={<ReportMark />} danger label={`Report ${firstName(person.name)}`} onPress={() => onReport(person)} />
              <ActionRow
                icon={busy === 'block' ? <ActivityIndicator size="small" color={colors.redText} /> : <BlockMark />}
                danger={!person.blocked}
                label={person.blocked ? `Unblock ${firstName(person.name)}` : `Block ${firstName(person.name)}`}
                disabled={busy !== null}
                onPress={() =>
                  void run(
                    'block',
                    () => (person.blocked ? groupApi.unblock(person.userId) : groupApi.block(person.userId)),
                    () => {
                      onBlockChange(person.userId, !person.blocked);
                      setMode({ kind: 'person', member: { ...person, blocked: !person.blocked } });
                    }
                  )
                }
              />
              {admin ? (
                <ActionRow
                  icon={busy === 'remove' ? <ActivityIndicator size="small" color={colors.redText} /> : <Glyph name="close" size={18} color={colors.redText} strokeWidth={2.2} />}
                  danger
                  label="Remove from group"
                  disabled={busy !== null}
                  onPress={() =>
                    void run('remove', () => groupApi.removeMember(info.groupId, person.userId), () => {
                      onChanged({});
                      setMode({ kind: 'main' });
                    })
                  }
                />
              ) : null}
            </View>
            {error ? <ErrorNote text={error} style={g.error} /> : null}
          </>
        ) : (
          <>
            <View style={i.groupHead}>
              <GroupTile name={info.name} size={52} />
              <View style={i.personText}>
                <Text style={i.groupName} numberOfLines={2} accessibilityRole="header">
                  {info.name}
                </Text>
                <Text style={i.personMeta}>
                  {members ? `${members.length} ${members.length === 1 ? 'person' : 'people'}` : ' '}
                </Text>
              </View>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={g.close} hitSlop={4}>
                <Glyph name="close" size={18} color={colors.ink} strokeWidth={2.2} />
              </Pressable>
            </View>

            <View style={i.invite}>
              <Pressable
                onPress={() => void sendOnWhatsApp(groupInviteMessage(info.name, info.inviteCode))}
                accessibilityRole="button"
                accessibilityLabel="Invite on WhatsApp"
                style={({ pressed }) => [g.whatsapp, pressed && i.pressedLift]}
              >
                <WhatsAppMark />
                <Text style={g.whatsappText}>Invite on WhatsApp</Text>
              </Pressable>
              <Text style={i.code} accessibilityLabel={`Code ${info.inviteCode.split('').join(' ')}`}>
                Code {info.inviteCode}
              </Text>
            </View>

            <Text style={g.lab}>People</Text>
            <View style={g.card}>
              {members === null ? (
                <ActivityIndicator color={colors.purple} style={i.loading} />
              ) : (
                <ScrollView style={i.people} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                  {members.map((m, n) => {
                    const mine = m.userId === me;
                    return (
                      <Pressable
                        key={m.userId}
                        onPress={() => !mine && setMode({ kind: 'person', member: m })}
                        disabled={mine}
                        accessibilityRole={mine ? 'text' : 'button'}
                        accessibilityLabel={`${mine ? 'You' : m.name}${m.role === 'admin' ? ', admin' : ''}${m.blocked ? ', blocked' : ''}`}
                        style={({ pressed }) => [g.row, n > 0 && g.rule, pressed && !mine && g.pressed]}
                      >
                        <ChatFace initials={m.initials} bg={m.bg ?? colors.purpleSoft} fg={m.fg ?? colors.purple} size={38} radius={13} fontSize={12} />
                        <Text style={g.rowText} numberOfLines={1}>
                          {mine ? 'You' : m.name}
                        </Text>
                        {m.blocked ? <Text style={i.tagBlocked}>Blocked</Text> : null}
                        {m.role === 'admin' ? <Text style={i.tag}>Admin</Text> : null}
                        {mine ? null : <Glyph name="chevronRight" size={16} color="#B5B1C2" strokeWidth={2.2} />}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            <View style={[g.card, i.gap]}>
              <ActionRow
                first
                icon={busy === 'mute' ? <ActivityIndicator size="small" color={look.lavenderInk} /> : info.muted ? <BellOffMark size={18} color={look.lavenderInk} /> : <BellMark />}
                label={info.muted ? 'Unmute' : 'Mute'}
                disabled={busy !== null}
                onPress={() => void run('mute', () => groupApi.setMuted(info.groupId, !info.muted), () => onChanged({ muted: !info.muted }))}
              />
              {admin ? (
                <>
                  <ActionRow icon={<Glyph name="pen" size={18} color={look.lavenderInk} strokeWidth={2} />} label="Rename group" onPress={() => setMode({ kind: 'rename' })} />
                  <ActionRow
                    icon={busy === 'reset' ? <ActivityIndicator size="small" color={look.lavenderInk} /> : <Glyph name="lock" size={18} color={look.lavenderInk} strokeWidth={2} />}
                    label="New invite link"
                    disabled={busy !== null}
                    onPress={() => void run('reset', async () => {
                      const out = await groupApi.resetCode(info.groupId);
                      if (out.ok) onChanged({ inviteCode: out.data });
                      return out;
                    })}
                  />
                </>
              ) : null}
              <ActionRow icon={<Icon name="logout" size={18} color={colors.redText} strokeWidth={2} />} danger label="Leave group" onPress={onLeave} />
            </View>
            {error ? <ErrorNote text={error} style={g.error} /> : null}
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

const i = StyleSheet.create({
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 14, paddingHorizontal: 20, paddingBottom: 16 },
  personHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 14, paddingHorizontal: 20, paddingBottom: 16 },
  personText: { flex: 1, minWidth: 0, gap: 2 },
  groupName: { fontFamily: font.display, fontSize: 22, lineHeight: 26, letterSpacing: -0.5, color: colors.ink },
  personName: { fontFamily: font.medium, fontSize: 17, lineHeight: 22, color: colors.ink },
  personMeta: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  invite: { marginHorizontal: 20, gap: 8, alignItems: 'stretch' },
  code: { textAlign: 'center', fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.muted, letterSpacing: 1 },
  pressedLift: { transform: [{ scale: 0.98 }] },
  loading: { paddingVertical: 20 },
  body: { flexShrink: 1 },
  // Three and a half rows: the half row says there are more.
  people: { maxHeight: 56 * 3.5 },
  tag: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: look.lavenderInk,
    backgroundColor: look.lavender,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  tagBlocked: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.redText,
    backgroundColor: colors.redSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  gap: { marginTop: 14 },
});
