import { ReactElement, useEffect, useRef, useState } from 'react';
import { Animated, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ActionButton, ErrorNote, SoftButton } from '../../start/parts';
import { PressScale, useReduceMotion } from '../../home/homeMotion';
import { ScreenTime } from '../../../modules/screen-time';
import { percentChange, PulledApp, ScreenDay, ScreenTimeData, spanText, useScreenTime } from '../../../state/screenTime';
import { DEFAULT_RING_GOALS, loadRingGoals, RingGoals } from '../../../state/ringGoals';
import { packApi } from '../../../state/studyPack';
import { useStudyPath } from '../../../state/studyStreak';
import { RingsCard } from './RingsCard';
import { colors, look } from '../../../theme';
import { Appear, EASE, font, GlassCircle, Glyph, Segmented } from './parts';
import { StatusScrim } from '../../StatusScrim';

/**
 * Boards SToday and SWeek (screen time), and SUsage (usage access) when the
 * student hasn't allowed it yet. Reached from the done screen's "Phone time
 * today" card. Android only: elsewhere a short note says so.
 *
 * Left out for now: "Pause these in focus" under the apps (part 3, app
 * blocking), and SUsage's "2 of 4" steps (part 3's setup).
 */

export type ScreenTab = 'today' | 'week';

const C = {
  focus: colors.green,
  phone: '#F6C766',
  pull: '#E9A321',
  track: '#F1EFF5',
  grid: '#E4E1EC',
  line: '#ECEAF0',
  mintBg: '#EAF8F2',
  mintInk: '#147A52',
  amberBg: '#FFF7E5',
  amberInk: '#9A6400',
  butter: '#FFF1CC',
  coralBg: '#FFF0EF',
  coralInk: '#C4403B',
  indigoBg: '#ECEBFF',
  indigoInk: '#3F44B8',
  switchOff: '#D9D5E3',
  mark: '#FFE59A',
} as const;

const CARD_SHADOW = '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)';

export function ScreenTimeScreen({ tab: firstTab = 'today', onClose }: { tab?: ScreenTab; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<ScreenTab>(firstTab);
  const { load, retry } = useScreenTime();

  if (load.status === 'noAccess') return <UsageAccess onClose={onClose} />;

  return (
    <View style={[StyleSheet.absoluteFill, s.page]} accessibilityViewIsModal>
      <StatusBar style="dark" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.pad, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40 }]}>
        <View style={s.topb}>
          <GlassCircle tone="white" glyph="back" label="Back" onPress={onClose} />
        </View>
        <Text style={s.h1} accessibilityRole="header">
          Screen time
        </Text>
        <View style={s.segGap}>
          <Segmented
            label="Screen time"
            options={[
              { value: 'today', label: 'Today' },
              { value: 'week', label: 'Week' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>

        {load.status === 'unavailable' ? (
          <View style={[s.card, s.note]}>
            <Text style={s.noteTitle}>Screen time works on Android phones</Text>
          </View>
        ) : load.status === 'error' ? (
          <View style={s.errorBox}>
            <ErrorNote>{load.message}</ErrorNote>
            <View style={s.retry}>
              <SoftButton label="Try again" onPress={retry} />
            </View>
          </View>
        ) : load.status === 'loading' ? (
          <View style={[s.card, s.loading]}>
            <Text style={s.meta}>Reading your phone time…</Text>
          </View>
        ) : load.status === 'ready' ? (
          tab === 'today' ? (
            <TodayView key="today" data={load.data} />
          ) : (
            <WeekView key="week" data={load.data} />
          )
        ) : null}
      </ScrollView>
      <StatusScrim />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Today (SToday)
// ---------------------------------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function TodayView({ data }: { data: ScreenTimeData }) {
  const t = data.today;
  const focusMs = t.focusedMin * 60_000;
  const topApp = t.apps[0]?.ms ?? 1;
  const goals = useRingGoalsNow();
  const path = useTodayPath();
  const now = new Date();
  // Focus is only compared once today has already beaten all of yesterday, so a
  // morning never reads as "down" against a finished day.
  const days = data.week.days;
  const at = days.findIndex((d) => d.today);
  const yesterdayMin = at > 0 ? days[at - 1].focusedMin : 0;
  const focusUp = t.focusedMin > yesterdayMin ? percentChange(focusMs, yesterdayMin * 60_000) : null;
  return (
    <>
      <Appear>
        <RingsCard
          title={`Today · ${now.getDate()} ${MONTHS[now.getMonth()]}`}
          focusMs={focusMs}
          phoneMs={t.phoneMs}
          focusGoalMin={goals.focusMin}
          phoneLimitMin={goals.phoneMin}
          path={path.share}
          pathBadge={path.badge}
          focusUp={focusUp}
          phoneChange={t.change}
          span={spanText}
        />
      </Appear>

      <View style={s.lab}>
        <Text style={s.labText}>Pulled you away</Text>
        <Text style={s.labText}>{t.unlocks === 1 ? '1 unlock' : `${t.unlocks} unlocks`}</Text>
      </View>
      <Appear delay={120}>
        <View style={[s.card, s.list]}>
          {t.apps.length === 0 ? (
            <View style={s.emptyRow}>
              <Text style={s.meta}>No other apps yet today</Text>
            </View>
          ) : (
            t.apps.map((a, i) => <AppRow key={a.pkg} app={a} share={a.ms / topApp} first={i === 0} delay={500 + i * 80} />)
          )}
        </View>
      </Appear>
    </>
  );
}

/** The rings card's goals, read once when Today opens. */
function useRingGoalsNow(): RingGoals {
  const [goals, setGoals] = useState<RingGoals>(DEFAULT_RING_GOALS);
  useEffect(() => {
    let alive = true;
    void loadRingGoals().then((g) => alive && setGoals(g));
    return () => {
      alive = false;
    };
  }, []);
  return goals;
}

/**
 * Today's study path for the blue ring: done (a finished pack, or a long
 * enough focus) is a full ring and a tick; otherwise today's pack steps, the
 * same count as Home's pack tile.
 */
function useTodayPath(): { share: number; badge: string } {
  const studyPath = useStudyPath(true);
  const [steps, setSteps] = useState<{ done: number; all: number } | null>(null);
  useEffect(() => {
    let alive = true;
    void packApi.today().then((out) => {
      if (!alive || !out.ok || !out.data) return;
      const pack = out.data;
      const hasWritten = !!pack.writtenQuizId || (pack.writtenCount ?? 0) > 0;
      const all = 2 + (hasWritten ? 1 : 0);
      const done = (pack.notesDoneAt ? 1 : 0) + (pack.mcqScore !== null ? 1 : 0) + (hasWritten && pack.writtenMarks !== null ? 1 : 0);
      setSteps({ done: pack.doneAt ? all : done, all });
    });
    return () => {
      alive = false;
    };
  }, []);
  if (studyPath?.todayDone || (steps && steps.done >= steps.all)) return { share: 1, badge: '✓' };
  if (steps) return { share: steps.done / steps.all, badge: `${steps.done}/${steps.all}` };
  return { share: 0, badge: '0' };
}

function AppRow({ app, share, first, delay }: { app: PulledApp; share: number; first: boolean; delay: number }) {
  return (
    <View style={s.row} accessible accessibilityLabel={`${app.label}, ${spanText(app.ms)}`}>
      {first ? null : <View style={s.rowLine} />}
      <AppIcon app={app} />
      <View style={s.rowText}>
        <Text style={s.rowTitle} numberOfLines={1}>
          {app.label}
        </Text>
        <View style={s.lbar}>
          <Grow axis="x" delay={delay} style={{ width: `${Math.max(4, Math.round(share * 100))}%`, height: '100%', borderRadius: 2, backgroundColor: C.pull }} />
        </View>
      </View>
      <Text style={s.rowTime}>{spanText(app.ms)}</Text>
    </View>
  );
}

function AppIcon({ app }: { app: PulledApp }) {
  if (app.icon) return <Image source={{ uri: app.icon }} style={s.appIcon} accessibilityIgnoresInvertColors />;
  return (
    <View style={[s.appIcon, s.appIconBlank]}>
      <Text style={s.appIconLetter}>{app.label.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Week (SWeek)
// ---------------------------------------------------------------------------

const CHART_H = 150;
const STEPS_H = [0.5, 1, 2, 3, 4, 5, 6, 8, 10, 12];

function WeekView({ data }: { data: ScreenTimeData }) {
  const w = data.week;
  const maxMs = Math.max(1, ...w.days.flatMap((d) => [d.phoneMs, d.focusedMin * 60_000]));
  const maxH = maxMs / 3_600_000;
  // The tallest bar is 138 of the 150; two dashed lines at a round hour step.
  const pxPerH = 138 / Math.max(maxH, 0.25);
  const step = STEPS_H.find((x) => x >= maxH / 2.3) ?? 12;
  const lines = [1, 2].map((k) => k * step).filter((v) => v * pxPerH <= CHART_H);
  const bar = (ms: number) => (ms <= 0 ? 0 : Math.max(4, Math.round((ms / 3_600_000) * pxPerH)));

  return (
    <>
      <View style={s.sums}>
        <Appear delay={100} style={s.flex}>
          <SumCard dot={C.focus} label="Focused" value={spanText(w.focusedMin * 60_000)} />
        </Appear>
        <Appear delay={160} style={s.flex}>
          <SumCard dot={C.phone} label="On the phone" value={spanText(w.phoneMs)} />
        </Appear>
      </View>

      <View style={[s.card, s.chartCard]}>
        <View style={s.chart}>
          {lines.map((v) => (
            <View key={v} style={[s.gridRow, { top: CHART_H - v * pxPerH - 8 }]} pointerEvents="none">
              <Text style={s.gridLabel}>{v < 1 ? `${Math.round(v * 60)} m` : `${v} h`}</Text>
              <View style={s.gridLine} />
            </View>
          ))}
          <View style={s.cols}>
            {w.days.map((d, i) => (
              <DayCol key={d.iso} day={d} focus={bar(d.focusedMin * 60_000)} phone={bar(d.phoneMs)} delay={200 + i * 60} />
            ))}
          </View>
        </View>
      </View>

      <Insights data={data} />
    </>
  );
}

function SumCard({ dot, label, value }: { dot: string; label: string; value: string }) {
  return (
    <View style={[s.card, s.sum]} accessible accessibilityLabel={`${label} this week, ${value}`}>
      <View style={s.sumHead}>
        <View style={[s.dot, { backgroundColor: dot }]} />
        <Text style={s.sumLabel}>{label}</Text>
      </View>
      <Text style={s.sumValue}>{value}</Text>
    </View>
  );
}

function DayCol({ day, focus, phone, delay }: { day: ScreenDay; focus: number; phone: number; delay: number }) {
  return (
    <View
      style={s.col}
      accessible
      accessibilityLabel={`${day.today ? 'Today' : day.long}: focused ${spanText(day.focusedMin * 60_000)}, on the phone ${spanText(day.phoneMs)}`}
    >
      <View style={s.pair}>
        <Grow axis="y" delay={delay} style={{ width: 12, height: focus, borderRadius: 6, backgroundColor: C.focus }} />
        <Grow axis="y" delay={delay + 60} style={{ width: 12, height: phone, borderRadius: 6, backgroundColor: C.phone }} />
      </View>
      <Text style={[s.dayLabel, day.today && s.dayLabelToday]}>{day.short}</Text>
    </View>
  );
}

function Insights({ data }: { data: ScreenTimeData }) {
  const { change, best } = data.week;
  const rows: { key: string; icon: ReactElement; bg: string; title: string; meta: string }[] = [];
  if (change !== null) {
    const down = change < 0;
    rows.push({
      key: 'change',
      bg: down || change === 0 ? C.mintBg : C.amberBg,
      icon: <Arrow down={down || change === 0} color={down || change === 0 ? C.mintInk : C.amberInk} flat={change === 0} />,
      title: change === 0 ? 'Phone time same as last week' : `Phone time ${down ? 'down' : 'up'} ${Math.abs(change)}%`,
      meta: 'from last week',
    });
  }
  if (best) {
    rows.push({
      key: 'best',
      bg: C.butter,
      icon: <Flame />,
      title: best.today ? 'Best day: today' : `Best day: ${best.long}`,
      meta: `${hoursText(best.focusedMin)} focused`,
    });
  }
  if (rows.length === 0) return null;
  return (
    <Appear delay={300}>
      <View style={[s.card, s.list, s.insights]}>
        {rows.map((r, i) => (
          <View key={r.key} style={s.row} accessible accessibilityLabel={`${r.title}, ${r.meta}`}>
            {i === 0 ? null : <View style={s.rowLine} />}
            <View style={[s.insIcon, { backgroundColor: r.bg }]}>{r.icon}</View>
            <View style={s.rowText}>
              <Text style={s.rowTitle}>{r.title}</Text>
              <Text style={s.rowMeta}>{r.meta}</Text>
            </View>
          </View>
        ))}
      </View>
    </Appear>
  );
}

/** "3 h", "2 h 15 m", "45 m". */
function hoursText(min: number): string {
  if (min >= 60 && min % 60 === 0) return `${min / 60} h`;
  return spanText(min * 60_000);
}

function Arrow({ down, color, flat }: { down: boolean; color: string; flat?: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d={flat ? 'M5.5 12h13' : down ? 'M12 5v14M6.5 13.5 12 19l5.5-5.5' : 'M12 19V5M6.5 10.5 12 5l5.5 5.5'}
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function Flame() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path
        d="M12.5 2.5c.6 3.3-1 5-2.6 6.6C8.3 10.7 7 12.2 7 14.6a5 5 0 0 0 10 0c0-1.7-.7-3-1.6-4.1.1 1.4-.4 2.4-1.4 2.9.5-3.7-.4-8.3-1.5-10.9z"
        fill="#FF8A3D"
      />
      <Path
        d="M12 21.2a3 3 0 0 1-3-3c0-1.6 1.3-2.4 2.1-3.4.3 1.1 1 1.6 1.7 1.8.2-.8.2-1.6 0-2.4 1.3 1 2.2 2.3 2.2 4a3 3 0 0 1-3 3z"
        fill="#FFC94A"
      />
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Bars that grow from their base (.z-vb, .z-lbar i)
// ---------------------------------------------------------------------------

function Grow({ axis, delay, style }: { axis: 'x' | 'y'; delay: number; style: object }) {
  const reduce = useReduceMotion();
  const p = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      p.setValue(1);
      return;
    }
    const anim = Animated.timing(p, { toValue: 1, duration: axis === 'y' ? 800 : 700, delay, easing: EASE, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [reduce, axis, delay, p]);
  return (
    <Animated.View
      style={[
        style,
        axis === 'y'
          ? { transformOrigin: 'bottom', transform: [{ scaleY: p }] }
          : { transformOrigin: 'left', transform: [{ scaleX: p }] },
      ]}
    />
  );
}

// ---------------------------------------------------------------------------
// Usage access (SUsage)
// ---------------------------------------------------------------------------

const BUBBLE = ['To', 'find', 'what', 'pulls', 'you', 'away,', 'I', 'need', 'to', 'see', 'app', 'time.'];

function UsageAccess({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [opening, setOpening] = useState(false);
  async function allow() {
    setOpening(true);
    await ScreenTime.openAccessSettings();
    // The page reads again when the student comes back (useScreenTime).
    setTimeout(() => setOpening(false), 800);
  }
  return (
    <View style={[StyleSheet.absoluteFill, s.page]} accessibilityViewIsModal>
      <StatusBar style="dark" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.pad, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 150 }]}>
        <View style={s.topb}>
          <GlassCircle tone="white" glyph="back" label="Back" onPress={onClose} />
        </View>

        <View style={s.say}>
          <Appear from="none" delay={200}>
            <View style={s.av}>
              <Sparkle size={18} />
            </View>
          </Appear>
          <Appear from="none" delay={300} style={s.flex}>
            <View style={s.bubble} accessible accessibilityRole="header" accessibilityLabel="To find what pulls you away, I need to see app time.">
              <Text style={s.bubbleText}>
                {BUBBLE.map((w, i) => (
                  <Text key={i} style={w === 'app' ? s.mark : null}>
                    {w}
                    {i < BUBBLE.length - 1 ? ' ' : ''}
                  </Text>
                ))}
              </Text>
            </View>
          </Appear>
        </View>

        <Appear delay={1100}>
          <View style={[s.card, s.promise]}>
            <PromiseRow bg={C.mintBg} label="App names and minutes">
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Circle cx={12} cy={12} r={8.5} stroke={C.mintInk} strokeWidth={2.2} />
                <Path d="m8.5 12.3 2.4 2.4 4.6-4.9" stroke={C.mintInk} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </PromiseRow>
            <PromiseRow bg={C.coralBg} label="Never your messages, photos or typing">
              <Glyph name="close" size={18} color={C.coralInk} strokeWidth={2.2} />
            </PromiseRow>
            <PromiseRow bg={C.indigoBg} label="Stays on this phone">
              <Glyph name="phone" size={18} color={C.indigoInk} strokeWidth={2.2} />
            </PromiseRow>
          </View>
        </Appear>

        <Appear delay={1450}>
          <View style={s.lab}>
            <Text style={s.labText}>In Android settings</Text>
          </View>
          <View style={[s.card, s.setting]} accessible accessibilityLabel="In Android settings, turn on Permit usage access for GroupMate">
            <View style={s.gmIcon}>
              <Sparkle size={18} />
            </View>
            <Text style={s.settingName}>GroupMate</Text>
            <Text style={s.settingHint}>Permit usage{'\n'}access</Text>
            <View style={s.switch}>
              <View style={s.knob} />
            </View>
            <Svg width={42} height={40} viewBox="0 0 42 40" style={s.hand}>
              <Path d="M34 34C22 33 13 26 9 10" fill="none" stroke={colors.purple} strokeWidth={2.2} strokeLinecap="round" />
              <Path d="M4 15 9 8l6 5" fill="none" stroke={colors.purple} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
        </Appear>
      </ScrollView>
      <StatusScrim />

      <View style={[s.bottom, { bottom: insets.bottom + 24 }]}>
        <ActionButton label="Allow usage access" onPress={() => void allow()} loading={opening} style={s.stretch} />
        <PressScale onPress={onClose} accessibilityRole="button" accessibilityLabel="Not now" style={s.textBtn}>
          <Text style={s.textBtnText}>Not now</Text>
        </PressScale>
      </View>
    </View>
  );
}

function PromiseRow({ bg, label, children }: { bg: string; label: string; children: ReactElement }) {
  return (
    <View style={s.promiseRow}>
      <View style={[s.promiseIcon, { backgroundColor: bg }]}>{children}</View>
      <Text style={s.promiseText}>{label}</Text>
    </View>
  );
}

function Sparkle({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z" fill={look.sun} />
    </Svg>
  );
}

/** The "Phone time" glyph of the done screen's card (bars). */
export function PhoneTimeGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M5 19.5V11M10 19.5V5.5M15 19.5v-6M20 19.5v-10" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const s = StyleSheet.create({
  page: { backgroundColor: colors.bg, zIndex: 51, elevation: 51 },
  pad: { paddingHorizontal: 20 },
  flex: { flex: 1 },
  topb: { height: 44, flexDirection: 'row', alignItems: 'center' },
  h1: { marginTop: 10, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: colors.ink },
  segGap: { marginTop: 14 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 24, boxShadow: CARD_SHADOW },
  meta: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted, textAlign: 'center' },
  note: { marginTop: 14, paddingVertical: 28, paddingHorizontal: 20, alignItems: 'center' },
  noteTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink, textAlign: 'center' },
  loading: { marginTop: 14, height: 214, alignItems: 'center', justifyContent: 'center' },
  errorBox: { marginTop: 14, gap: 12 },
  retry: { alignSelf: 'flex-start' },

  // Today
  lab: { marginTop: 20, marginBottom: 8, marginHorizontal: 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  labText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.muted },
  list: { overflow: 'hidden' },
  emptyRow: { minHeight: 62, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  row: { minHeight: 62, paddingLeft: 12, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLine: { position: 'absolute', left: 66, right: 14, top: 0, height: StyleSheet.hairlineWidth, backgroundColor: C.line },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowMeta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  rowTime: { minWidth: 62, textAlign: 'right', fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.ink, fontVariant: ['tabular-nums'] },
  lbar: { marginTop: 7, height: 4, borderRadius: 2, backgroundColor: C.track, overflow: 'hidden' },
  appIcon: { width: 38, height: 38, borderRadius: 11 },
  appIconBlank: { backgroundColor: C.track, alignItems: 'center', justifyContent: 'center' },
  appIconLetter: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: colors.muted },

  // Week
  sums: { marginTop: 14, flexDirection: 'row', gap: 10 },
  sum: { padding: 14 },
  sumHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sumLabel: { fontFamily: font.regular, fontSize: 13, lineHeight: 16, color: colors.muted },
  sumValue: { marginTop: 6, fontFamily: font.semiBold, fontSize: 18, lineHeight: 24, color: colors.ink, fontVariant: ['tabular-nums'] },
  chartCard: { marginTop: 12, paddingTop: 18, paddingHorizontal: 14, paddingBottom: 14 },
  chart: { position: 'relative' },
  gridRow: { position: 'absolute', left: 0, right: 0, height: 16, flexDirection: 'row', alignItems: 'center' },
  gridLabel: { width: 26, fontFamily: font.regular, fontSize: 11, lineHeight: 16, color: colors.muted },
  gridLine: { flex: 1, height: 0, borderTopWidth: 0.5, borderStyle: 'dashed', borderColor: C.grid },
  cols: { marginLeft: 26, flexDirection: 'row', alignItems: 'flex-end' },
  col: { flex: 1, alignItems: 'center', gap: 8 },
  pair: { height: CHART_H, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  dayLabel: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  dayLabelToday: { fontFamily: font.medium, color: colors.ink },
  insights: { marginTop: 12 },
  insIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },

  // Usage access
  say: { marginTop: 34, flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  av: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 14px rgba(30,34,87,0.22)',
  },
  bubble: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
    borderBottomLeftRadius: 6,
    paddingVertical: 13,
    paddingHorizontal: 16,
    boxShadow: CARD_SHADOW,
  },
  bubbleText: { fontFamily: font.medium, fontSize: 17, lineHeight: 23, color: colors.ink },
  mark: { backgroundColor: C.mark },
  promise: { marginTop: 24, paddingVertical: 8, paddingHorizontal: 16 },
  promiseRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  promiseIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  promiseText: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  setting: { minHeight: 64, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  gmIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' },
  settingName: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  settingHint: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  switch: { width: 46, height: 28, borderRadius: 14, backgroundColor: C.switchOff },
  knob: {
    position: 'absolute',
    top: 3,
    left: 3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 2px 5px rgba(0,0,0,0.25)',
  },
  hand: { position: 'absolute', right: 6, top: 52 },
  bottom: { position: 'absolute', left: 20, right: 20, alignItems: 'center', gap: 2 },
  stretch: { alignSelf: 'stretch' },
  textBtn: { height: 46, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  textBtnText: { fontFamily: font.medium, fontSize: 14.5, lineHeight: 20, color: colors.muted },
});
