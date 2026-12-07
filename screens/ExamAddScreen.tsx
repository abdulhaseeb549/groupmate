import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { LookButton } from '../components/projects/LookButton';
import { LookSheet } from '../components/projects/LookSheet';
import { PressScale } from '../components/home/homeMotion';
import { card, CircleButton, DateTile, ErrorLine, F, Glyph, Label, Seg, Sparkle, tint } from '../components/agent/parts';
import { useNavigation } from '../state/NavigationProvider';
import { deleteExam, ExamDraft, fetchSubjects, fetchSubjectSource, loadExamDraft, saveExam, Subject, SubjectSource } from '../state/exams';
import { clock12, monthShort, parseYmd, planExam } from '../state/studyAgent';
import { addDaysYmd, daysUntil, ymd } from '../state/deadlines';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors, look } from '../theme';
import { StatusScrim } from '../components/StatusScrim';

const MINUTES = [
  { value: 20, label: '20 min', spoken: '20 minutes' },
  { value: 30, label: '30 min', spoken: '30 minutes' },
  { value: 45, label: '45 min', spoken: '45 minutes' },
  { value: 60, label: '1 hour', spoken: '1 hour' },
];
const TIMES = ['08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '15:00'];
const DAYS_AHEAD = 120;
const LONG_DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type Props = { examId?: string; draft?: boolean };

/**
 * Board AExamAdd: subject, day and time, the units it covers (from the
 * subject's syllabus), study minutes a day, then "Build my plan": the exam
 * is saved and the agent plans it (AExamPlan). Nothing is planned until the
 * student adds the plan there.
 */
export function ExamAddScreen({ examId, draft }: Props) {
  const insets = useSafeAreaInsets();
  const { closeAgent, replaceAgent } = useNavigation();
  const today = useMemo(() => new Date(), []);
  const [subjects, setSubjects] = useState<Subject[] | null>(null);
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [typedSubject, setTypedSubject] = useState('');
  const [source, setSource] = useState<SubjectSource | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [examOn, setExamOn] = useState(addDaysYmd(ymd(today), 7));
  const [examTime, setExamTime] = useState<string | null>('09:00');
  const [minutes, setMinutes] = useState(30);
  const [whenOpen, setWhenOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // An exam this screen saved: reused on a second try, deleted if the student walks away.
  const savedId = useRef<string | null>(examId ?? null);
  const ownsDraft = useRef<boolean>(!!draft);
  const restoredUnits = useRef<string[] | null>(null);

  function close() {
    if (busy) return;
    if (ownsDraft.current && savedId.current) void deleteExam(savedId.current);
    closeAgent();
  }
  useHardwareBackHandler(close);

  // Subjects, and the exam being changed.
  useEffect(() => {
    let alive = true;
    (async () => {
      const list = await fetchSubjects().catch(() => [] as Subject[]);
      const existing = examId ? await loadExamDraft(examId) : null;
      if (!alive) return;
      setSubjects(list);
      if (existing) {
        setExamOn(existing.examOn);
        setExamTime(existing.examTime);
        setMinutes(existing.minutesPerDay);
        restoredUnits.current = existing.unitIds;
        if (existing.subjectId) setSubjectId(existing.subjectId);
        else setTypedSubject(existing.subjectName);
      } else if (list.length) {
        setSubjectId(list[0].id);
      }
    })();
    return () => {
      alive = false;
    };
  }, [examId]);

  // The picked subject's units, all on until tapped.
  useEffect(() => {
    if (!subjectId) {
      setSource(null);
      setUnitIds([]);
      return;
    }
    let alive = true;
    setSourceLoading(true);
    fetchSubjectSource(subjectId)
      .then((s) => {
        if (!alive) return;
        setSource(s);
        const keep = restoredUnits.current;
        restoredUnits.current = null;
        setUnitIds(keep ? s.units.filter((u) => keep.includes(u.id)).map((u) => u.id) : s.units.map((u) => u.id));
      })
      .catch(() => alive && setSource({ title: 'Syllabus', units: [] }))
      .finally(() => alive && setSourceLoading(false));
    return () => {
      alive = false;
    };
  }, [subjectId]);

  const subject = subjects?.find((s) => s.id === subjectId) ?? null;
  const subjectName = subject?.name ?? typedSubject.trim();
  const away = daysUntil(examOn, today);
  const examDate = parseYmd(examOn);
  const canBuild = !!subjectName && away > 0 && !busy;

  async function build() {
    if (!canBuild) return;
    setBusy(true);
    setError(null);
    const d: ExamDraft = {
      subjectId,
      subjectName,
      examOn,
      examTime,
      unitIds: source ? unitIds : [],
      minutesPerDay: minutes,
    };
    const saved = await saveExam(d, savedId.current);
    if (saved.examId && !savedId.current) {
      savedId.current = saved.examId;
      ownsDraft.current = true;
    }
    if (saved.error || !saved.examId) {
      setBusy(false);
      setError(saved.error ?? "Couldn't save the exam. Try again.");
      return;
    }
    const { plan, error: planError } = await planExam(saved.examId);
    setBusy(false);
    if (!plan) {
      setError(planError?.message ?? "Couldn't make a plan. Try again.");
      return;
    }
    replaceAgent({ name: 'examPlan', plan, draftExamId: ownsDraft.current ? saved.examId : undefined });
  }

  return (
    <KeyboardAvoider style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.pad, { paddingTop: insets.top + 20, paddingBottom: 130 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topb}>
          <CircleButton label="Close" onPress={close}>
            <Glyph name="close" size={20} strokeWidth={2.2} />
          </CircleButton>
        </View>
        <Text style={styles.h} accessibilityRole="header">
          {examId && !draft ? 'Change the exam' : 'Add an exam'}
        </Text>

        <Label>Subject</Label>
        {subjects === null ? (
          <ActivityIndicator color={colors.muted} style={styles.loading} />
        ) : subjects.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
            {subjects.map((s) => {
              const on = s.id === subjectId;
              return (
                <PressScale
                  key={s.id}
                  onPress={() => setSubjectId(s.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  accessibilityLabel={s.name}
                  style={[styles.sc, on && styles.scOn]}
                >
                  <Text style={[styles.scText, on && styles.scTextOn]}>{s.name}</Text>
                </PressScale>
              );
            })}
          </ScrollView>
        ) : (
          <TextInput
            value={typedSubject}
            onChangeText={setTypedSubject}
            placeholder="Maths, DBMS…"
            placeholderTextColor={look.soft}
            style={styles.field}
            maxLength={80}
            accessibilityLabel="Subject"
          />
        )}

        <Label>When</Label>
        <PressScale
          onPress={() => setWhenOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${LONG_DAY[examDate.getDay()]} ${examDate.getDate()} ${monthShort(examOn)}${examTime ? `, ${clock12(examTime)}` : ''}. Change`}
          style={[card, styles.when]}
        >
          <DateTile top={monthShort(examOn).toUpperCase()} day={examDate.getDate()} bg={colors.redSoft} ink={colors.redText} size={48} daySize={19} />
          <View style={styles.whenText}>
            <Text style={styles.whenTitle}>
              {LONG_DAY[examDate.getDay()]}
              {examTime ? `, ${clock12(examTime)}` : ''}
            </Text>
            <Text style={styles.whenSub}>{away === 1 ? 'Tomorrow' : `${away} days away`}</Text>
          </View>
          <Glyph name="chevron" size={18} color={tint.chevron} strokeWidth={2.2} />
        </PressScale>

        {subjectId ? (
          <>
            <Label>What&apos;s in it</Label>
            <View style={[card, styles.source]}>
              <View style={styles.sourceRow}>
                <View style={styles.fileTile}>
                  <Glyph name="file" size={21} color={colors.red} strokeWidth={1.9} />
                </View>
                <View style={styles.whenText}>
                  <Text style={styles.sourceTitle} numberOfLines={1}>
                    {source?.title ?? 'Syllabus'}
                  </Text>
                  <Text style={styles.sourceSub}>
                    {sourceLoading
                      ? ' '
                      : source && source.units.length
                        ? `From Study · ${source.units.length} ${source.units.length === 1 ? 'unit' : 'units'} found`
                        : 'No units yet'}
                  </Text>
                </View>
              </View>
              {source && source.units.length ? (
                <View style={styles.units}>
                  {source.units.map((u, i) => {
                    const on = unitIds.includes(u.id);
                    return (
                      <PressScale
                        key={u.id}
                        onPress={() => setUnitIds((ids) => (on ? ids.filter((x) => x !== u.id) : [...ids, u.id]))}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={u.title}
                        style={[styles.pk, !on && styles.pkOff]}
                      >
                        {on ? <Glyph name="check" size={13} color={look.lavenderInk} strokeWidth={3} /> : null}
                        <Text style={[styles.pkText, !on && styles.pkTextOff]}>{unitName(u.title, i)}</Text>
                      </PressScale>
                    );
                  })}
                </View>
              ) : null}
            </View>
          </>
        ) : null}

        <Label>Study time a day</Label>
        <Seg options={MINUTES} value={minutes} onChange={setMinutes} label="Study time a day" />
      </ScrollView>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', colors.bg]}
        locations={[0, 0.7]}
        style={[styles.fade, { height: 120 + insets.bottom }]}
      />
      <View style={[styles.bottom, { bottom: 26 + insets.bottom }]}>
        {error ? <ErrorLine text={error} style={styles.error} /> : null}
        <LookButton
          label="Build my plan"
          onPress={() => void build()}
          disabled={!canBuild && !busy}
          loading={busy}
          leading={busy ? null : <Sparkle size={18} />}
        />
      </View>

      <WhenSheet
        visible={whenOpen}
        today={today}
        examOn={examOn}
        examTime={examTime}
        onDay={setExamOn}
        onTime={setExamTime}
        onClose={() => setWhenOpen(false)}
      />
    </KeyboardAvoider>
  );
}

/** "Unit 1" from "Unit 1 Limits"; a unit without a number gets its place. */
function unitName(title: string, index: number): string {
  const m = /^(unit|module|chapter)\s*(\d+)/i.exec(title.trim());
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}`;
  return title.length <= 18 ? title : `Unit ${index + 1}`;
}

function WhenSheet({
  visible,
  today,
  examOn,
  examTime,
  onDay,
  onTime,
  onClose,
}: {
  visible: boolean;
  today: Date;
  examOn: string;
  examTime: string | null;
  onDay: (d: string) => void;
  onTime: (t: string | null) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDaysYmd(ymd(today), i + 1)), [today]);
  const at = Math.max(0, days.indexOf(examOn) - 1);
  return (
    <LookSheet visible={visible} onClose={onClose} accessibilityLabel="When">
      <View style={[styles.sheetPad, { paddingBottom: Math.max(insets.bottom, 0) + 24 }]}>
        <Text style={styles.sheetH} accessibilityRole="header">
          When
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleedBoth}
          contentContainerStyle={styles.strip}
          contentOffset={{ x: at * 62, y: 0 }}
        >
          {days.map((d) => {
            const on = d === examOn;
            const date = parseYmd(d);
            return (
              <PressScale
                key={d}
                to={0.94}
                onPress={() => onDay(d)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, checked: on }}
                accessibilityLabel={`${LONG_DAY[date.getDay()]} ${date.getDate()} ${monthShort(d)}`}
                style={[styles.day, on && styles.dayOn]}
              >
                <Text style={[styles.dayTop, on && styles.onText]}>{LONG_DAY[date.getDay()].slice(0, 3)}</Text>
                <Text style={[styles.dayNum, on && styles.onText]}>{date.getDate()}</Text>
                <Text style={[styles.dayTop, on && styles.onText]}>{monthShort(d)}</Text>
              </PressScale>
            );
          })}
        </ScrollView>
        <View style={styles.times}>
          {[null, ...TIMES].map((t) => {
            const on = t === examTime;
            const label = t ? clock12(t) : 'Any time';
            return (
              <PressScale
                key={t ?? 'any'}
                onPress={() => onTime(t)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, checked: on }}
                accessibilityLabel={label}
                style={[styles.sc, on && styles.scOn]}
              >
                <Text style={[styles.scText, on && styles.scTextOn]}>{label}</Text>
              </PressScale>
            );
          })}
        </View>
        <LookButton label="Done" onPress={onClose} style={styles.sheetDone} />
      </View>
    </LookSheet>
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
  topb: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  h: {
    fontFamily: F.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
    marginTop: 12,
  },
  loading: {
    alignSelf: 'flex-start',
    height: 44,
  },
  // Room under the chips for the picked one's shadow, given back below.
  bleed: {
    marginRight: -20,
    marginBottom: -16,
  },
  bleedBoth: {
    marginHorizontal: -20,
  },
  chips: {
    gap: 8,
    paddingRight: 20,
    paddingTop: 2,
    paddingBottom: 18,
  },
  sc: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scOn: {
    backgroundColor: look.navy,
    boxShadow: '0 8px 16px rgba(30,34,87,0.22)',
  },
  scText: {
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  scTextOn: {
    color: '#fff',
  },
  field: {
    height: 52,
    borderRadius: 18,
    backgroundColor: look.field,
    paddingHorizontal: 16,
    fontFamily: F.medium,
    fontSize: 15,
    color: colors.ink,
  },
  when: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  whenText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  whenTitle: {
    fontFamily: F.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  whenSub: {
    fontFamily: F.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  source: {
    padding: 12,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fileTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceTitle: {
    fontFamily: F.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  sourceSub: {
    fontFamily: F.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  units: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  pk: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: look.lavender,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pkOff: {
    backgroundColor: look.field,
  },
  pkText: {
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 19,
    color: look.lavenderInk,
  },
  pkTextOff: {
    color: look.soft,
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
  error: {
    marginBottom: 10,
    textAlign: 'center',
  },
  sheetPad: {
    paddingHorizontal: 20,
  },
  sheetH: {
    fontFamily: F.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  strip: {
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  day: {
    width: 54,
    height: 76,
    borderRadius: 18,
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayOn: {
    backgroundColor: look.navy,
    boxShadow: '0 8px 16px rgba(30,34,87,0.22)',
  },
  dayTop: {
    fontFamily: F.regular,
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
  },
  dayNum: {
    fontFamily: F.medium,
    fontSize: 18,
    lineHeight: 22,
    color: colors.ink,
  },
  onText: {
    color: '#fff',
  },
  times: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sheetDone: {
    marginTop: 22,
  },
});
