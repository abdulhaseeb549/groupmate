import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackToStudy } from '../components/BackToStudy';
import { BottomNav, NAV_HEIGHT, NavTab, navBottom } from '../components/BottomNav';
import { GlassScene, GlassTarget } from '../components/Glass';
import { CapacityModal } from '../components/CapacityModal';
import { DistributionEditor } from '../components/DistributionEditor';
import { DueDateModal } from '../components/DueDateModal';
import { Icon } from '../components/Icon';
import { InviteModal } from '../components/InviteModal';
import { Rise } from '../components/home/homeMotion';
import { LookSegmented } from '../components/projects/LookSegmented';
import { card, font, Label } from '../components/projects/look';
import { ProjectHero, ProjectStats, ProjectTopBar } from '../components/projects/ProjectHero';
import { RequirementsList, WorkloadList } from '../components/projects/ProjectSections';
import { ProjectTimeline } from '../components/projects/ProjectTimeline';
import { ProjectSwitcher } from '../components/ProjectSwitcher';
import { RebalanceSuggestions } from '../components/RebalanceSuggestions';
import { RequirementEditDialog } from '../components/RequirementEditDialog';
import { Requirement } from '../data/requirements';
import { ProjectHealth } from '../state/projectState';
import { useAuth } from '../state/AuthProvider';
import { useChatUnread } from '../state/chatUnread';
import { notifyNudge } from '../state/pushNotifications';
import { useProject } from '../state/ProjectRepository';
import { colors } from '../theme';
import { formatDueDate } from '../utils/dates';
import { StatusScrim } from '../components/StatusScrim';

type Props = {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
};

const FILTERS = ['My tasks', 'All'] as const;
type Filter = (typeof FILTERS)[number];
const SECTIONS = ['Timeline', 'Requirements', 'Workload'] as const;
type Section = (typeof SECTIONS)[number];

/**
 * Board NProjects: the project's name (tap to switch), Invite, the
 * periwinkle hero (done ring, health, days left, faces, hand-in date), two
 * stat tiles, then Timeline / Requirements / Workload. Everything is the
 * project's real data; the task-by-person board that used to be its own
 * "Tasks" view now sits under Workload.
 */
export function ProjectsScreen({ activeTab, onSelectTab }: Props) {
  const insets = useSafeAreaInsets();
  const { project, tasks, projectState, schedule, members } = useProject();
  const { session, profile } = useAuth();
  const { hasUnread } = useChatUnread();
  const currentUserId = session?.user.id;
  const [filter, setFilter] = useState<Filter>('My tasks');
  const [capacityVisible, setCapacityVisible] = useState(false);
  const [switcherVisible, setSwitcherVisible] = useState(false);
  const [dueDateVisible, setDueDateVisible] = useState(false);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [editingRequirement, setEditingRequirement] = useState<Requirement | null>(null);
  const [section, setSection] = useState<Section>('Timeline');
  const [switchedOnce, setSwitchedOnce] = useState(false);
  // Session-only — a nudge is a nudge, not a queue; once sent this view
  // shows it as sent rather than letting the same tap fire again.
  const [nudgedIds, setNudgedIds] = useState<Set<string>>(new Set());

  function handleNudge(memberId: string) {
    if (nudgedIds.has(memberId)) return;
    setNudgedIds((prev) => new Set(prev).add(memberId));
    notifyNudge(memberId, profile?.fullName ?? 'Someone', project.name, project.id);
  }

  const filteredMemberIds =
    filter === 'My tasks' ? (currentUserId ? [currentUserId] : []) : members.map((m) => m.id);
  const today = useMemo(() => new Date(), []);

  const percent = Math.round(projectState.taskProgress.pct * 100);
  const daysLabel = daysRemainingLabel(projectState.daysRemaining, projectState.health);

  const workload = members.map((member) => {
    const memberTasks = tasks.filter((t) => t.assigneeId === member.id);
    const done = memberTasks.filter((t) => t.status === 'completed').length;
    return { member, done, total: memberTasks.length };
  });

  return (
    <GlassScene style={styles.screen}>
      <GlassTarget>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: navBottom(insets.bottom) + NAV_HEIGHT + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          <Rise>
            {/* Projects is a page under Study (Study → Group work): back, then the project's bar. */}
            <View style={styles.topRow}>
              <BackToStudy />
              <View style={styles.topBar}>
                <ProjectTopBar
                  context={[project.course, project.team].filter(Boolean).join(' · ')}
                  name={project.name}
                  onSwitch={() => setSwitcherVisible(true)}
                  onInvite={() => setInviteVisible(true)}
                />
              </View>
            </View>
          </Rise>

          <Rise delay={60}>
            <ProjectHero
              percent={percent}
              health={projectState.health}
              daysLabel={daysLabel}
              members={members}
              dueLabel={`Due ${formatDueDate(project.dueDate, today)}`}
              onDue={() => setDueDateVisible(true)}
            />
            <ProjectStats
              reqMet={projectState.requirementProgress.met}
              reqTotal={projectState.requirementProgress.total}
              tasksDone={projectState.taskProgress.done}
              tasksTotal={projectState.taskProgress.total}
            />
            {schedule.projectAtRisk ? (
              <View style={styles.warning} accessibilityRole="alert">
                <Icon name="exclamation" size={16} color={colors.redText} strokeWidth={2.4} />
                <Text style={styles.warningText}>At this pace the work won't finish by the due date.</Text>
              </View>
            ) : null}
          </Rise>

          <Rise delay={90}>
            <LookSegmented
              label="Project views"
              role="tablist"
              value={section}
              onChange={(next) => {
                setSwitchedOnce(true);
                setSection(next);
              }}
              options={SECTIONS.map((s) => ({ value: s, label: s }))}
              style={styles.segs}
            />
          </Rise>

          <Rise replayKey={section} delay={switchedOnce ? 0 : 120}>
            {section === 'Timeline' ? (
              <ProjectTimeline
                tasks={tasks}
                schedule={schedule}
                dueDate={project.dueDate}
                today={today}
                nudgedIds={nudgedIds}
                onNudge={handleNudge}
              />
            ) : null}

            {section === 'Requirements' ? (
              <>
                <Label>Requirements</Label>
                <RequirementsList states={projectState.requirementStates} onEdit={setEditingRequirement} />
              </>
            ) : null}

            {section === 'Workload' ? (
              <>
                <WorkloadList
                  workload={workload}
                  currentUserId={currentUserId}
                  nudgedIds={nudgedIds}
                  onNudge={handleNudge}
                  onEditHours={() => setCapacityVisible(true)}
                />
                <View style={styles.rebalance}>
                  <RebalanceSuggestions today={today} />
                </View>
                <Label>Tasks</Label>
                <LookSegmented
                  label="Whose tasks"
                  value={filter}
                  onChange={setFilter}
                  options={FILTERS.map((f) => ({ value: f, label: f }))}
                />
                <View style={[card, styles.board]}>
                  <DistributionEditor members={filteredMemberIds} includeUnclaimed={filter !== 'My tasks'} />
                </View>
              </>
            ) : null}
          </Rise>
        </ScrollView>
      </GlassTarget>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', 'rgba(250,249,247,0.92)', colors.bg]}
        locations={[0, 0.6, 1]}
        style={styles.fadeB}
      />

      <BottomNav active={activeTab} onSelect={onSelectTab} chatUnread={hasUnread} />

      <ProjectSwitcher visible={switcherVisible} onClose={() => setSwitcherVisible(false)} />
      <InviteModal visible={inviteVisible} onClose={() => setInviteVisible(false)} />
      <CapacityModal visible={capacityVisible} onClose={() => setCapacityVisible(false)} />
      <DueDateModal visible={dueDateVisible} onClose={() => setDueDateVisible(false)} />
      <RequirementEditDialog requirement={editingRequirement} onClose={() => setEditingRequirement(null)} />
    </GlassScene>
  );
}

// "All requirements met" once ready — a days count stops mattering at that point.
function daysRemainingLabel(daysRemaining: number, health: ProjectHealth): string {
  if (health === 'ready') return 'All requirements met';
  if (daysRemaining === 0) return 'Due today';
  if (daysRemaining > 0) return `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} left`;
  const overdue = Math.abs(daysRemaining);
  return `${overdue} ${overdue === 1 ? 'day' : 'days'} overdue`;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  topBar: {
    flex: 1,
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    backgroundColor: colors.redSoft,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  warningText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.redText,
  },
  segs: {
    marginTop: 16,
  },
  rebalance: {
    marginTop: 12,
  },
  board: {
    marginTop: 12,
    padding: 16,
  },
  fadeB: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
  },
});
