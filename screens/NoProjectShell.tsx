import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, NavTab } from '../components/BottomNav';
import { GlassScene, GlassTarget } from '../components/Glass';
import { Rise } from '../components/intro/motion';
import { EmptyTitle, NoProjectArt, StartTiles } from '../components/start/EmptyStart';
import { Icon } from '../components/Icon';
import { BottomFade, startType } from '../components/start/parts';
import { useNavigation } from '../state/NavigationProvider';
import { colors, look } from '../theme';
import { OnboardingScreen } from './OnboardingScreen';
import { StudyScreen } from './StudyScreen';

/**
 * The app shell for a signed-in user who has no project yet.
 *
 * This used to be OnboardingScreen rendered bare, with no tab bar at all —
 * so the first thing a new teammate saw was a screen with no navigation,
 * and Study (which needs nothing but your notes) was unreachable and
 * advertised as locked. The tabs exist here for the same reason they exist
 * everywhere else; two of them just have nothing to show yet and say so.
 */
export function NoProjectShell({ onDone }: { onDone: () => void }) {
  const {
    activeTab,
    setActiveTab,
    newProjectOpen,
    openNewProject,
    closeNewProject,
    joinProjectOpen,
    openJoinProject,
    closeJoinProject,
  } = useNavigation();

  // The "+" menu's New project action sets newProjectOpen, but
  // NewProjectScreen replaces an *existing* brief and reads useProject() —
  // neither of which applies yet. It maps onto the create flow instead.
  function handleDone() {
    closeNewProject();
    closeJoinProject();
    onDone();
  }

  if (joinProjectOpen) {
    return <OnboardingScreen onDone={handleDone} startMode="join" onExitMode={closeJoinProject} />;
  }

  if (newProjectOpen) {
    return <OnboardingScreen onDone={handleDone} startMode="create" onExitMode={closeNewProject} />;
  }

  if (activeTab === 'study') {
    return <StudyScreen activeTab={activeTab} onSelectTab={setActiveTab} />;
  }

  if (activeTab === 'projects' || activeTab === 'chat') {
    return (
      <EmptyTab
        tab={activeTab}
        pageTitle={activeTab === 'projects' ? 'Projects' : 'Chats'}
        title={activeTab === 'projects' ? 'No project yet' : 'No one to chat with yet'}
        onSelectTab={setActiveTab}
        onCreate={openNewProject}
        onJoin={() => openJoinProject()}
      />
    );
  }

  return <OnboardingScreen onDone={handleDone} activeTab={activeTab} onSelectTab={setActiveTab} />;
}

/**
 * NEmpty board: a tab that exists but has nothing in it yet — its title,
 * the floating brief card (Chat gets a quiet chat mark instead), the empty
 * line, and the two ways to fill it: read a brief, or join with a code.
 */
function EmptyTab({
  tab,
  pageTitle,
  title,
  onSelectTab,
  onCreate,
  onJoin,
}: {
  tab: NavTab;
  pageTitle: string;
  title: string;
  onSelectTab: (tab: NavTab) => void;
  onCreate: () => void;
  onJoin: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <GlassScene style={styles.screen}>
      <StatusBar style="dark" />
      <GlassTarget>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: Math.max(insets.top, 20) + 20, paddingBottom: 120 + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Rise>
            <Text style={startType.h1} accessibilityRole="header">
              {pageTitle}
            </Text>
          </Rise>

          {tab === 'projects' ? (
            <NoProjectArt />
          ) : (
            <View style={styles.chatArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={styles.chatTile}>
                <Icon name="chat" size={30} color={look.lavenderInk} strokeWidth={1.8} />
              </View>
            </View>
          )}

          <Rise delay={60}>
            <EmptyTitle>{title}</EmptyTitle>
          </Rise>
          <StartTiles onCreate={onCreate} onJoin={onJoin} />
        </ScrollView>
      </GlassTarget>

      <BottomFade />
      <BottomNav active={tab} onSelect={onSelectTab} canInvite={false} />
    </GlassScene>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  // .a-pad: 20 in from the sides.
  content: {
    paddingHorizontal: 20,
  },
  // Same 250 of room as the Projects art, so both tabs sit alike.
  chatArt: {
    height: 250,
    marginTop: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatTile: {
    width: 88,
    height: 88,
    borderRadius: 28,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
