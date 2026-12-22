import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LookButton } from '../components/projects/LookButton';
import { LookSheet } from '../components/projects/LookSheet';
import { PressScale } from '../components/home/homeMotion';
import { card, CircleButton, DateTile, ErrorLine, F, Glyph, Label, MiniButton, Sparkle, tint } from '../components/agent/parts';
import { useNavigation } from '../state/NavigationProvider';
import {
  deleteExam,
  ExamOverview,
  fetchExamOverview,
  fetchMockSession,
  makeMockTest,
  MockSession,
  practiseTopic,
  practiseUnit,
  UnitLabel,
} from '../state/exams';
import { addDaysYmd, ymd } from '../state/deadlines';
import { AgentError, clock12, dayMonth, monthShort, parseYmd, planExam } from '../state/studyAgent';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors, look } from '../theme';
import { StatusScrim } from '../components/StatusScrim';

const RING = 92;
const STROKE = 10;
const R = (RING - STROKE) / 2;
const CIRC = 2 * Math.PI * R;
const LONG_DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SUB_INK = 'rgba(30,34,87,0.72)';

const TAG: Record<UnitLabel, { label: string; bg: string; ink: string; bar: string }> = {
  strong: { label: 'Strong', bg: look.mintPale, ink: look.mintInk, bar: colors.green },
  ok: { label: 'OK', bg: colors.yellowSoft, ink: colors.yellowText, bar: colors.amber },
  weak: { label: 'Weak', bg: colors.redSoft, ink: colors.redText, bar: colors.red },
  new: { label: 'New', bg: look.field, ink: colors.muted, bar: tint.emptyBar },
};

type Busy = null | 'next' | 'mock' | 'plan' | `topic:${string}`;

/**
 * Board AExam: one exam — how ready the student is (from their own
 * answers), tonight's session, each unit strong / OK / weak, the weak
 * spots to practise, and the mock test. Practice and the mock become
 * quizzes in Study.
 */
export function ExamScreen({ examId }: { examId: string }) {
  const insets = useSafeAreaInsets();
  const { closeAgent, openAgent, setActiveTab } = useNavigation();
  const [overview, setOverview] = useState<ExamOverview | null | undefined>(undefined);
  const [mock, setMock] = useState<MockSession | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useHardwareBackHandler(() => closeAgent());

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const [o, m] = await Promise.all([fetchExamOverview(examId), fetchMockSession(examId).catch(() => null)]);
      setOverview(o);
      setMock(m);
    } catch {
      setLoadError(true);
      setOverview(null);
    }
  }, [examId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toStudy(kind: Busy, call: () => Promise<{ quizId: string | null; error: AgentError | null }>) {
    if (busy) return;
    setBusy(kind);
    setError(null);
    const { quizId, error: err } = await call();
    setBusy(null);
    if (!quizId) {
      setError(err?.message ?? "Couldn't make the questions. Try again.");
      return;
    }
    // The questions are a quiz in Study now.
    closeAgent(true);
    setActiveTab('study');
  }

  async function replan() {
    if (busy) return;
    setMoreOpen(false);
    setBusy('plan');
    setError(null);
    const { plan, error: err } = await planExam(examId);
    setBusy(null);
    if (!plan) {
      setError(err?.message ?? "Couldn't make a plan. Try again.");
      return;
    }
    openAgent({ name: 'examPlan', plan });
  }

  if (overview === undefined || (overview === null && !loadError)) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 20 }]}>
        <View style={[styles.pad, styles.topb]}>
          <CircleButton label="Back" onPress={() => closeAgent()}>
            <Glyph name="back" size={20} strokeWidth={2.2} />
          </CircleButton>
        </View>
        {overview === undefined ? <ActivityIndicator color={colors.muted} style={styles.loading} /> : null}
      </View>
    );
  }

  if (!overview) {
    return (
      <View style={[styles.screen, styles.pad, { paddingTop: insets.top + 20 }]}>
        <View style={styles.topb}>
          <CircleButton label="Back" onPress={() => closeAgent()}>
            <Glyph name="back" size={20} strokeWidth={2.2} />
          </CircleButton>
        </View>
        <ErrorLine text="Couldn't load this exam." style={styles.loadError} />
        <MiniButton label="Try again" tone="purple" onPress={() => void load()} style={styles.retry} />
      </View>
    );
  }

  const o = overview;
  const ready = o.readyPct ?? 0;
  const days = o.daysLeft;
  const daysWords = days <= 0 ? (days === 0 ? 'Today' : 'Over') : `${days} ${days === 1 ? 'day' : 'days'} left`;
  const sub = [dayMonth(o.examOn), o.examTime ? clock12(o.examTime) : null, o.room].filter(Boolean).join(' · ');
  const next = o.nextSession;
  const weakest = o.units.filter((u) => u.label === 'weak').sort((a, b) => (a.readyPct ?? 0) - (b.readyPct ?? 0))[0];
  const noPlan = o.sessions.planned === 0;

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.pad, { paddingTop: insets.top + 20, paddingBottom: (noPlan ? 130 : 40) + insets.bottom }]}
      >
        <View style={[styles.topb, styles.between]}>
          <CircleButton label="Back" onPress={() => closeAgent()}>
            <Glyph name="back" size={20} strokeWidth={2.2} />
          </CircleButton>
          <CircleButton label="More" onPress={() => setMoreOpen(true)}>
            <Glyph name="more" size={18} />
          </CircleButton>
        </View>
        <Text style={styles.h} accessibilityRole="header">
          {o.title}
        </Text>
        <Text style={styles.sub}>{sub}</Text>

        {/* Ready */}
        <View style={styles.ready}>
          <View style={styles.readyCircles} pointerEvents="none">
            <Svg width={180} height={180} viewBox="0 0 180 180">
              <Circle cx={90} cy={90} r={88} fill="#fff" opacity={0.08} />
              <Circle cx={90} cy={90} r={54} fill="#fff" opacity={0.07} />
            </Svg>
          </View>
          <View style={styles.ring} accessible accessibilityLabel={o.readyPct === null ? 'Not enough answers yet' : `${ready} percent ready`}>
            <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} style={styles.ringSvg}>
              <Circle cx={RING / 2} cy={RING / 2} r={R} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={STROKE} />
              {ready > 0 ? (
                <Circle
                  cx={RING / 2}
                  cy={RING / 2}
                  r={R}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  strokeDasharray={`${CIRC}`}
                  strokeDashoffset={CIRC * (1 - Math.min(100, ready) / 100)}
                />
              ) : null}
            </Svg>
            <Text style={styles.ringText}>{o.readyPct === null ? '–' : `${ready}%`}</Text>
          </View>
          <View style={styles.readyText}>
            <Text style={styles.readyEyebrow}>READY</Text>
            <Text style={styles.readyDays}>{daysWords}</Text>
            {noPlan ? null : o.onTrack ? (
              <View style={styles.track}>
                <Glyph name="check" size={11} color={look.mintInk} strokeWidth={3.4} />
                <Text style={styles.trackText}>On track</Text>
              </View>
            ) : (
              <View style={styles.track}>
                <Text style={[styles.trackText, { color: colors.redText }]}>{o.sessions.missedOpen} missed</Text>
              </View>
            )}
          </View>
        </View>

        {/* Next session */}
        {next ? (
          <PressScale
            onPress={() =>
              void toStudy('next', () => (next.kind === 'mock' ? makeMockTest(examId) : next.unit_id ? practiseUnit(next.unit_id) : makeMockTest(examId)))
            }
            accessibilityRole="button"
            accessibilityLabel={`Start ${next.title}`}
            containerStyle={styles.nextWrap}
            style={styles.next}
          >
            <View style={styles.nextTile}>
              <Glyph name="book" size={34} color={look.navy} strokeWidth={1.8} />
            </View>
            <View style={styles.nextText}>
              <Text style={styles.nextEyebrow} numberOfLines={1}>
                {sessionEyebrow(next.planned_on, next.starts_at)}
              </Text>
              <Text style={styles.nextTitle} numberOfLines={1}>
                {next.title}
              </Text>
              <Text style={styles.nextSub} numberOfLines={1}>
                {next.minutes} min{weakest && next.unit_id === weakest.unitId ? ' · your weakest unit' : ''}
              </Text>
            </View>
            <View style={styles.go}>
              {busy === 'next' ? (
                <ActivityIndicator size="small" color={look.sun} />
              ) : (
                <Svg width={14} height={14} viewBox="0 0 24 24">
                  <Path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill={look.sun} />
                </Svg>
              )}
            </View>
          </PressScale>
        ) : null}

        {error ? <ErrorLine text={error} style={styles.error} /> : null}

        {/* Units */}
        {o.units.length ? (
          <>
            <Label right="from your answers">Units</Label>
            <View style={[card, styles.list]}>
              {o.units.map((u, i) => {
                const tag = TAG[u.label] ?? TAG.new;
                const pct = u.readyPct;
                return (
                  <View
                    key={u.unitId}
                    style={styles.urow}
                    accessible
                    accessibilityLabel={`${u.title}, ${pct === null ? 'not enough answers yet' : `${pct} percent`}, ${tag.label}`}
                  >
                    {i > 0 ? <View style={styles.uline} /> : null}
                    <Text style={styles.uname} numberOfLines={1}>
                      {shortUnit(u.title, i)}
                    </Text>
                    <View style={styles.ubar}>
                      <View style={[styles.ufill, { width: `${pct ?? 0}%`, backgroundColor: tag.bar }]} />
                    </View>
                    <Text style={styles.upct}>{pct === null ? '–' : `${pct}%`}</Text>
                    <View style={[styles.tag, { backgroundColor: tag.bg }]}>
                      <Text style={[styles.tagText, { color: tag.ink }]}>{tag.label}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {/* Weak spots */}
        {o.weakSpots.length ? (
          <>
            <Label right="tap to practise">Mistakes by topic</Label>
            <View style={styles.spots}>
              {o.weakSpots.map((w) => {
                const key: Busy = `topic:${w.topicId}`;
                return (
                  <PressScale
                    key={w.topicId}
                    onPress={() => void toStudy(key, () => practiseTopic(w))}
                    accessibilityRole="button"
                    accessibilityLabel={`Practise ${w.title}, ${w.accuracyPct} percent right`}
                    style={styles.spot}
                  >
                    <Text style={styles.spotText} numberOfLines={1}>
                      {w.title}
                    </Text>
                    {busy === key ? (
                      <ActivityIndicator size="small" color={colors.muted} />
                    ) : (
                      <Glyph name="chevron" size={14} color={tint.chevron} strokeWidth={2.4} />
                    )}
                  </PressScale>
                );
              })}
            </View>
          </>
        ) : null}

        {/* Mock test */}
        {mock ? (
          <>
            <Label>Mock test</Label>
            <PressScale
              onPress={() => void toStudy('mock', () => makeMockTest(examId))}
              accessibilityRole="button"
              accessibilityLabel={`Mock test, ${mockLength(mock.minutes)}, ${LONG_DAY[parseYmd(mock.planned_on).getDay()]}`}
              style={styles.mock}
            >
              <DateTile
                top={monthShort(mock.planned_on).toUpperCase()}
                day={parseYmd(mock.planned_on).getDate()}
                bg="rgba(255,255,255,0.14)"
                ink={look.sun}
                size={48}
                daySize={19}
              />
              <View style={styles.mockText}>
                <Text style={styles.mockTitle}>Full paper · {mockLength(mock.minutes)}</Text>
                <Text style={styles.mockSub}>{LONG_DAY[parseYmd(mock.planned_on).getDay()]} · marked like the exam</Text>
              </View>
              {busy === 'mock' ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Glyph name="chevron" size={18} color="rgba(255,255,255,0.6)" strokeWidth={2.2} />
              )}
            </PressScale>
          </>
        ) : null}
      </ScrollView>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />

      {noPlan && days > 0 ? (
        <View style={[styles.bottom, { bottom: 26 + insets.bottom }]}>
          <LookButton label="Build my plan" onPress={() => void replan()} loading={busy === 'plan'} leading={busy === 'plan' ? null : <Sparkle size={18} />} />
        </View>
      ) : null}

      <LookSheet visible={moreOpen} onClose={() => setMoreOpen(false)} accessibilityLabel="More">
        <View style={[styles.moreList, { paddingBottom: Math.max(insets.bottom, 0) + 20 }]}>
          {days > 0 ? <MoreRow label="New plan" onPress={() => void replan()} /> : null}
          <MoreRow
            label="Delete exam"
            danger
            onPress={() => {
              setMoreOpen(false);
              setConfirmDelete(true);
            }}
          />
        </View>
      </LookSheet>

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete this exam?"
        message="Its study sessions go too."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteExam(examId).then(() => closeAgent());
        }}
      />
    </View>
  );
}

function MoreRow({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.moreRow, pressed && { opacity: 0.6 }]}>
      <Text style={[styles.moreText, danger && { color: colors.redText }]}>{label}</Text>
    </Pressable>
  );
}

/** "TONIGHT · 8:00 PM", "TOMORROW · 7:00 PM", "SAT 5 DEC · 11:00 AM". */
function sessionEyebrow(date: string, time: string | null): string {
  const today = ymd(new Date());
  const t = time ? clock12(time.slice(0, 5)) : '';
  let day: string;
  if (date === today) day = time && Number(time.split(':')[0]) >= 17 ? 'TONIGHT' : 'TODAY';
  else if (date === addDaysYmd(today, 1)) day = 'TOMORROW';
  else day = dayMonth(date).toUpperCase();
  return t ? `${day} · ${t}` : day;
}

function mockLength(minutes: number): string {
  if (minutes % 60 === 0) return `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`;
  return `${minutes} min`;
}

function shortUnit(title: string, index: number): string {
  const m = /^(unit|module|chapter)\s*(\d+)/i.exec(title.trim());
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}`;
  return title.length <= 12 ? title : `Unit ${index + 1}`;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  pad: {
    paddingHorizontal: 20,
  },
  topb: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  between: {
    justifyContent: 'space-between',
  },
  loading: {
    marginTop: 60,
  },
  loadError: {
    marginTop: 24,
  },
  retry: {
    alignSelf: 'flex-start',
    marginTop: 12,
  },
  h: {
    fontFamily: F.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
    marginTop: 12,
  },
  sub: {
    fontFamily: F.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
    marginTop: 4,
  },
  ready: {
    marginTop: 16,
    borderRadius: 28,
    backgroundColor: look.periwinkle,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    overflow: 'hidden',
    boxShadow: '0 14px 26px rgba(116,121,238,0.26)',
  },
  readyCircles: {
    position: 'absolute',
    right: -70,
    top: -70,
  },
  ring: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringSvg: {
    position: 'absolute',
    transform: [{ rotate: '-90deg' }],
  },
  ringText: {
    fontFamily: F.display,
    fontSize: 24,
    lineHeight: 28,
    color: '#fff',
  },
  readyText: {
    flex: 1,
    gap: 4,
  },
  readyEyebrow: {
    fontFamily: F.medium,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.85)',
  },
  readyDays: {
    fontFamily: F.semiBold,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.2,
    color: '#fff',
  },
  track: {
    alignSelf: 'flex-start',
    marginTop: 4,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  trackText: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 16,
    color: look.mintInk,
  },
  nextWrap: {
    marginTop: 12,
  },
  next: {
    minHeight: 88,
    borderRadius: 24,
    backgroundColor: look.sun,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    boxShadow: '0 12px 24px rgba(240,170,30,0.25)',
  },
  nextTile: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nextEyebrow: {
    fontFamily: F.medium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.5,
    color: look.sunInk,
  },
  nextTitle: {
    fontFamily: F.semiBold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: look.navy,
  },
  nextSub: {
    fontFamily: F.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: SUB_INK,
  },
  go: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    marginTop: 12,
  },
  list: {
    overflow: 'hidden',
  },
  urow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
  },
  uline: {
    position: 'absolute',
    left: 14,
    right: 14,
    top: 0,
    height: 0.5,
    backgroundColor: look.hairline,
  },
  uname: {
    minWidth: 52,
    maxWidth: 96,
    fontFamily: F.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  ubar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: look.field,
    overflow: 'hidden',
  },
  ufill: {
    height: '100%',
    borderRadius: 4,
  },
  upct: {
    width: 36,
    textAlign: 'right',
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  tag: {
    height: 24,
    minWidth: 48,
    paddingHorizontal: 9,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagText: {
    fontFamily: F.medium,
    fontSize: 11.5,
    lineHeight: 15,
  },
  spots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  spot: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1), 0 4px 10px rgba(28,22,51,0.04)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 330,
  },
  spotText: {
    fontFamily: F.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.ink,
    flexShrink: 1,
  },
  mock: {
    minHeight: 76,
    borderRadius: 24,
    backgroundColor: look.navy,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  mockText: {
    flex: 1,
    gap: 1,
  },
  mockTitle: {
    fontFamily: F.medium,
    fontSize: 16,
    lineHeight: 21,
    color: '#fff',
  },
  mockSub: {
    fontFamily: F.regular,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.72)',
  },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
  moreList: {
    paddingHorizontal: 12,
  },
  moreRow: {
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  moreText: {
    fontFamily: F.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
});
