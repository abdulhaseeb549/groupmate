import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ChatFace } from '../chat/ChatFace';
import { PressScale, Rise } from '../home/homeMotion';
import { BlockedPerson, groupApi } from '../../state/groups';
import { colors, look } from '../../theme';
import { formatShortDate } from '../../utils/dates';
import { Glyph } from './glyphs';
import { font, Group, Notice, RowDivider } from './parts';

/**
 * Settings › Blocked people: everyone you blocked in a study group
 * (migration 0043's my_blocks), with Unblock on each. Blocking itself
 * happens in the group (a person's sheet, or holding their message).
 */
export function BlockedPeopleView() {
  const [people, setPeople] = useState<BlockedPerson[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void groupApi.blocks().then((out) => {
      if (!alive) return;
      if (out.ok) setPeople(out.data);
      else setLoadError(out.error);
    });
    return () => {
      alive = false;
    };
  }, []);

  async function unblock(person: BlockedPerson) {
    setBusy(person.userId);
    setError(null);
    const out = await groupApi.unblock(person.userId);
    setBusy(null);
    if (!out.ok) {
      setError(out.error);
      return;
    }
    setPeople((now) => (now ? now.filter((p) => p.userId !== person.userId) : now));
    AccessibilityInfo.announceForAccessibility(`${person.name} is unblocked.`);
  }

  if (loadError) {
    return (
      <View style={s.top}>
        <Notice tone="bad">{loadError}</Notice>
      </View>
    );
  }

  if (people === null) {
    return <ActivityIndicator color={colors.purple} style={s.loading} />;
  }

  if (people.length === 0) {
    return (
      <Rise>
        <View style={[s.top, s.empty]}>
          <View style={s.emptyTile}>
            <Glyph name="block" size={22} color={look.lavenderInk} />
          </View>
          <Text style={s.emptyText}>Nobody blocked</Text>
        </View>
      </Rise>
    );
  }

  const now = new Date();
  return (
    <Rise>
      <Group style={s.top}>
        {people.map((person, i) => (
          <View key={person.userId}>
            {i > 0 ? <RowDivider /> : null}
            <View style={s.row}>
              <ChatFace
                initials={person.initials}
                bg={person.bg ?? colors.purpleSoft}
                fg={person.fg ?? colors.purple}
                size={40}
                radius={13}
                fontSize={13}
              />
              <View style={s.text}>
                <Text style={s.name} numberOfLines={1}>
                  {person.name}
                </Text>
                <Text style={s.meta} numberOfLines={1}>
                  Blocked {formatShortDate(new Date(person.blockedAt), now)}
                </Text>
              </View>
              <PressScale
                onPress={() => void unblock(person)}
                disabled={busy !== null}
                accessibilityRole="button"
                accessibilityLabel={`Unblock ${person.name}`}
                accessibilityState={{ disabled: busy !== null, busy: busy === person.userId }}
                hitSlop={6}
                style={[s.pill, busy !== null && busy !== person.userId && s.pillIdle]}
              >
                {busy === person.userId ? (
                  <ActivityIndicator size="small" color={colors.purple} />
                ) : (
                  <Text style={s.pillText}>Unblock</Text>
                )}
              </PressScale>
            </View>
          </View>
        ))}
      </Group>
      {error ? (
        <View style={s.notice}>
          <Notice tone="bad">{error}</Notice>
        </View>
      ) : null}
    </Rise>
  );
}

/** For the Settings row: how many, or null while loading; 'off' when groups aren't on the server. */
export function useBlockedCount(): number | null | 'off' {
  const [count, setCount] = useState<number | null | 'off'>(null);
  useEffect(() => {
    let alive = true;
    void groupApi.blocks().then((out) => {
      if (!alive) return;
      if (out.ok) setCount(out.data.length);
      else if (out.code === 'not_ready') setCount('off');
    });
    return () => {
      alive = false;
    };
  }, []);
  return count;
}

const s = StyleSheet.create({
  top: { marginTop: 22 },
  loading: { marginTop: 48 },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 12,
    paddingVertical: 8,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  pill: {
    minWidth: 92,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillIdle: { opacity: 0.5 },
  pillText: { fontFamily: font.medium, fontSize: 14, lineHeight: 18, color: colors.purple },
  notice: { marginTop: 14 },
  empty: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 36,
    borderRadius: 24,
    backgroundColor: look.lavender,
  },
  emptyTile: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: look.lavenderInk },
});
