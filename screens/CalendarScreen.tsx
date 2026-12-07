import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Rise } from '../components/home/homeMotion';
import { ErrorLine, font, Glyph, ink, RoundButton, subjectTones, UndoToast } from '../components/calendar/parts';
import { Timeline } from '../components/calendar/Timeline';
import { AddChoice, AddSheet, SessionForm, SnapCard } from '../components/calendar/AddSheet';
import { ClassSheet } from '../components/calendar/ClassSheet';
import { TodoSheet } from '../components/calendar/TodoSheet';
import { WeekView } from '../components/calendar/WeekView';
import { LookSegmented } from '../components/projects/LookSegmented';
import { ClassForm, ClassValues } from '../components/timetable/ClassForm';
import { TimetableSetupScreen } from './TimetableSetupScreen';
import { AttendanceScreen } from './AttendanceScreen';
import { useNavigation } from '../state/NavigationProvider';
import { DeadlinesContext } from '../state/deadlines';
import { AttendanceStatus, markClass } from '../state/attendance';
import { addOneClass } from '../state/timetable';
import {
  addDays,
  addStudySession,
  CalendarPage,
  CalItem,
  daysBetween,
  fetchCalendar,
  fetchSubjects,
  fromYmd,
  minutesOf,
  mondayOf,
  MONTH_LONG,
  removeStudySession,
  SubjectRow,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  ymd,
} from '../state/calendar';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { focusIsLive, startFocus } from '../state/focus';
import { addTodo, fetchTodos, removeTodo, setTodoDone, sortTodos, Todo } from '../state/todos';
import { colors, gradients, look } from '../theme';
import { StatusScrim } from '../components/StatusScrim';

type Page = 'day' | 'timetable' | 'attendance';

/**
 * Mount once beside the tabs, before AgentScreens: the calendar covers the
 * tabs while it is open, and the agent's screens (an exam opened from it)
 * still draw on top.
 */
export function CalendarOverlay() {
  const { calendarPage } = useNavigation();
  if (!calendarPage) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <CalendarScreen />
    </View>
  );
}

/**
 * The calendar and the pages it leads to (boards RCalendar, RCalAdd,
 * ASnap…AReady, ASubjects), drawn over the tabs while
 * `useNavigation().calendarPage` is set. Back walks this small stack, then
 * closes it.
 */
export function CalendarScreen() {
  const { calendarPage, closeCalendar } = useNavigation();
  const start = (calendarPage ?? 'day') as CalendarPage;
  const [stack, setStack] = useState<Page[]>([start === 'add' ? 'day' : start]);
  const [addOnOpen, setAddOnOpen] = useState(start === 'add');
  const [reloadKey, setReloadKey] = useState(0);

  // Opened again with another page while already open.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!calendarPage) return;
    setStack([calendarPage === 'add' ? 'day' : calendarPage]);
    setAddOnOpen(calendarPage === 'add');
  }, [calendarPage]);

  const push = (p: Page) => setStack((s) => [...s, p]);
  const back = useCallback(() => {
    if (stack.length > 1) setStack((s) => s.slice(0, -1));
    else closeCalendar();
  }, [stack.length, closeCalendar]);

  const top = stack[stack.length - 1];

  if (top === 'timetable') {
    return (
      <TimetableSetupScreen
        onClose={back}
        onDone={() => {
          setReloadKey((k) => k + 1);
          setStack(['day']);
        }}
      />
    );
  }
  if (top === 'attendance') {
    return <AttendanceScreen onBack={back} onSnap={() => setStack((s) => [...s.slice(0, -1), 'timetable'])} />;
  }
  return (
    <DayView
      reloadKey={reloadKey}
      addOnOpen={addOnOpen}
      onAddShown={() => setAddOnOpen(false)}
      onBack={back}
      onTimetable={() => push('timetable')}
      onAttendance={() => push('attendance')}
    />
  );
}

type DayProps = {
  reloadKey: number;
  addOnOpen: boolean;
  onAddShown: () => void;
  onBack: () => void;
  onTimetable: () => void;
  onAttendance: () => void;
};

const COUNTDOWN = {
  exam: { bg: colors.redSoft, ink: colors.redText },
  task: { bg: look.lavender, ink: look.lavenderInk },
  deadline: { bg: look.butter, ink: look.sunInk },
} as const;

function DayView({ reloadKey, addOnOpen, onAddShown, onBack, onTimetable, onAttendance }: DayProps) {
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const deadlines = useContext(DeadlinesContext);
  const [today, setToday] = useState(() => ymd(new Date()));
  const [nowMin, setNowMin] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const [selected, setSelected] = useState(today);
  const weekStart = mondayOf(selected);

  const [items, setItems] = useState<CalItem[] | null>(null);
  const [upcoming, setUpcoming] = useState<CalItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(addOnOpen);
  const [classItem, setClassItem] = useState<CalItem | null>(null);
  const [classForm, setClassForm] = useState(false);
  const [sessionForm, setSessionForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  // Boards PlanDay / PlanWeek: the switch in the top bar.
  const [view, setView] = useState<'day' | 'week'>('day');
  const [todos, setTodos] = useState<Todo[]>([]);
  const [todoSheet, setTodoSheet] = useState<{ todo: Todo | null } | null>(null);

  useHardwareBackHandler(() => {
    if (view === 'week') setView('day');
    else onBack();
  });

  useEffect(() => {
    if (addOnOpen) onAddShown();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The clock moves the "now" dot; midnight moves today.
  useEffect(() => {
    const t = setInterval(() => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
      setToday(ymd(d));
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  const loadWeek = useCallback(async () => {
    setError(null);
    const res = await fetchCalendar(weekStart, addDays(weekStart, 6));
    if (res.error || !res.items) return setError(res.error ?? 'Could not load your calendar.');
    setItems(res.items);
  }, [weekStart]);

  const loadAhead = useCallback(async () => {
    const res = await fetchCalendar(today, addDays(today, 61));
    if (res.items) setUpcoming(res.items);
  }, [today]);

  // The week's to-dos; if they can't be read, the calendar still shows (without them).
  const loadTodos = useCallback(async () => {
    const res = await fetchTodos(weekStart, addDays(weekStart, 6));
    if (res.todos) setTodos(res.todos);
  }, [weekStart]);

  useEffect(() => {
    setItems(null);
    loadWeek();
    loadTodos();
  }, [loadWeek, loadTodos, reloadKey]);

  useEffect(() => {
    loadAhead();
    fetchSubjects()
      .then(setSubjects)
      .catch(() => setSubjects([]));
  }, [loadAhead, reloadKey]);

  // A deadline added through the shared Add-a-deadline flow shows up here.
  const wasAdding = useRef(nav.addDeadlineOpen);
  useEffect(() => {
    if (wasAdding.current && !nav.addDeadlineOpen) {
      loadWeek();
      loadAhead();
    }
    wasAdding.current = nav.addDeadlineOpen;
  }, [nav.addDeadlineOpen, loadWeek, loadAhead]);

  // An exam added or planned in the agent's screens over this one.
  const agentOpen = nav.agentRoutes.length > 0;
  const wasAgent = useRef(agentOpen);
  useEffect(() => {
    if (wasAgent.current && !agentOpen) {
      loadWeek();
      loadAhead();
    }
    wasAgent.current = agentOpen;
  }, [agentOpen, loadWeek, loadAhead]);

  const toneFor = useMemo(() => subjectTones(subjects ?? []), [subjects]);
  const dayItems = useMemo(() => (items ?? []).filter((i) => i.onDate === selected), [items, selected]);
  const dayTodos = useMemo(() => todos.filter((t) => t.dueOn === selected), [todos, selected]);

  const countdowns = useMemo(
    () =>
      upcoming
        .filter((i) => (i.kind === 'exam' || i.kind === 'deadline' || i.kind === 'task') && i.onDate > today && i.status !== 'done')
        .slice(0, 3),
    [upcoming, today]
  );

  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const dotFor = (d: string): string | null => {
    const its = (items ?? []).filter((i) => i.onDate === d && i.status !== 'done');
    if (its.some((i) => i.kind === 'exam')) return colors.red;
    if (its.some((i) => i.kind === 'deadline' || i.kind === 'task')) return colors.amber;
    return null;
  };

  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -50) setSelected((s) => addDays(s, 7));
        else if (g.dx > 50) setSelected((s) => addDays(s, -7));
      },
    })
  ).current;
  // The week list moves a week the same way.
  const weekSwipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -60) setSelected((s) => addDays(s, 7));
        else if (g.dx > 60) setSelected((s) => addDays(s, -7));
      },
    })
  ).current;

  // --- actions -------------------------------------------------------------

  function pick(choice: AddChoice) {
    setAddOpen(false);
    setFormError(null);
    if (choice === 'timetable') onTimetable();
    else if (choice === 'deadline') nav.openAddDeadline();
    else if (choice === 'exam') nav.openAgent({ name: 'examAdd' });
    else if (choice === 'class') setClassForm(true);
    else if (choice === 'todo') setTodoSheet({ todo: null });
    else setSessionForm(true);
  }

  const putTodo = (t: Todo) => setTodos((all) => sortTodos([...all.filter((x) => x.id !== t.id), t]));
  const dropTodo = (id: string) => setTodos((all) => all.filter((x) => x.id !== id));

  async function toggleTodo(t: Todo) {
    const done = !t.doneAt;
    const before = t.doneAt;
    putTodo({ ...t, doneAt: done ? new Date().toISOString() : null });
    const { error: e } = await setTodoDone(t.id, done);
    if (e) {
      putTodo({ ...t, doneAt: before });
      return setToast({ text: e });
    }
    if (done) {
      setToast({
        text: `${t.title} · done`,
        undo: async () => {
          setToast(null);
          putTodo({ ...t, doneAt: before });
          await setTodoDone(t.id, false);
        },
      });
    }
  }

  function todoSaved(t: Todo, isNew: boolean) {
    setTodoSheet(null);
    const inWeek = t.dueOn >= weekStart && t.dueOn <= addDays(weekStart, 6);
    if (inWeek) putTodo(t);
    else dropTodo(t.id);
    if (view === 'day' || !inWeek) setSelected(t.dueOn);
    if (!isNew) return;
    setToast({
      text: 'To-do added',
      undo: async () => {
        setToast(null);
        dropTodo(t.id);
        await removeTodo(t.id);
      },
    });
  }

  function todoDeleted(t: Todo) {
    setTodoSheet(null);
    dropTodo(t.id);
    setToast({
      text: 'To-do deleted',
      undo: async () => {
        setToast(null);
        const { todo: back } = await addTodo({ title: t.title, dueOn: t.dueOn, dueAt: t.dueAt, subjectId: t.subjectId, remindAt: t.remindAt });
        if (back) {
          if (t.doneAt) await setTodoDone(back.id, true);
          putTodo({ ...back, doneAt: t.doneAt });
        }
      },
    });
  }

  async function saveClass(v: ClassValues) {
    setSaving(true);
    setFormError(null);
    const { error: e } = await addOneClass({ name: v.name, weekday: v.weekday, start: v.start, end: v.end, room: v.room || null, kind: v.kind });
    setSaving(false);
    if (e) return setFormError(e);
    setClassForm(false);
    setToast({ text: `${v.name} added` });
    loadWeek();
    fetchSubjects().then(setSubjects).catch(() => {});
  }

  async function saveSession(s: { title: string; plannedOn: string; startsAt: string; minutes: number }) {
    setSaving(true);
    setFormError(null);
    const { id, error: e } = await addStudySession(s);
    setSaving(false);
    if (e || !id) return setFormError(e ?? 'Could not add that.');
    setSessionForm(false);
    setSelected(s.plannedOn);
    loadWeek();
    setToast({
      text: 'Study session added',
      undo: async () => {
        setToast(null);
        await removeStudySession(id);
        loadWeek();
      },
    });
  }

  async function mark(item: CalItem, status: AttendanceStatus) {
    if (!item.subjectId) return;
    const before = item.status as AttendanceStatus | null;
    const c = { subjectId: item.subjectId, slotId: item.id, classOn: item.onDate, startsAt: item.startsAt };
    const set = (st: string | null) =>
      setItems((all) => (all ?? []).map((i) => (i.kind === 'class' && i.id === item.id && i.onDate === item.onDate ? { ...i, status: st } : i)));
    setClassItem(null);
    set(status);
    const { error: e } = await markClass(c, status);
    if (e) {
      set(before);
      setToast({ text: e });
      return;
    }
    const word = status === 'present' ? 'there' : status === 'absent' ? 'missed' : 'cancelled';
    setToast({
      text: `${item.title} · ${word}`,
      undo: async () => {
        setToast(null);
        set(before);
        await markClass(c, before);
      },
    });
  }

  async function toggleDeadline(item: CalItem) {
    if (!deadlines) return;
    const done = item.status !== 'done';
    const set = (d: boolean) =>
      setItems((all) => (all ?? []).map((i) => (i.kind === 'deadline' && i.id === item.id ? { ...i, status: d ? 'done' : null } : i)));
    set(done);
    await deadlines.setDone(item.id, done);
    if (done) {
      setToast({
        text: `${item.title} · done`,
        undo: async () => {
          setToast(null);
          set(false);
          await deadlines.setDone(item.id, false);
        },
      });
    }
  }

  // --- header words ---------------------------------------------------------

  const sel = fromYmd(selected);
  const offset = daysBetween(today, selected);
  const big = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : WEEKDAY_LONG[sel.getDay()];
  const line = offset === 0 || offset === 1 ? `${WEEKDAY_LONG[sel.getDay()]}, ${sel.getDate()} ${MONTH_LONG[sel.getMonth()]}` : `${sel.getDate()} ${MONTH_LONG[sel.getMonth()]}`;

  const noTimetable = subjects !== null && subjects.length === 0;

  // The week view's title: "This week", "Next week", "Last week", else the week's Monday.
  const weekOffset = Math.round(daysBetween(mondayOf(today), weekStart) / 7);
  const weekEnd = fromYmd(addDays(weekStart, 6));
  const weekFirst = fromYmd(weekStart);
  const weekTitle =
    weekOffset === 0 ? 'This week' : weekOffset === 1 ? 'Next week' : weekOffset === -1 ? 'Last week' : `Week of ${weekFirst.getDate()} ${MONTH_LONG[weekFirst.getMonth()].slice(0, 3)}`;
  const weekLine =
    weekFirst.getMonth() === weekEnd.getMonth()
      ? `${weekFirst.getDate()} – ${weekEnd.getDate()} ${MONTH_LONG[weekEnd.getMonth()]}`
      : `${weekFirst.getDate()} ${MONTH_LONG[weekFirst.getMonth()]} – ${weekEnd.getDate()} ${MONTH_LONG[weekEnd.getMonth()]}`;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.pad, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 120 }]}>
        <View style={styles.top}>
          <RoundButton glyph="back" label="Back" onPress={onBack} />
          <LookSegmented
            options={[
              { value: 'day', label: 'Day' },
              { value: 'week', label: 'Week' },
            ]}
            value={view}
            onChange={setView}
            label="Show"
            role="tablist"
            style={styles.seg}
          />
          <Pressable onPress={() => setAddOpen(true)} accessibilityRole="button" accessibilityLabel="Add to calendar" hitSlop={4} style={({ pressed }) => pressed && styles.pressed}>
            <LinearGradient colors={gradients.purpleDeep} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.plus}>
              <Glyph name="plus" size={22} color="#fff" strokeWidth={2.4} />
            </LinearGradient>
          </Pressable>
        </View>

        <View style={styles.heading}>
          <Text style={styles.dateLine}>{view === 'week' ? weekLine : line}</Text>
          <Text style={styles.h} accessibilityRole="header">
            {view === 'week' ? weekTitle : big}
          </Text>
        </View>

        {view === 'week' ? (
          <View style={styles.week} {...weekSwipe.panHandlers}>
            {error ? (
              <ErrorLine text={error} onRetry={loadWeek} />
            ) : items === null ? (
              <ActivityIndicator color={colors.muted} style={styles.loading} />
            ) : (
              <Rise replayKey={weekStart}>
                <WeekView
                  days={week}
                  today={today}
                  selected={selected}
                  items={items}
                  todos={todos}
                  subjects={subjects ?? []}
                  toneFor={toneFor}
                  onOpenDay={(d) => {
                    setSelected(d);
                    setView('day');
                  }}
                  onToggleTodo={toggleTodo}
                  onOpenTodo={(t) => setTodoSheet({ todo: t })}
                  onToggleDeadline={toggleDeadline}
                  onExam={(i) => nav.openAgent({ name: 'exam', examId: i.examId ?? i.id })}
                />
              </Rise>
            )}
          </View>
        ) : null}

        {view === 'day' && countdowns.length ? (
          <View style={styles.cdn}>
            {countdowns.map((c) => {
              const n = daysBetween(today, c.onDate);
              const tone = COUNTDOWN[c.kind as keyof typeof COUNTDOWN];
              const label = c.kind === 'task' ? c.detail ?? c.title : c.title;
              return (
                <Pressable
                  key={`${c.kind}-${c.id}`}
                  onPress={() => setSelected(c.onDate)}
                  accessibilityRole="button"
                  accessibilityLabel={`${n} ${n === 1 ? 'day' : 'days'} to ${label}`}
                  style={({ pressed }) => [styles.ctl, { backgroundColor: tone.bg }, pressed && styles.pressedScale]}
                >
                  <View style={styles.ctlN}>
                    <Text style={[styles.ctlNum, { color: tone.ink }]}>{n}</Text>
                    <Text style={[styles.ctlDays, { color: tone.ink }]}>{n === 1 ? 'day' : 'days'}</Text>
                  </View>
                  <Text style={styles.ctlLabel} numberOfLines={1}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {view === 'day' ? (
        <>
        <View style={styles.cw} accessibilityRole="radiogroup" accessibilityLabel="Pick a day" {...swipe.panHandlers}>
          {week.map((d) => {
            const date = fromYmd(d);
            const on = d === selected;
            const isToday = d === today;
            const past = d < today;
            const dot = dotFor(d);
            return (
              <Pressable
                key={d}
                onPress={() => setSelected(d)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${WEEKDAY_SHORT[date.getDay()]} ${date.getDate()} ${MONTH_LONG[date.getMonth()]}`}
                style={({ pressed }) => [styles.cd, isToday && !on && styles.cdToday, on && styles.cdOn, pressed && styles.pressedScale]}
              >
                <Text style={[styles.cdW, on && styles.cdWOn]}>{WEEKDAY_SHORT[date.getDay()]}</Text>
                <Text style={[styles.cdN, past && styles.cdNPast, on && styles.cdNOn]}>{date.getDate()}</Text>
                <View style={[styles.cdDot, dot ? { backgroundColor: on ? '#fff' : dot } : null]} />
              </Pressable>
            );
          })}
        </View>

        {noTimetable ? <SnapCard onPress={onTimetable} style={styles.snap} /> : null}

        <View style={styles.day}>
          {error ? (
            <ErrorLine text={error} onRetry={loadWeek} />
          ) : items === null ? (
            <ActivityIndicator color={colors.muted} style={styles.loading} />
          ) : dayItems.length === 0 && dayTodos.length === 0 ? (
            <Rise replayKey={selected}>
              <FreeDay
                onPlan={() => {
                  setFormError(null);
                  setSessionForm(true);
                }}
              />
            </Rise>
          ) : (
            <Rise replayKey={selected}>
              <Timeline
                items={dayItems}
                todos={dayTodos}
                subjects={subjects ?? []}
                onToggleTodo={toggleTodo}
                onOpenTodo={(t) => setTodoSheet({ todo: t })}
                date={selected}
                today={today}
                nowMin={nowMin}
                toneFor={toneFor}
                onClass={setClassItem}
                onSession={(item) => {
                  nav.closeCalendar();
                  nav.setActiveTab('study');
                  // A planned session's Start opens focus mode for its minutes.
                  if (item.status !== 'done' && !focusIsLive()) {
                    const start = minutesOf(item.startsAt);
                    const end = minutesOf(item.endsAt);
                    const minutes = start !== null && end !== null && end > start ? end - start : 25;
                    startFocus({ title: item.title, minutes, studySessionId: item.id });
                  }
                }}
                onExam={(i) => nav.openAgent({ name: 'exam', examId: i.examId ?? i.id })}
                onTask={() => {
                  nav.closeCalendar();
                  nav.setActiveTab('projects');
                }}
                onToggleDeadline={toggleDeadline}
              />
            </Rise>
          )}
        </View>
        </>
        ) : null}
      </ScrollView>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />
      <LinearGradient pointerEvents="none" colors={['rgba(250,249,247,0)', colors.bg]} style={[styles.fade, { height: 70 + insets.bottom }]} />

      <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} onPick={pick} />
      <ClassSheet
        item={classItem}
        tone={toneFor(classItem?.subjectId ?? null)}
        today={today}
        onMark={mark}
        onAttendance={() => {
          setClassItem(null);
          onAttendance();
        }}
        onClose={() => setClassItem(null)}
      />
      {classForm ? (
        <ClassForm
          visible
          title="New class"
          initial={{ name: '', weekday: ((sel.getDay() + 6) % 7) + 1, start: '09:00', end: '10:00', room: '', kind: 'lecture' }}
          subjectNames={(subjects ?? []).map((s) => s.name)}
          days={[1, 2, 3, 4, 5, 6, 7]}
          saving={saving}
          error={formError}
          onSave={saveClass}
          onClose={() => setClassForm(false)}
        />
      ) : null}
      <SessionForm
        visible={sessionForm}
        firstDay={selected < today ? today : selected}
        saving={saving}
        error={formError}
        onSave={saveSession}
        onClose={() => setSessionForm(false)}
      />
      <TodoSheet
        visible={todoSheet !== null}
        todo={todoSheet?.todo ?? null}
        initialDay={selected}
        subjects={subjects ?? []}
        onClose={() => setTodoSheet(null)}
        onSaved={todoSaved}
        onDeleted={todoDeleted}
      />
      <UndoToast text={toast?.text ?? null} onUndo={toast?.undo} onHide={() => setToast(null)} bottom={insets.bottom + 24} />
    </View>
  );
}

function FreeDay({ onPlan }: { onPlan: () => void }) {
  return (
    <View style={styles.free}>
      <Svg width={96} height={72} viewBox="0 0 64 52">
        <Circle cx={46} cy={14} r={9} fill="#FFC94A" />
        <Path d="M4 48c10-12 22-18 34-18s18 6 22 18z" fill="#BFE9D3" />
        <Path d="M14 48c6-7 14-10 22-10s14 3 18 10z" fill="#5CCB97" />
        <Path d="M22 20q0 4 4 4q-4 0-4 4q0-4-4-4q4 0 4-4z" fill="#7479EE" />
      </Svg>
      <Text style={styles.freeTitle}>Free day</Text>
      <Text style={styles.freeSub}>No classes. Nothing due.</Text>
      <Pressable onPress={onPlan} accessibilityRole="button" style={({ pressed }) => [styles.addb, pressed && styles.pressed]}>
        <Glyph name="plus" size={16} color={colors.purple} strokeWidth={2.4} />
        <Text style={styles.addbText}>Plan a study session</Text>
      </Pressable>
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
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  seg: {
    width: 150,
  },
  week: {
    marginTop: 24,
  },
  plus: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 18px rgba(88,54,214,0.3)',
  },
  pressed: {
    opacity: 0.6,
  },
  pressedScale: {
    transform: [{ scale: 0.95 }],
  },
  heading: {
    marginTop: 14,
  },
  dateLine: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  h: {
    marginTop: 2,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  cdn: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  ctl: {
    flex: 1,
    height: 76,
    borderRadius: 20,
    paddingVertical: 11,
    paddingHorizontal: 13,
    justifyContent: 'space-between',
  },
  ctlN: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  ctlNum: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  ctlDays: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  ctlLabel: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: '#3B3946',
  },
  cw: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  cd: {
    width: 46,
    height: 76,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  cdToday: {
    borderWidth: 1.5,
    borderColor: ink.todayRing,
  },
  cdOn: {
    backgroundColor: look.navy,
    boxShadow: '0 12px 22px rgba(30,34,87,0.26)',
  },
  cdW: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 14,
    color: ink.dayLabel,
  },
  cdWOn: {
    color: 'rgba(255,255,255,0.7)',
  },
  cdN: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 19,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  cdNPast: {
    color: ink.pastText,
  },
  cdNOn: {
    color: '#fff',
  },
  cdDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  snap: {
    marginTop: 18,
  },
  day: {
    marginTop: 22,
  },
  loading: {
    marginTop: 30,
  },
  free: {
    alignItems: 'center',
    paddingTop: 34,
    paddingBottom: 28,
    paddingHorizontal: 20,
    backgroundColor: colors.surface,
    borderRadius: 28,
    boxShadow: '0 10px 24px rgba(28,22,51,0.05), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  freeTitle: {
    marginTop: 10,
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  freeSub: {
    marginTop: 2,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  addb: {
    marginTop: 18,
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 23,
    backgroundColor: colors.purpleSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addbText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.purple,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
