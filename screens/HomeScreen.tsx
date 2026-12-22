import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useHeaderScrim } from '../components/StatusScrim';
import { BottomNav, NAV_HEIGHT, NavTab, navBottom } from '../components/BottomNav';
import { GlassScene, GlassTarget } from '../components/Glass';
import { ActivitySheet } from '../components/ActivitySheet';
import { TaskDetailModal } from '../components/TaskDetailModal';
import { InviteModal } from '../components/InviteModal';
import { HomeHeaderB } from '../components/home/HomeHeaderB';
import { AgentCard } from '../components/home/AgentCard';
import { FirstDayHome } from '../components/home/FirstDayHome';
import { clockOf, countdown, minutesUntil, nextClass, nextSession, useTodayClasses } from '../components/home/NextClassBar';
import { HeroAction, HeroArt, UpNextHero } from '../components/home/UpNextHero';
import { StatTiles } from '../components/home/StatTiles';
import { DuoTiles } from '../components/home/DuoTiles';
import { TodoCard } from '../components/home/TodoCard';
import { TodoSheet } from '../components/calendar/TodoSheet';
import { HeroSwipe } from '../components/home/HeroSwipe';
import { ProjectCard } from '../components/home/ProjectCard';
import { Rise } from '../components/home/homeMotion';
import { buildWeekPlan, DayEntry, dayTone, duePillLabel, WEEKDAY } from '../components/home/dayPlan';
import { weekDates } from '../components/home/WeekStrip';
import { CalItem, clock as calClock, fetchSubjects, meridiem, SubjectRow } from '../state/calendar';
import { subjectTones } from '../components/calendar/parts';
import { Priority, Task } from '../data/tasks';
import { useAuth } from '../state/AuthProvider';
import { useChatUnread } from '../state/chatUnread';
import { loadLastSeen, markActivitySeen } from '../state/activity';
import { useNavigation } from '../state/NavigationProvider';
import { useOptionalProject } from '../state/ProjectRepository';
import type { ProjectSchedule } from '../state/projectSchedule';
import { daysUntil, fromYmd, KIND_LABEL, useDeadlines, ymd } from '../state/deadlines';
import { useStudyPath } from '../state/studyStreak';
import { useTimerSession } from '../state/focusTimer';
import { buildDueSoon, DUE_SOON_DAYS } from '../state/today';
import { fetchTodos, setTodoDone, sortTodos, Todo } from '../state/todos';
import { useAgentNotice } from '../state/studyAgent';
import { useFirstDay } from '../state/firstStart';
import { useFocusWeek, useMcqScore, useSyllabusPercent } from '../state/weekStats';
import { colors, look } from '../theme';

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const SHEET_BG = colors.bg;
// Stand-ins for a student with no group project (stable, so memos hold).
const NO_TASKS: Task[] = [];
const NO_SCHEDULE: Pick<ProjectSchedule, 'byTaskId'> = { byTaskId: {} };

type Props = {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
};

type Hero = {
  pill: string;
  title: string;
  sub: string;
  art: HeroArt;
  action: HeroAction;
  countdown: string | null;
  /** A class or session's day and start, so the agent's band can say where it moved from. */
  at: { date: string; time: string } | null;
};

/** A new student's first day has its own short page, until they have something of their own (state/firstStart). */
export function HomeScreen(props: Props) {
  const userId = useAuth().session?.user.id;
  const { packRoute, calendarPage, agentRoutes } = useNavigation();
  // Looked at again each time a page over Home closes.
  const firstDay = useFirstDay(userId, packRoute === null && calendarPage === null && agentRoutes.length === 0);
  const hasProject = useOptionalProject() !== null;
  return firstDay && !hasProject ? <FirstDayHome {...props} track={firstDay.track} /> : <FullHome {...props} />;
}

/**
 * Today (board TToday3 / TToday3Long, PlanSwipe): the periwinkle header with
 * the week's headline and a day picker, then a sheet with Up next (the
 * agent's note inside it) and, a swipe away beside it, the picked day's To
 * do; three number tiles, Today's pack and Study path. Every number is the
 * student's own data; a tile with nothing to count yet says so ("–", "0 m").
 *
 * Works with no group project too (GroupMate is a study app first): only
 * the activity bell, the task sheet and the project card (the third card in
 * the swipe row: progress, team chat) need one. Projects and team chat
 * live under Study.
 */
function FullHome({ activeTab, onSelectTab }: Props) {
  const insets = useSafeAreaInsets();
  const scrim = useHeaderScrim(SHEET_BG);
  const repo = useOptionalProject();
  const project = repo?.project ?? null;
  const tasks = repo?.tasks ?? NO_TASKS;
  const schedule = repo?.schedule ?? NO_SCHEDULE;
  const { session, profile } = useAuth();
  const { hasUnread, summaries } = useChatUnread();
  const {
    goToChat,
    openSettings,
    setActiveTab,
    openAgent,
    openCalendar,
    calendarPage,
    agentRoutes,
    openPack,
    packRoute,
  } = useNavigation();
  const { deadlines, setDone, loading: deadlinesLoading } = useDeadlines();
  const currentUserId = session?.user.id;
  // The agent: the quiet re-plan on app open leaves its note here.
  const [agentNotice, setAgentNotice] = useAgentNotice(!!currentUserId);
  // Re-read when the calendar or the agent's screens close, or the agent's
  // note goes (an Undo puts a session back): a session added, moved or
  // applied there shows here on return.
  const overlaysClosed = calendarPage === null && agentRoutes.length === 0;
  const { classes, sessions, later, ready: classesReady, now } = useTodayClasses(
    !!currentUserId && overlaysClosed,
    `${overlaysClosed}-${agentNotice?.id ?? ''}`
  );
  const next = nextClass(classes, now) ?? nextSession(sessions, now);
  // No subjects = no timetable yet: Home offers the timetable photo in the
  // pack tile's place (RCalAdd's "Snap your timetable" card).
  // The same rows give each To do row its subject's dot (the calendar's colours).
  const [noTimetable, setNoTimetable] = useState(false);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  useEffect(() => {
    if (!currentUserId || calendarPage !== null) return;
    let alive = true;
    fetchSubjects()
      .then((rows) => {
        if (!alive) return;
        setNoTimetable(rows.length === 0);
        setSubjects(rows);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currentUserId, calendarPage]);
  const [activityOpen, setActivityOpen] = useState(false);
  // Null until the stored stamp has loaded — before that nothing can be
  // called unseen, or the dot would flash on every cold start.
  const [lastSeen, setLastSeen] = useState<string | null | undefined>(undefined);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const today = useMemo(() => new Date(), []);
  const week = useMemo(() => weekDates(today), [today]);
  const todayIndex = (today.getDay() + 6) % 7;
  const tomorrow = useMemo(() => new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1), [today]);
  // Sunday's To do reaches into Monday, outside the strip's week.
  const planDays = useMemo(() => (todayIndex === 6 ? [...week, tomorrow] : week), [week, tomorrow, todayIndex]);
  const [selected, setSelected] = useState(todayIndex);
  // Bumped to bring the To do card into view (the headline, a picked day).
  const [showTodo, setShowTodo] = useState(0);
  // Rows ticked here stay on the day they were ticked from (see dayPlan.ts).
  const [pinned, setPinned] = useState<Record<string, string>>({});
  // Your own to-dos (boards PlanAdd, PlanSwipe): the last month's (an open
  // one from a day gone by sits on today) to the end of the week. Read again
  // when the calendar closes.
  const [todos, setTodos] = useState<Todo[]>([]);
  const [todosReady, setTodosReady] = useState(false);
  const [todoSheet, setTodoSheet] = useState<{ todo: Todo | null } | null>(null);
  useEffect(() => {
    if (!currentUserId || calendarPage !== null) return;
    let alive = true;
    const last = planDays[planDays.length - 1];
    fetchTodos(ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30)), ymd(last))
      .then((res) => {
        if (!alive) return;
        setTodosReady(true);
        if (res.todos) setTodos(res.todos);
      })
      .catch(() => {
        if (alive) setTodosReady(true);
      });
    return () => {
      alive = false;
    };
  }, [currentUserId, calendarPage, planDays, today]);

  // Falls back to the account email's local part while the profiles row is
  // still loading right after first sign-in.
  const firstName = (profile?.fullName ?? session?.user.email?.split('@')[0] ?? '').split(' ')[0];
  const initials = profile?.initials ?? '··';

  const projectId = project?.id ?? null;
  useEffect(() => {
    if (!currentUserId || !projectId) return;
    let cancelled = false;
    void loadLastSeen(projectId, currentUserId).then((stamp) => {
      if (!cancelled) setLastSeen(stamp);
    });
    return () => {
      cancelled = true;
    };
  }, [projectId, currentUserId]);

  // The dot means one specific thing — something arrived that this device
  // has not opened the activity list since.
  const newestActivity = Object.values(summaries)
    .filter((summary) => summary.lastAuthorId !== currentUserId)
    .reduce<string>((newest, summary) => (summary.lastAt > newest ? summary.lastAt : newest), '');
  const hasUnseen =
    lastSeen !== undefined && (hasUnread || (newestActivity !== '' && (!lastSeen || newestActivity > lastSeen)));

  function openActivity() {
    if (!projectId) return;
    setActivityOpen(true);
    if (currentUserId) {
      void markActivitySeen(projectId, currentUserId);
      setLastSeen(new Date().toISOString());
    }
  }

  // Study path: read again whenever the pack screens or the focus timer close
  // (a 25+ min focus session counts the day too).
  const timer = useTimerSession();
  const studyPath = useStudyPath(!!currentUserId && packRoute === null, packRoute === null && !timer);
  const todayPack = studyPath?.todayPack ?? null;

  // The number tiles: focus again when the timer closes, MCQs and the
  // syllabus when a pack, book or agent screen closes (Home remounts when
  // you come back from another tab, which reads them all again).
  const focusWeek = useFocusWeek(!!currentUserId, !timer);
  const mcq = useMcqScore(!!currentUserId, packRoute === null && overlaysClosed);
  const syllabus = useSyllabusPercent(!!currentUserId, packRoute === null);

  const myTasks = useMemo(() => tasks.filter((t) => t.assigneeId === currentUserId), [tasks, currentUserId]);
  const myOpenTasks = useMemo(
    () => myTasks.filter((t) => t.status !== 'completed').sort((a, b) => urgency(a) - urgency(b)),
    [myTasks]
  );

  // Deadlines + your tasks with a day, most urgent first: the same list and
  // the same "by tomorrow" count Home has always led with.
  const dueItems = useMemo(
    () =>
      buildDueSoon({
        deadlines,
        myOpenTasks,
        taskDay: (t) => schedule.byTaskId[t.id]?.latestFinish ?? null,
        projectName: project?.name ?? '',
        today,
      }),
    [deadlines, myOpenTasks, schedule, project?.name, today]
  );
  // Your open to-dos count with them (today's, and any left from before).
  const todayKey = ymd(today);
  const tomorrowKey = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
  const openTodos = todos.filter((t) => !t.doneAt);
  const todosToday = openTodos.filter((t) => t.dueOn <= todayKey).length;
  const todosByTomorrow = openTodos.filter((t) => t.dueOn <= tomorrowKey).length;
  const byTomorrow = dueItems.filter((i) => i.days <= 1).length + todosByTomorrow;

  const plan = useMemo(
    () =>
      buildWeekPlan({
        week: planDays,
        today,
        deadlines,
        myTasks,
        taskDay: (t) => schedule.byTaskId[t.id]?.latestFinish ?? null,
        projectName: project?.name ?? '',
        pinned,
        todos,
        subjectName: (id) => (id ? (subjects.find((s) => s.id === id)?.name ?? null) : null),
      }),
    [planDays, today, deadlines, myTasks, schedule, project?.name, pinned, todos, subjects]
  );
  const tones = week.map((d) => dayTone(plan[ymd(d)] ?? []));
  const restOfWeekOpen = week.slice(todayIndex).some((d) => (plan[ymd(d)] ?? []).some((e) => !e.done));

  // With classes today (AHome, PlanSwipe): "4 classes, / 3 to do today". Else Home B's line.
  const dueToday = dueItems.filter((i) => i.days <= 0).length + todosToday;
  const headline =
    classes.length > 0
      ? `${classes.length} ${classes.length === 1 ? 'class' : 'classes'},`
      : byTomorrow > 0
        ? `${byTomorrow} ${byTomorrow === 1 ? 'thing' : 'things'} due`
        : 'Nothing due';
  const headlineTail =
    classes.length > 0
      ? dueToday > 0
        ? `${dueToday} to do today`
        : 'nothing due'
      : byTomorrow > 0 || restOfWeekOpen
        ? 'by tomorrow'
        : 'this week';

  // ---- Up next: a class or study session still to come today takes the
  // card; else the most urgent deadline, task or to-do (it then leaves the
  // list); else the next class on a later day; else "Nothing next" with Add.
  // The yellow card is always there.
  const firstDue = next ? null : (dueItems[0] ?? null);
  const firstTodo = useMemo(() => {
    const open = todos
      .filter((t) => !t.doneAt)
      .map((t) => ({ t, days: daysUntil(t.dueOn, today) }))
      .filter((x) => x.days <= DUE_SOON_DAYS)
      .sort((a, b) => a.days - b.days || (a.t.dueAt ?? '99').localeCompare(b.t.dueAt ?? '99') || a.t.title.localeCompare(b.t.title));
    return open[0] ?? null;
  }, [todos, today]);
  const todoTakes =
    !next &&
    !!firstTodo &&
    (!firstDue ||
      firstTodo.days < firstDue.days ||
      (firstTodo.days === firstDue.days && (firstTodo.t.dueAt ?? '99') < (firstDue.dueTime ?? '99')));
  const upNext = todoTakes ? null : firstDue;
  const upTodo = todoTakes ? firstTodo!.t : null;
  const upNextTask = upNext?.source === 'task' ? tasks.find((t) => t.id === upNext.id) : undefined;
  const upNextDeadline = upNext?.source === 'deadline' ? deadlines.find((d) => d.id === upNext.id) : undefined;
  let hero: Hero | null = null;
  if (next) {
    const isSession = next.kind === 'session';
    const mins = minutesUntil(next.startsAt!, now);
    hero = {
      pill: `${mins <= 0 ? 'On now' : 'Up next'} · ${clockOf(next.startsAt!)}`,
      title: next.title,
      sub: calSub(next),
      art: isSession ? 'cards' : next.detail === 'lab' ? 'flask' : 'book',
      action: {
        label: isSession ? 'Start' : 'Open',
        onPress: () => openCalendar('day'),
        accessibilityLabel: `${isSession ? 'Start' : 'Open'} ${next.title}`,
        accessibilityHint: 'Opens your day',
      },
      countdown: mins <= 0 ? null : countdown(next, now),
      at: { date: next.onDate, time: next.startsAt! },
    };
  } else if (upNext) {
    const sub = upNextTask
      ? upNextTask.outline?.[0]
        ? `First step: ${upNextTask.outline[0]}`
        : (project?.name ?? '')
      : upNextDeadline
        ? upNextDeadline.course
          ? `${upNextDeadline.course} · ${KIND_LABEL[upNextDeadline.kind]}`
          : KIND_LABEL[upNextDeadline.kind]
        : '';
    const dueIn = upNext.days === 0 && upNext.dueTime ? minutesUntil(upNext.dueTime, now) : null;
    hero = {
      pill: duePillLabel(upNext.days, upNext.dueOn, upNext.dueTime, fromYmd),
      title: upNext.title,
      sub,
      art: upNextDeadline?.kind === 'lab' ? 'flask' : 'page',
      action:
        upNext.source === 'task'
          ? {
              label: 'Open',
              onPress: () => setOpenTaskId(upNext.id),
              accessibilityLabel: `Open ${upNext.title}`,
              accessibilityHint: 'Opens the task',
            }
          : { label: 'Done', onPress: () => void setDone(upNext.id, true), accessibilityLabel: `Mark ${upNext.title} done` },
      countdown: dueIn !== null && dueIn > 0 ? `in ${span(dueIn)}` : null,
      at: null,
    };
  } else if (upTodo) {
    const days = daysUntil(upTodo.dueOn, today);
    const dueIn = days === 0 && upTodo.dueAt ? minutesUntil(upTodo.dueAt, now) : null;
    hero = {
      pill: duePillLabel(days, upTodo.dueOn, upTodo.dueAt, fromYmd),
      title: upTodo.title,
      sub: subjects.find((x) => x.id === upTodo.subjectId)?.name ?? '',
      art: 'page',
      action: { label: 'Done', onPress: () => markTodoDone(upTodo.id), accessibilityLabel: `Mark ${upTodo.title} done` },
      countdown: dueIn !== null && dueIn > 0 ? `in ${span(dueIn)}` : null,
      at: null,
    };
  } else if (later) {
    const when = later.onDate === ymd(tomorrow) ? 'Tomorrow' : WEEKDAY[fromYmd(later.onDate).getDay()].slice(0, 3);
    hero = {
      pill: `${when} · ${clockOf(later.startsAt!)}`,
      title: later.title,
      sub: calSub(later),
      art: later.detail === 'lab' ? 'flask' : 'book',
      action: {
        label: 'Open',
        onPress: () => openCalendar('day'),
        accessibilityLabel: `Open ${later.title}`,
        accessibilityHint: 'Opens your calendar',
      },
      countdown: null,
      at: { date: later.onDate, time: later.startsAt! },
    };
  } else if (classesReady && todosReady && !deadlinesLoading) {
    hero = {
      pill: 'All clear',
      title: 'Nothing next',
      sub: '',
      art: 'cards',
      action: { label: 'Add', onPress: () => setTodoSheet({ todo: null }), accessibilityLabel: 'Add a to-do' },
      countdown: null,
      at: null,
    };
  }

  function markTodoDone(id: string) {
    const doneAt = new Date().toISOString();
    setTodos((all) => all.map((t) => (t.id === id ? { ...t, doneAt } : t)));
    void setTodoDone(id, true).then(({ error }) => {
      if (error) setTodos((all) => all.map((t) => (t.id === id ? { ...t, doneAt: null } : t)));
    });
  }

  function tick(entry: DayEntry) {
    // Pinned to the day it was showing under, so it stays where it was.
    const day = selected === todayIndex && entry.days >= 1 ? ymd(tomorrow) : ymd(week[selected]);
    setPinned((p) => ({ ...p, [entry.key]: day }));
    if (entry.source === 'deadline') void setDone(entry.id, true);
    else if (entry.source === 'todo') markTodoDone(entry.id);
    else repo?.setTaskStatus(entry.id, 'completed');
  }

  // ---- To do (boards PlanSwipe / PlanSwiped), the card beside the yellow
  // one: the picked day's things. Today: what's due today and tomorrow (less
  // the Up next item); rows ticked here stay, struck through.
  const selDate = week[selected];
  const isToday = selected === todayIndex;
  const isPast = selected < todayIndex;
  const heroKey = upNext?.key ?? (upTodo ? `o-${upTodo.id}` : null);
  const entries = isToday
    ? [...(plan[ymd(today)] ?? []), ...(plan[ymd(tomorrow)] ?? [])].filter(
        (e) => e.key !== heroKey && (!e.done || pinned[e.key] !== undefined)
      )
    : (plan[ymd(selDate)] ?? []);
  const open = entries.filter((e) => !e.done).length;
  const allDone = entries.length > 0 && open === 0;
  const listTitle = isToday ? 'To do' : selected - todayIndex === 1 ? 'Tomorrow' : WEEKDAY[selDate.getDay()];
  // Today's classes and study sessions count too: a day with 7 classes and
  // a session at 8 PM is not a "Free day", even with nothing due.
  const todayStudy = todayStudyLine(classes.length, sessions);
  const listCount =
    entries.length === 0
      ? isPast || isToday
        ? ''
        : 'Free day'
      : allDone
        ? 'All done'
        : isPast
          ? ''
          : `${open} left`;
  // Beside the yellow card the two keep one height: three rows match it with
  // the agent's note inside, two without. The rest: the title opens the day.
  const todoRows = hero && !agentNotice ? 2 : 3;
  // The swipe row: the yellow card (if any), To do, the group project (if
  // any). Alone, To do stands by itself at the top.
  const swipe = !!hero || !!repo;
  // The project card matches the row: the yellow card's height beside it,
  // else To do's (two rows at least: the project and the team chat).
  const todoShown = entries.length === 0 ? 1 : Math.min(entries.length, todoRows);
  const projectRows = hero ? todoRows : Math.max(2, todoShown);
  // A row's dot: its subject's colour in the calendar. A deadline's course is
  // typed freely ("Maths" for the timetable's "Math"), so the match is loose.
  const toneFor = useMemo(() => subjectTones(subjects), [subjects]);
  function dotFor(entry: DayEntry): string | null {
    if (entry.source === 'todo') return entry.subjectId ? toneFor(entry.subjectId).art : null;
    const id = entry.course ? subjectFor(entry.course, subjects) : null;
    return id ? toneFor(id).art : null;
  }

  const todoCard = (
    <TodoCard
      title={listTitle}
      count={listCount}
      entries={entries.slice(0, todoRows)}
      more={entries.length > todoRows}
      isToday={isToday}
      past={isPast}
      dotFor={dotFor}
      emptyTitle={isToday && heroKey ? 'Nothing else due' : 'Nothing due'}
      emptySub={isToday ? todayStudy : null}
      onTick={tick}
      onOpenTask={(id) => setOpenTaskId(id)}
      onOpenTodo={(id) => {
        const todo = todos.find((t) => t.id === id);
        if (todo) setTodoSheet({ todo });
      }}
      onAdd={() => setTodoSheet({ todo: null })}
      onOpenDay={() => openCalendar('day')}
      style={swipe ? styles.fill : agentNotice ? styles.afterAgent : undefined}
    />
  );

  return (
    <GlassScene style={styles.screen}>
      {/* Behind the scroll: what an iOS pull-down bounce shows above the header. */}
      <View style={styles.backdrop} pointerEvents="none" />
      <GlassTarget>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} {...scrim.scroll}>
          <HomeHeaderB
            topInset={insets.top}
            initials={initials}
            firstName={firstName}
            today={today}
            hasUnseen={projectId ? hasUnseen : false}
            onAvatar={openSettings}
            onBell={projectId ? openActivity : undefined}
            onWeek={() => openCalendar('day')}
            headline={headline}
            headlineTail={headlineTail}
            onHeadline={swipe ? () => setShowTodo((n) => n + 1) : undefined}
            week={week}
            tones={tones}
            selected={selected}
            todayIndex={todayIndex}
            onSelect={(i) => {
              setSelected(i);
              setShowTodo((n) => n + 1);
            }}
          />

          <View onLayout={scrim.onEdgeLayout} style={[styles.sheet, { paddingBottom: navBottom(insets.bottom) + NAV_HEIGHT + 24 }]}>
            {!hero && agentNotice ? (
              <Rise>
                <AgentCard
                  variant="card"
                  change={agentNotice}
                  onGone={() => setAgentNotice(null)}
                  onOpen={(c) => openAgent({ name: 'change', change: c })}
                />
              </Rise>
            ) : null}
            {swipe ? (
              <HeroSwipe
                show={showTodo}
                showPage={hero ? 1 : 0}
                style={!hero && agentNotice ? styles.swipeAfterAgent : undefined}
                pages={[
                  hero ? (
                    <UpNextHero
                      pill={hero.pill}
                      title={hero.title}
                      sub={hero.sub}
                      art={hero.art}
                      action={hero.action}
                      countdown={hero.countdown}
                      style={styles.fill}
                      note={
                        agentNotice ? (
                          <AgentCard
                            variant="band"
                            heroAt={hero.at}
                            change={agentNotice}
                            onGone={() => setAgentNotice(null)}
                            onOpen={(c) => openAgent({ name: 'change', change: c })}
                          />
                        ) : null
                      }
                    />
                  ) : null,
                  todoCard,
                  repo ? (
                    <ProjectCard
                      rows={projectRows}
                      onProject={() => setActiveTab('projects')}
                      onChat={() => goToChat()}
                      onTask={(id) => setOpenTaskId(id)}
                      onInvite={() => setInviteOpen(true)}
                      style={styles.fill}
                    />
                  ) : null,
                ].filter((card) => card !== null)}
              />
            ) : (
              <Rise>{todoCard}</Rise>
            )}

            <Rise delay={40}>
              <StatTiles
                userId={currentUserId}
                week={focusWeek}
                mcq={mcq}
                syllabus={syllabus}
                onWeek={() => setActiveTab('focus')}
                onMcq={() => setActiveTab('study')}
                onSyllabus={() => openPack(syllabus?.subjects.some((x) => x.units > 0) ? { name: 'mySyllabus' } : { name: 'syllabus' })}
              />
            </Rise>

            <Rise delay={80}>
              <DuoTiles
                noTimetable={noTimetable}
                onTimetable={() => openCalendar('timetable')}
                studyPath={studyPath}
                onStudyPath={() =>
                  todayPack
                    ? openPack({ name: 'pack', packId: todayPack.id, step: todayPack.done ? 'done' : undefined })
                    : setActiveTab('study')
                }
              />
            </Rise>
          </View>
        </ScrollView>
      </GlassTarget>
      {/* Behind the clock once the sheet reaches it (the clock turns dark). */}
      {scrim.node}

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', 'rgba(250,249,247,0.92)', SHEET_BG]}
        locations={[0, 0.6, 1]}
        style={styles.fadeB}
      />

      <BottomNav active={activeTab} onSelect={onSelectTab} chatUnread={hasUnread} />

      <TodoSheet
        visible={todoSheet !== null}
        todo={todoSheet?.todo ?? null}
        initialDay={ymd(selected < todayIndex ? today : week[selected])}
        subjects={subjects}
        onClose={() => setTodoSheet(null)}
        onSaved={(t) => {
          setTodoSheet(null);
          setTodos((all) => sortTodos([...all.filter((x) => x.id !== t.id), t]));
        }}
        onDeleted={(t) => {
          setTodoSheet(null);
          setTodos((all) => all.filter((x) => x.id !== t.id));
        }}
      />

      {/* Both read useProject(): only mounted with a group project. */}
      {repo ? (
        <>
          <ActivitySheet visible={activityOpen} onClose={() => setActivityOpen(false)} onOpenConversation={goToChat} />
          <TaskDetailModal taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
          <InviteModal visible={inviteOpen} onClose={() => setInviteOpen(false)} />
        </>
      ) : null}
    </GlassScene>
  );
}

/** A class: "Lab · Room 204 · till 9:55 AM"; a study session: "Practice · 30 min". */
function calSub(item: CalItem): string {
  const kind = item.detail ? item.detail.charAt(0).toUpperCase() + item.detail.slice(1) : '';
  if (item.kind === 'session') {
    const mins = item.endsAt ? minutesBetween(item.startsAt!, item.endsAt) : null;
    return [kind, mins ? `${mins} min` : ''].filter(Boolean).join(' · ');
  }
  return [kind, item.place ?? '', item.endsAt ? `till ${clockOf(item.endsAt)}` : ''].filter(Boolean).join(' · ');
}

function minutesBetween(a: string, b: string): number {
  const m = (t: string) => {
    const [h, mm] = t.split(':').map(Number);
    return h * 60 + (mm || 0);
  };
  return m(b) - m(a);
}

/** 170 → "2 h 50 min", 20 → "20 min". */
function span(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** The subject a course names: the same name or code, else one name starting with the other ("Maths", "Math"). */
function subjectFor(course: string, subjects: SubjectRow[]): string | null {
  const c = course.trim().toLowerCase();
  const exact = subjects.find((s) => s.name.trim().toLowerCase() === c || (s.code ?? '').trim().toLowerCase() === c);
  if (exact) return exact.id;
  const near = subjects.find((s) => {
    const n = s.name.trim().toLowerCase();
    return n.length >= 4 && c.length >= 4 && (c.startsWith(n) || n.startsWith(c));
  });
  return near?.id ?? null;
}

/** "7 classes · study at 8:00 PM", or null on a day with neither. */
function todayStudyLine(classCount: number, sessions: CalItem[]): string | null {
  const parts: string[] = [];
  if (classCount > 0) parts.push(`${classCount} ${classCount === 1 ? 'class' : 'classes'}`);
  if (sessions.length === 1) parts.push(`study at ${calClock(sessions[0].startsAt)} ${meridiem(sessions[0].startsAt)}`);
  else if (sessions.length > 1) parts.push(`${sessions.length} study sessions`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

// Anything due today first, then anything with a deadline, then by priority.
function urgency(task: Task) {
  return (task.dueUrgent ? 0 : task.dueLabel ? 3 : 6) + PRIORITY_RANK[task.priority];
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: SHEET_BG,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
    backgroundColor: look.periwinkle,
  },
  content: {
    flexGrow: 1,
  },
  sheet: {
    flexGrow: 1,
    marginTop: -34,
    backgroundColor: SHEET_BG,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    // homebuild3 `.h-sheet`: 24 on top (the Up next drawing pops 20 above its card).
    paddingTop: 24,
    paddingHorizontal: 20,
  },
  // The yellow card and To do fill their page of the swipe row (one height).
  fill: {
    flex: 1,
  },
  afterAgent: {
    marginTop: 16,
  },
  // The swipe row reaches 24 up into the space above it (see HeroSwipe): 16 under the agent's card.
  swipeAfterAgent: {
    marginTop: 16 - 24,
  },
  fadeB: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
  },
});
