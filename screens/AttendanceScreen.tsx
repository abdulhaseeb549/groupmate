import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Rise } from '../components/home/homeMotion';
import { ErrorLine, font, RoundButton, subjectTones, UndoToast } from '../components/calendar/parts';
import { SnapCard } from '../components/calendar/AddSheet';
import {
  AttendanceStatus,
  fetchAttendance,
  markClass,
  overallPercent,
  SubjectAttendance,
  usualTarget,
} from '../state/attendance';
import { CalItem, fetchCalendar, fetchSubjects, minutesOf, SubjectRow, ymd } from '../state/calendar';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors, look } from '../theme';
import { StatusScrim } from '../components/StatusScrim';

type Props = {
  onBack: () => void;
  onSnap: () => void;
};

/** A class that ended up to 3 hours ago and has no mark yet gets the "Just ended" bar. */
const JUST_ENDED_MIN = 180;

/**
 * Board ASubjects: attendance per subject with how many more classes can be
 * missed, the whole-term percent, and the class that just ended to mark.
 */
export function AttendanceScreen({ onBack, onSnap }: Props) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<SubjectAttendance[] | null>(null);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<CalItem | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  useHardwareBackHandler(onBack);

  const load = useCallback(async () => {
    setError(null);
    const today = ymd(new Date());
    const [att, subs, day] = await Promise.all([fetchAttendance(), fetchSubjects(), fetchCalendar(today, today)]);
    if (att.error || !att.rows) {
      setError(att.error ?? 'Could not load attendance.');
      return;
    }
    setRows(att.rows);
    setSubjects(subs);
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const last = (day.items ?? [])
      .filter((i) => i.kind === 'class' && !i.status && i.subjectId)
      .filter((i) => {
        const end = minutesOf(i.endsAt);
        return end !== null && end <= nowMin && nowMin - end <= JUST_ENDED_MIN;
      })
      .pop();
    setEnded(last ?? null);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toneFor = useMemo(() => subjectTones(subjects), [subjects]);

  async function mark(item: CalItem, status: AttendanceStatus) {
    const c = { subjectId: item.subjectId!, slotId: item.id, classOn: item.onDate, startsAt: item.startsAt };
    setEnded(null);
    const { error: e } = await markClass(c, status);
    if (e) {
      setEnded(item);
      setToast({ text: e });
      return;
    }
    setToast({
      text: status === 'present' ? `${item.title} · there` : `${item.title} · missed`,
      undo: async () => {
        setToast(null);
        await markClass(c, null);
        load();
      },
    });
    load();
  }

  const overall = rows ? overallPercent(rows) : null;
  const target = rows ? usualTarget(rows) : 75;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.pad, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 100 }]}>
        <View style={styles.top}>
          <RoundButton glyph="back" label="Back" onPress={onBack} />
        </View>
        <View style={styles.titleRow}>
          <Text style={styles.h1} accessibilityRole="header">
            Attendance
          </Text>
          {overall !== null ? (
            <View style={styles.total} accessibilityLabel={`${overall} percent overall`}>
              <Text style={[styles.totalNum, { color: overall >= target ? look.mintInk : colors.redText }]}>{overall}</Text>
              <Text style={[styles.totalPct, { color: overall >= target ? look.mintInk : colors.redText }]}>%</Text>
            </View>
          ) : null}
        </View>

        {error ? <ErrorLine text={error} onRetry={load} style={styles.block} /> : null}
        {!rows && !error ? <ActivityIndicator color={colors.muted} style={styles.block} /> : null}

        {ended ? (
          <Rise>
            <View style={styles.ended}>
              <View style={styles.endedText}>
                <Text style={styles.endedEyebrow}>JUST ENDED</Text>
                <Text style={styles.endedQ} numberOfLines={1}>
                  {ended.title} · were you there?
                </Text>
              </View>
              <Pressable onPress={() => mark(ended, 'present')} accessibilityRole="button" style={({ pressed }) => [styles.yes, pressed && styles.pressed]}>
                <Text style={styles.yesText}>Yes</Text>
              </Pressable>
              <Pressable onPress={() => mark(ended, 'absent')} accessibilityRole="button" style={({ pressed }) => [styles.no, pressed && styles.pressed]}>
                <Text style={styles.noText}>No</Text>
              </Pressable>
            </View>
          </Rise>
        ) : null}

        {rows && rows.length === 0 ? <SnapCard onPress={onSnap} style={styles.block} /> : null}

        {rows && rows.length > 0 ? (
          <>
            <View style={styles.grid}>
              {rows.map((r) => {
                const tone = toneFor(r.subjectId);
                const short = r.canMiss === 0 && r.held > 0;
                const chip = r.held === 0 ? null : short ? "Don't miss" : `Can miss ${r.canMiss}`;
                return (
                  <View
                    key={r.subjectId}
                    style={[styles.tile, { backgroundColor: tone.bg }]}
                    accessible
                    accessibilityLabel={`${r.name}, ${r.percent === null ? 'no classes marked' : `${r.percent} percent`}${chip ? `, ${chip}` : ''}`}
                  >
                    <View style={styles.tileTop}>
                      <Text style={[styles.tileName, { color: tone.ink }]} numberOfLines={1}>
                        {r.name}
                      </Text>
                      {chip ? (
                        <View style={[styles.chip, short ? styles.chipShort : null]}>
                          <Text style={[styles.chipText, { color: short ? '#fff' : tone.ink }]}>{chip}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.pRow}>
                      <Text style={[styles.p, { color: tone.ink }]}>{r.percent === null ? '–' : r.percent}</Text>
                      {r.percent !== null ? <Text style={[styles.pSmall, { color: tone.ink }]}>%</Text> : null}
                    </View>
                    <View style={styles.bar}>
                      <View style={[styles.barFill, { width: `${Math.min(100, r.percent ?? 0)}%`, backgroundColor: tone.ink }]} />
                    </View>
                  </View>
                );
              })}
            </View>
            <Text style={styles.foot}>Your college needs {target}%</Text>
          </>
        ) : null}
      </ScrollView>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />
      <UndoToast text={toast?.text ?? null} onUndo={toast?.undo} onHide={() => setToast(null)} bottom={insets.bottom + 24} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  pad: {
    paddingHorizontal: 20,
  },
  top: {
    flexDirection: 'row',
    minHeight: 44,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 12,
  },
  h1: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  total: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  totalNum: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  totalPct: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  block: {
    marginTop: 16,
  },
  ended: {
    marginTop: 16,
    borderRadius: 24,
    backgroundColor: look.navy,
    minHeight: 76,
    paddingLeft: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  endedText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  endedEyebrow: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    color: look.sun,
  },
  endedQ: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 21,
    color: '#fff',
  },
  yes: {
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 23,
    backgroundColor: look.sun,
    justifyContent: 'center',
  },
  yesText: {
    fontFamily: font.semiBold,
    fontSize: 14.5,
    lineHeight: 19,
    color: look.navy,
  },
  no: {
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
  },
  noText: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 19,
    color: '#fff',
  },
  pressed: {
    opacity: 0.6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 14,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    height: 128,
    borderRadius: 24,
    padding: 14,
    overflow: 'hidden',
  },
  tileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  tileName: {
    flexShrink: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
  },
  chip: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.7)',
    justifyContent: 'center',
  },
  chipShort: {
    backgroundColor: colors.red,
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 11.5,
    lineHeight: 15,
  },
  pRow: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 1,
  },
  p: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  pSmall: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
  },
  bar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.7)',
    marginTop: 8,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
    opacity: 0.75,
  },
  foot: {
    marginTop: 16,
    textAlign: 'center',
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
