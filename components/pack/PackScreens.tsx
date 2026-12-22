import { StyleSheet, View } from 'react-native';
import { BooksScreen } from '../../screens/BooksScreen';
import { PackScreen } from '../../screens/PackScreen';
import { SharedSetScreen } from '../../screens/SharedSetScreen';
import { GroupsScreen } from '../../screens/GroupsScreen';
import { GroupChatScreen } from '../../screens/GroupChatScreen';
import { TricksScreen } from '../../screens/TricksScreen';
import { CourseSyllabus } from '../setup/SetupScreens';
import { useAuth } from '../../state/AuthProvider';
import { useNavigation } from '../../state/NavigationProvider';
import { isBooksRoute } from '../../state/packRoutes';
import { colors } from '../../theme';

/**
 * Books, syllabus, "what did you learn today", today's pack, a set
 * shared with your class and study groups, over the tabs while `packRoute` is set
 * (state/packRoutes.ts). A new route mounts its screen fresh.
 */
export function PackScreens() {
  const { packRoute, closePack } = useNavigation();
  const userId = useAuth().session?.user.id;
  if (!packRoute) return null;
  const key = JSON.stringify(packRoute);
  return (
    <View style={styles.layer}>
      {packRoute.name === 'sharedSet' ? (
        <SharedSetScreen key={key} quizId={packRoute.quizId} back={packRoute.back ?? null} />
      ) : packRoute.name === 'groups' ? (
        <GroupsScreen key={key} join={packRoute.join ?? null} />
      ) : packRoute.name === 'group' ? (
        <GroupChatScreen key={key} groupId={packRoute.groupId} />
      ) : packRoute.name === 'tricks' ? (
        <TricksScreen key={key} />
      ) : packRoute.name === 'courseSyllabus' ? (
        userId ? <CourseSyllabus key={key} userId={userId} onClose={closePack} /> : null
      ) : isBooksRoute(packRoute) ? (
        <BooksScreen key={key} route={packRoute} />
      ) : (
        <PackScreen key={key} route={packRoute} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
});
