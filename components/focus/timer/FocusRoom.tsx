import { useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../../state/AuthProvider';
import { classShareMessage } from '../../../state/classSpace';
import { boardTime, useFocusBoard, useMyClass, weekStartIst } from '../../../state/focusBoard';
import { personFraction, personMinutes, RoomPerson, useFocusRoom } from '../../../state/focusRoom';
import {
  DEFAULT_PLAN,
  joinRoomWithTimer,
  loadTimerPrefs,
  showTimer,
  startTimer,
  TimerPlan,
  useTimerSession,
} from '../../../state/focusTimer';
import { look } from '../../../theme';
import { useRecordScreen } from '../../../state/appEvents';
import { Appear, DarkChip, Face, font, fx, GlassCircle, LiveDot, PulseRing, Ring, SunAction, useLoop } from './parts';
import { StatusScrim } from '../../StatusScrim';

/**
 * Board QRoom: the class's focus room. Everyone with a timer running in this
 * class shows here (Realtime presence, no table): face, ring, minutes in.
 * Join starts your timer in the room, or moves your running one into it.
 */

const SHOWN = 9;

export function FocusRoom({ spaceId, spaceName, onClose }: { spaceId: string; spaceName: string; onClose: () => void }) {
  useRecordScreen('focus:room');
  const insets = useSafeAreaInsets();
  const { session: auth } = useAuth();
  const userId = auth?.user.id ?? null;
  const s = useTimerSession();
  const room = useFocusRoom(spaceId, userId);
  const board = useFocusBoard(spaceId, weekStartIst(0));
  const myClass = useMyClass();
  const loop = useLoop(4000);
  const [now, setNow] = useState(Date.now());
  const [plan, setPlan] = useState<TimerPlan>(DEFAULT_PLAN);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    let alive = true;
    void loadTimerPrefs().then((p) => alive && setPlan(p.plan));
    return () => {
      alive = false;
    };
  }, []);

  const people = [...room.people].sort((a, b) => Number(b.isMe) - Number(a.isMe) || personMinutes(b, now) - personMinutes(a, now));
  const shown = people.slice(0, SHOWN);
  const more = people.length - shown.length;
  const today = board.status === 'ready' ? board.rows.reduce((n, r) => n + r.todayMinutes, 0) : null;
  const meta = [spaceName, room.status === 'live' ? `${people.length} here` : null, today ? `${boardTime(today)} today` : null]
    .filter(Boolean)
    .join(' · ');

  const live = !!s && s.endedAt === null;
  const here = live && s.spaceId === spaceId;
  const canShare = myClass.space?.id === spaceId ? myClass.space : null;

  const join = () => {
    if (here) showTimer();
    else if (live) joinRoomWithTimer(spaceId, spaceName);
    else startTimer({ plan, spaceId, spaceName });
  };
  const joinLabel = here ? 'Back to your timer' : live ? 'Join with your timer' : `Join · ${planText(plan)}`;

  return (
    <View style={[StyleSheet.absoluteFill, r.page]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 128, paddingHorizontal: 20 }}
      >
        <View style={r.topb}>
          <GlassCircle glyph="back" label="Back" onPress={onClose} />
          {room.status === 'live' ? (
            <DarkChip leading={<LiveDot color={fx.mint} />}>Live</DarkChip>
          ) : (
            <View />
          )}
          {canShare ? (
            <GlassCircle glyph="share" label="Invite classmates" onPress={() => void Share.share({ message: classShareMessage(canShare) }).catch(() => {})} />
          ) : (
            <View style={r.spacer} />
          )}
        </View>

        <Text style={r.h1} accessibilityRole="header">
          Focus now
        </Text>
        <Text style={r.meta} numberOfLines={1}>
          {meta}
        </Text>

        {room.status === 'error' ? (
          <View style={r.note}>
            <Text style={r.noteTitle}>The room is offline</Text>
            <Text style={r.noteText}>Check your internet. Your timer still runs without it.</Text>
          </View>
        ) : room.status !== 'live' ? (
          <View style={r.grid} accessible accessibilityLabel="Joining the room">
            {Array.from({ length: 6 }, (_, i) => (
              <View key={i} style={r.cell}>
                <View style={r.ghostRing} />
                <View style={r.ghostLine} />
              </View>
            ))}
          </View>
        ) : people.length === 0 ? (
          <Appear>
            <View style={r.note}>
              <Text style={r.noteTitle}>Nobody is focusing right now</Text>
              <Text style={r.noteText}>Join and your class sees you here.</Text>
            </View>
          </Appear>
        ) : (
          <>
            <View style={r.grid}>
              {shown.map((p, i) => (
                <View key={p.id} style={r.cell}>
                  <Appear delay={80 + i * 50}>
                    <Person p={p} now={now} loop={loop} offset={(i * 0.37) % 1} />
                  </Appear>
                </View>
              ))}
            </View>
            <Text style={r.foot}>
              {more > 0 ? `+${more} more · ` : ''}
              {here ? 'they see your name and minutes' : 'Join and they see your name and minutes'}
            </Text>
          </>
        )}
      </ScrollView>
      <StatusScrim color={look.navy} />

      <View style={[r.bottom, { paddingBottom: insets.bottom + 16 }]}>
        <SunAction label={joinLabel} onPress={join} arrow={!here} />
      </View>
    </View>
  );
}

function Person({ p, now, loop, offset }: { p: RoomPerson; now: number; loop: ReturnType<typeof useLoop>; offset: number }) {
  const min = personMinutes(p, now);
  const onBreak = p.phase === 'break';
  const status = p.paused ? 'paused' : onBreak ? 'on a break' : `${min} min`;
  const name = p.isMe ? 'You' : p.name.split(' ')[0];
  return (
    <View style={r.person} accessible accessibilityLabel={`${p.isMe ? 'You' : p.name}, ${p.paused ? 'paused' : onBreak ? 'on a break' : `${min} minutes in`}`}>
      <View style={r.ringBox}>
        {!p.paused && !onBreak ? <PulseRing loop={loop} offset={offset} size={86} color={look.sun} /> : null}
        <Ring size={80} stroke={4} fraction={personFraction(p, now)} color={onBreak ? fx.mint : look.sun}>
          <Face initials={p.initials} bg={p.bg} fg={p.fg} size={60} />
        </Ring>
      </View>
      <Text style={r.name} numberOfLines={1}>
        {name}
      </Text>
      <Text style={[r.min, p.paused && r.minQuiet]}>{status}</Text>
    </View>
  );
}

function planText(plan: TimerPlan): string {
  if (plan.mode === 'stopwatch') return 'Stopwatch';
  if (plan.mode === 'timer') return `Timer ${plan.focusMin} min`;
  return `Pomodoro ${plan.focusMin} min`;
}

const r = StyleSheet.create({
  page: { backgroundColor: look.navy, zIndex: 51, elevation: 51 },
  topb: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  spacer: { width: 44 },
  h1: { marginTop: 18, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: '#FFFFFF' },
  meta: { marginTop: 4, fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: fx.soft },
  grid: { marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', rowGap: 22 },
  cell: { width: '33.33%', alignItems: 'center' },
  person: { alignItems: 'center' },
  ringBox: { width: 86, height: 86, alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 8, maxWidth: 100, fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: '#FFFFFF' },
  min: { marginTop: 1, fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: fx.soft, fontVariant: ['tabular-nums'] },
  minQuiet: { color: fx.dim },
  ghostRing: { width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: fx.glass10, marginVertical: 3 },
  ghostLine: { marginTop: 10, width: 56, height: 10, borderRadius: 5, backgroundColor: fx.glass10 },
  foot: { marginTop: 24, textAlign: 'center', fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: fx.soft },
  note: { marginTop: 28, padding: 20, borderRadius: 24, backgroundColor: fx.glass07, gap: 4 },
  noteTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  noteText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: fx.soft },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 16, backgroundColor: look.navy },
});
