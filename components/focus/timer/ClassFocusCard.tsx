import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PressScale } from '../../home/homeMotion';
import { useAuth } from '../../../state/AuthProvider';
import { boardShown, boardTime, useFocusBoard, weekStartIst } from '../../../state/focusBoard';
import { personMinutes, useFocusRoom } from '../../../state/focusRoom';
import { openFocusRoute } from '../../../state/focusTimer';
import { colors, look } from '../../../theme';
import { BoardRows, BoardSkeleton } from './BoardRows';
import { Face, font, fx, LiveDot } from './parts';

/**
 * Board QClass's focus part, on the class page: who is focusing now (the
 * room) and this week's top three plus you (the board).
 */

const FACES = 5;

export function ClassFocusCard({ spaceId, spaceName }: { spaceId: string; spaceName: string }) {
  const { session } = useAuth();
  const room = useFocusRoom(spaceId, session?.user.id ?? null);
  const board = useFocusBoard(spaceId, weekStartIst(0));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const people = [...room.people].sort((a, b) => personMinutes(b, now) - personMinutes(a, now));
  const faces = people.slice(0, FACES);
  const more = people.length - faces.length;
  const today = board.status === 'ready' ? board.rows.reduce((n, r) => n + r.todayMinutes, 0) : 0;
  const openRoom = () => openFocusRoute({ name: 'room', spaceId, spaceName });
  const openBoard = () => openFocusRoute({ name: 'board', spaceId, spaceName });

  const all = board.status === 'ready' ? board.rows : [];
  const shown = boardShown(all);
  const top = shown.filter((r) => r.minutes > 0).slice(0, 3);
  const me = shown.find((r) => r.isMe);
  const rows = me && !top.some((r) => r.isMe) ? [...top, me] : top;

  const head =
    room.status === 'live'
      ? people.length === 0
        ? 'Nobody right now'
        : `${people.length} studying`
      : room.status === 'error'
        ? 'Room offline'
        : 'Checking…';

  return (
    <View>
      <View style={c.room}>
        <View style={c.roomTop}>
          <Text style={c.roomTitle} accessibilityRole="header">
            Focus now
          </Text>
          <View style={c.live} accessible accessibilityLabel={head}>
            {room.status === 'live' && people.length > 0 ? <LiveDot color={fx.mint} /> : null}
            <Text style={c.liveText}>{head}</Text>
          </View>
        </View>

        {faces.length > 0 ? (
          <View style={c.faces} accessible accessibilityLabel={faces.map((p) => `${p.isMe ? 'You' : p.name}, ${personMinutes(p, now)} minutes`).join('; ')}>
            {faces.map((p) => (
              <View key={p.id} style={c.person}>
                <Face initials={p.initials} bg={p.bg} fg={p.fg} size={44} ring={p.phase === 'focus' && !p.paused ? look.sun : fx.glass16} />
                <Text style={c.personMin}>{p.phase === 'break' ? 'break' : `${personMinutes(p, now)} m`}</Text>
              </View>
            ))}
            {more > 0 ? (
              <View style={c.person}>
                <View style={c.more}>
                  <Text style={c.moreText}>+{more}</Text>
                </View>
                <Text style={c.personMin}> </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={c.roomFoot}>
          <Text style={c.roomMeta} numberOfLines={1}>
            {today > 0 ? `${boardTime(today)} in the room today` : 'Start a timer with your class'}
          </Text>
          <PressScale onPress={openRoom} accessibilityRole="button" accessibilityLabel="Join the focus room" style={c.join}>
            <Text style={c.joinText}>Join</Text>
          </PressScale>
        </View>
      </View>

      <View style={c.lab}>
        <Text style={c.labText} accessibilityRole="header">
          This week
        </Text>
        <PressScale onPress={openBoard} accessibilityRole="button" accessibilityLabel="See the whole focus board" hitSlop={12}>
          <Text style={c.seeAll}>See all</Text>
        </PressScale>
      </View>
      <View style={c.card}>
        {board.status === 'loading' ? (
          <BoardSkeleton rows={3} />
        ) : board.status === 'error' ? (
          <PressScale onPress={openBoard} accessibilityRole="button" style={c.empty}>
            <Text style={c.emptyText}>{board.message}</Text>
          </PressScale>
        ) : rows.length === 0 || rows.every((r) => r.minutes === 0) ? (
          <View style={c.empty}>
            <Text style={c.emptyText}>No focus yet this week</Text>
          </View>
        ) : (
          <BoardRows rows={rows} all={all} />
        )}
      </View>
    </View>
  );
}

const c = StyleSheet.create({
  room: { backgroundColor: look.navy, borderRadius: 24, padding: 18, gap: 16 },
  roomTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  roomTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: fx.soft },
  faces: { flexDirection: 'row', gap: 10 },
  person: { alignItems: 'center', gap: 4 },
  personMin: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: fx.soft, fontVariant: ['tabular-nums'] },
  more: { width: 44, height: 44, borderRadius: 22, backgroundColor: fx.glass10, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: '#FFFFFF' },
  roomFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  roomMeta: { flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: fx.soft },
  join: { height: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: colors.purple, alignItems: 'center', justifyContent: 'center' },
  joinText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  lab: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 6, marginHorizontal: 2, minHeight: 32 },
  labText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  seeAll: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.purple },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 4,
    overflow: 'hidden',
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  empty: { minHeight: 56, paddingHorizontal: 16, justifyContent: 'center' },
  emptyText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
});
