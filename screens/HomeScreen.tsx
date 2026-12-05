import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { BottomNav, NavTab } from '../components/BottomNav';
import { GlassScene, GlassTarget } from '../components/Glass';
import { ActivitySheet } from '../components/ActivitySheet';
import { TaskDetailModal } from '../components/TaskDetailModal';
import { HomeHeaderB } from '../components/home/HomeHeaderB';
import { UpNextBar } from '../components/home/UpNextBar';
import { AgentCard } from '../components/home/AgentCard';
import { NextClassBar, nextClass, useTodayClasses } from '../components/home/NextClassBar';
import { PackCard } from '../components/pack/PackCard';
import { SnapCard } from '../components/calendar/AddSheet';
import { fetchSubjects } from '../state/calendar';
import { ChatTileB, ProjectTileB, StudyPathTileB } from '../components/home/BentoB';
import { DayListB } from '../components/home/DayListB';
import { Rise } from '../components/home/homeMotion';
import { buildWeekPlan, DayEntry, dayTone, WEEKDAY, whenLabel } from '../components/home/dayPlan';
import { weekDates } from '../components/home/WeekStrip';
import { Priority, Task } from '../data/tasks';
import { useAuth } from '../state/AuthProvider';
import { useChatUnread } from '../state/chatUnread';
import { loadLastSeen, markActivitySeen } from '../state/activity';
import { conversationKey } from '../state/messages';
import { useNavigation } from '../state/NavigationProvider';
import { useProject } from '../state/ProjectRepository';
import { daysUntil, fromYmd, KIND_LABEL, useDeadlines, ymd } from '../state/deadlines';
import { useStudyPath } from '../state/studyStreak';
import { buildDueSoon } from '../state/today';
import { useAgentNotice } from '../state/studyAgent';
import { colors, look } from '../theme';
import { formatShortDate, formatTime } from '../utils/dates';

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const SHEET_BG = colors.bg;

type Props = {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
};

/**
 * Home B (boards RHomeB / RHomeBLong): a periwinkle header with the week's
 * headline and a day picker, then a sheet with Up next, the bento (project,
 * Study, Team chat) and the picked day's list. Everything on it is the
 * app's real data: the Study path's streak and days come from the owner's
 * own finished packs; the boards' XP is left out until the app can back it.
 */
export function HomeScreen({ activeTab, onSelectTab }: Props) {
  const insets = useSafeAreaInsets();
  const { project, tasks, projectState, members, membersById, schedule, setTaskStatus, onlineUserIds } = useProject();
  const { session, profile } = useAuth();
  const { hasUnread, summaries, isUnread } = useChatUnread();
  const { goToChat, openSettings, openAddDeadline, setActiveTab, openAgent, openCalendar, calendarPage, openPack, packRoute } =
    useNavigation();
  const { deadlines, setDone } = useDeadlines();
  const currentUserId = session?.user.id;
  // The agent (board AHome): the quiet re-plan on app open leaves its card
  // here; today's classes give the headline and the Next class bar.
  const [agentNotice, setAgentNotice] = useAgentNotice(!!currentUserId);
  const { classes, now } = useTodayClasses(!!currentUserId);
  const next = nextClass(classes, now);
  // No subjects = no timetable yet: Home offers the timetable photo in the
  // pack card's place (RCalAdd's "Snap your timetable" card).
  const [noTimetable, setNoTimetable] = useState(false);
  useEffect(() => {
    if (!currentUserId || calendarPage !== null) return;
    let alive = true;
    fetchSubjects()
      .then((rows) => alive && setNoTimetable(rows.length === 0))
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
  const today = useMemo(() => new Date(), []);
  const week = useMemo(() => weekDates(today), [today]);
  const todayIndex = (today.getDay() + 6) % 7;
  const [selected, setSelected] = useState(todayIndex);
  const [pickedOnce, setPickedOnce] = useState(false);
  // Rows ticked here stay on the day they were ticked from (see dayPlan.ts).
  const [pinned, setPinned] = useState<Record<string, string>>({});

  // Falls back to the account email's local part while the profiles row is
  // still loading right after first sign-in.
  const firstName = (profile?.fullName ?? session?.user.email?.split('@')[0] ?? '').split(' ')[0];
  const initials = profile?.initials ?? '··';

  useEffect(() => {
    if (!currentUserId) return;
    let cancelled = false;
    void loadLastSeen(project.id, currentUserId).then((stamp) => {
      if (!cancelled) setLastSeen(stamp);
    });
    return () => {
      cancelled = true;
    };
  }, [project.id, currentUserId]);

  // The dot means one specific thing — something arrived that this device
  // has not opened the activity list since.
  const newestActivity = Object.values(summaries)
    .filter((summary) => summary.lastAuthorId !== currentUserId)
    .reduce<string>((newest, summary) => (summary.lastAt > newest ? summary.lastAt : newest), '');
  const hasUnseen =
    lastSeen !== undefined && (hasUnread || (newestActivity !== '' && (!lastSeen || newestActivity > lastSeen)));

  function openActivity() {
    setActivityOpen(true);
    if (currentUserId) {
      void markActivitySeen(project.id, currentUserId);
      setLastSeen(new Date().toISOString());
    }
  }

  // Study path: read again whenever the pack screens close, like PackCard.
  const studyPath = useStudyPath(!!currentUserId && packRoute === null, packRoute === null);
  const todayPack = studyPath?.todayPack ?? null;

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
        projectName: project.name,
        today,
      }),
    [deadlines, myOpenTasks, schedule, project.name, today]
  );
  const byTomorrow = dueItems.filter((i) => i.days <= 1).length;

  const plan = useMemo(
    () =>
      buildWeekPlan({
        week,
        today,
        deadlines,
        myTasks,
        taskDay: (t) => schedule.byTaskId[t.id]?.latestFinish ?? null,
        projectName: project.name,
        pinned,
      }),
    [week, today, deadlines, myTasks, schedule, project.name, pinned]
  );
  const tones = week.map((d) => dayTone(plan[ymd(d)] ?? []));
  const restOfWeekOpen = week.slice(todayIndex).some((d) => (plan[ymd(d)] ?? []).some((e) => !e.done));

  // With classes today (AHome): "3 classes, / 2 due today". Else Home B's line.
  const dueToday = dueItems.filter((i) => i.days <= 0).length;
  const headline =
    classes.length > 0
      ? `${classes.length} ${classes.length === 1 ? 'class' : 'classes'},`
      : byTomorrow > 0
        ? `${byTomorrow} ${byTomorrow === 1 ? 'thing' : 'things'} due`
        : 'Nothing due';
  const headlineTail =
    classes.length > 0
      ? dueToday > 0
        ? `${dueToday} due today`
        : 'nothing due'
      : byTomorrow > 0 || restOfWeekOpen
        ? 'by tomorrow'
        : 'this week';

  // ---- Up next: the item Home treats as most urgent. A class still to come
  // today takes the yellow bar instead; the item then stays in the day list.
  const upNext = next ? null : (dueItems[0] ?? null);
  const upNextTask = upNext?.source === 'task' ? tasks.find((t) => t.id === upNext.id) : undefined;
  const upNextDeadline = upNext?.source === 'deadline' ? deadlines.find((d) => d.id === upNext.id) : undefined;
  const upNextSub = upNextTask
    ? upNextTask.outline?.[0]
      ? `First step: ${upNextTask.outline[0]}`
      : project.name
    : upNextDeadline
      ? upNextDeadline.course
        ? `${upNextDeadline.course} · ${KIND_LABEL[upNextDeadline.kind]}`
        : KIND_LABEL[upNextDeadline.kind]
      : '';

  function tick(entry: DayEntry) {
    setPinned((p) => ({ ...p, [entry.key]: ymd(week[selected]) }));
    if (entry.source === 'deadline') void setDone(entry.id, true);
    else setTaskStatus(entry.id, 'completed');
  }

  // ---- The picked day's list.
  const selDate = week[selected];
  const isToday = selected === todayIndex;
  const isPast = selected < todayIndex;
  const also = isToday && upNext !== null && upNext.days <= 0;
  let entries = plan[ymd(selDate)] ?? [];
  if (also && upNext) entries = entries.filter((e) => e.key !== upNext.key);
  const allDone = entries.length > 0 && entries.every((e) => e.done);
  const things = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`;
  const listTitle = isToday ? (also ? 'Also today' : 'Today') : WEEKDAY[selDate.getDay()];
  let listSub: string;
  if (isToday) {
    if (also) listSub = entries.length > 0 ? `${entries.length} more` : 'Nothing else';
    else listSub = entries.length === 0 ? 'Free day' : allDone ? 'All done' : things(entries.length);
  } else if (isPast) {
    listSub = allDone ? 'All done' : '';
  } else if (selected - todayIndex === 1) {
    listSub = 'Tomorrow';
  } else {
    listSub = entries.length === 0 ? 'Free day' : things(entries.length);
  }

  // ---- Project tile: requirements met, so the ring, "N to go" and "X of Y met" agree.
  const daysLeft = daysUntil(project.dueDate, today);
  const chip =
    daysLeft < 0 ? 'Past due' : daysLeft === 0 ? 'Due today' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`;
  const req = projectState.requirementProgress;
  const tp = projectState.taskProgress;
  const byRequirements = req.total > 0;
  const percent = Math.round((byRequirements ? req.pct : tp.pct) * 100);
  const left = byRequirements ? req.total - req.met : tp.total - tp.done;
  const toGo = left > 0 ? `${left} to go` : byRequirements ? 'All met' : 'All done';
  const metLine = byRequirements ? `${req.met} of ${req.total} met` : `${tp.done} of ${tp.total} done`;
  const others = members.filter((m) => m.id !== currentUserId);
  const faces = (others.length > 0 ? others : members)
    .slice()
    .sort((a, b) => Number(onlineUserIds.has(b.id)) - Number(onlineUserIds.has(a.id)));

  // ---- Team chat tile: the team thread's newest line; the badge counts threads with something new.
  const memberIds = new Set(members.map((m) => m.id));
  const unreadThreads = Object.values(summaries).filter(
    (s) => (s.conversation.type === 'group' || memberIds.has(s.conversation.otherUserId)) && isUnread(s.conversation)
  ).length;
  const team = summaries[conversationKey({ type: 'group' })];
  const teamAuthor = team
    ? team.lastAuthorId === currentUserId
      ? 'You'
      : membersById[team.lastAuthorId]?.name.split(' ')[0]
    : undefined;
  const chatLine = team ? (teamAuthor ? `${teamAuthor}: ${team.preview}` : team.preview) : 'Say hi to your team';
  const chatCaption = team ? `Team chat · ${messageTime(team.lastAt, today)}` : 'Team chat';

  return (
    <GlassScene style={styles.screen}>
      <StatusBar style="light" />
      {/* Behind the scroll: what an iOS pull-down bounce shows above the header. */}
      <View style={styles.backdrop} pointerEvents="none" />
      <GlassTarget>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <HomeHeaderB
            topInset={insets.top}
            initials={initials}
            firstName={firstName}
            today={today}
            hasUnseen={hasUnseen}
            onAvatar={openSettings}
            onBell={openActivity}
            onAsk={() => openAgent({ name: 'ask' })}
            onWeek={() => openCalendar('day')}
            headline={headline}
            headlineTail={headlineTail}
            week={week}
            tones={tones}
            selected={selected}
            todayIndex={todayIndex}
            onSelect={(i) => {
              setPickedOnce(true);
              setSelected(i);
            }}
          />

          <View style={[styles.sheet, { paddingBottom: 140 + insets.bottom }]}>
            {next ? (
              <Rise>
                <NextClassBar item={next} now={now} onOpen={() => openCalendar('day')} />
              </Rise>
            ) : upNext ? (
              <Rise>
                <UpNextBar
                  title={upNext.title}
                  when={whenLabel(upNext.days, upNext.dueOn, upNext.dueTime, fromYmd)}
                  sub={upNextSub}
                  art={upNextDeadline?.kind === 'lab' ? 'flask' : 'page'}
                  onOpen={upNext.source === 'task' ? () => setOpenTaskId(upNext.id) : undefined}
                  onDone={upNext.source === 'deadline' ? () => void setDone(upNext.id, true) : undefined}
                />
              </Rise>
            ) : null}

            {agentNotice ? (
              <Rise delay={30}>
                <AgentCard
                  first={!next && !upNext}
                  change={agentNotice}
                  onGone={() => setAgentNotice(null)}
                  onOpen={(c) => openAgent({ name: 'change', change: c })}
                />
              </Rise>
            ) : null}

            {/* Today's pack (BPack), or the timetable photo before there is a timetable. */}
            <Rise delay={45}>
              {noTimetable ? (
                <SnapCard
                  onPress={() => openCalendar('timetable')}
                  style={next || upNext || agentNotice ? styles.cardAfter : undefined}
                />
              ) : (
                <PackCard style={next || upNext || agentNotice ? styles.cardAfter : undefined} />
              )}
            </Rise>

            <Rise delay={60}>
              <View style={[styles.bento, styles.bentoAfterCard]}>
                <ProjectTileB
                  name={project.name}
                  context={[project.course, project.team].filter(Boolean).join(' · ')}
                  chip={chip}
                  percent={percent}
                  toGo={toGo}
                  met={metLine}
                  faces={faces}
                  onlineIds={onlineUserIds}
                  accessibilityLabel={`${project.name}, ${percent} percent done, ${toGo}, ${chip}`}
                  onOpen={() => onSelectTab('projects')}
                />
                <View style={styles.bentoColumn}>
                  <StudyPathTileB
                    streak={studyPath ? studyPath.streak : null}
                    past={studyPath ? studyPath.past.map((d) => d.done) : [false, false, false]}
                    todayDone={studyPath?.todayDone ?? false}
                    hasPack={!!todayPack}
                    onOpen={() =>
                      todayPack
                        ? openPack({ name: 'pack', packId: todayPack.id, step: todayPack.done ? 'done' : undefined })
                        : setActiveTab('study')
                    }
                  />
                  <ChatTileB unread={unreadThreads} line={chatLine} caption={chatCaption} onOpen={() => goToChat()} />
                </View>
              </View>
            </Rise>

            <Rise delay={pickedOnce ? 0 : 120} replayKey={selected}>
              <DayListB
                title={listTitle}
                sub={listSub}
                entries={entries}
                past={isPast}
                emptyTitle={also ? 'Nothing else due' : 'Nothing due'}
                emptySub={isPast ? null : 'Enjoy the day, or get ahead.'}
                onTick={tick}
                onAdd={openAddDeadline}
              />
            </Rise>
          </View>
        </ScrollView>
      </GlassTarget>

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', 'rgba(250,249,247,0.92)', SHEET_BG]}
        locations={[0, 0.6, 1]}
        style={styles.fadeB}
      />

      <BottomNav active={activeTab} onSelect={onSelectTab} chatUnread={hasUnread} />

      <ActivitySheet visible={activityOpen} onClose={() => setActivityOpen(false)} onOpenConversation={goToChat} />
      <TaskDetailModal taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
    </GlassScene>
  );
}

// Anything due today first, then anything with a deadline, then by priority.
function urgency(task: Task) {
  return (task.dueUrgent ? 0 : task.dueLabel ? 3 : 6) + PRIORITY_RANK[task.priority];
}

/** "10:20 AM" today, "Yesterday", else "9 Dec". */
function messageTime(iso: string, today: Date): string {
  const at = new Date(iso);
  const days = daysUntil(ymd(at), today);
  if (days === 0) return formatTime(at);
  if (days === -1) return 'Yesterday';
  return formatShortDate(at, today);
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
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  bento: {
    flexDirection: 'row',
    gap: 12,
  },
  // AHome: the bento sits 12 under the agent card (and the pack card).
  bentoAfterCard: {
    marginTop: 12,
  },
  cardAfter: {
    marginTop: 12,
  },

  bentoColumn: {
    flex: 1,
    gap: 12,
  },
  fadeB: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
  },
});
