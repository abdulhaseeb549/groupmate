import { StyleSheet, View } from 'react-native';
import { AskScreen } from '../../screens/AskScreen';
import { ExamAddScreen } from '../../screens/ExamAddScreen';
import { ExamPlanScreen } from '../../screens/ExamPlanScreen';
import { ExamScreen } from '../../screens/ExamScreen';
import { useNavigation } from '../../state/NavigationProvider';
import { clearAgentNotice } from '../../state/studyAgent';
import { colors } from '../../theme';
import { ChangeSheet } from './ChangeSheet';

/**
 * Draws the study agent's screens over the tabs (state/agentRoutes.ts).
 * Mounted once beside the tabs in App.tsx; renders nothing when no agent
 * screen is open. The tabs stay mounted underneath, so Home keeps its place.
 */
export function AgentScreens() {
  const { agentRoutes, closeAgent } = useNavigation();
  if (agentRoutes.length === 0) return null;

  const top = agentRoutes[agentRoutes.length - 1];
  // The change sheet sits over whatever screen is under it.
  let screenIndex = agentRoutes.length - 1;
  while (screenIndex >= 0 && agentRoutes[screenIndex].name === 'change') screenIndex--;
  const screen = screenIndex >= 0 ? agentRoutes[screenIndex] : null;

  return (
    <>
      {screen ? (
        <View style={styles.layer} key={`${screenIndex}-${screen.name}`}>
          {screen.name === 'ask' ? <AskScreen /> : null}
          {screen.name === 'examAdd' ? <ExamAddScreen examId={screen.examId} draft={screen.draft} /> : null}
          {screen.name === 'examPlan' ? <ExamPlanScreen plan={screen.plan} draftExamId={screen.draftExamId} /> : null}
          {screen.name === 'exam' ? <ExamScreen examId={screen.examId} /> : null}
        </View>
      ) : null}
      <ChangeSheet
        change={top.name === 'change' ? top.change : null}
        onClose={() => closeAgent()}
        onChanged={(c) => {
          if (c.status === 'undone' || c.status === 'dismissed') clearAgentNotice(c.id);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
});
