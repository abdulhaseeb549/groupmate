import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PressScale } from './homeMotion';
import { MiniRing, WeekBars } from './homeArt';
import { useKnownCounts } from '../../state/knownCounts';
import type { FocusWeek, McqScore, SyllabusPercent } from '../../state/weekStats';
import { colors, look } from '../../theme';

/**
 * Board TToday3's three number tiles, each with a coloured lip: this week's
 * focus time, MCQs right (last 30 days) and the syllabus learned. Real
 * numbers only, and a tile only once there is something to count (22 Dec):
 * with none of the three, no row.
 */

const MANROPE_REGULAR = 'InclusiveSans_400Regular';
// The app's stat-number role (theme statNumber): not the board's heavy display face (owner, 6 Dec: "too bold and big").
const MANROPE_SEMIBOLD = 'InclusiveSans_600SemiBold';
// homebuild3 `.h-stat` lips and ring colours (no tokens).
const LIP_WEEK = look.periwinkle;
const LIP_MCQ = colors.green;
const LIP_SYLLABUS = look.sun;
const RING_SYLLABUS = '#F2B01E';

type Props = {
  userId: string | undefined;
  /** null while loading (reads as 0 m). */
  week: FocusWeek | null;
  mcq: McqScore | null;
  syllabus: SyllabusPercent | null;
  onWeek: () => void;
  onMcq: () => void;
  onSyllabus: () => void;
};

/** 530 → "8 h 50 m", 45 → "45 m", 180 → "3 h", 0 → "0 m". */
export function focusTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} m`;
  return m ? `${h} h ${m} m` : `${h} h`;
}

function spokenTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts = [];
  if (h) parts.push(`${h} hour${h === 1 ? '' : 's'}`);
  if (m || !h) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  return parts.join(' ');
}

export function StatTiles({ userId, week, mcq, syllabus, onWeek, onMcq, onSyllabus }: Props) {
  const total = week?.totalMinutes ?? 0;
  // -1 = nothing to count: no tile. The last known number stands until this visit's read lands.
  const known = useKnownCounts('today', userId, {
    // Once they have ever used Focus the tile stays: every Monday starts at 0 m.
    focus: total > 0 ? 1 : null,
    mcq: mcq ? (mcq.total > 0 ? Math.round((mcq.right / mcq.total) * 100) : -1) : null,
    syllabus: syllabus ? (syllabus.percent ?? -1) : null,
  });
  const mcqPct = known.mcq ?? -1;
  const sylPct = known.syllabus ?? -1;
  const shown = [!!known.focus, mcqPct >= 0, sylPct >= 0].filter(Boolean).length;
  if (shown === 0) return null;
  const alone = shown === 1;
  return (
    <View style={styles.row}>
      {known.focus ? (
        <Tile
          lip={LIP_WEEK}
          chart={<WeekBars minutes={week ? week.days.map((d) => d.minutes) : null} todayIndex={week?.todayIndex ?? 6} />}
          value={focusTime(total)}
          label="This week"
          accessibilityLabel={`This week, ${spokenTime(total)} focused`}
          hint="Opens Focus"
          onPress={onWeek}
          alone={alone}
        />
      ) : null}
      {mcqPct >= 0 ? (
        <Tile
          lip={LIP_MCQ}
          chart={<MiniRing percent={mcqPct} color={colors.green} track={look.mintPale} />}
          value={`${mcqPct}%`}
          label="MCQs right"
          accessibilityLabel={`MCQs right, ${mcqPct} percent${mcq && mcq.total > 0 ? `, ${mcq.right} of ${mcq.total}` : ''}`}
          hint="Opens Study"
          onPress={onMcq}
          alone={alone}
        />
      ) : null}
      {sylPct >= 0 ? (
        <Tile
          lip={LIP_SYLLABUS}
          chart={<MiniRing percent={sylPct} color={RING_SYLLABUS} track={look.butter} />}
          value={`${sylPct}%`}
          label="Syllabus"
          accessibilityLabel={`Syllabus, ${sylPct} percent learned`}
          hint="Opens the syllabus"
          onPress={onSyllabus}
          alone={alone}
        />
      ) : null}
    </View>
  );
}

function Tile({
  lip,
  chart,
  value,
  label,
  accessibilityLabel,
  hint,
  onPress,
  alone,
}: {
  lip: string;
  chart: ReactNode;
  value: string;
  label: string;
  accessibilityLabel: string;
  hint: string;
  onPress: () => void;
  /** The only one of the three: one low row, its chart on the right. */
  alone: boolean;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={hint}
      containerStyle={styles.cell}
      style={[styles.tile, alone && styles.alone, { boxShadow: `0 4px 0 ${lip}, 0 10px 22px rgba(28,22,51,0.07), 0 0 0 0.5px rgba(17,17,17,0.05)` }]}
    >
      <View style={styles.chart}>{chart}</View>
      <View style={styles.text}>
        <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {value}
        </Text>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 10,
  },
  cell: {
    flex: 1,
  },
  tile: {
    height: 100,
    borderRadius: 22,
    backgroundColor: colors.surface,
    padding: 12,
    justifyContent: 'space-between',
  },
  alone: {
    height: 72,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  chart: {
    height: 32,
    justifyContent: 'center',
    // the ring (and the week's bars) sit top right; the number keeps the left edge
    alignItems: 'flex-end',
  },
  text: {
    gap: 1,
  },
  value: {
    fontFamily: MANROPE_SEMIBOLD,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.2,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  label: {
    fontFamily: MANROPE_REGULAR,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
});
