import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from './ConfirmDialog';
import { Icon, IconName } from './Icon';
import { TaskFormModal } from './TaskFormModal';
import { PressScale, useReduceMotion } from './home/homeMotion';
import { LookButton, LookButton2, Sparkle } from './projects/LookButton';
import { LookSheet } from './projects/LookSheet';
import { card, ErrorNote, Face, font, ink, Label, NobodyFace, toneFor, whiteCircle } from './projects/look';
import { Task, Priority, TaskStatus } from '../data/tasks';
import { useAuth } from '../state/AuthProvider';
import { shareTask } from '../state/messages';
import { useNavigation } from '../state/NavigationProvider';
import { notifyMessage } from '../state/pushNotifications';
import { useProject } from '../state/ProjectRepository';
import { TaskSchedule } from '../state/projectSchedule';
import { colors, look } from '../theme';
import { formatShortDate } from '../utils/dates';

type Props = {
  taskId: string | null;
  onClose: () => void;
  /** Fires after this modal successfully claims a task — lets a caller (e.g. chat) show its own confirmation. */
  onClaimed?: (task: Task) => void;
};

const PRIORITY: Record<Priority, { label: string; bg: string; fg: string }> = {
  high: { label: 'High', bg: colors.red, fg: '#FFFFFF' },
  medium: { label: 'Medium', bg: look.sun, fg: look.butterInk },
  low: { label: 'Low', bg: 'rgba(255,255,255,0.75)', fg: colors.muted },
};

const STATUS: Record<TaskStatus, { label: string; fg: string }> = {
  not_started: { label: 'Not started', fg: colors.muted },
  in_progress: { label: 'In progress', fg: colors.purple },
  completed: { label: 'Done', fg: colors.mintText },
};

// Waits out the More sheet's exit before opening what it asked for, so two
// modals are never presenting at once.
const AFTER_SHEET_MS = 260;

/**
 * The task page (board NTask): a coloured header with the task's status,
 * priority, title and plan facts, then who has it, the AI help (what to
 * write and an outline), who to give it to, and where it sits in the plan.
 * Share and the main status action are pinned to the thumb zone; edit,
 * move back and delete live behind More.
 */
export function TaskDetailModal({ taskId, onClose, onClaimed }: Props) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const {
    project,
    tasks,
    members,
    requirements,
    taskRequirements,
    taskDependencies,
    schedule,
    setTaskStatus,
    reassignTask,
    claimTask,
    generateTaskHelp,
    removeTask,
  } = useProject();
  const { session, profile } = useAuth();
  const { goToChat } = useNavigation();
  const currentUserId = session?.user.id;
  const [helpLoading, setHelpLoading] = useState(false);
  const [helpError, setHelpError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const today = useMemo(() => new Date(), []);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // The page animates out after taskId clears, so keep drawing the last
  // task until it has gone.
  const found = tasks.find((t) => t.id === taskId);
  const lastTask = useRef<Task | undefined>(found);
  if (found) lastTask.current = found;
  const task = found ?? lastTask.current;
  const visible = found !== undefined;

  function close() {
    setHelpError(null);
    setClaimError(null);
    setShareError(null);
    setMoreOpen(false);
    onClose();
  }

  function fromMore(action: () => void) {
    setMoreOpen(false);
    timers.current.push(setTimeout(action, AFTER_SHEET_MS));
  }

  const hasGuidance = Boolean(task?.guidance && task.guidance.trim().length > 0);
  const hasOutline = Boolean(task?.outline && task.outline.length > 0);
  const hasHelp = hasGuidance || hasOutline;

  /** Help is written the first time someone asks for it on THIS task, then cached on the task. */
  async function handleHelpPress() {
    if (helpLoading || !task || hasHelp) return;
    setHelpLoading(true);
    setHelpError(null);
    const result = await generateTaskHelp(task.id);
    setHelpLoading(false);
    if (result.error) setHelpError(result.error);
  }

  function confirmDelete() {
    if (!task) return;
    setDeleting(false);
    removeTask(task.id);
    close();
  }

  async function handleClaim() {
    if (!task || claiming || !currentUserId) return;
    setClaiming(true);
    setClaimError(null);
    const result = await claimTask(task.id);
    setClaiming(false);
    if (result.error) setClaimError(result.error);
    else onClaimed?.({ ...task, assigneeId: currentUserId });
  }

  async function handleShare() {
    if (!task || sharing || !currentUserId) return;
    setSharing(true);
    setShareError(null);
    try {
      await shareTask(project.id, currentUserId, task.id);
      // Task cards always go to the whole group: notify every other member.
      const senderName = profile?.fullName ?? 'Someone';
      for (const member of members) {
        if (member.id === currentUserId) continue;
        notifyMessage(member.id, senderName, `Shared a task: ${task.title}`, project.id);
      }
      setSharing(false);
      // Land where it landed.
      close();
      goToChat();
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Could not share this task.');
      setSharing(false);
    }
  }

  if (!task) return null;

  const tone = toneFor(task);
  const priority = PRIORITY[task.priority];
  const status = STATUS[task.status];
  const done = task.status === 'completed';
  const completedDate = task.completedAt ? formatShortDate(new Date(task.completedAt), today) : null;
  const when = done && completedDate ? `Done ${completedDate}` : task.dueLabel ? task.dueLabel : null;
  const urgent = task.dueUrgent && !done;

  const primary =
    task.status === 'not_started'
      ? { label: 'Start working', next: 'in_progress' as const }
      : task.status === 'in_progress'
        ? { label: 'Finish task', next: 'completed' as const }
        : { label: 'Reopen task', next: 'not_started' as const };

  return (
    <>
      <Modal
        visible={visible}
        animationType={reduce ? 'none' : 'slide'}
        statusBarTranslucent
        onRequestClose={close}
      >
        <View style={styles.screen}>
          {/* Behind the scroll: what an iOS pull-down bounce shows above the header. */}
          <View style={[styles.backdrop, { backgroundColor: tone.bg }]} pointerEvents="none" />
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.hero, { backgroundColor: tone.bg, paddingTop: insets.top + 20 }]}>
              <View style={styles.topBar}>
                <PressScale onPress={close} accessibilityRole="button" accessibilityLabel="Back" style={whiteCircle}>
                  <Icon name="chevronLeft" size={20} color={colors.ink} strokeWidth={2.2} />
                </PressScale>
                <Text style={[styles.projectName, { color: tone.ink }]} numberOfLines={1}>
                  {project.name}
                </Text>
                <PressScale
                  onPress={() => setMoreOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="More"
                  style={whiteCircle}
                >
                  <View style={styles.dots}>
                    <View style={styles.dot} />
                    <View style={styles.dot} />
                    <View style={styles.dot} />
                  </View>
                </PressScale>
              </View>

              <View style={styles.chips}>
                <View style={[styles.chip, styles.statusChip]}>
                  <Text style={[styles.chipText, { color: status.fg }]}>{status.label}</Text>
                </View>
                <View style={[styles.chip, { backgroundColor: priority.bg }]}>
                  <Text style={[styles.chipText, { color: priority.fg }]}>{priority.label}</Text>
                </View>
              </View>

              <Text style={[styles.h1, { color: tone.title }]} accessibilityRole="header">
                {task.title}
              </Text>

              {task.effortHours || when || task.sectionRef ? (
                <View style={styles.facts}>
                  {task.effortHours ? (
                    <Fact icon="clock" color={tone.ink} text={`${Number(task.effortHours.toFixed(1))}h`} />
                  ) : null}
                  {when ? <Fact icon="calendar" color={urgent ? colors.redText : tone.ink} text={when} /> : null}
                  {task.sectionRef ? <Text style={[styles.factText, { color: tone.ink }]}>{task.sectionRef}</Text> : null}
                </View>
              ) : null}
            </View>

            <View style={[styles.body, { paddingBottom: 56 + 26 + 40 + Math.max(insets.bottom, 0) }]}>
              {task.assigneeId === null && currentUserId ? (
                <View style={[card, styles.claim]}>
                  <NobodyFace size={44} />
                  <Text style={styles.claimText}>Nobody yet</Text>
                  <Pressable
                    onPress={handleClaim}
                    disabled={claiming}
                    accessibilityRole="button"
                    accessibilityLabel={`Claim ${task.title}`}
                    style={({ pressed }) => [styles.claimButton, (pressed || claiming) && styles.pressedScale]}
                  >
                    <Text style={styles.claimButtonText}>{claiming ? 'Claiming…' : 'Claim it'}</Text>
                  </Pressable>
                </View>
              ) : null}
              {claimError ? <ErrorNote text={claimError} style={styles.gap12} /> : null}

              {hasGuidance || !hasHelp ? (
                <View style={[styles.write, task.assigneeId === null && currentUserId ? styles.gap12 : null]}>
                  <View style={styles.writeHead}>
                    <View style={styles.writeTile}>
                      <Sparkle size={14} />
                    </View>
                    <Text style={styles.writeLabel}>What to write</Text>
                    {!hasHelp ? (
                      <Pressable
                        onPress={handleHelpPress}
                        disabled={helpLoading}
                        accessibilityRole="button"
                        accessibilityState={{ busy: helpLoading }}
                        accessibilityLabel={helpLoading ? 'Writing help' : 'Get help'}
                        hitSlop={4}
                        style={({ pressed }) => [styles.helpButton, pressed && styles.pressedScale]}
                      >
                        {helpLoading ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                        <Text style={styles.helpButtonText}>{helpLoading ? 'Writing…' : 'Get help'}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {hasGuidance ? <Text style={styles.writeText}>{task.guidance}</Text> : null}
                </View>
              ) : null}
              {helpError ? <ErrorNote text={helpError} style={styles.gap12} /> : null}

              {hasOutline ? (
                <>
                  <Label style={styles.labTight}>Outline</Label>
                  <View style={[card, styles.outline]}>
                    {task.outline!.map((point, i) => (
                      <View key={i} style={styles.outlineRow}>
                        {i > 0 ? <View style={styles.outlineDivider} /> : null}
                        <Text style={[styles.outlineNum, { color: tone.accent }]}>{String(i + 1).padStart(2, '0')}</Text>
                        <Text style={styles.outlineText}>{point}</Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              <Label style={styles.labGive}>Give it to</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.picksScroll}
                contentContainerStyle={styles.picks}
                accessibilityRole="radiogroup"
                accessibilityLabel="Assigned to"
              >
                <Pick
                  label="Nobody"
                  selected={task.assigneeId === null}
                  onPress={() => reassignTask(task.id, null)}
                  face={<NobodyFace size={40} selected={task.assigneeId === null} />}
                />
                {members.map((member) => {
                  const on = member.id === task.assigneeId;
                  return (
                    <Pick
                      key={member.id}
                      label={member.name.split(' ')[0]}
                      selected={on}
                      onPress={() => reassignTask(task.id, member.id)}
                      face={
                        <Face
                          initials={member.initials}
                          bg={member.bg}
                          fg={member.fg}
                          size={40}
                          style={on ? styles.faceOn : undefined}
                        />
                      }
                    />
                  );
                })}
              </ScrollView>

              <PlanCard
                task={task}
                today={today}
                tasks={tasks}
                requirements={requirements}
                taskRequirements={taskRequirements}
                taskDependencies={taskDependencies}
                schedule={schedule.byTaskId[task.id]}
              />

              {shareError ? <ErrorNote text={shareError} style={styles.gap12} /> : null}
            </View>
          </ScrollView>

          <LinearGradient
            pointerEvents="none"
            colors={[colors.bg, 'rgba(250,249,247,0)']}
            locations={[0.3, 1]}
            start={{ x: 0, y: 1 }}
            end={{ x: 0, y: 0 }}
            style={styles.fade}
          />
          <View style={[styles.bar, { bottom: 26 + Math.max(insets.bottom, 0) }]}>
            <LookButton2
              onPress={handleShare}
              disabled={sharing}
              accessibilityLabel={`Share ${task.title} to chat`}
            >
              {sharing ? (
                <ActivityIndicator size="small" color={colors.purple} />
              ) : (
                <Icon name="share" size={20} color={colors.purple} strokeWidth={1.9} />
              )}
            </LookButton2>
            <LookButton label={primary.label} onPress={() => setTaskStatus(task.id, primary.next)} style={styles.flex} />
          </View>
        </View>

        <LookSheet visible={moreOpen} onClose={() => setMoreOpen(false)} accessibilityLabel="Task options">
          <View style={[styles.moreBody, { paddingBottom: Math.max(insets.bottom, 0) + 30 }]}>
            <View style={[card, styles.moreList]}>
              <MoreRow icon="edit" label="Edit task" onPress={() => fromMore(() => setEditing(true))} />
              {task.status === 'in_progress' ? (
                <MoreRow
                  icon="review"
                  label="Move back to not started"
                  divider
                  onPress={() => {
                    setMoreOpen(false);
                    setTaskStatus(task.id, 'not_started');
                  }}
                />
              ) : null}
              <MoreRow
                icon="trash"
                label="Delete task"
                danger
                divider
                accessibilityLabel={`Delete ${task.title}`}
                onPress={() => fromMore(() => setDeleting(true))}
              />
            </View>
          </View>
        </LookSheet>

        <TaskFormModal visible={editing} task={task} onClose={() => setEditing(false)} />
        <ConfirmDialog
          visible={deleting}
          title="Delete this task?"
          message={`"${task.title}" will be removed for everyone. This can't be undone.`}
          confirmLabel="Delete"
          destructive
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(false)}
        />
      </Modal>
    </>
  );
}

function Fact({ icon, color, text }: { icon: IconName; color: string; text: string }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={15} color={color} strokeWidth={2.2} />
      <Text style={[styles.factText, { color }]}>{text}</Text>
    </View>
  );
}

function MoreRow({
  icon,
  label,
  onPress,
  danger,
  divider,
  accessibilityLabel,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  divider?: boolean;
  accessibilityLabel?: string;
}) {
  const color = danger ? colors.redText : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [styles.moreRow, pressed && styles.rowPressed]}
    >
      {divider ? <View style={styles.moreDivider} /> : null}
      <View style={[styles.moreIcon, danger && styles.moreIconDanger]}>
        <Icon name={icon} size={18} color={color} strokeWidth={1.9} />
      </View>
      <Text style={[styles.moreText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * What the app already knows about this task's place in the plan: the dates
 * the backward schedule gives it, what it waits on, what it unblocks and
 * which part of the brief it counts toward. Rows with nothing to say drop out.
 */
function PlanCard({
  task,
  today,
  tasks,
  requirements,
  taskRequirements,
  taskDependencies,
  schedule,
}: {
  task: Task;
  today: Date;
  tasks: Task[];
  requirements: { id: string; label: string }[];
  taskRequirements: { taskId: string; requirementId: string }[];
  taskDependencies: { taskId: string; dependsOnTaskId: string }[];
  schedule?: TaskSchedule;
}) {
  const done = task.status === 'completed';
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const waitingOn = taskDependencies
    .filter((d) => d.taskId === task.id)
    .map((d) => byId.get(d.dependsOnTaskId))
    .filter((t): t is Task => Boolean(t));
  // The schedule already resolves these to titles (projectSchedule.ts).
  const unblocks = schedule?.blocks ?? [];
  const reqIds = new Set(taskRequirements.filter((r) => r.taskId === task.id).map((r) => r.requirementId));
  const countsToward = requirements.filter((r) => reqIds.has(r.id));

  const rows: { label: string; node: ReactNode }[] = [];
  if (schedule && !done) {
    const startPast = schedule.latestStart.getTime() < new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    rows.push({
      label: 'Start by',
      node: (
        <View style={styles.planValueRow}>
          <Text style={[styles.planValue, schedule.atRisk && styles.urgent]}>
            {startPast ? 'Now' : formatShortDate(schedule.latestStart, today)}
          </Text>
          {schedule.atRisk ? (
            <View style={styles.behind}>
              <Text style={styles.behindText}>Behind</Text>
            </View>
          ) : null}
        </View>
      ),
    });
    rows.push({ label: 'Done by', node: <Text style={styles.planValue}>{formatShortDate(schedule.latestFinish, today)}</Text> });
  }
  if (waitingOn.length > 0) {
    rows.push({
      label: 'Waiting on',
      node: (
        <View style={styles.planList}>
          {waitingOn.map((t) => (
            <View key={t.id} style={styles.planItem}>
              <Icon
                name={t.status === 'completed' ? 'tick' : 'clock'}
                size={14}
                color={t.status === 'completed' ? colors.mintText : colors.yellowText}
                strokeWidth={2.2}
              />
              <Text style={[styles.planValue, styles.flex, t.status === 'completed' && styles.planDone]} numberOfLines={2}>
                {t.title}
              </Text>
            </View>
          ))}
        </View>
      ),
    });
  }
  if (unblocks.length > 0) {
    rows.push({
      label: 'Unblocks',
      node: (
        <View style={styles.planList}>
          {unblocks.map((title, i) => (
            <Text key={`${i}-${title}`} style={styles.planValue} numberOfLines={2}>
              {title}
            </Text>
          ))}
        </View>
      ),
    });
  }
  if (countsToward.length > 0) {
    rows.push({
      label: 'Counts toward',
      node: (
        <View style={styles.reqChips}>
          {countsToward.map((r) => (
            <View key={r.id} style={styles.reqChip}>
              <Text style={styles.reqChipText} numberOfLines={3}>
                {r.label}
              </Text>
            </View>
          ))}
        </View>
      ),
    });
  }
  if (rows.length === 0) return null;

  return (
    <>
      <Label style={styles.labPlan}>Plan</Label>
      <View style={[card, styles.plan]}>
        {rows.map((row, i) => (
          <View key={row.label} style={styles.planRow}>
            {i > 0 ? <View style={styles.planDivider} /> : null}
            <Text style={styles.planLabel}>{row.label}</Text>
            <View style={styles.flex}>{row.node}</View>
          </View>
        ))}
      </View>
    </>
  );
}

function Pick({ label, selected, onPress, face }: { label: string; selected: boolean; onPress: () => void; face: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pick, pressed && styles.pickPressed]}
    >
      {face}
      <Text style={[styles.pickLabel, selected && styles.pickLabelOn]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
  },
  scroll: {
    flexGrow: 1,
  },
  pressedScale: {
    transform: [{ scale: 0.97 }],
  },
  rowPressed: {
    backgroundColor: '#F7F5FB',
  },
  gap12: {
    marginTop: 12,
  },
  // Header: padding 20 20 50, under the body's 34px overlap.
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 50,
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 44,
  },
  projectName: {
    flexShrink: 1,
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 3,
  },
  dot: {
    width: 3.4,
    height: 3.4,
    borderRadius: 1.7,
    backgroundColor: colors.ink,
  },
  chips: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 16,
  },
  // .a-chip at 26
  chip: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusChip: {
    backgroundColor: 'rgba(255,255,255,0.75)',
  },
  chipText: {
    fontFamily: font.semiBold,
    fontSize: 12,
    lineHeight: 16,
  },
  // .a-h
  h1: {
    marginTop: 10,
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 37,
    letterSpacing: -1.1,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 14,
    rowGap: 4,
    marginTop: 10,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  factText: {
    fontFamily: font.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
  },
  // .n-body
  body: {
    flexGrow: 1,
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  claim: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 68,
    paddingLeft: 12,
    paddingRight: 10,
    borderRadius: 22,
  },
  claimText: {
    flex: 1,
    fontFamily: font.semiBold,
    fontSize: 15.5,
    lineHeight: 21,
    color: colors.ink,
  },
  claimButton: {
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 23,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimButtonText: {
    fontFamily: font.semiBold,
    fontSize: 14.5,
    lineHeight: 19,
    color: '#FFFFFF',
  },
  // "What to write": butter card.
  write: {
    borderRadius: 22,
    backgroundColor: look.butter,
    padding: 14,
  },
  writeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  writeTile: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  writeLabel: {
    flex: 1,
    fontFamily: font.bold,
    fontSize: 13,
    lineHeight: 17,
    color: look.butterInk,
  },
  writeText: {
    marginTop: 8,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 22,
    color: ink.butterBody,
  },
  helpButton: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: look.navy,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  helpButtonText: {
    fontFamily: font.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
    color: '#FFFFFF',
  },
  labTight: {
    marginTop: 16,
    marginBottom: 8,
  },
  outline: {
    overflow: 'hidden',
    paddingHorizontal: 2,
  },
  outlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 46,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 14,
  },
  outlineDivider: {
    position: 'absolute',
    left: 54,
    right: 14,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
  },
  outlineNum: {
    width: 30,
    fontFamily: font.display,
    fontSize: 16,
    lineHeight: 20,
  },
  outlineText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  picksScroll: { flexGrow: 0 },
  labGive: {
    marginTop: 14,
    marginBottom: 8,
  },
  picks: {
    gap: 18,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  pick: {
    alignItems: 'center',
    gap: 3,
    minWidth: 44,
  },
  pickPressed: {
    opacity: 0.6,
  },
  faceOn: {
    boxShadow: `0 0 0 2.5px ${look.navy}`,
  },
  pickLabel: {
    fontFamily: font.medium,
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.muted,
  },
  pickLabelOn: {
    fontFamily: font.semiBold,
    color: colors.ink,
  },
  labPlan: {
    marginTop: 18,
    marginBottom: 8,
  },
  plan: {
    overflow: 'hidden',
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  planDivider: {
    position: 'absolute',
    left: 16,
    right: 14,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
  },
  planLabel: {
    width: 104,
    paddingTop: 1,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  planValue: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  planValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  planList: {
    gap: 6,
  },
  planItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  planDone: {
    color: colors.muted,
  },
  urgent: {
    color: colors.redText,
  },
  behind: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: colors.redSoft,
    justifyContent: 'center',
  },
  behindText: {
    fontFamily: font.semiBold,
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.redText,
  },
  reqChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  reqChip: {
    minHeight: 28,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: look.lavender,
    justifyContent: 'center',
    maxWidth: '100%',
  },
  reqChipText: {
    fontFamily: font.semiBold,
    fontSize: 12.5,
    lineHeight: 17,
    color: look.lavenderInk,
  },
  // .a-fade + .a-bottom
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
  },
  bar: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    gap: 10,
  },
  moreBody: {
    paddingHorizontal: 20,
  },
  moreList: {
    overflow: 'hidden',
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingLeft: 12,
    paddingRight: 14,
  },
  moreDivider: {
    position: 'absolute',
    left: 64,
    right: 14,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
  },
  moreIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: look.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreIconDanger: {
    backgroundColor: colors.redSoft,
  },
  moreText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
  },
});
