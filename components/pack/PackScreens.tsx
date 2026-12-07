import { StyleSheet, View } from 'react-native';
import { BooksScreen } from '../../screens/BooksScreen';
import { PackScreen } from '../../screens/PackScreen';
import { SharedSetScreen } from '../../screens/SharedSetScreen';
import { useNavigation } from '../../state/NavigationProvider';
import { isBooksRoute } from '../../state/packRoutes';
import { colors } from '../../theme';

/**
 * Books, syllabus, "what did you learn today", today's pack and a set
 * shared with your class, over the tabs while `packRoute` is set
 * (state/packRoutes.ts). A new route mounts its screen fresh.
 */
export function PackScreens() {
  const { packRoute } = useNavigation();
  if (!packRoute) return null;
  const key = JSON.stringify(packRoute);
  return (
    <View style={styles.layer}>
      {packRoute.name === 'sharedSet' ? (
        <SharedSetScreen key={key} quizId={packRoute.quizId} />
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
