import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityActionEvent,
  Animated,
  Easing,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { PressScale, Rise, useReduceMotion } from '../home/homeMotion';
import { Pop } from '../intro/motion';
import { ErrorNote } from '../study/ui';
import { PdfReaderHost } from '../study/PdfReaderHost';
import { AddBook } from '../books/AddBook';
import { AboutYou, StudyTrack } from '../../state/aboutYou';
import { Book, BookKind, booksApi } from '../../state/books';
import {
  askNotifyPermission,
  DEFAULT_LEARN_REMINDER,
  LEARN_REMINDER_BODY,
  LEARN_REMINDER_TITLE,
  LearnReminder,
  loadLearnReminder,
  reminderTime,
  saveLearnReminder,
} from '../../state/learnReminder';
import {
  COURSE_LABEL,
  courseBody,
  courseYears,
  isMedCourse,
  loadMbbsSavedYears,
  markMbbsYearSaved,
  MbbsYear,
  MedCourse,
  mbbsTone,
  mbbsYearPhrase,
  nmcChunks,
  nmcSubject,
  nmcSubjectCode,
  nmcSubjectsForYear,
  nmcSyllabus,
} from '../../state/mbbs';
import { Subject, syllabusApi } from '../../state/syllabus';
import { useHardwareBackHandler } from '../../utils/hardwareBack';
import { colors, look } from '../../theme';
import {
  BottomZone,
  bottomRoom,
  ClipArt,
  font,
  HeadTitle,
  LaterLink,
  MIcon,
  MIconName,
  NavyTick,
  NotePage,
  PdfSheet,
  SectionHead,
  SetupButton,
  SetupHead,
  Sheet,
  ShelfCover,
  StudyArt,
  subjectIcon,
  tint,
} from './mbbsParts';

/**
 * The setup's steps in the new look (boards MAbout, MYear, MSyllabus,
 * LBooks, LSnap). SetupFlow (SetupScreens.tsx) moves between them; each
 * step only draws itself and says where to go.
 */

/* ------------------------------------------------------------------ */
/* MAbout: what are you studying                                       */
/* ------------------------------------------------------------------ */

type TrackTile = { id: StudyTrack; title: string; sub: string; icon: MIconName; top: string; bg: string; ink: string; lip: string };

const TILES: TrackTile[] = [
  { id: 'mbbs', title: 'MBBS', sub: 'Medical college', icon: 'steth', top: '#FFF1F6', bg: '#FDE6EF', ink: '#A33461', lip: '#E46A9A' },
  // His 9 Dec ask: BAMS and BHMS students get their own tile, year and syllabus.
  { id: 'bams', title: 'BAMS', sub: 'Ayurveda', icon: 'leaf', top: '#EEFAF3', bg: '#DDF3E8', ink: '#147A52', lip: '#20A875' },
  { id: 'bhms', title: 'BHMS', sub: 'Homoeopathy', icon: 'drop', top: '#EAF9F9', bg: '#DDF4F4', ink: '#127075', lip: '#1FA3A8' },
  { id: 'college', title: 'College', sub: 'Semester exams', icon: 'cap', top: '#F4F4FF', bg: look.lavender, ink: look.lavenderInk, lip: tint.periwinkle },
  { id: 'class11_12', title: 'Class 11–12', sub: 'Board exams', icon: 'book', top: '#FFF7DF', bg: look.butter, ink: look.sunInk, lip: look.sun },
  { id: 'neet_jee', title: 'NEET · JEE', sub: 'Entrance exams', icon: 'atom', top: '#EEF5FF', bg: look.sky, ink: look.skyInk, lip: '#4A86E0' },
];

/** The tile a saved track shows on: older 'neet' and 'jee' sit on "NEET · JEE". */
function tileOf(track: StudyTrack | null): StudyTrack | null {
  return track === 'neet' || track === 'jee' ? 'neet_jee' : track;
}

export function AboutStep({
  initial,
  stepsFor,
  nextLabel,
  courseOnly,
  onNext,
  onBack,
  onSkip,
}: {
  initial: AboutYou | null;
  /** How many steps the bar shows for a pick (MBBS, BAMS, BHMS 5; others 3; 0 = no bar). */
  stepsFor: (track: StudyTrack | null) => number;
  /** "Next", or "Save" where a pick ends here. */
  nextLabel?: (track: StudyTrack | null) => string;
  /** A new student's second page (StartScreen): only the course, and Next waits for a pick. */
  courseOnly?: boolean;
  onNext: (about: AboutYou) => void;
  /** The on-screen back (Settings: close). None on the first run. */
  onBack?: () => void;
  /** Android back here: skip the setup (first run) or close. */
  onSkip: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [track, setTrack] = useState<StudyTrack | null>(initial?.track ?? null);
  const [className, setClassName] = useState(isMedCourse(initial?.track) ? '' : initial?.className ?? '');
  useHardwareBackHandler(onBack ?? onSkip);

  const picked = tileOf(track);
  const needsClass = !courseOnly && picked !== null && !isMedCourse(picked);
  const total = stepsFor(track);

  function next() {
    if (isMedCourse(track)) {
      // The college and year carry over only within the same course.
      const same = initial?.track === track;
      onNext({ track, className: same ? initial.className : null, mbbsYear: same ? initial.mbbsYear ?? null : null });
      return;
    }
    onNext({ track, className: className.trim() || null, mbbsYear: null });
  }

  return (
    <KeyboardAvoider style={st.screen}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[st.grow, { paddingBottom: bottomRoom(insets.bottom, false) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SetupHead topInset={insets.top} step={1} total={total} onBack={onBack} bare={courseOnly} style={{ height: insets.top + 262 }}>
          <Rise>
            <HeadTitle style={st.titleGap}>{'What are you\nstudying?'}</HeadTitle>
          </Rise>
          <View style={st.aboutArt} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Rise delay={100}>
              <StudyArt />
            </Rise>
          </View>
        </SetupHead>

        <Sheet>
          <View style={st.opts} accessibilityRole="radiogroup" accessibilityLabel="What are you studying?">
            {TILES.map((t, i) => (
              <Pop key={t.id} delay={120 + i * 50} style={st.optCell}>
                <TrackOption
                  tile={t}
                  on={picked === t.id}
                  onPress={() => setTrack(picked === t.id ? null : t.id)}
                />
              </Pop>
            ))}
          </View>

          {needsClass ? (
            <Rise>
              <SectionHead title="Your class" style={st.classLab} />
              <ClassField value={className} onChangeText={setClassName} onSubmit={next} />
            </Rise>
          ) : null}
        </Sheet>
      </ScrollView>

      <BottomZone bottomInset={insets.bottom}>
        <SetupButton label={nextLabel ? nextLabel(track) : 'Next'} onPress={next} disabled={courseOnly && track === null} />
      </BottomZone>
    </KeyboardAvoider>
  );
}

/** .n-opt: 132 high (168 on the board, before BAMS and BHMS), a pastel gradient; picked = white with its colour lip and the navy tick. */
function TrackOption({ tile, on, onPress }: { tile: TrackTile; on: boolean; onPress: () => void }) {
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      t.setValue(on ? 1 : 0);
      return;
    }
    Animated.timing(t, { toValue: on ? 1 : 0, duration: 250, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: true }).start();
  }, [on, reduce, t]);

  return (
    <Animated.View style={{ transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }] }}>
      <PressScale
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityLabel={`${tile.title}, ${tile.sub}`}
        accessibilityState={{ checked: on }}
        style={[
          st.opt,
          on
            ? { boxShadow: `0 4px 0 ${tile.lip}, 0 14px 26px rgba(28,22,51,0.10), 0 0 0 0.5px rgba(17,17,17,0.05)` }
            : null,
        ]}
      >
        <LinearGradient colors={on ? ['#FFFFFF', '#FFFFFF'] : [tile.top, tile.bg]} style={st.optFill}>
          <View style={[st.optIcon, { backgroundColor: on ? tile.bg : 'rgba(255,255,255,0.85)' }]}>
            <MIcon name={tile.icon} size={22} color={tile.ink} strokeWidth={2} />
          </View>
          <View style={st.optWords}>
            <Text style={st.optTitle} numberOfLines={1}>
              {tile.title}
            </Text>
            <Text style={st.optSub} numberOfLines={1}>
              {tile.sub}
            </Text>
          </View>
          <Animated.View style={[st.optTick, { opacity: t, transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
            <NavyTick />
          </Animated.View>
        </LinearGradient>
      </PressScale>
    </Animated.View>
  );
}

/** .e-f: the class field (60 high, #F1EFF5, the people mark; white in a purple ring while typing). */
function ClassField({ value, onChangeText, onSubmit }: { value: string; onChangeText: (t: string) => void; onSubmit: () => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[st.field, focused && st.fieldFocused]}>
      <MIcon name="team" size={20} color={look.soft} strokeWidth={1.9} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="CSE 3B, Govt. Engineering College"
        placeholderTextColor={look.soft}
        selectionColor={colors.purple}
        accessibilityLabel="Your class"
        autoCapitalize="words"
        returnKeyType="next"
        maxLength={80}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={st.input}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* MYear: which year (a winding path)                                  */
/* ------------------------------------------------------------------ */

const ROAD_X = [58, 106, 58, 106, 82];
const ROW_H = 88;

/** pathbuild's smooth(): a Catmull-Rom line through the stops, as cubic curves. */
function smooth(pts: [number, number][], t = 1 / 6): string {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = i > 0 ? pts[i - 1] : pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i + 2 < pts.length ? pts[i + 2] : p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

/** Where each stop sits across: left, right, left… and the last one (intern) in the middle. */
function stopsX(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i === count - 1 ? ROAD_X[4] : ROAD_X[i % 4]));
}

/** The year path through `count` stops (MBBS and BHMS 5, BAMS 4). */
function roadFor(count: number): string {
  return smooth([[86, -50], ...stopsX(count).map((x, i): [number, number] => [x, 44 + i * ROW_H]), [66, count * ROW_H + 60]]);
}

export function YearStep({
  course,
  initialYear,
  initialCollege,
  steps = 5,
  onNext,
  onBack,
}: {
  course: MedCourse;
  initialYear: MbbsYear | null;
  initialCollege: string | null;
  /** How many steps the bar shows (0 = no bar: CourseSyllabus). */
  steps?: number;
  onNext: (year: MbbsYear, college: string | null) => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const years = courseYears(course);
  const [year, setYear] = useState<MbbsYear>(initialYear && years.some((y) => y.year === initialYear) ? initialYear : 1);
  const [college, setCollege] = useState(initialCollege ?? '');
  useHardwareBackHandler(onBack);
  // BAMS has 3 years and intern: the path is drawn for as many stops as there are.
  const roadH = years.length * ROW_H;
  const road = roadFor(years.length);

  return (
    <KeyboardAvoider style={st.screen}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[st.grow, { paddingBottom: bottomRoom(insets.bottom, false) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SetupHead topInset={insets.top} step={2} total={steps} onBack={onBack} style={{ paddingBottom: 52 }}>
          <Rise style={st.yearTitleRow}>
            <HeadTitle>Which year?</HeadTitle>
            <View style={st.glass}>
              <MIcon name={course === 'bams' ? 'leaf' : course === 'bhms' ? 'drop' : 'steth'} size={15} color="#FFFFFF" strokeWidth={2} />
              <Text style={st.glassText}>{COURSE_LABEL[course]}</Text>
            </View>
          </Rise>
        </SetupHead>

        <Sheet style={st.yearSheet}>
          <View style={[st.road, { height: roadH }]} accessibilityRole="radiogroup" accessibilityLabel="Which year?">
            <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Svg width={160} height={roadH} viewBox={`0 0 160 ${roadH}`}>
                <Path d={road} fill="none" stroke="#ECEBFF" strokeWidth={44} strokeLinecap="round" />
                <Path d={road} fill="none" stroke="#F5F4FF" strokeWidth={26} strokeLinecap="round" />
                <Path d={road} fill="none" stroke="#D9D8FA" strokeWidth={2.4} strokeLinecap="round" strokeDasharray="1 9" />
              </Svg>
              <LinearGradient colors={[colors.bg, 'rgba(250,249,247,0)']} style={st.roadFadeTop} />
              <LinearGradient colors={['rgba(250,249,247,0)', colors.bg]} style={st.roadFadeBottom} />
            </View>
            {years.map((y, i) => (
              <YearRow key={String(y.year)} index={i} x={stopsX(years.length)[i]} label={y.label} line={y.line} intern={y.year === 'intern'} on={year === y.year} onPress={() => setYear(y.year)} />
            ))}
          </View>

          <Rise delay={300}>
            <CollegeRow value={college} onChange={setCollege} />
          </Rise>
        </Sheet>
      </ScrollView>

      <BottomZone bottomInset={insets.bottom}>
        <SetupButton label="Next" onPress={() => onNext(year, college.trim() || null)} />
      </BottomZone>
    </KeyboardAvoider>
  );
}

/** .n-yr: a stop on the path and its label; picked = the yellow stop, the white card and the navy tick. */
function YearRow({ index, x, label, line, intern, on, onPress }: { index: number; x: number; label: string; line: string; intern: boolean; on: boolean; onPress: () => void }) {
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      t.setValue(on ? 1 : 0);
      return;
    }
    Animated.timing(t, { toValue: on ? 1 : 0, duration: 300, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: true }).start();
  }, [on, reduce, t]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${label}, ${line}`}
      accessibilityState={{ checked: on }}
      style={[st.yr, { top: index * ROW_H }]}
    >
      <Animated.View
        style={[
          st.stop,
          { left: x - 23 },
          on ? st.stopOn : null,
          { transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] }) }] },
        ]}
      >
        {intern ? (
          <MIcon name="cap" size={20} color={on ? look.navy : tint.periwinkle} strokeWidth={2} />
        ) : (
          <Text style={[st.stopNum, on && { color: look.navy }]}>{String(index + 1)}</Text>
        )}
      </Animated.View>
      <View style={st.yrLabWrap}>
        <View style={[st.yrLab, on && st.yrLabOn]}>
          <Text style={st.yrTitle}>{label}</Text>
          <Text style={st.yrLine}>{line}</Text>
          <Animated.View style={[st.yrTick, { opacity: t, transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
            <NavyTick />
          </Animated.View>
        </View>
      </View>
    </Pressable>
  );
}

/** .n-row "Your college": a row with a chevron; tapped, it becomes the field. */
function CollegeRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const icon = (
    <View style={[st.ri, { backgroundColor: look.lavender }]}>
      <MIcon name="team" size={19} color={look.lavenderInk} strokeWidth={2} />
    </View>
  );
  if (editing) {
    return (
      <View style={[st.card, st.row, st.rowEditing]}>
        {icon}
        <View style={st.rowWords}>
          <Text style={st.meta}>Your college</Text>
          <TextInput
            value={value}
            onChangeText={onChange}
            autoFocus
            placeholder="Govt. Medical College, Nagpur"
            placeholderTextColor={look.soft}
            selectionColor={colors.purple}
            accessibilityLabel="Your college"
            autoCapitalize="words"
            returnKeyType="done"
            maxLength={80}
            onSubmitEditing={() => setEditing(false)}
            onBlur={() => setEditing(false)}
            style={st.rowInput}
          />
        </View>
      </View>
    );
  }
  return (
    <PressScale
      onPress={() => setEditing(true)}
      accessibilityRole="button"
      accessibilityLabel={value ? `Your college, ${value}` : 'Add your college'}
      style={[st.card, st.row]}
    >
      {icon}
      <View style={st.rowWords}>
        <Text style={st.meta}>Your college</Text>
        <Text style={[st.rowTitle, !value && { color: look.soft }]} numberOfLines={1}>
          {value || 'Add your college'}
        </Text>
      </View>
      <MIcon name="chev" size={18} color="#B5B1C2" strokeWidth={2.2} />
    </PressScale>
  );
}

/* ------------------------------------------------------------------ */
/* MSyllabus: the year's NMC syllabus, saved on Next                   */
/* ------------------------------------------------------------------ */

const SHOWN_TOPICS = 5;

export function SyllabusStep({
  userId,
  course = 'mbbs',
  year,
  steps = 5,
  onNext,
  onBack,
  previewOpen,
}: {
  userId: string;
  /** MBBS (NMC), BAMS (NCISM) or BHMS (NCH). */
  course?: MedCourse;
  year: MbbsYear;
  /** How many steps the bar shows (0 = no bar: CourseSyllabus). */
  steps?: number;
  onNext: () => void;
  onBack: () => void;
  /** The web preview only: start with every topic shown. */
  previewOpen?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const subjects = useMemo(() => nmcSubjectsForYear(year, course), [year, course]);
  const chunks = useMemo(() => nmcChunks(year, 2, course), [year, course]);
  const [code, setCode] = useState(subjects[0]?.code ?? 'AN');
  const [open, setOpen] = useState(!!previewOpen);
  const [saved, setSaved] = useState<MbbsYear[] | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(0);
  const busy = progress !== null;
  useHardwareBackHandler(onBack, !busy);

  useEffect(() => {
    let alive = true;
    void loadMbbsSavedYears(userId, course).then((y) => alive && setSaved(y));
    return () => {
      alive = false;
    };
  }, [userId, course]);

  const subject = nmcSubject(code);
  const tone = mbbsTone({ code }) ?? { strong: tint.periwinkle, pale: look.lavender, ink: look.lavenderInk };
  const topics = subject ? (open ? subject.topics : subject.topics.slice(0, SHOWN_TOPICS)) : [];
  const more = subject ? subject.topics.length - SHOWN_TOPICS : 0;
  const many = subjects.length > 3;

  async function next() {
    if (busy) return;
    if (saved?.includes(year)) {
      onNext();
      return;
    }
    setError(null);
    setProgress(sent.current / chunks.length);
    // A big year goes in parts; a retry carries on from the part that failed.
    for (let i = sent.current; i < chunks.length; i++) {
      const out = await syllabusApi.save(nmcSyllabus(year, chunks[i], course));
      if (!out.ok) {
        setError(out.error);
        setProgress(null);
        return;
      }
      sent.current = i + 1;
      setProgress(sent.current / chunks.length);
    }
    await markMbbsYearSaved(userId, year, course);
    setSaved((y) => [...(y ?? []), year]);
    setProgress(null);
    onNext();
  }

  const tiles = subjects.map((sub, i) => {
    const tn = mbbsTone(sub) ?? tone;
    const on = sub.code === code;
    return (
      <Pop key={sub.code} delay={120 + Math.min(i, 4) * 50} style={many ? st.subCellScroll : st.subCell}>
        <PressScale
          onPress={() => {
            setCode(sub.code);
            setOpen(false);
          }}
          accessibilityRole="radio"
          accessibilityLabel={`${sub.name}, ${sub.topics.length} topics`}
          accessibilityState={{ checked: on }}
          style={[
            st.sub,
            {
              boxShadow: on
                ? `0 4px 0 ${tn.strong}, 0 16px 28px rgba(40,36,110,0.26), 0 0 0 2px ${tn.strong}`
                : `0 4px 0 ${tn.pale}, 0 14px 26px rgba(40,36,110,0.20)`,
            },
            on && st.subOn,
          ]}
        >
          <View style={[st.subIc, { backgroundColor: tn.pale }]}>
            <MIcon name={subjectIcon(sub.code)} size={17} color={tn.ink} strokeWidth={2} />
          </View>
          <View>
            <Text style={st.subNum}>
              {sub.topics.length}
              <Text style={st.subNumSmall}> topics</Text>
            </Text>
            <Text style={st.subName} numberOfLines={1}>
              {sub.short}
            </Text>
          </View>
        </PressScale>
      </Pop>
    );
  });

  return (
    <View style={st.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={[st.grow, { paddingBottom: bottomRoom(insets.bottom, false) + (error ? 70 : 0) }]} showsVerticalScrollIndicator={false}>
        <SetupHead topInset={insets.top} step={3} total={steps} onBack={busy ? undefined : onBack}>
          <View style={[st.clip, { top: insets.top + 62 }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Rise delay={100}>
              <ClipArt size={94} />
            </Rise>
          </View>
          <Rise>
            <Text style={st.eye}>{`${mbbsYearPhrase(year, course)} · ${courseBody(course)}`}</Text>
            <HeadTitle style={st.eyeGap}>Your syllabus</HeadTitle>
          </Rise>
          {many ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.subsScroll} contentContainerStyle={st.subsScrollIn}>
              <View style={st.subsRow} accessibilityRole="radiogroup" accessibilityLabel="Subjects">
                {tiles}
              </View>
            </ScrollView>
          ) : (
            <View style={[st.subsRow, st.subsGap]} accessibilityRole="radiogroup" accessibilityLabel="Subjects">
              {tiles}
            </View>
          )}
        </SetupHead>

        <Sheet>
          {subject ? (
            <Rise replayKey={code}>
              <SectionHead title={subject.name} count={`${subject.topics.length} topics`} />
              <View style={[st.card, st.clipCard]}>
                {topics.map((tp, i) => (
                  <View
                    key={tp.n}
                    style={st.tp}
                    accessible
                    accessibilityLabel={`${subject.code} ${tp.n}, ${tp.title}`}
                  >
                    {i > 0 ? <View style={st.tpLine} /> : null}
                    <View style={[st.code, { backgroundColor: tone.pale }]}>
                      <Text style={[st.codeLetters, { color: tone.ink }]}>{subject.code}</Text>
                      <Text style={[st.codeNum, { color: tone.ink }]}>{tp.n}</Text>
                    </View>
                    <Text style={st.tpTitle}>{tp.title}</Text>
                  </View>
                ))}
                {more > 0 ? (
                  <PressScale
                    onPress={() => setOpen((o) => !o)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    to={0.98}
                    style={st.more}
                  >
                    <Text style={st.moreText}>{open ? 'Fewer topics' : `${more} more topics`}</Text>
                    <View style={open ? st.chevUp : null}>
                      <MIcon name="chev" size={15} color={tint.action} strokeWidth={2.2} />
                    </View>
                  </PressScale>
                ) : null}
              </View>
            </Rise>
          ) : null}
        </Sheet>
      </ScrollView>

      <BottomZone bottomInset={insets.bottom}>
        {error ? <ErrorNote text={error} style={st.errorGap} /> : null}
        <SetupButton
          label={busy ? 'Saving your syllabus' : error ? 'Try again' : 'Next'}
          onPress={next}
          busy={busy}
          progress={progress}
          arrow={!error}
        />
      </BottomZone>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* LBooks: a shelf with a slot per subject, then handouts and notes    */
/* ------------------------------------------------------------------ */

type Adding = { subjectId: string | null; start?: 'pdf' | 'photos'; kind?: BookKind } | null;

/** "BD Chaurasia Vol 1" → { title: "BD Chaurasia", vol: "VOL 1" }. */
function splitVol(title: string): { title: string; vol: string | null } {
  const m = title.match(/[,\s]*\bvol(?:ume)?\.?\s*(\d+)\b/i);
  if (!m) return { title, vol: null };
  const rest = title.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
  return { title: rest || title, vol: `VOL ${m[1]}` };
}

export function BooksStep({
  course = 'mbbs',
  year,
  onNext,
  onBack,
}: {
  course?: MedCourse;
  year: MbbsYear;
  onNext: () => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [saved, setSaved] = useState<Subject[] | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [adding, setAdding] = useState<Adding>(null);
  useHardwareBackHandler(onBack, adding === null);

  const load = useCallback(async () => {
    const [sub, b] = await Promise.all([syllabusApi.subjects(), booksApi.list()]);
    setSaved(sub.ok ? sub.data : []);
    if (b.ok) setBooks(b.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const slots = nmcSubjectsForYear(year, course).map((n) => {
    const subject = saved?.find((x) => nmcSubjectCode(x) === n.code) ?? null;
    const book = subject ? books.find((b) => b.subjectId === subject.id) ?? null : null;
    return { n, subject, book, tone: mbbsTone({ code: n.code }) ?? { strong: tint.periwinkle, pale: look.lavender, ink: look.lavenderInk } };
  });
  const many = slots.length > 3;

  const shelf = (
    <View style={many ? { width: slots.length * SLOT_W + (slots.length - 1) * 14 + 8 } : null}>
      <View style={st.shelf}>
        {slots.map(({ n, subject, book, tone }) => (
          <View key={n.code} style={[st.slotCell, many && { width: SLOT_W, flex: undefined }]}>
            {book ? (
              <View style={st.slot} accessible accessibilityLabel={`${n.short}, ${book.title}, added`}>
                <Rise style={st.bookTilt}>
                  <ShelfCover pale={tone.pale} spine={tone.strong} ink={tone.ink} icon={subjectIcon(n.code)} vol={splitVol(book.title).vol} />
                </Rise>
                <View style={st.slotOk}>
                  <MIcon name="check" size={13} color="#FFFFFF" strokeWidth={3.2} />
                </View>
              </View>
            ) : (
              <PressScale
                onPress={() => setAdding({ subjectId: subject?.id ?? null })}
                accessibilityRole="button"
                accessibilityLabel={`Add a ${n.short} book`}
                containerStyle={st.slot}
                style={st.slotAdd}
              >
                <View style={st.slotPlus}>
                  <MIcon name="plus" size={20} color={tint.action} strokeWidth={2.4} />
                </View>
              </PressScale>
            )}
          </View>
        ))}
      </View>
      <View style={st.plank} />
      <View style={st.shelfLabels}>
        {slots.map(({ n, book }) => (
          <View key={n.code} style={[st.slotCell, many && { width: SLOT_W, flex: undefined }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Text style={st.shelfName} numberOfLines={1}>
              {n.short}
            </Text>
            <Text style={st.shelfMeta} numberOfLines={1}>
              {book ? splitVol(book.title).title : 'Add a book'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <View style={st.screen}>
      {adding ? null : <StatusBar style="light" />}
      <ScrollView contentContainerStyle={[st.grow, { paddingBottom: bottomRoom(insets.bottom, true) }]} showsVerticalScrollIndicator={false}>
        <SetupHead topInset={insets.top} step={4} total={5} onBack={onBack} style={{ paddingBottom: 54 }}>
          <Rise>
            <HeadTitle style={st.titleGap}>Add your books</HeadTitle>
          </Rise>
          {many ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.shelfScroll} contentContainerStyle={st.shelfScrollIn}>
              {shelf}
            </ScrollView>
          ) : (
            shelf
          )}
        </SetupHead>

        <Sheet>
          <SectionHead title="Handouts and notes" />
          <View style={st.duo}>
            <Rise delay={150} style={st.flex1}>
              <PressScale
                onPress={() => setAdding({ subjectId: null, start: 'pdf', kind: 'notes' })}
                accessibilityRole="button"
                accessibilityLabel="Upload a PDF. Handouts, past papers"
                style={st.duoTile}
              >
                <LinearGradient colors={['#E8F2FF', look.sky]} style={st.duoFill}>
                  <View style={[st.duoArt, { left: 16, top: 16, transform: [{ rotate: '-6deg' }] }]}>
                    <PdfSheet />
                  </View>
                  <View style={st.duoGo}>
                    <MIcon name="upRight" size={16} color={look.skyInk} strokeWidth={2.2} />
                  </View>
                  <Text style={st.duoTitle}>Upload a PDF</Text>
                  <Text style={st.duoMeta}>Handouts, past papers</Text>
                </LinearGradient>
              </PressScale>
            </Rise>
            <Rise delay={200} style={st.flex1}>
              <PressScale
                onPress={() => setAdding({ subjectId: null, start: 'photos', kind: 'notes' })}
                accessibilityRole="button"
                accessibilityLabel="Snap your notes. Class notes"
                style={st.duoTile}
              >
                <LinearGradient colors={['#FFF6DA', look.butter]} style={st.duoFill}>
                  <View style={[st.duoArt, st.duoPage, { left: 18, top: 14, transform: [{ rotate: '-7deg' }] }]}>
                    <NotePage seed={6} width={60} height={78} />
                  </View>
                  <View style={st.duoCam}>
                    <MIcon name="camera" size={17} color={look.navy} strokeWidth={2.2} />
                  </View>
                  <View style={st.duoGo}>
                    <MIcon name="upRight" size={16} color={look.sunInk} strokeWidth={2.2} />
                  </View>
                  <Text style={st.duoTitle}>Snap your notes</Text>
                  <Text style={st.duoMeta}>Class notes</Text>
                </LinearGradient>
              </PressScale>
            </Rise>
          </View>
        </Sheet>
      </ScrollView>

      <BottomZone bottomInset={insets.bottom}>
        <SetupButton label="Next" onPress={onNext} />
        <LaterLink label="Later" onPress={onNext} />
      </BottomZone>

      {adding ? (
        <AddBookPage
          adding={adding}
          subjects={saved ?? []}
          onClose={() => setAdding(null)}
          onDone={async () => {
            setAdding(null);
            await load();
          }}
        />
      ) : null}
    </View>
  );
}

const SLOT_W = 104;

/** The existing Add a book screen, full screen over the setup; back closes it (not while it reads). */
function AddBookPage({
  adding,
  subjects,
  onClose,
  onDone,
}: {
  adding: NonNullable<Adding>;
  subjects: Subject[];
  onClose: () => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  useHardwareBackHandler(onClose);
  const order = useMemo(() => subjects.map((x) => x.id), [subjects]);
  return (
    <View style={[StyleSheet.absoluteFill, st.screen]}>
      <StatusBar style="dark" />
      <AddBook
        topInset={insets.top}
        bottomInset={insets.bottom}
        subjects={subjects}
        subjectOrder={order}
        initialSubjectId={adding.subjectId}
        initialKind={adding.kind}
        start={adding.start}
        onBack={onClose}
        onDone={onDone}
      />
      {/* The on-phone PDF reader, while a PDF may be read (as BooksScreen does). */}
      <PdfReaderHost />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* LSnap: when classes end → the daily reminder                        */
/* ------------------------------------------------------------------ */

/** 12:00 PM to 10:00 PM in half hours. */
const TIMES = Array.from({ length: 21 }, (_, i) => 12 * 60 + i * 30);
const ROW = 36;
const WHEEL_H = 156;
const DAYS: { iso: number; short: string; long: string }[] = [
  { iso: 1, short: 'Mon', long: 'Monday' },
  { iso: 2, short: 'Tue', long: 'Tuesday' },
  { iso: 3, short: 'Wed', long: 'Wednesday' },
  { iso: 4, short: 'Thu', long: 'Thursday' },
  { iso: 5, short: 'Fri', long: 'Friday' },
  { iso: 6, short: 'Sat', long: 'Saturday' },
  { iso: 7, short: 'Sun', long: 'Sunday' },
];

function nearestTime(hour: number, minute: number): number {
  const m = hour * 60 + minute;
  let best = 0;
  TIMES.forEach((t, i) => {
    if (Math.abs(t - m) < Math.abs(TIMES[best] - m)) best = i;
  });
  return best;
}

const timeText = (i: number) => reminderTime(Math.floor(TIMES[i] / 60), TIMES[i] % 60);

export function ReminderStep({
  userId,
  mode,
  onDone,
  onBack,
}: {
  userId: string;
  /** 'setup': step 5 of 5, Turn on / Not now. 'settings': a page of its own, Save / Turn off. */
  mode: 'setup' | 'settings';
  onDone: () => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState<LearnReminder | null>(null);
  const [index, setIndex] = useState(nearestTime(DEFAULT_LEARN_REMINDER.hour, DEFAULT_LEARN_REMINDER.minute));
  const [days, setDays] = useState<number[]>(DEFAULT_LEARN_REMINDER.days);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useHardwareBackHandler(onBack, !busy);

  useEffect(() => {
    let alive = true;
    void loadLearnReminder(userId).then((p) => {
      if (!alive) return;
      const got = p ?? DEFAULT_LEARN_REMINDER;
      setPrefs(got);
      setIndex(nearestTime(got.hour, got.minute));
      if (got.days.length) setDays(got.days);
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  const wasOn = !!prefs?.on;
  const time = timeText(index);
  const chosen = (): LearnReminder => ({ on: true, hour: Math.floor(TIMES[index] / 60), minute: TIMES[index] % 60, days });

  async function turnOn() {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const perm = await askNotifyPermission();
    if (perm === 'denied') {
      setBusy(false);
      setNote('Notifications are off');
      return;
    }
    await saveLearnReminder(userId, chosen());
    setBusy(false);
    // The phone won't ask again: its own settings are the only switch (as on EAllow).
    if (perm === 'blocked') void Linking.openSettings().catch(() => {});
    onDone();
  }

  async function turnOff() {
    if (busy) return;
    setBusy(true);
    await saveLearnReminder(userId, { ...chosen(), on: false });
    setBusy(false);
    onDone();
  }

  const settings = mode === 'settings';

  return (
    <View style={st.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={[st.grow, { paddingBottom: bottomRoom(insets.bottom, true) + (note ? 60 : 0) }]} showsVerticalScrollIndicator={false}>
        <SetupHead
          topInset={insets.top}
          step={5}
          total={settings ? 0 : 5}
          onBack={busy ? undefined : onBack}
          style={{ height: insets.top + 250 }}
        >
          <Rise>
            <HeadTitle style={st.titleGap}>{'When do\nclasses end?'}</HeadTitle>
          </Rise>
          <View style={st.snapArt} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Rise delay={100} style={st.fill}>
              <View style={st.snapPage}>
                <NotePage seed={5} width={84} height={108} />
              </View>
              <View style={st.snapCam}>
                <MIcon name="camera" size={20} color={look.navy} strokeWidth={2.2} />
              </View>
              <View style={st.snapBell}>
                <MIcon name="bell" size={14} color={look.navy} strokeWidth={2.2} />
                <Text style={st.snapBellText}>{time}</Text>
              </View>
              <Svg width={150} height={128} viewBox="0 0 150 128" style={StyleSheet.absoluteFill}>
                <Path d="M18 94q0 6 6 6q-6 0-6 6q0-6-6-6q6 0 6-6z" fill="#FFFFFF" opacity={0.9} />
                <Path d="M140 7q0 5 5 5q-5 0-5 5q0-5-5-5q5 0 5-5z" fill={look.sun} />
              </Svg>
            </Rise>
          </View>
        </SetupHead>

        <Sheet>
          <Rise delay={120}>
            <TimeWheel index={index} onChange={setIndex} />
          </Rise>

          <SectionHead title="Days" style={st.daysLab} />
          <View style={st.days}>
            {DAYS.map((d) => {
              const on = days.includes(d.iso);
              return (
                <PressScale
                  key={d.iso}
                  onPress={() => setDays((all) => (on ? all.filter((x) => x !== d.iso) : [...all, d.iso].sort((a, b) => a - b)))}
                  accessibilityRole="checkbox"
                  accessibilityLabel={d.long}
                  accessibilityState={{ checked: on }}
                  to={0.94}
                  style={[st.day, on ? st.dayOn : st.dayOff]}
                >
                  <Text style={[st.dayText, on && st.dayTextOn]}>{d.short}</Text>
                </PressScale>
              );
            })}
          </View>

          <SectionHead title="Your reminder" style={st.daysLab} />
          <Rise delay={300}>
            <View style={st.notif} accessible accessibilityLabel={`Your reminder at ${time}: ${LEARN_REMINDER_TITLE} ${LEARN_REMINDER_BODY}`}>
              <View style={st.appIc}>
                <MIcon name="camera" size={19} color={look.sun} strokeWidth={2} />
              </View>
              <View style={st.notifWords}>
                <View style={st.notifTop}>
                  <Text style={st.meta}>CapBuddy</Text>
                  <Text style={st.meta}>{time}</Text>
                </View>
                <Text style={st.notifTitle}>{LEARN_REMINDER_TITLE}</Text>
                <Text style={st.notifBody}>{LEARN_REMINDER_BODY}</Text>
              </View>
            </View>
          </Rise>
        </Sheet>
      </ScrollView>

      <BottomZone bottomInset={insets.bottom}>
        {note ? <ErrorNote text={note} style={st.errorGap} /> : null}
        <SetupButton label={settings && wasOn ? 'Save' : 'Turn on'} onPress={turnOn} busy={busy} arrow={!(settings && wasOn)} />
        {settings && wasOn ? (
          <LaterLink label="Turn off" accessibilityLabel="Turn the reminder off" onPress={turnOff} />
        ) : (
          // The reminder starts on, so "Not now" during setup saves it off.
          <LaterLink label="Not now" onPress={settings ? onDone : turnOff} />
        )}
      </BottomZone>
    </View>
  );
}

/**
 * .n-wheel: the times scroll in a white card, the chosen one large in the
 * lavender band. One adjustable control for screen readers (swipe up/down).
 */
function TimeWheel({ index, onChange }: { index: number; onChange: (i: number) => void }) {
  const ref = useRef<ScrollView>(null);
  const [live, setLive] = useState(index);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placed = useRef(false);

  const go = useCallback((i: number, animated: boolean) => {
    const c = Math.max(0, Math.min(TIMES.length - 1, i));
    ref.current?.scrollTo({ y: c * ROW, animated });
    setLive(c);
    onChange(c);
  }, [onChange]);

  // A saved time read after the first paint: move to it once.
  useEffect(() => {
    if (index !== live) {
      ref.current?.scrollTo({ y: index * ROW, animated: false });
      setLive(index);
    }
    // Only when the parent's choice changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => () => {
    if (settle.current) clearTimeout(settle.current);
  }, []);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.max(0, Math.min(TIMES.length - 1, Math.round(e.nativeEvent.contentOffset.y / ROW)));
    if (i !== live) setLive(i);
    // Web has no momentum end: settle on the nearest time once it stops.
    if (Platform.OS === 'web') {
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => go(i, true), 140);
    }
  }

  function onEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.round(e.nativeEvent.contentOffset.y / ROW);
    go(i, true);
  }

  function onAction(e: AccessibilityActionEvent) {
    if (e.nativeEvent.actionName === 'increment') go(index + 1, true);
    if (e.nativeEvent.actionName === 'decrement') go(index - 1, true);
  }

  return (
    <View
      style={[st.card, st.wheel]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Classes end at"
      accessibilityValue={{ text: timeText(index) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
    >
      <View style={st.band} pointerEvents="none" />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={onScroll}
        onMomentumScrollEnd={onEnd}
        onLayout={() => {
          if (placed.current) return;
          placed.current = true;
          ref.current?.scrollTo({ y: index * ROW, animated: false });
        }}
        contentContainerStyle={{ paddingVertical: (WHEEL_H - ROW) / 2 }}
      >
        {TIMES.map((_, i) => {
          const d = Math.abs(i - live);
          // The outer times sit a little closer in, as on the board (34 then 28 apart).
          const pull = d >= 2 ? (i < live ? 8 : -8) : 0;
          return (
            <Pressable
              key={i}
              onPress={() => go(i, true)}
              style={[st.wheelRow, pull ? { transform: [{ translateY: pull }] } : null]}
              importantForAccessibility="no"
              accessibilityElementsHidden
            >
              <Text style={d === 0 ? st.wheelOn : d === 1 ? st.wheelNear : st.wheelFar}>{timeText(i)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  grow: { flexGrow: 1 },
  flex1: { flex: 1 },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  titleGap: { marginTop: 18 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    boxShadow: '0 8px 22px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  meta: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  errorGap: { marginBottom: 10 },

  // MAbout
  aboutArt: { position: 'absolute', right: 2, bottom: 26 },
  opts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  optCell: { width: '47.9%', flexGrow: 1 },
  // 132 (was 168): six tiles (MBBS, BAMS, BHMS, College, Class 11–12, NEET · JEE) fit above the button.
  opt: { height: 132, borderRadius: 24 },
  optFill: { flex: 1, borderRadius: 24, padding: 14, justifyContent: 'space-between' },
  optIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  optWords: { gap: 1 },
  optTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  optSub: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: tint.meta },
  optTick: { position: 'absolute', right: 12, top: 12 },
  classLab: { marginTop: 22 },
  field: {
    height: 60,
    borderRadius: 20,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 8,
  },
  fieldFocused: { backgroundColor: '#FFFFFF', boxShadow: '0 0 0 2px #6C4CE8, 0 10px 22px rgba(108,76,232,0.14)' },
  input: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    fontFamily: font.medium,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 0,
    outlineWidth: 0,
  },

  // MYear
  yearTitleRow: { marginTop: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  glass: {
    height: 32,
    paddingLeft: 9,
    paddingRight: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.18)',
    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  glassText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: '#FFFFFF' },
  yearSheet: { paddingTop: 16 },
  road: { height: 5 * ROW_H },
  roadFadeTop: { position: 'absolute', left: 0, width: 160, top: 0, height: 36 },
  roadFadeBottom: { position: 'absolute', left: 0, width: 160, bottom: 0, height: 36 },
  yr: { position: 'absolute', left: 0, right: 0, height: ROW_H },
  stop: {
    position: 'absolute',
    top: 21,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 6px 14px rgba(28,22,51,0.10), 0 0 0 0.5px rgba(17,17,17,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopOn: {
    backgroundColor: look.sun,
    boxShadow: '0 0 0 6px rgba(255,205,77,0.3), 0 10px 20px rgba(240,170,30,0.3)',
  },
  stopNum: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 20, color: tint.periwinkle, fontVariant: ['tabular-nums'] },
  yrLabWrap: { position: 'absolute', left: 146, right: 0, top: 0, bottom: 0, justifyContent: 'center' },
  yrLab: { minHeight: 62, borderRadius: 18, paddingVertical: 10, paddingLeft: 14, paddingRight: 44, justifyContent: 'center', gap: 2 },
  yrLabOn: { backgroundColor: '#FFFFFF', boxShadow: '0 10px 24px rgba(28,22,51,0.08), 0 0 0 0.5px rgba(17,17,17,0.06)' },
  yrTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  yrLine: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  yrTick: { position: 'absolute', right: 12, top: '50%', marginTop: -12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, paddingLeft: 10, paddingRight: 14, marginTop: 8 },
  rowEditing: { boxShadow: '0 0 0 2px #6C4CE8, 0 10px 22px rgba(108,76,232,0.14)' },
  ri: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowWords: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontFamily: font.medium, fontSize: 14.5, lineHeight: 20, color: colors.ink },
  rowInput: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.ink,
    paddingVertical: 0,
    height: 20,
    outlineWidth: 0,
  },

  // MSyllabus
  clip: { position: 'absolute', right: 20 },
  eye: { marginTop: 16, fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: '#FFFFFF' },
  eyeGap: { marginTop: 2 },
  subsGap: { marginTop: 24 },
  subsRow: { flexDirection: 'row', gap: 10 },
  subsScroll: { marginTop: 18, marginHorizontal: -20, marginBottom: -30 },
  subsScrollIn: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 30 },
  subCell: { flex: 1 },
  subCellScroll: { width: 110 },
  sub: { height: 110, borderRadius: 20, backgroundColor: '#FFFFFF', padding: 12, justifyContent: 'space-between' },
  subOn: { transform: [{ translateY: -2 }] },
  subIc: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  subNum: { fontFamily: font.semiBold, fontSize: 20, lineHeight: 24, letterSpacing: -0.3, color: colors.ink, fontVariant: ['tabular-nums'] },
  subNumSmall: { fontFamily: font.medium, fontSize: 12, letterSpacing: 0, color: colors.muted },
  subName: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: '#3C3A47' },
  clipCard: { overflow: 'hidden' },
  tp: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 7, paddingLeft: 9, paddingRight: 14 },
  tpLine: { position: 'absolute', left: 64, right: 14, top: 0, height: StyleSheet.hairlineWidth, backgroundColor: tint.hairline },
  code: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  codeLetters: { fontFamily: font.medium, fontSize: 12, lineHeight: 13, letterSpacing: 0.4, opacity: 0.8 },
  codeNum: { fontFamily: font.semiBold, fontSize: 15, lineHeight: 18, fontVariant: ['tabular-nums'] },
  tpTitle: { flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.ink },
  more: {
    height: 46,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tint.hairline,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  moreText: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: tint.action },
  chevUp: { transform: [{ rotate: '-90deg' }] },

  // LBooks
  shelfScroll: { marginHorizontal: -20 },
  shelfScrollIn: { paddingHorizontal: 20 },
  shelf: { flexDirection: 'row', gap: 14, marginTop: 22, paddingHorizontal: 4, height: 126, alignItems: 'flex-end' },
  slotCell: { flex: 1, alignItems: 'center' },
  slot: { height: 126, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bookTilt: { transform: [{ rotate: '-3deg' }], boxShadow: '0 10px 14px rgba(40,36,110,0.30)', borderRadius: 12 },
  slotOk: {
    position: 'absolute',
    right: 2,
    top: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.green,
    boxShadow: `0 0 0 3px ${tint.periwinkle}`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotAdd: {
    width: 86,
    height: 116,
    marginBottom: 5,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.62)',
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotPlus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 8px 16px rgba(40,36,110,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plank: {
    height: 12,
    borderRadius: 6,
    backgroundColor: tint.plank,
    boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.16), 0 10px 16px rgba(40,36,110,0.28)',
  },
  shelfLabels: { flexDirection: 'row', gap: 14, marginTop: 10, paddingHorizontal: 4 },
  shelfName: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: '#FFFFFF', textAlign: 'center' },
  shelfMeta: { fontFamily: font.regular, fontSize: 12, lineHeight: 15, color: '#FFFFFF', opacity: 0.85, textAlign: 'center' },
  duo: { flexDirection: 'row', gap: 12 },
  duoTile: { height: 172, borderRadius: 24 },
  duoFill: { flex: 1, borderRadius: 24, padding: 14, justifyContent: 'flex-end', overflow: 'hidden' },
  duoArt: { position: 'absolute' },
  duoPage: { borderRadius: 6, overflow: 'hidden', boxShadow: '0 10px 18px rgba(154,100,0,0.18)' },
  duoCam: {
    position: 'absolute',
    left: 62,
    top: 66,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: look.sun,
    boxShadow: '0 0 0 3px #FFF6DA, 0 6px 12px rgba(154,100,0,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  duoGo: {
    position: 'absolute',
    right: 12,
    top: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 4px 10px rgba(28,22,51,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  duoTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  duoMeta: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: tint.meta },

  // LSnap
  snapArt: { position: 'absolute', right: 22, bottom: 40, width: 150, height: 128 },
  snapPage: { position: 'absolute', right: 18, top: 8, borderRadius: 8, overflow: 'hidden', transform: [{ rotate: '7deg' }], boxShadow: '0 14px 22px rgba(40,36,110,0.30)' },
  snapCam: {
    position: 'absolute',
    right: 2,
    bottom: 0,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: look.sun,
    boxShadow: '0 0 0 4px rgba(255,255,255,0.25), 0 8px 16px rgba(40,36,110,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  snapBell: {
    position: 'absolute',
    left: 0,
    top: 34,
    height: 30,
    paddingLeft: 8,
    paddingRight: 10,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    boxShadow: '0 8px 16px rgba(40,36,110,0.25)',
  },
  snapBellText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.navy, fontVariant: ['tabular-nums'] },
  wheel: { height: WHEEL_H, overflow: 'hidden' },
  band: { position: 'absolute', left: 12, right: 12, top: (WHEEL_H - 48) / 2, height: 48, borderRadius: 16, backgroundColor: '#F1EFFF' },
  wheelRow: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  wheelOn: { fontFamily: font.semiBold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2, color: look.navy, fontVariant: ['tabular-nums'] },
  wheelNear: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: look.soft, fontVariant: ['tabular-nums'] },
  wheelFar: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: '#C9C5D4', fontVariant: ['tabular-nums'] },
  daysLab: { marginTop: 22 },
  days: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -3 },
  day: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: look.navy, boxShadow: '0 6px 12px rgba(30,34,87,0.16)' },
  dayOff: { backgroundColor: '#FFFFFF', boxShadow: `inset 0 0 0 1.5px ${tint.pastelBorder}` },
  dayText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: colors.muted },
  dayTextOn: { color: '#FFFFFF' },
  notif: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 14px 30px rgba(28,22,51,0.09), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  appIc: { width: 38, height: 38, borderRadius: 11, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' },
  notifWords: { flex: 1, minWidth: 0, gap: 1 },
  notifTop: { flexDirection: 'row', justifyContent: 'space-between' },
  notifTitle: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.ink },
  notifBody: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: '#3B3946' },
});

