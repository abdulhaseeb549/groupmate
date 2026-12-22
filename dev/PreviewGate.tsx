import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { NavTab, navDevOverrides } from '../components/BottomNav';
import { ChatTab } from '../screens/ChatTab';
import { HomeScreen } from '../screens/HomeScreen';
import { JoinProjectFlow } from '../screens/OnboardingScreen';
import { NewProjectScreen } from '../screens/NewProjectScreen';
import { ProjectsScreen } from '../screens/ProjectsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { StudyScreen } from '../screens/StudyScreen';
import { FocusTab } from '../screens/FocusTab';
import { AuthContext } from '../state/AuthProvider';
import { NavigationProvider, useNavigation } from '../state/NavigationProvider';
import { ProjectContext, ProjectLoaderContext, useOptionalProject } from '../state/ProjectRepository';
import { NoProjectTab } from '../screens/NoProjectTab';
import { AddDeadlineFlow } from '../components/deadlines/AddDeadlineFlow';
import { AgentScreens } from '../components/agent/AgentScreens';
import { AgentPreviewStart, installAgentFixtures } from './agentFixtures';
import { CalendarOverlay } from '../screens/CalendarScreen';
import { installFirstDayFixtures, isFirstDayPreview, startFromQuery, StartPreview } from './firstStartFixtures';
import { CalendarPreviewStart, homeCase, installCalendarFixtures } from './calendarFixtures';
import { PackScreens } from '../components/pack/PackScreens';
import { installPackFixtures, PackPreviewStart } from './packFixtures';
import { installShareFixtures, SharePreviewStart } from './shareFixtures';
import { GroupPreviewStart, installGroupFixtures } from './groupFixtures';
import { installSetupFixtures, SetupPreviewStart } from './setupFixtures';
import { FocusLayer } from '../components/focus/FocusLayer';
import { FocusPreviewStart, installFocusFixtures } from './focusFixtures';
import { FocusTimerLayer } from '../components/focus/timer/FocusTimerLayer';
import { FocusTimerPreviewStart, installFocusTimerFixtures } from './focusTimerFixtures';
import { installWeekStatsFixtures } from './weekStatsFixtures';
import { installPrepFixtures } from './prepFixtures';
import { installStudyFixtures } from './studyFixtures';
import { ResultPreview, resultFromQuery } from './resultPreview';
import { VivaPreview, vivaFromQuery } from './vivaPreview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SnapPromptHost } from '../components/setup/SnapPromptHost';
import { PhotoShrinkHost } from '../components/study/PhotoShrinkHost';
import { AfterClassPreview } from '../components/setup/AfterClass';
import { snapPromptDevOverrides } from '../state/snapPrompt';
import { Deadline, DeadlinesContext, deadlineDevOverrides, newDraftKey } from '../state/deadlines';
import { previewDeadlines, previewFoundDeadlines } from './previewFixtures';
import { computeSchedule } from '../state/projectSchedule';
import { deriveProjectState } from '../state/projectState';
import {
  PREVIEW_USER_ID,
  previewMembers,
  previewProject,
  previewRequirements,
  previewTaskDependencies,
  previewTaskRequirements,
  previewTasks,
} from './previewFixtures';

/**
 * Renders the real screens against fixtures, with no network and no session.
 *
 * Exists because the one check this project genuinely could not do was
 * "look at a screen that requires an account" — and the alternative on offer
 * was handing over a password, which is not a thing to do with a password.
 * This covers what that would have covered for layout and typography: the
 * hero, the chat list, the activity sheet, anything behind a project.
 *
 * What it deliberately does not cover: anything that has to actually happen.
 * Realtime delivery, RLS, whether a write lands — those need a real session
 * and a real device, and a fixture that pretended otherwise would be worse
 * than no fixture, because it would look like proof.
 *
 * Reached only through DEV_PREVIEW in App.tsx, which is __DEV__-gated, so
 * none of this is reachable in a release build.
 */
export function PreviewGate() {
  // The study agent's fake answers (ask, plans, exams); ?agent=… picks a screen on web.
  installAgentFixtures();
  // Calendar, timetable and attendance fakes; ?calendar=day|add|timetable|attendance opens one on web.
  installCalendarFixtures();
  // Books, syllabus and today's pack fakes; ?pack=books|book|syllabus|addBook|learned|pack|notes|done opens one on web.
  installPackFixtures();
  // First-run setup and class space fakes; ?setup=about|allow|class opens one on web.
  installSetupFixtures();
  // Alarm and focus fakes; ?focus=alarm|focus|pinned|settings opens one on web.
  installFocusFixtures();
  // Focus timer, class room and board fakes; ?focus2=start|timer|break|done|class|room|board|screen|screenweek|usage opens one on web.
  installFocusTimerFixtures();
  // This week's focus minutes and MCQs right (Home's number tiles, the Focus tab); ?stats=none shows none yet.
  installWeekStatsFixtures();
  // Chapters, notes and exams on the Study tab.
  installStudyFixtures();
  // Today's prep: Mistakes, tricks, reports; ?study=mistakes opens the notebook, ?mistakes=none / ?tricks=none empty.
  installPrepFixtures();
  // Sets shared with the class (Batch B); ?shared=pectoral|blood opens one, ?shared=none hides them, ?classes=none = no class.
  installShareFixtures();
  // Study groups (0043); ?group=list|chat|empty|join|none opens one.
  installGroupFixtures();
  // A new student's first day on Today and Study; ?firstDay=1.
  installFirstDayFixtures();
  // ?start=full|welcome|course|score: the first two minutes, before the account.
  const start = startFromQuery();
  if (start)
    return (
      <AuthContext.Provider value={FAKE_AUTH}>
        <StartPreview page={start} />
      </AuthContext.Provider>
    );
  // ?result=9/10 on web: the result screen alone (each score's mood), no test to play first.
  // ?viva=call|you|follow|paused|mic|marking|result|answer: one moment of the viva call, no microphone needed.
  const viva = vivaFromQuery();
  if (viva)
    return (
      <AuthContext.Provider value={FAKE_AUTH}>
        <VivaPreview screen={viva} />
      </AuthContext.Provider>
    );
  const result = resultFromQuery();
  if (result)
    return (
      <AuthContext.Provider value={FAKE_AUTH}>
        <ResultPreview {...result} />
      </AuthContext.Provider>
    );
  return (
    <AuthContext.Provider value={FAKE_AUTH}>
      <NavigationProvider initialTab={tabFromQuery()}>
        <FakeProject />
      </NavigationProvider>
    </AuthContext.Provider>
  );
}

const PREVIEW_TABS: NavTab[] = ['home', 'study', 'focus', 'projects', 'chat'];

/** ?tab=home|study|focus|projects|chat on web opens that tab first. */
function tabFromQuery(): NavTab {
  const search = (globalThis as { location?: { search?: string } }).location?.search;
  const tab = search ? new URLSearchParams(search).get('tab') : null;
  return PREVIEW_TABS.includes(tab as NavTab) ? (tab as NavTab) : 'home';
}

const FAKE_AUTH: any = {
  session: { user: { id: PREVIEW_USER_ID, email: 'preview@groupmate.local' } },
  profile: {
    id: PREVIEW_USER_ID,
    fullName: isFirstDayPreview() ? 'Asha Verma' : 'Sk Rahman',
    initials: isFirstDayPreview() ? 'AV' : 'SK',
    avatarBg: '#EDE7FF',
    avatarFg: '#6D4AFF',
  },
  signUp: async () => ({ error: null }),
  signIn: async () => ({ error: null }),
  resendConfirm: async () => ({ error: null }),
  signInWithGoogle: async () => ({ error: null }),
  resetPassword: async () => ({ error: null }),
  updatePassword: async () => ({ error: null }),
  updateProfile: async () => ({ error: null }),
  signOut: async () => {},
};

function FakeProject() {
  const [tasks, setTasks] = useState(previewTasks);
  const today = useMemo(() => new Date(), []);

  // The real derivations, not hand-written state: a screen that looks right
  // against numbers the engine would never produce has proved nothing.
  const projectState = useMemo(
    () => deriveProjectState(tasks, previewRequirements, previewTaskRequirements, previewProject, today),
    [tasks, today]
  );
  const schedule = useMemo(
    () =>
      computeSchedule(
        tasks,
        previewTaskDependencies,
        previewProject.memberHoursPerDay,
        previewProject.dueDate,
        today
      ),
    [tasks, today]
  );

  const value: any = {
    project: previewProject,
    tasks,
    requirements: previewRequirements,
    taskRequirements: previewTaskRequirements,
    taskDependencies: previewTaskDependencies,
    members: previewMembers,
    membersById: Object.fromEntries(previewMembers.map((m) => [m.id, m])),
    projectState,
    schedule,
    // Local-only so the UI still responds to interaction; nothing persists.
    // Stamps completedAt the way ProjectRepository does, so "done this week" counts move here too.
    setTaskStatus: (taskId: string, status: any) =>
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, status, completedAt: status === 'completed' ? new Date().toISOString() : undefined }
            : t
        )
      ),
    reassignTask: (taskId: string, memberId: string | null) =>
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, assigneeId: memberId } : t))),
    claimTask: async (taskId: string) => {
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, assigneeId: PREVIEW_USER_ID } : t)));
      return { error: null };
    },
    updateMemberHoursPerDay: () => {},
    addTask: async () => ({ error: null }),
    updateTask: async () => ({ error: null }),
    generateTaskHelp: async (taskId: string) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                guidance: 'Cover the three main points from the requirement, and tie each back to the rubric.',
                outline: ['Background', 'Main argument', 'Supporting evidence', 'Wrap-up'],
              }
            : t
        )
      );
      return { error: null };
    },
    removeTask: (taskId: string) => setTasks((prev) => prev.filter((t) => t.id !== taskId)),
    renameRequirement: () => {},
    updateDueDate: () => {},
    regenerateInviteCode: async () => ({ error: null }),
    refetch: () => {},
    projects: [
      {
        id: previewProject.id,
        name: previewProject.name,
        course: previewProject.course,
        dueDate: previewProject.dueDate,
        role: 'owner' as const,
        memberCount: previewMembers.length,
      },
      {
        id: 'preview-other',
        name: 'Marketing Case Study',
        course: 'BUS110',
        dueDate: previewProject.dueDate,
        role: 'member' as const,
        memberCount: 4,
      },
    ],
    switchProject: () => {},
    onlineUserIds: new Set<string>(),
  };

  // ?noProject=1 on web: a study-only student (no group project).
  const search = (globalThis as { location?: { search?: string } }).location?.search;
  const noProject = isFirstDayPreview() || (!!search && new URLSearchParams(search).has('noProject'));
  // ?snapPrompt=1 on web: "Snap today's notes" as on opening the app, against the fake
  // timetable and today's pack (today's "shown" mark is cleared first, so it shows every load).
  // ?snapPrompt=17:30 plays it at that time today.
  const [snapPrompt] = useState(() => {
    const v = search ? new URLSearchParams(search).get('snapPrompt') : null;
    if (v === null) return false;
    void AsyncStorage.removeItem(`groupmate:snapPrompt:${PREVIEW_USER_ID}`);
    const at = /^(\d{1,2}):(\d{2})$/.exec(v);
    if (at) {
      snapPromptDevOverrides.now = () => {
        const d = new Date();
        d.setHours(+at[1], +at[2], 0, 0);
        return d;
      };
    }
    return true;
  });
  // ?afterClass=ask|yes|no|cancelled on web: after a class (boards PlanAsk, PlanAskYes), the
  // question asked in the app, or the answer from the notification's Yes / No / Cancelled.
  const afterClass = search ? new URLSearchParams(search).get('afterClass') : null;

  return (
    <FakeDeadlines>
      <ProjectLoaderContext.Provider value={PREVIEW_LOADER}>
      <ProjectContext.Provider value={noProject ? null : value}>
        <View style={{ flex: 1 }}>
          <Tabs />
          <CalendarOverlay />
          <AgentScreens />
          <PackScreens />
          <AgentPreviewStart />
          <CalendarPreviewStart />
          <PackPreviewStart />
          <SharePreviewStart />
          <GroupPreviewStart />
          <SetupPreviewStart />
          <FocusLayer />
          <FocusPreviewStart />
          <FocusTimerPreviewStart />
          <FocusTimerLayer />
          <PhotoShrinkHost />
          {snapPrompt ? <SnapPromptHost /> : null}
          {afterClass ? <AfterClassPreview mode={afterClass} /> : null}
        </View>
        <AddDeadlineFlow />
      </ProjectContext.Provider>
      </ProjectLoaderContext.Provider>
    </FakeDeadlines>
  );
}

const PREVIEW_LOADER = { refetch: () => {}, switchProject: () => {} };

function FakeDeadlines({ children }: { children: React.ReactNode }) {
  const [deadlines, setDeadlines] = useState<Deadline[]>(() => (homeCase() ? [] : previewDeadlines));
  deadlineDevOverrides.parse = async () => {
    await new Promise((r) => setTimeout(r, 700));
    return { deadlines: previewFoundDeadlines().map((d) => ({ ...d, key: newDraftKey() })), error: null };
  };
  const value = {
    deadlines,
    loading: false,
    save: async (drafts: any[]) => {
      setDeadlines((all) => [
        ...all,
        ...drafts.map((d, i) => ({ id: `new-${Date.now()}-${i}`, title: d.title, course: d.course, kind: d.kind, dueOn: d.dueOn, dueTime: d.dueTime, details: d.details, doneAt: null })),
      ]);
      return { error: null };
    },
    setDone: async (id: string, done: boolean) =>
      setDeadlines((all) => all.map((d) => (d.id === id ? { ...d, doneAt: done ? new Date().toISOString() : null } : d))),
    remove: async (id: string) => setDeadlines((all) => all.filter((d) => d.id !== id)),
    reload: async () => {},
  };
  return <DeadlinesContext.Provider value={value}>{children}</DeadlinesContext.Provider>;
}

/** Mirrors App.tsx's ProjectTabs, minus the new-project flow it has no data for. */
function Tabs() {
  const { activeTab, setActiveTab, settingsOpen, joinProjectOpen, joinProjectCode, closeJoinProject, newProjectOpen } = useNavigation();
  const props = { activeTab, onSelectTab: setActiveTab as (t: NavTab) => void };
  const hasProject = useOptionalProject() !== null;
  // ?plus=1 on web: the bar mounts with its + menu open (board TPlus2).
  const search = (globalThis as { location?: { search?: string } }).location?.search;
  navDevOverrides.openCreate = !!search && new URLSearchParams(search).has('plus');

  if (joinProjectOpen) {
    return <JoinProjectFlow onBack={closeJoinProject} onDone={closeJoinProject} initialCode={joinProjectCode ?? undefined} />;
  }
  if (newProjectOpen) return <NewProjectScreen />;
  if (settingsOpen) return <SettingsScreen />;
  if (activeTab === 'projects')
    return hasProject ? <ProjectsScreen {...props} /> : <NoProjectTab tab="projects" onSelectTab={props.onSelectTab} />;
  if (activeTab === 'chat')
    return hasProject ? <ChatTab {...props} /> : <NoProjectTab tab="chat" onSelectTab={props.onSelectTab} />;
  if (activeTab === 'study') return <StudyScreen {...props} />;
  if (activeTab === 'focus') return <FocusTab {...props} />;
  return <HomeScreen {...props} />;
}

