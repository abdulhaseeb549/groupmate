import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ActionButton } from '../../start/parts';
import { PressScale, useReduceMotion } from '../../home/homeMotion';
import { boardTime, gapText, gapToNext, useFocusBoard, useMyClass, weekStartIst } from '../../../state/focusBoard';
import { blockedPkgs, closeTimer, modeLabel, openFocusRoute, TimerSession } from '../../../state/focusTimer';
import { spanText, useScreenTime } from '../../../state/screenTime';
import { buildStudyPath, dayBefore, istIso, PATH_FOCUS_SECONDS, PathPackRow, streakApi, studyDays } from '../../../state/studyStreak';
import { colors, look } from '../../../theme';
import { Appear, DarkChip, EASE, font, fx, GlassCircle, Glyph, useCountUp } from './parts';
import { PhoneTimeGlyph } from './ScreenTimeScreen';

/**
 * Board TDone: the session's minutes, the Study path, and the class rank
 * this week.
 *
 * The Study path is the one Home shows (studyStreak.ts): a day counts when
 * that day's pack is finished, or when a focus session of 25 minutes or
 * more finished that day (India time). This session ticks today straight
 * away when it is 25+ minutes; the path reads again once it is saved.
 *
 * "Phone time today" (SToday) shows on Android only. A session that paused
 * apps (part 3) says how many of them the student opened ("0 apps opened").
 */

export function TimerDone({ s }: { s: TimerSession }) {
  const insets = useSafeAreaInsets();
  const minutes = Math.floor(s.bankedMs / 60_000);
  const shown = useCountUp(minutes);
  const myClass = useMyClass();
  const spaceId = s.spaceId ?? myClass.space?.id ?? null;
  const spaceName = s.spaceName ?? myClass.space?.name ?? null;

  const chips: { key: string; text: string; lead?: 'check' | 'flask' }[] = [];
  if (s.plan.mode === 'pomodoro') {
    chips.push({ key: 'r', text: `${s.roundsDone} of ${s.plan.rounds} rounds`, lead: s.roundsDone >= s.plan.rounds ? 'check' : undefined });
  } else {
    chips.push({ key: 'm', text: s.plan.mode === 'timer' ? `Timer · ${s.plan.focusMin} min` : modeLabel(s.plan.mode) });
  }
  if (s.plan.subject) chips.push({ key: 's', text: s.plan.subject, lead: 'flask' });
  if (s.spaceName) chips.push({ key: 'c', text: `With ${s.spaceName}` });
  if (blockedPkgs(s).length > 0 && typeof s.blockTried === 'number') {
    chips.push({ key: 'b', text: `${s.blockTried} ${s.blockTried === 1 ? 'app' : 'apps'} opened` });
  }

  return (
    <View style={[StyleSheet.absoluteFill, d.page]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}>
        <View style={[d.head, { paddingTop: insets.top + 16 }]}>
          <View style={d.circles} pointerEvents="none">
            <Svg width={260} height={260} viewBox="0 0 260 260">
              <Circle cx={130} cy={130} r={128} fill="#fff" opacity={0.05} />
              <Circle cx={130} cy={130} r={78} fill="#fff" opacity={0.05} />
            </Svg>
          </View>
          <View style={d.topb}>
            <GlassCircle glyph="close" label="Close" onPress={closeTimer} />
          </View>
          <Text style={d.h1} accessibilityRole="header">
            Session done
          </Text>
          <View style={d.heroRow} accessible accessibilityLabel={`${minutes} minutes focused`}>
            <Text style={d.hero}>{shown}</Text>
            <Text style={d.heroUnit}>min focused</Text>
          </View>
          <Appear delay={500}>
            <View style={d.chips}>
              {chips.map((c) => (
                <DarkChip
                  key={c.key}
                  leading={
                    c.lead === 'check' ? (
                      <Glyph name="check" size={12} color={fx.mint} strokeWidth={3.4} />
                    ) : c.lead === 'flask' ? (
                      <Glyph name="flask" size={14} color={look.sun} />
                    ) : undefined
                  }
                >
                  {c.text}
                </DarkChip>
              ))}
            </View>
          </Appear>
          {s.save === 'queued' ? <Text style={d.queued}>Not sent yet. It goes up when you are online.</Text> : null}
        </View>

        <View style={d.sheet}>
          <Appear delay={150}>
            <PathCard countsToday={Math.round(s.bankedMs / 1000) >= PATH_FOCUS_SECONDS} saved={s.save === 'saved'} />
          </Appear>
          {spaceId ? (
            <Appear delay={230}>
              <RankCard spaceId={spaceId} spaceName={spaceName ?? 'Your class'} waiting={s.save === 'saving'} />
            </Appear>
          ) : null}
          <PhoneCard delay={spaceId ? 310 : 230} />
        </View>
      </ScrollView>

      <View style={[d.bottom, { bottom: insets.bottom + 24 }]}>
        <ActionButton label="Done" onPress={closeTimer} style={d.stretch} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Study path
// ---------------------------------------------------------------------------

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type PathLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: PathPackRow[]; focusDays: string[] };

/**
 * @param countsToday this session is 25+ minutes: today is ticked before the read says so.
 * @param saved the session's row is in: read again so the path is the server's.
 */
function PathCard({ countsToday, saved }: { countsToday: boolean; saved: boolean }) {
  const [load, setLoad] = useState<PathLoad>({ status: 'loading' });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoad({ status: 'loading' });
    void streakApi.path().then((out) => {
      if (!alive) return;
      setLoad(out.ok ? { status: 'ready', rows: out.data.packs, focusDays: out.data.focusDays } : { status: 'error' });
    });
    return () => {
      alive = false;
    };
  }, [tries, saved]);

  if (load.status === 'error') {
    return (
      <PressScale onPress={() => setTries((n) => n + 1)} accessibilityRole="button" accessibilityLabel="Study path did not load. Try again" style={[d.card, d.pathError]}>
        <Text style={d.cardTitle}>Study path</Text>
        <View style={d.retry}>
          <Glyph name="refresh" size={14} color={colors.purple} strokeWidth={2.2} />
          <Text style={d.retryText}>Try again</Text>
        </View>
      </PressScale>
    );
  }

  const now = new Date();
  const today = istIso(now);
  const rows = load.status === 'ready' ? load.rows : [];
  // Optimistic: this session's day, before the saved row is read back.
  const focusDays = [...(load.status === 'ready' ? load.focusDays : []), ...(countsToday ? [today] : [])];
  const path = buildStudyPath(rows, now, focusDays);
  const done = studyDays(rows, focusDays);
  const stops = [-4, -3, -2, -1, 0, 1].map((n) => {
    const iso = dayBefore(today, -n);
    return {
      key: iso,
      label: n === 0 ? 'Today' : DAY[new Date(`${iso}T00:00:00Z`).getUTCDay()],
      state: n > 0 ? ('next' as const) : done.has(iso) ? ('done' as const) : n === 0 ? ('open' as const) : ('missed' as const),
      today: n === 0,
    };
  });
  const loading = load.status === 'loading';

  return (
    <View
      style={d.card}
      accessible
      accessibilityLabel={
        loading
          ? 'Study path, loading'
          : `Study path, ${path.streak} ${path.streak === 1 ? 'day' : 'days'} in a row. Today ${path.todayDone ? 'done' : 'not done yet'}`
      }
    >
      <View style={d.cardHead}>
        <Text style={d.cardTitle}>Study path</Text>
        {loading ? null : (
          <View style={d.streak}>
            <Glyph name="flame" size={14} color={look.peachInk} strokeWidth={2} />
            <Text style={d.streakText}>
              {path.streak} {path.streak === 1 ? 'day' : 'days'}
            </Text>
          </View>
        )}
      </View>
      <View style={d.path}>
        {stops.map((stop, i) => (
          <View key={stop.key} style={i === stops.length - 1 ? d.pathLast : d.pathItem}>
            <View style={d.stopCol}>
              <Stop state={loading ? 'next' : stop.state} today={stop.today && !loading} />
              <Text style={[d.stopLabel, stop.today && d.stopLabelToday]} numberOfLines={1}>
                {stop.label}
              </Text>
            </View>
            {i < stops.length - 1 ? (
              <Connector on={!loading && stop.state === 'done' && stops[i + 1].state === 'done'} />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function Connector({ on }: { on: boolean }) {
  return (
    <View style={d.link}>
      {on ? (
        <View style={d.linkOn} />
      ) : (
        <View style={d.linkDots}>
          <View style={d.linkDot} />
          <View style={d.linkDot} />
          <View style={d.linkDot} />
        </View>
      )}
    </View>
  );
}

/** One stop on the path; today's done stop pops in after the count (`.z-today`). */
function Stop({ state, today }: { state: 'done' | 'open' | 'missed' | 'next'; today: boolean }) {
  const reduce = useReduceMotion();
  const pop = useRef(new Animated.Value(today && state === 'done' ? 0 : 1)).current;
  useEffect(() => {
    if (!(today && state === 'done')) return;
    if (reduce) {
      Animated.timing(pop, { toValue: 1, duration: 150, delay: 900, useNativeDriver: true }).start();
      return;
    }
    pop.setValue(0);
    Animated.sequence([
      Animated.delay(900),
      Animated.timing(pop, { toValue: 1.15, duration: 260, easing: EASE, useNativeDriver: true }),
      Animated.timing(pop, { toValue: 1, duration: 160, easing: EASE, useNativeDriver: true }),
    ]).start();
  }, [today, state, reduce, pop]);

  if (state === 'done') {
    return (
      <Animated.View
        style={[
          d.stop,
          d.stopDone,
          reduce ? { opacity: pop.interpolate({ inputRange: [0, 1, 1.15], outputRange: [0, 1, 1] }) } : { transform: [{ scale: pop }] },
        ]}
      >
        <Glyph name="check" size={15} color="#FFFFFF" strokeWidth={3} />
      </Animated.View>
    );
  }
  return <View style={[d.stop, state === 'open' ? d.stopOpen : d.stopNext]} />;
}

// ---------------------------------------------------------------------------
// Class rank this week
// ---------------------------------------------------------------------------

function RankCard({ spaceId, spaceName, waiting }: { spaceId: string; spaceName: string; waiting: boolean }) {
  const [tries, setTries] = useState(0);
  // Read after this session is saved, so it counts.
  const load = useFocusBoard(waiting ? null : spaceId, weekStartIst(), tries);
  const me = load.status === 'ready' ? load.rows.find((r) => r.isMe) : undefined;
  const gap = load.status === 'ready' ? gapToNext(load.rows) : null;

  let tile = '–';
  let meta = 'Loading…';
  if (load.status === 'error') meta = load.message;
  else if (load.status === 'ready' && me) {
    tile = `#${me.rank}`;
    meta = [boardTime(me.minutes), gap ? `${gapText(gap.minutes)} to #${gap.rank}` : me.minutes > 0 ? 'top of the class' : null]
      .filter(Boolean)
      .join(' · ');
  } else if (load.status === 'ready') meta = 'No minutes yet';

  const onPress = load.status === 'error' ? () => setTries((n) => n + 1) : () => openFocusRoute({ name: 'board', spaceId, spaceName });
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        load.status === 'error' ? `${spaceName} board did not load. Try again` : `${spaceName} this week, ${tile === '–' ? '' : `rank ${tile.slice(1)}, `}${meta}. Open the board`
      }
      style={[d.card, d.rank]}
    >
      <View style={d.rankTile}>
        <Text style={d.rankTileText}>{tile}</Text>
      </View>
      <View style={d.rankText}>
        <Text style={d.rankTitle} numberOfLines={1}>
          {spaceName} this week
        </Text>
        <Text style={[d.meta, load.status === 'error' && d.metaError]} numberOfLines={2}>
          {meta}
        </Text>
      </View>
      <Glyph name={load.status === 'error' ? 'refresh' : 'next'} size={18} color={load.status === 'error' ? colors.purple : '#B5B1C2'} strokeWidth={2.2} />
    </PressScale>
  );
}

// ---------------------------------------------------------------------------
// Phone time today (opens SToday)
// ---------------------------------------------------------------------------

// Less phone time is good news (mint); more is amber, never red.
const LESS = '#147A52';
const MORE = '#9A6400';

function PhoneCard({ delay }: { delay: number }) {
  const { load } = useScreenTime();
  if (load.status === 'unavailable') return null;
  const ready = load.status === 'ready' ? load.data.today : null;
  const change = ready?.change ?? null;
  const meta =
    load.status === 'noAccess'
      ? 'Allow usage access'
      : load.status === 'error'
        ? "Couldn't read"
        : ready
          ? spanText(ready.phoneMs)
          : 'Loading…';
  const down = change !== null && change < 0;
  return (
    <Appear delay={delay}>
      <PressScale
        onPress={() => openFocusRoute({ name: 'screen', tab: 'today' })}
        accessibilityRole="button"
        accessibilityLabel={`Phone time today, ${meta}${change ? `, ${down ? 'down' : 'up'} ${Math.abs(change)}% from yesterday` : ''}. Open screen time`}
        style={[d.card, d.rank]}
      >
        <View style={[d.rankTile, d.phoneTile]}>
          <PhoneTimeGlyph color={LESS} />
        </View>
        <View style={d.rankText}>
          <Text style={d.rankTitle} numberOfLines={1}>
            Phone time today
          </Text>
          <Text style={d.meta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        {change ? (
          <View style={d.change}>
            <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
              <Path
                d={down ? 'M12 5v14M6.5 13.5 12 19l5.5-5.5' : 'M12 19V5M6.5 10.5 12 5l5.5 5.5'}
                stroke={down ? LESS : MORE}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            <Text style={[d.changeText, { color: down ? LESS : MORE }]}>{Math.abs(change)}%</Text>
          </View>
        ) : null}
        <Glyph name="next" size={18} color="#B5B1C2" strokeWidth={2.2} />
      </PressScale>
    </Appear>
  );
}

const d = StyleSheet.create({
  page: { backgroundColor: colors.bg, zIndex: 50, elevation: 50 },
  head: { backgroundColor: look.navy, paddingHorizontal: 20, paddingBottom: 66, overflow: 'hidden' },
  circles: { position: 'absolute', right: -90, top: -90 },
  topb: { height: 44, flexDirection: 'row', alignItems: 'center' },
  h1: { marginTop: 14, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: '#FFFFFF' },
  heroRow: { marginTop: 18, flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  hero: { fontFamily: font.display, fontSize: 40, lineHeight: 44, letterSpacing: -1, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  heroUnit: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: fx.soft },
  chips: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  queued: { marginTop: 12, fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: fx.dim },
  sheet: {
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: colors.ink },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  streakText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: look.peachInk },
  pathError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 60 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  retryText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.purple },
  path: { marginTop: 18, flexDirection: 'row' },
  pathItem: { flex: 1, flexDirection: 'row' },
  // A fixed width: flex 0 on web is a 0 basis, and the last stop spilled out.
  pathLast: { width: 34 },
  stopCol: { width: 34, alignItems: 'center', gap: 6 },
  stop: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  stopDone: { backgroundColor: colors.green },
  stopOpen: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: look.navy },
  stopNext: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: fx.pathRing },
  stopLabel: { width: 50, marginHorizontal: -8, textAlign: 'center', fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  stopLabelToday: { fontFamily: font.medium, color: colors.ink },
  link: { flex: 1, height: 34, justifyContent: 'center', marginHorizontal: -2 },
  linkOn: { height: 4, borderRadius: 2, backgroundColor: colors.green },
  linkDots: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center' },
  linkDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: fx.pathLine },
  rank: { minHeight: 68, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rankTile: { width: 42, height: 42, borderRadius: 14, backgroundColor: look.butter, alignItems: 'center', justifyContent: 'center' },
  rankTileText: { fontFamily: font.semiBold, fontSize: 15, lineHeight: 20, color: colors.yellowText },
  rankText: { flex: 1, gap: 2 },
  rankTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  metaError: { color: colors.redText },
  phoneTile: { backgroundColor: '#EAF8F2' },
  change: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  changeText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17 },
  bottom: { position: 'absolute', left: 20, right: 20 },
  stretch: { alignSelf: 'stretch' },
});
