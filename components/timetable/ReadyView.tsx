import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CornerHalo, ErrorLine, font, Glyph, GlyphName, MainButton, Sparkle, Switch } from '../calendar/parts';
import { DEFAULT_PREFS, loadStudyPrefs, saveStudyPrefs, StudyPrefs, TtSummary } from '../../state/timetable';
import { colors, look } from '../../theme';
import { useScrollScrim } from '../StatusScrim';

type Props = {
  summary: TtSummary;
  onOpenDay: () => void;
};

type ToggleKey = 'classReminders' | 'planFreeHours' | 'trackAttendance' | 'morningPlan';

const ROWS: { key: ToggleKey; label: string; glyph: GlyphName; tile: string; stroke: string }[] = [
  { key: 'classReminders', label: 'Class reminders', glyph: 'bell', tile: look.lavender, stroke: '#5A5FD6' },
  { key: 'planFreeHours', label: 'Plan study in free hours', glyph: 'book', tile: look.mintPale, stroke: look.mintInk },
  { key: 'trackAttendance', label: 'Track attendance', glyph: 'checkCircle', tile: look.peach, stroke: look.peachInk },
  { key: 'morningPlan', label: 'Morning plan', glyph: 'sun', tile: look.butter, stroke: '#9A6400' },
];

/**
 * Board AReady: the week is saved. Three numbers, and what GroupMate will
 * do with it; each switch saves to study_prefs as it is flipped.
 */
export function ReadyView({ summary, onOpenDay }: Props) {
  const insets = useSafeAreaInsets();
  const scrim = useScrollScrim();
  const [prefs, setPrefs] = useState<StudyPrefs>(DEFAULT_PREFS);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadStudyPrefs()
      .then((p) => alive && setPrefs(p))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  async function flip(key: ToggleKey, value: boolean) {
    setError(null);
    setPrefs((p) => ({ ...p, [key]: value }));
    const { error: e } = await saveStudyPrefs({ [key]: value });
    if (e) {
      setPrefs((p) => ({ ...p, [key]: !value }));
      setError(e);
    }
  }

  const hours = Number.isInteger(summary.freeHoursPerWeek) ? String(summary.freeHoursPerWeek) : summary.freeHoursPerWeek.toFixed(1);

  return (
    <View style={styles.screen}>
      <CornerHalo size={260} color={look.periwinkle} opacity={[0.1, 0.1]} style={{ right: -90, top: -80 }} />
      <ScrollView {...scrim.scroll} contentContainerStyle={[styles.pad, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 120 }]}>
        <View style={styles.badge}>
          <Sparkle size={28} />
        </View>
        <Text style={styles.h1} accessibilityRole="header">
          Your term{'\n'}is set
        </Text>

        <View style={styles.stats}>
          <Stat value={String(summary.classesPerWeek)} label="classes/week" bg={look.lavender} ink={look.lavenderInk} />
          <Stat value={hours} label="free hours" bg={look.mintPale} ink={look.mintInk} />
          <Stat value={String(summary.subjects)} label="subjects" bg={look.butter} ink={look.butterInk} />
        </View>

        <Text style={styles.lab}>GroupMate will</Text>
        <View style={styles.card}>
          {ROWS.map((r, i) => (
            <View key={r.key} style={styles.row}>
              {i > 0 ? <View style={styles.divider} /> : null}
              <View style={[styles.tile, { backgroundColor: r.tile }]}>
                <Glyph name={r.glyph} size={20} color={r.stroke} />
              </View>
              <Text style={styles.rowText}>{r.label}</Text>
              {r.key === 'classReminders' ? <Text style={styles.value}>{prefs.classReminderMinutes} min</Text> : null}
              {r.key === 'morningPlan' ? <Text style={styles.value}>7:00 AM</Text> : null}
              <Switch value={prefs[r.key]} onChange={(v) => flip(r.key, v)} label={r.label} />
            </View>
          ))}
        </View>
        {error ? <ErrorLine text={error} style={styles.error} /> : null}
      </ScrollView>
      {scrim.node}
      <View style={[styles.bottom, { bottom: insets.bottom + 26 }]}>
        <MainButton label="Open my day" onPress={onOpenDay} />
      </View>
    </View>
  );
}

function Stat({ value, label, bg, ink }: { value: string; label: string; bg: string; ink: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: bg }]} accessibilityLabel={`${value} ${label}`}>
      <Text style={[styles.statNum, { color: ink }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  pad: {
    paddingHorizontal: 20,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 20,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    boxShadow: '0 12px 22px rgba(30,34,87,0.25)',
  },
  h1: {
    marginTop: 18,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  stats: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  stat: {
    flex: 1,
    height: 84,
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 13,
    justifyContent: 'space-between',
  },
  statNum: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  statLabel: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.ink,
  },
  lab: {
    marginTop: 22,
    marginBottom: 10,
    marginHorizontal: 2,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 62,
    paddingLeft: 12,
    paddingRight: 14,
  },
  divider: {
    position: 'absolute',
    left: 64,
    right: 14,
    top: 0,
    height: 0.5,
    backgroundColor: look.hairline,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  value: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  error: {
    marginTop: 14,
  },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
});
