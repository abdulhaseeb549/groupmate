import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { NavTab } from '../components/BottomNav';
import { useBackFallback } from '../utils/hardwareBack';
import { recordScreen, startAppEvents } from './appEvents';
import { Conversation } from './messages';
import type { AgentRoute } from './agentRoutes';
import type { PackRoute } from './packRoutes';
import type { CalendarPage } from './calendar';
import type { ExtractedQuestion, StudyMaterial } from './studyQuiz';

/**
 * The book reader's "Make questions" / "Make 3 MCQs": the page's text,
 * quizzed on in Study the same way as a PDF's picked pages.
 */
export type BookQuestionsRequest = {
  /** Shown while the questions are written ("Chemistry Class 11 · p. 184"). */
  label: string;
  material: StudyMaterial;
  count: number;
  /** The sentence the student selected, as extra focus. */
  focus: string | null;
};

/** Questions ready to play in Study's quiz player (Ask's "Quiz me": the slips to fix). */
export type QuizToPlay = { title: string; questions: ExtractedQuestion[] };

type NavigationState = {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  newProjectOpen: boolean;
  openNewProject: () => void;
  closeNewProject: () => void;
  /** "Join a project" for someone who already has one: an invite code, typed or from a tapped link. */
  joinProjectOpen: boolean;
  /** The code a tapped invite link brought in, prefilled in the join screen. */
  joinProjectCode: string | null;
  openJoinProject: (code?: string) => void;
  closeJoinProject: () => void;
  settingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  /** Set by the "+" menu's Study shortcut — StudyScreen reads this once on
   *  mount to jump straight into the new-quiz setup instead of the quiz
   *  list, then clears it. */
  studySetupRequested: boolean;
  goToNewQuiz: () => void;
  clearStudySetupRequest: () => void;
  /** Set by the book reader: StudyScreen makes these questions, then clears it. Closes the books layer. */
  bookQuestions: BookQuestionsRequest | null;
  makeBookQuestions: (request: BookQuestionsRequest) => void;
  clearBookQuestions: () => void;
  /** Set by Ask's "Quiz me": StudyScreen plays these, then clears it. Closes the agent and pack layers. */
  quizToPlay: QuizToPlay | null;
  playQuiz: (quiz: QuizToPlay) => void;
  clearQuizToPlay: () => void;
  /** Set by "Share to chat" (TaskDetailModal) and by the joined-toast tap —
   *  ChatTab reads this to land straight in a conversation instead of the
   *  chat list, then clears it. Same one-shot shape as studySetupRequested,
   *  but carrying which conversation rather than a bare boolean: a task
   *  share always means the group, while a teammate who just joined means
   *  the 1:1 with them. */
  requestedConversation: Conversation | null;
  goToChat: (conversation?: Conversation) => void;
  clearChatOpenRequest: () => void;
  /** The Add-a-deadline flow (AddDeadlineFlow, mounted once at the app shell). */
  addDeadlineOpen: boolean;
  openAddDeadline: () => void;
  closeAddDeadline: () => void;
  /** The study agent's screens (state/agentRoutes.ts), drawn over the tabs; the last one is on top. */
  agentRoutes: AgentRoute[];
  openAgent: (route: AgentRoute) => void;
  /** Swaps the top agent screen for another (Add an exam → its plan). */
  replaceAgent: (route: AgentRoute) => void;
  /** Closes the top agent screen, or every one with `all`. */
  closeAgent: (all?: boolean) => void;
  /** Books, syllabus, "what I learned" and today's pack (state/packRoutes.ts), drawn over the tabs. */
  packRoute: PackRoute | null;
  openPack: (route: PackRoute) => void;
  closePack: () => void;
  /** Calendar, timetable photo and attendance (screens/CalendarScreen.tsx), drawn over the tabs; null = closed. */
  calendarPage: CalendarPage | null;
  openCalendar: (page?: CalendarPage) => void;
  closeCalendar: () => void;
};

const NavigationContext = createContext<NavigationState | null>(null);

/**
 * App-wide UI state that doesn't belong to any one screen — which tab is
 * active, whether the New Project flow is open, and cross-tab shortcuts
 * like "+" → Study. Exists so CreateMenu (nested inside BottomNav, inside
 * every tab screen) can act on any of these without every screen in
 * between having to thread callbacks through its props.
 */
export function NavigationProvider({ children, initialTab = 'home' }: { children: ReactNode; initialTab?: NavTab }) {
  const [activeTab, setActiveTab] = useState<NavTab>(initialTab);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [joinProjectOpen, setJoinProjectOpen] = useState(false);
  const [joinProjectCode, setJoinProjectCode] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [studySetupRequested, setStudySetupRequested] = useState(false);
  const [bookQuestions, setBookQuestions] = useState<BookQuestionsRequest | null>(null);
  const [quizToPlay, setQuizToPlay] = useState<QuizToPlay | null>(null);
  const [requestedConversation, setRequestedConversation] = useState<Conversation | null>(null);
  const [addDeadlineOpen, setAddDeadlineOpen] = useState(false);
  const [agentRoutes, setAgentRoutes] = useState<AgentRoute[]>([]);
  const [packRoute, setPackRoute] = useState<PackRoute | null>(null);
  const [calendarPage, setCalendarPage] = useState<CalendarPage | null>(null);

  // What testers use (state/appEvents, migration 0053): the screen on top, named the same way every time.
  const screen = settingsOpen
    ? 'settings'
    : calendarPage
      ? `calendar:${calendarPage}`
      : agentRoutes.length
        ? `agent:${agentRoutes[agentRoutes.length - 1].name}`
        : packRoute
          ? packScreenName(packRoute)
          : newProjectOpen
            ? 'project:new'
            : joinProjectOpen
              ? 'project:join'
              : addDeadlineOpen
                ? 'deadline:add'
                : `tab:${activeTab}`;
  useEffect(() => startAppEvents(), []);
  useEffect(() => recordScreen(screen), [screen]);

  // Android back on Study, Focus or another tab goes to Today; back on Today closes the app.
  // Screens inside a tab (a quiz, a chapter, a chat) handle back first.
  const backToToday = useCallback(() => {
    if (activeTab === 'home') return false;
    setActiveTab('home');
    return true;
  }, [activeTab]);
  useBackFallback(backToToday);

  function goToNewQuiz() {
    setActiveTab('study');
    setStudySetupRequested(true);
  }

  function goToChat(conversation: Conversation = { type: 'group' }) {
    setActiveTab('chat');
    setRequestedConversation(conversation);
  }

  return (
    <NavigationContext.Provider
      value={{
        activeTab,
        setActiveTab,
        newProjectOpen,
        openNewProject: () => setNewProjectOpen(true),
        closeNewProject: () => setNewProjectOpen(false),
        joinProjectOpen,
        joinProjectCode,
        openJoinProject: (code?: string) => {
          setJoinProjectCode(code ?? null);
          setJoinProjectOpen(true);
        },
        closeJoinProject: () => {
          setJoinProjectOpen(false);
          setJoinProjectCode(null);
        },
        settingsOpen,
        openSettings: () => setSettingsOpen(true),
        closeSettings: () => setSettingsOpen(false),
        studySetupRequested,
        goToNewQuiz,
        clearStudySetupRequest: () => setStudySetupRequested(false),
        bookQuestions,
        makeBookQuestions: (request: BookQuestionsRequest) => {
          setPackRoute(null);
          setActiveTab('study');
          setBookQuestions(request);
        },
        clearBookQuestions: () => setBookQuestions(null),
        quizToPlay,
        playQuiz: (quiz: QuizToPlay) => {
          setAgentRoutes([]);
          setPackRoute(null);
          setActiveTab('study');
          setQuizToPlay(quiz);
        },
        clearQuizToPlay: () => setQuizToPlay(null),
        requestedConversation,
        goToChat,
        clearChatOpenRequest: () => setRequestedConversation(null),
        addDeadlineOpen,
        openAddDeadline: () => setAddDeadlineOpen(true),
        closeAddDeadline: () => setAddDeadlineOpen(false),
        agentRoutes,
        openAgent: (route: AgentRoute) => setAgentRoutes((r) => [...r, route]),
        replaceAgent: (route: AgentRoute) => setAgentRoutes((r) => [...r.slice(0, -1), route]),
        closeAgent: (all?: boolean) => setAgentRoutes((r) => (all ? [] : r.slice(0, -1))),
        packRoute,
        openPack: (route: PackRoute) => setPackRoute(route),
        closePack: () => setPackRoute(null),
        calendarPage,
        openCalendar: (page: CalendarPage = 'day') => setCalendarPage(page),
        closeCalendar: () => setCalendarPage(null),
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
}

/** "pack:books", "pack:chapter:mcq", "pack:pack:written" … for app_events. */
function packScreenName(r: PackRoute): string {
  if (r.name === 'chapter') return `pack:chapter:${r.tab ?? 'notes'}`;
  if (r.name === 'pack') return `pack:pack:${r.step ?? 'start'}`;
  return `pack:${r.name}`;
}

export function useNavigation(): NavigationState {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error('useNavigation() must be called within a NavigationProvider');
  }
  return ctx;
}
