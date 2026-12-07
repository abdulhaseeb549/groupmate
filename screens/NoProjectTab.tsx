import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackToStudy } from '../components/BackToStudy';
import { BottomNav, NAV_HEIGHT, NavTab, navBottom } from '../components/BottomNav';
import { GlassScene, GlassTarget } from '../components/Glass';
import { Rise } from '../components/intro/motion';
import { EmptyTitle, NoProjectArt, StartTiles } from '../components/start/EmptyStart';
import { Icon } from '../components/Icon';
import { BottomFade, startType } from '../components/start/parts';
import { useNavigation } from '../state/NavigationProvider';
import { colors, look } from '../theme';
import { StatusScrim } from '../components/StatusScrim';

/**
 * The Projects or Chat tab for a student with no group project.
 *
 * GroupMate is a study app first and group projects are optional: with no
 * project, Home, Study, the calendar, the ask box and Settings all work as
 * usual (App.tsx mounts the same tabs either way). Only these two tabs have
 * nothing to show, so they say so and offer the two ways to fill them:
 * New project, or Join with a code.
 */
export function NoProjectTab({ tab, onSelectTab }: { tab: 'projects' | 'chat'; onSelectTab: (tab: NavTab) => void }) {
  const { openNewProject, openJoinProject } = useNavigation();
  return (
    <EmptyTab
      tab={tab}
      pageTitle={tab === 'projects' ? 'Projects' : 'Chats'}
      title={tab === 'projects' ? 'No project yet' : 'No one to chat with yet'}
      onSelectTab={onSelectTab}
      onCreate={openNewProject}
      onJoin={() => openJoinProject()}
    />
  );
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
            { paddingTop: insets.top + 12, paddingBottom: navBottom(insets.bottom) + NAV_HEIGHT + 24 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Rise>
            {/* Projects and Chat are pages under Study: back, then the title. */}
            <View style={styles.topRow}>
              <BackToStudy />
              <Text style={[startType.h1, styles.title]} accessibilityRole="header">
                {pageTitle}
              </Text>
            </View>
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
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />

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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  title: {
    flex: 1,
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
