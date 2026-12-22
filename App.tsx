import { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from '@expo-google-fonts/inclusive-sans';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LoadingScreen } from './components/LoadingScreen';
import { SplashHost } from './components/SplashHost';
import { PushNotificationRegistrar } from './components/PushNotificationRegistrar';
import { PreviewGate } from './dev/PreviewGate';
import { isSupabaseConfigured } from './lib/supabase';
import { AuthScreen } from './screens/AuthScreen';
import { ChatTab } from './screens/ChatTab';
import { HomeScreen } from './screens/HomeScreen';
import { NewProjectScreen } from './screens/NewProjectScreen';
import { NoProjectTab } from './screens/NoProjectTab';
import { JoinProjectFlow } from './screens/OnboardingScreen';
import { ProjectsScreen } from './screens/ProjectsScreen';
import { ResetPasswordScreen } from './screens/ResetPasswordScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SetupNeededScreen } from './screens/SetupNeededScreen';
import { StudyScreen } from './screens/StudyScreen';
import { FocusTab } from './screens/FocusTab';
import { StartScreen } from './screens/StartScreen';
import { AuthProvider, useAuth } from './state/AuthProvider';
import { NavigationProvider, useNavigation } from './state/NavigationProvider';
import { ProjectProvider, useOptionalProject, useProjectLoader } from './state/ProjectRepository';
import { DeadlinesProvider } from './state/deadlines';
import { loadWelcomeSeen, saveWelcomeSeen } from './state/welcomeSeen';
import { AddDeadlineFlow } from './components/deadlines/AddDeadlineFlow';
import { AgentScreens } from './components/agent/AgentScreens';
import { PackScreens } from './components/pack/PackScreens';
import { CalendarOverlay } from './screens/CalendarScreen';
import { FirstRunGate } from './components/setup/SetupScreens';
import { FocusLayer } from './components/focus/FocusLayer';
import { FocusTimerLayer } from './components/focus/timer/FocusTimerLayer';
import { StudyAlarmHost } from './components/focus/StudyAlarmHost';
import { LearnReminderHost } from './components/setup/LearnReminderHost';
import { SnapPromptHost } from './components/setup/SnapPromptHost';
import { PhotoShrinkHost } from './components/study/PhotoShrinkHost';
import { useIncomingPasswordRecovery } from './utils/passwordRecovery';
import { useIncomingInviteCode } from './utils/inviteLink';
import { useHardwareBackHandler } from './utils/hardwareBack';
import {
  InclusiveSans_400Regular,
  InclusiveSans_500Medium,
  InclusiveSans_600SemiBold,
  InclusiveSans_700Bold,
  colors,
  displayFonts,
} from './theme';

// Flip to true in a dev build to render the real screens against fixtures
// (dev/PreviewGate) instead of signing in — for checking layout and type on
// screens that sit behind a project. __DEV__ is false in release builds, so
// the branch below is dead code there regardless of this flag.
const DEV_PREVIEW = false;

function AppShell() {
  if (__DEV__ && DEV_PREVIEW) {
    return <PreviewGate />;
  }

  const { session } = useAuth();
  const recovery = useIncomingPasswordRecovery();
  // The welcome and the first five questions (StartScreen) come once per
  // phone, before the first sign-in. undefined = not read from storage yet.
  const [welcomeSeen, setWelcomeSeen] = useState<boolean | undefined>(undefined);
  // An invite link goes straight to Create account, welcome or not.
  const inviteCode = useIncomingInviteCode();

  useEffect(() => {
    let cancelled = false;
    void loadWelcomeSeen().then((seen) => {
      if (!cancelled) setWelcomeSeen((current) => current ?? seen);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Someone already signed in on this phone never needs the welcome after signing out.
  useEffect(() => {
    if (!session) return;
    setWelcomeSeen(true);
    void saveWelcomeSeen();
  }, [session]);

  // Checked before the normal session split: tapping a reset-password
  // email link usually establishes a real session, but landing straight
  // in Home with it would skip the one thing that link was for, and
  // landing on the sign-in form would strand someone who just proved
  // account ownership via email.
  if (recovery.state !== 'idle') {
    return <ResetPasswordScreen status={recovery} onDone={recovery.reset} />;
  }

  // undefined = the first getSession() call hasn't resolved yet.
  if (session === undefined) {
    return <LoadingScreen />;
  }

  if (session === null) {
    if (welcomeSeen === undefined) return <LoadingScreen />;
    if (!welcomeSeen && !inviteCode) return <StartScreen />;
    return <AuthScreen initialInviteCode={inviteCode} resume />;
  }

  return (
    <NavigationProvider>
      <DeadlinesProvider userId={session.user.id}>
        {/* What a new student did before the account goes into it here, and the
            first-run setup (EAbout, EAllow) for accounts made another way; the app mounts after it. */}
        <FirstRunGate userId={session.user.id} createdAt={session.user.created_at}>
          <ProjectProvider>
            <PushNotificationRegistrar userId={session.user.id} />
            <ProjectTabs />
            <AddDeadlineFlow />
            {/* Study alarm (BAlarm) and focus mode (BFocus), over everything. */}
            <StudyAlarmHost />
            {/* The notes reminder (LSnap): after each class, re-applied on open; a tap opens the snap screen. */}
            <LearnReminderHost />
            {/* "Snap today's notes" on opening the app, once a day until today's pack is made. */}
            <SnapPromptHost />
            <FocusLayer />
            <FocusTimerLayer />
          </ProjectProvider>
        </FirstRunGate>
        {/* Makes page photos small enough to send; nothing on screen. */}
        <PhotoShrinkHost />
      </DeadlinesProvider>
    </NavigationProvider>
  );
}

/**
 * Swaps in NewProjectScreen or SettingsScreen over the whole tab area.
 * The same tabs mount with or without a group project: GroupMate is a
 * study app first, so only Projects and Chat need one, and they show
 * their own empty state (New project / Join with a code) until there is.
 */
function ProjectTabs() {
  const { newProjectOpen, joinProjectOpen, openJoinProject, settingsOpen, activeTab, setActiveTab } = useNavigation();
  const hasProject = useOptionalProject() !== null;

  // An invite link tapped by someone who already has a project opens the
  // join screen with the code filled in (before, it did nothing here).
  const incomingCode = useIncomingInviteCode();
  const handledCodeRef = useRef<string | null>(null);
  useEffect(() => {
    if (!incomingCode || handledCodeRef.current === incomingCode) return;
    handledCodeRef.current = incomingCode;
    openJoinProject(incomingCode);
  }, [incomingCode, openJoinProject]);

  if (joinProjectOpen) {
    return <JoinProjectScreen />;
  }

  if (newProjectOpen) {
    return <NewProjectScreen />;
  }

  if (settingsOpen) {
    return (
      <>
        <SettingsScreen />
        {/* Settings › Books and syllabus opens the books screens over Settings. */}
        <PackScreens />
      </>
    );
  }

  return (
    <>
      {activeTab === 'home' && <HomeScreen activeTab={activeTab} onSelectTab={setActiveTab} />}
      {activeTab === 'projects' &&
        (hasProject ? (
          <ProjectsScreen activeTab={activeTab} onSelectTab={setActiveTab} />
        ) : (
          <NoProjectTab tab="projects" onSelectTab={setActiveTab} />
        ))}
      {activeTab === 'chat' &&
        (hasProject ? (
          <ChatTab activeTab={activeTab} onSelectTab={setActiveTab} />
        ) : (
          <NoProjectTab tab="chat" onSelectTab={setActiveTab} />
        ))}
      {activeTab === 'study' && <StudyScreen activeTab={activeTab} onSelectTab={setActiveTab} />}
      {activeTab === 'focus' && <FocusTab activeTab={activeTab} onSelectTab={setActiveTab} />}
      {/* Calendar, timetable photo, attendance: over the tabs, under the agent's screens. */}
      <CalendarOverlay />
      {/* The study agent's screens (ask, exams), over the tabs. */}
      <AgentScreens />
      {/* Books, syllabus and today's pack, over the tabs (and over the agent's screens, which can open a pack). */}
      <PackScreens />
    </>
  );
}

/** Join another project with a teammate's code, then land in it. */
function JoinProjectScreen() {
  const { joinProjectCode, closeJoinProject, setActiveTab } = useNavigation();
  // The loader, not useProject(): this also runs for a student joining
  // their first project, when there is no current project yet.
  const { switchProject, refetch } = useProjectLoader();
  useHardwareBackHandler(closeJoinProject);

  return (
    <JoinProjectFlow
      onBack={closeJoinProject}
      initialCode={joinProjectCode ?? undefined}
      onDone={(projectId) => {
        closeJoinProject();
        setActiveTab('home');
        if (projectId) switchProject(projectId);
        else refetch();
      }}
    />
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    InclusiveSans_400Regular,
    InclusiveSans_500Medium,
    InclusiveSans_600SemiBold,
    InclusiveSans_700Bold,
    ...displayFonts,
  });

  // The loading screen (SplashHost) sits over everything from the first frame,
  // fonts or not; each <LoadingScreen /> below holds it up while it is mounted.
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {fontsLoaded ? (
        <SafeAreaProvider>
          {isSupabaseConfigured ? (
            <AuthProvider>
              <AppShell />
            </AuthProvider>
          ) : (
            <SetupNeededScreen />
          )}
          <StatusBar style="dark" />
        </SafeAreaProvider>
      ) : (
        <LoadingScreen />
      )}
      <SplashHost fontsReady={fontsLoaded} />
    </View>
  );
}
