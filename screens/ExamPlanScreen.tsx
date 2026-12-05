import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import { LookButton } from '../components/projects/LookButton';
import { card, CircleButton, DateTile, ErrorLine, F, Glyph, kindGlyph, SecondButton, Sparkle, tint, unitTone } from '../components/agent/parts';
import { useNavigation } from '../state/NavigationProvider';
import { addDaysYmd, ymd } from '../state/deadlines';
import {
  applyChange,
  clock12,
  dayMonth,
  dismissChange,
  ExamPlanPreview,
  monthShort,
  parseYmd,
  PlanResult,
  weekdayShort,
} from '../state/studyAgent';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors, look } from '../theme';

type Props = { plan: PlanResult; draftExamId?: string };

const HEAD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const REST_INK = '#ABA7B6';
const REVIEW = { bg: look.peach, ink: look.peachInk };

/**
 * Board AExamPlan: the plan the agent made for an exam — days left, the
 * month with each study day in its unit's colour (rest days plain, the mock
 * test navy, the exam coral), and this week's sessions. Nothing is in the
 * calendar until "Add to my calendar" applies it.
 */
export function ExamPlanScreen({ plan, draftExamId }: Props) {
  const insets = useSafeAreaInsets();
  const { closeAgent, replaceAgent } = useNavigation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = plan.change.preview?.kind === 'exam_plan' ? (plan.change.preview as ExamPlanPreview) : null;

  function leave(toForm: boolean) {
    if (busy) return;
    if (plan.change.status === 'proposed') void dismissChange(plan.change);
    if (draftExamId) replaceAgent({ name: 'examAdd', examId: draftExamId, draft: true });
    else if (toForm && p) replaceAgent({ name: 'examAdd', examId: p.examId });
    else closeAgent();
  }
  useHardwareBackHandler(() => leave(false));

  async function add() {
    if (!p) return;
    setBusy(true);
    setError(null);
    const { error: err } = await applyChange(plan.change);
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    replaceAgent({ name: 'exam', examId: p.examId });
  }

  const today = ymd(new Date());
  const grid = useMemo(() => (p ? monthGrid(p, today) : []), [p, today]);
  const unitsUsed = useMemo(() => new Set((p?.byDay ?? []).filter((d) => d.kind === 'unit').map((d) => d.unitIndex ?? 1)), [p]);
  const unitAt = useMemo(() => new Map((p?.byDay ?? []).map((d) => [d.date, d])), [p]);

  if (!p) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 20, paddingHorizontal: 20 }]}>
        <CircleButton label="Back" onPress={() => leave(false)}>
          <Glyph name="back" size={20} strokeWidth={2.2} />
        </CircleButton>
      </View>
    );
  }

  const unitsLabel = p.units.length > 1 && p.units.every((u) => u.unitId)
    ? `Units ${p.units[0].index}–${p.units[p.units.length - 1].index}`
    : p.units.length === 1 && p.units[0].unitId
      ? p.units[0].title
      : null;
  const months = monthRange(grid);
  const hasReview = p.byDay.some((d) => d.kind === 'review');
  const hasMock = p.byDay.some((d) => d.kind === 'mock');

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 130 + insets.bottom }}>
        <View style={[styles.top, { paddingTop: insets.top + 20 }]}>
          <View style={[styles.circles, { top: insets.top - 80 }]} pointerEvents="none">
            <Svg width={240} height={240} viewBox="0 0 240 240">
              <Circle cx={120} cy={120} r={118} fill="#fff" opacity={0.07} />
              <Circle cx={120} cy={120} r={72} fill="#fff" opacity={0.06} />
            </Svg>
          </View>
          <View style={styles.topb}>
            <CircleButton label="Back" onPress={() => leave(false)} onColour>
              <Glyph name="back" size={20} color="#fff" strokeWidth={2.2} />
            </CircleButton>
            <Text style={styles.topTitle} numberOfLines={1}>
              {p.title}
            </Text>
            <View style={styles.spacer} />
          </View>
          <View style={styles.eyebrowRow}>
            <Sparkle size={18} />
            <Text style={styles.eyebrow}>YOUR PLAN</Text>
          </View>
          <Text style={styles.hero} accessibilityRole="header">
            {p.daysLeft} {p.daysLeft === 1 ? 'day' : 'days'}
          </Text>
          <Text style={styles.heroSub}>{[dayMonth(p.examOn), unitsLabel].filter(Boolean).join(' · ')}</Text>
          <View style={styles.stats}>
            <Stat n={p.sessions} label={p.sessions === 1 ? 'session' : 'sessions'} />
            <Stat n={p.minutesPerDay} label="min a day" />
            <Stat n={p.mockTests} label={p.mockTests === 1 ? 'mock test' : 'mock tests'} />
          </View>
        </View>

        <View style={styles.sheet}>
          <View style={styles.monthRow}>
            <Text style={styles.monthTitle}>{months}</Text>
            <Text style={styles.monthSub}>
              {p.restDays} rest {p.restDays === 1 ? 'day' : 'days'}
            </Text>
          </View>
          <View style={styles.mon}>
            {HEAD.map((h, i) => (
              <Text key={`h${i}`} style={styles.mh}>
                {h}
              </Text>
            ))}
            {grid.map((cell, i) => (
              <View key={i} style={styles.cell}>
                <DayDot cell={cell} today={today} />
              </View>
            ))}
          </View>

          <View style={styles.legend}>
            {p.units
              .filter((u) => unitsUsed.has(u.index))
              .map((u) => {
                const tone = unitTone(u.index);
                return <Chip key={u.index} label={u.unitId ? `Unit ${u.index}` : u.title} bg={tone.bg} ink={tone.ink} />;
              })}
            {hasReview ? <Chip label="Review" bg={REVIEW.bg} ink={REVIEW.ink} /> : null}
            {hasMock ? <Chip label="Mock test" bg={look.navy} ink={look.sun} /> : null}
            <Chip label="Exam" bg={colors.red} ink="#fff" />
          </View>

          {p.thisWeek.length ? (
            <>
              <View style={styles.lab}>
                <Text style={styles.labText}>This week</Text>
                <Text style={styles.labText}>
                  {p.thisWeek.length} {p.thisWeek.length === 1 ? 'session' : 'sessions'}
                </Text>
              </View>
              <View style={[card, styles.list]}>
                {p.thisWeek.map((s, i) => {
                  const day = unitAt.get(s.date);
                  const tone =
                    day?.kind === 'unit' ? unitTone(day.unitIndex ?? 1) : day?.kind === 'review' ? REVIEW : day?.kind === 'mock' ? { bg: look.navy, ink: look.sun } : unitTone(1);
                  return (
                    <View key={`${s.date}-${s.time}-${i}`} style={styles.prow}>
                      {i > 0 ? <View style={styles.line} /> : null}
                      <DateTile top={weekdayShort(s.date).toUpperCase()} day={parseYmd(s.date).getDate()} bg={tone.bg} ink={tone.ink} />
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {s.title}
                        </Text>
                        <Text style={styles.rowSub}>{sessionWhen(s.date, s.time, today)}</Text>
                      </View>
                      <View style={styles.rowIcon}>
                        <Glyph name={kindGlyph(s.kind)} size={17} color={colors.muted} strokeWidth={1.9} />
                      </View>
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', colors.bg]}
        locations={[0, 0.7]}
        style={[styles.fade, { height: 120 + insets.bottom }]}
      />
      <View style={[styles.bottom, { bottom: 26 + insets.bottom }]}>
        {error ? <ErrorLine text={error} style={styles.error} /> : null}
        <View style={styles.buttons}>
          <SecondButton label="Change" onPress={() => leave(true)} disabled={busy} />
          <LookButton label="Add to my calendar" onPress={() => void add()} loading={busy} style={styles.grow} />
        </View>
      </View>
    </View>
  );
}

type Cell = { date: string | null; kind: 'gone' | 'unit' | 'rest' | 'mock' | 'review' | 'exam' | 'blank'; unitIndex?: number };

/** Monday of today's week up to the exam, with past days greyed and blanks after the exam. */
function monthGrid(p: ExamPlanPreview, today: string): Cell[] {
  const first = p.byDay[0]?.date ?? today;
  const start = parseYmd(first);
  const back = (start.getDay() + 6) % 7;
  const cells: Cell[] = [];
  const at = new Map(p.byDay.map((d) => [d.date, d]));
  let d = addDaysYmd(first, -back);
  while (d <= p.examOn) {
    const e = at.get(d);
    cells.push(e ? { date: d, kind: e.kind, unitIndex: e.unitIndex } : { date: d, kind: d < first ? 'gone' : 'rest' });
    d = addDaysYmd(d, 1);
  }
  while (cells.length % 7 !== 0) cells.push({ date: null, kind: 'blank' });
  return cells;
}

function monthRange(cells: Cell[]): string {
  const dated = cells.filter((c) => c.date);
  if (!dated.length) return '';
  const a = monthShort(dated[0].date!);
  const b = monthShort(dated[dated.length - 1].date!);
  return a === b ? a : `${a} – ${b}`;
}

function sessionWhen(date: string, time: string, today: string): string {
  const t = clock12(time);
  if (date === today) return Number(time.split(':')[0]) >= 17 ? `Tonight · ${t}` : `Today · ${t}`;
  return t;
}

function DayDot({ cell, today }: { cell: Cell; today: string }) {
  if (!cell.date) return <View style={styles.dt} />;
  const n = parseYmd(cell.date).getDate();
  let bg = 'transparent';
  let ink: string = colors.ink;
  let extra = null as object | null;
  let spoken = `${n}`;
  if (cell.kind === 'gone') ink = tint.gone;
  else if (cell.kind === 'rest') {
    ink = REST_INK;
    spoken += ', rest';
  } else if (cell.kind === 'unit') {
    const tone = unitTone(cell.unitIndex ?? 1);
    bg = tone.bg;
    ink = tone.ink;
    spoken += `, Unit ${cell.unitIndex ?? 1}`;
  } else if (cell.kind === 'review') {
    bg = REVIEW.bg;
    ink = REVIEW.ink;
    spoken += ', review';
  } else if (cell.kind === 'mock') {
    bg = look.navy;
    ink = look.sun;
    spoken += ', mock test';
  } else if (cell.kind === 'exam') {
    bg = colors.red;
    ink = '#fff';
    extra = styles.dtExam;
    spoken += ', exam';
  }
  const now = cell.date === today;
  return (
    <View
      style={[styles.dt, { backgroundColor: bg }, extra, now && styles.dtNow]}
      accessible
      accessibilityLabel={now ? `${spoken}, today` : spoken}
    >
      <Text style={[styles.dtText, { color: ink }, (cell.kind === 'rest' || cell.kind === 'gone') && styles.dtQuiet]}>{n}</Text>
    </View>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statN}>{n}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Chip({ label, bg, ink }: { label: string; bg: string; ink: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Text style={[styles.chipText, { color: ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  top: {
    backgroundColor: look.periwinkle,
    paddingHorizontal: 20,
    paddingBottom: 58,
    overflow: 'hidden',
  },
  circles: {
    position: 'absolute',
    right: -90,
  },
  topb: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: F.medium,
    fontSize: 15,
    lineHeight: 20,
    color: '#fff',
    marginHorizontal: 8,
  },
  spacer: {
    width: 44,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
  },
  eyebrow: {
    fontFamily: F.medium,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.85)',
  },
  hero: {
    fontFamily: F.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: '#fff',
    marginTop: 6,
  },
  heroSub: {
    fontFamily: F.regular,
    fontSize: 14,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 4,
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
  stat: {
    flex: 1,
    height: 72,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 11,
    paddingHorizontal: 13,
    justifyContent: 'space-between',
  },
  statN: {
    fontFamily: F.semiBold,
    fontSize: 18,
    lineHeight: 22,
    color: '#fff',
  },
  statLabel: {
    fontFamily: F.regular,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.85)',
  },
  sheet: {
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  monthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  monthTitle: {
    fontFamily: F.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  monthSub: {
    fontFamily: F.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  mon: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
    rowGap: 6,
  },
  mh: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontFamily: F.medium,
    fontSize: 11,
    lineHeight: 18,
    height: 18,
    color: look.soft,
  },
  dt: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cell: {
    width: `${100 / 7}%`,
    alignItems: 'center',
  },
  dtNow: {
    boxShadow: `0 0 0 2px ${colors.bg}, 0 0 0 4px ${look.navy}`,
  },
  dtExam: {
    boxShadow: '0 8px 16px rgba(233,91,87,0.35)',
  },
  dtText: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  dtQuiet: {
    fontFamily: F.regular,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 14,
  },
  chip: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  lab: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 22,
    marginHorizontal: 2,
    marginBottom: 10,
  },
  labText: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  list: {
    overflow: 'hidden',
  },
  prow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  line: {
    position: 'absolute',
    left: 66,
    right: 14,
    top: 0,
    height: 0.5,
    backgroundColor: look.hairline,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  rowTitle: {
    fontFamily: F.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  rowSub: {
    fontFamily: F.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: tint.rowIcon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
  },
  grow: {
    flex: 1,
  },
  error: {
    marginBottom: 10,
    textAlign: 'center',
  },
});
