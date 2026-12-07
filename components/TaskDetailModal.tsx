import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from './ConfirmDialog';
import { Icon, IconName } from './Icon';
import { TaskFormModal } from './TaskFormModal';
import { useHeaderScrim } from './StatusScrim';
import { mix } from './books/KeyPoints';
import { Rise, useReduceMotion } from './home/homeMotion';
import { LookButton, LookButton2, Sparkle } from './projects/LookButton';
import { LookSheet } from './projects/LookSheet';
import { card, ErrorNote, Face, font, Label, NobodyFace } from './projects/look';
import { CircleButton } from './study/ui';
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

const PRIORITY: Record<Priority, { label: string; dot: string }> = {
  high: { label: 'High', dot: colors.red },
  medium: { label: 'Medium', dot: look.sun },
  low: { label: 'Low', dot: 'rgba(255,255,255,0.55)' },
};

const STATUS: Record<TaskStatus, { label: string; dot: string }> = {
  not_started: { label: 'Not started', dot: 'rgba(255,255,255,0.7)' },
  in_progress: { label: 'In progress', dot: look.sun },
  completed: { label: 'Done', dot: '#5FD3A0' },
};

/** The chapter page's header (components/books/ChapterPage.tsx). */
const HEAD_GRADIENT = ['#6C80F6', '#7479EE', '#7A70E9'] as const;

type TileHue = { top: string; bottom: string; ink: string };
/** The project page's number tiles (ProjectStats): butter, lavender; mint for done, coral for behind. */
const HUE: Record<'butter' | 'lavender' | 'mint' | 'coral', TileHue> = {
  butter: { top: '#FFF6DA', bottom: look.butter, ink: '#9A6400' },
  lavender: { top: '#F3F2FF', bottom: look.lavender, ink: look.lavenderInk },
  mint: { top: '#EEFAF4', bottom: look.mintPale, ink: look.mintInk },
  coral: { top: '#FFF7F6', bottom: colors.redSoft, ink: colors.redText },
};

/** What to write: the lavender tile with a lip, as the MCQs tab's set (SetHero). */
const WRITE_LIP = mix(look.periwinkle, look.lavender, 0.25);

// Waits out the More sheet's exit before opening what it asked for, so two
// modals are never presenting at once.
const AFTER_SHEET_MS = 260;

/**
 * The task page, in the look of the chapter and project pages (his ask,
 * 7 Dec: "make it as other screens"): the periwinkle header with the
 * project, the title and glass chips (status, priority, hours, section),
 * then the start-by / done-by tiles, who's on it, what to write with its
 * outline, and where it sits in the plan. Share and the main status action
 * are pinned to the thumb zone; edit, move back and delete live behind More.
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
  // Behind the clock: the header's white icons, then a band once the sheet reaches the clock.
  const scrim = useHeaderScrim();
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

  const priority = PRIORITY[task.priority];
  const status = STATUS[task.status];
  const done = task.status === 'completed';
  const urgent = task.dueUrgent && !done;
  const taskSchedule = schedule.byTaskId[task.id];
  const tiles = factTiles(task, taskSchedule, today);
  const canClaim = task.assigneeId === null && !!currentUserId;
  const hours = task.effortHours ? Number(task.effortHours.toFixed(1)) : null;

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
          <View style={styles.backdrop} pointerEvents="none" />
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} {...scrim.scroll}>
            <LinearGradient
              colors={[...HEAD_GRADIENT]}
              locations={[0, 0.62, 1]}
              style={[styles.hero, { paddingTop: insets.top + 16 }]}
              onLayout={scrim.onHeaderLayout}
            >
              <View style={styles.headDeco} pointerEvents="none">
                <View style={styles.headDecoInner} />
              </View>
              <View style={styles.topBar}>
                <CircleButton onPress={close} label="Back" glyph="back" tone="onColor" />
                <CircleButton onPress={() => setMoreOpen(true)} label="More" glyph="more" tone="onColor" />
              </View>
              <Rise>
                <Text style={styles.eyebrow} numberOfLines={1}>
                  {project.name}
                </Text>
                <Text style={styles.h1} accessibilityRole="header" numberOfLines={3}>
                  {task.title}
                </Text>
                <View style={styles.chips}>
                  <HeadChip dot={status.dot} text={status.label} />
                  <HeadChip dot={priority.dot} text={priority.label} a11y={`${priority.label} priority`} />
                  {hours ? <HeadChip icon="clock" text={`${hours}h`} a11y={`About ${hours} ${hours === 1 ? 'hour' : 'hours'} of work`} /> : null}
                  {task.dueLabel && !done ? <HeadChip icon="calendar" text={task.dueLabel} urgent={urgent} /> : null}
                  {task.sectionRef ? <HeadChip text={task.sectionRef} a11y={`Section ${task.sectionRef}`} /> : null}
                </View>
              </Rise>
            </LinearGradient>

            <View style={[styles.body, { paddingBottom: 56 + 26 + 40 + Math.max(insets.bottom, 0) }]}>
              {tiles.length > 0 ? (
                <Rise delay={60}>
                  <View style={styles.tiles}>
                    {tiles.map((t) => (
                      <FactTile key={t.key} tile={t} />
                    ))}
                  </View>
                </Rise>
              ) : null}

              <Rise delay={100}>
                <Label style={tiles.length > 0 ? styles.labGap : styles.labFirst}>Who's on it</Label>
                <View style={[card, styles.who]}>
                  {canClaim ? (
                    <View style={styles.claimRow}>
                      <Text style={styles.claimText}>Nobody has it yet</Text>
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
                      face={<NobodyFace size={46} />}
                    />
                    {members.map((member) => (
                      <Pick
                        key={member.id}
                        label={member.id === currentUserId ? 'You' : member.name.split(' ')[0]}
                        selected={member.id === task.assigneeId}
                        onPress={() => reassignTask(task.id, member.id)}
                        face={<Face initials={member.initials} bg={member.bg} fg={member.fg} size={46} />}
                      />
                    ))}
                  </ScrollView>
                </View>
                {claimError ? <ErrorNote text={claimError} style={styles.gap12} /> : null}
              </Rise>

              <Rise delay={140}>
                <View style={[styles.write, { boxShadow: `0 3px 0 ${WRITE_LIP}, 0 10px 22px rgba(28,22,51,0.07)` }]}>
                  <LinearGradient colors={['#F3F2FF', look.lavender]} style={styles.writeFill}>
                    <View style={styles.writeHead}>
                      <View style={styles.writeTile}>
                        <Sparkle size={15} />
                      </View>
                      <Text style={styles.writeLabel} accessibilityRole="header">
                        What to write
                      </Text>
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
                    {hasOutline ? (
                      <View style={styles.outline} accessibilityLabel="Outline">
                        {task.outline!.map((point, i) => (
                          <View key={i} style={styles.outlineRow}>
                            {i > 0 ? <View style={styles.outlineDivider} /> : null}
                            <View style={styles.outlineMark}>
                              <View style={styles.outlineDot} />
                            </View>
                            <Text style={styles.outlineText}>{point}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </LinearGradient>
                </View>
                {helpError ? <ErrorNote text={helpError} style={styles.gap12} /> : null}
              </Rise>

              <PlanCard
                task={task}
                tasks={tasks}
                requirements={requirements}
                taskRequirements={taskRequirements}
                taskDependencies={taskDependencies}
                schedule={taskSchedule}
              />

              {shareError ? <ErrorNote text={shareError} style={styles.gap12} /> : null}
            </View>
          </ScrollView>
          {scrim.node}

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

/** A see-through white chip on the header: a coloured dot or a small icon, then its word. */
function HeadChip({ text, dot, icon, urgent, a11y }: { text: string; dot?: string; icon?: IconName; urgent?: boolean; a11y?: string }) {
  return (
    <View style={[styles.chip, urgent && styles.chipUrgent]} accessible accessibilityLabel={a11y ?? text}>
      {dot ? <View style={[styles.chipDot, { backgroundColor: dot }]} /> : null}
      {icon ? <Icon name={icon} size={13} color="#FFFFFF" strokeWidth={2.2} /> : null}
      <Text style={styles.chipText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

type Tile = { key: string; hue: TileHue; icon: IconName; value: string; suffix?: string; label: string; urgent?: boolean; a11y: string };

/** "15 Dec" as the tile's big 15 and its small " Dec" (or " Dec 2027"). */
function dayParts(date: Date, today: Date): { value: string; suffix: string } {
  const words = formatShortDate(date, today).split(' ');
  return { value: words[0], suffix: ` ${words.slice(1).join(' ')}` };
}

/**
 * The two number tiles under the header: start by and done by from the
 * plan's backward schedule; the day it was done once it is; the hours of
 * work when there is room. A tile with nothing true to say drops out.
 */
function factTiles(task: Task, schedule: TaskSchedule | undefined, today: Date): Tile[] {
  const tiles: Tile[] = [];
  const hours = task.effortHours ? Number(task.effortHours.toFixed(1)) : null;
  if (task.status === 'completed') {
    if (task.completedAt) {
      const on = new Date(task.completedAt);
      tiles.push({ key: 'done', hue: HUE.mint, icon: 'tick', ...dayParts(on, today), label: 'Done', a11y: `Done ${formatShortDate(on, today)}` });
    }
  } else if (schedule) {
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const now = schedule.atRisk || schedule.latestStart.getTime() < startOfToday;
    tiles.push(
      now
        ? {
            key: 'start',
            hue: schedule.atRisk ? HUE.coral : HUE.butter,
            icon: 'calendar',
            value: 'Now',
            label: schedule.atRisk ? 'Behind plan' : 'Start by',
            urgent: schedule.atRisk,
            a11y: schedule.atRisk ? 'Behind plan, start now' : 'Start now',
          }
        : {
            key: 'start',
            hue: HUE.butter,
            icon: 'calendar',
            ...dayParts(schedule.latestStart, today),
            label: 'Start by',
            a11y: `Start by ${formatShortDate(schedule.latestStart, today)}`,
          }
    );
    tiles.push({
      key: 'finish',
      hue: HUE.lavender,
      icon: 'flag',
      ...dayParts(schedule.latestFinish, today),
      label: 'Done by',
      a11y: `Done by ${formatShortDate(schedule.latestFinish, today)}`,
    });
  }
  if (tiles.length < 2 && hours) {
    tiles.push({
      key: 'work',
      hue: tiles.length > 0 ? HUE.lavender : HUE.butter,
      icon: 'clock',
      value: String(hours),
      suffix: ' h',
      label: 'Of work',
      a11y: `About ${hours} ${hours === 1 ? 'hour' : 'hours'} of work`,
    });
  }
  return tiles;
}

/** The project page's count tile (ProjectStats): the number and its word on the left, the icon top right. */
function FactTile({ tile }: { tile: Tile }) {
  return (
    <LinearGradient colors={[tile.hue.top, tile.hue.bottom]} style={styles.tile} accessible accessibilityLabel={tile.a11y}>
      <View style={styles.tileIcon}>
        <Icon name={tile.icon} size={22} color={tile.hue.ink} strokeWidth={2} />
      </View>
      <Text style={[styles.tileNum, tile.urgent && { color: colors.redText }]} numberOfLines={1}>
        {tile.value}
        {tile.suffix ? <Text style={styles.tileOf}>{tile.suffix}</Text> : null}
      </Text>
      <Text style={[styles.tileLabel, tile.urgent && { color: colors.redText }]} numberOfLines={1}>
        {tile.label}
      </Text>
    </LinearGradient>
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
 * Where the task sits in the plan: what it waits on, what it unblocks and
 * which part of the brief it counts toward, one row each with a colour
 * square (butter waiting, mint once that is done, sky unblocks, lavender
 * the brief). Nothing to say, no card.
 */
function PlanCard({
  task,
  tasks,
  requirements,
  taskRequirements,
  taskDependencies,
  schedule,
}: {
  task: Task;
  tasks: Task[];
  requirements: { id: string; label: string }[];
  taskRequirements: { taskId: string; requirementId: string }[];
  taskDependencies: { taskId: string; dependsOnTaskId: string }[];
  schedule?: TaskSchedule;
}) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const waitingOn = taskDependencies
    .filter((d) => d.taskId === task.id)
    .map((d) => byId.get(d.dependsOnTaskId))
    .filter((t): t is Task => Boolean(t));
  // The schedule already resolves these to titles (projectSchedule.ts).
  const unblocks = schedule?.blocks ?? [];
  const reqIds = new Set(taskRequirements.filter((r) => r.taskId === task.id).map((r) => r.requirementId));
  const countsToward = requirements.filter((r) => reqIds.has(r.id));

  const rows: { key: string; icon: IconName; bg: string; fg: string; title: string; meta: string; done?: boolean }[] = [];
  for (const t of waitingOn) {
    const ready = t.status === 'completed';
    rows.push({
      key: `w-${t.id}`,
      icon: ready ? 'tick' : 'clock',
      bg: ready ? look.mintPale : look.butter,
      fg: ready ? look.mintInk : look.butterInk,
      title: t.title,
      meta: ready ? 'Waited on · done' : 'Waiting on',
      done: ready,
    });
  }
  unblocks.forEach((title, i) => rows.push({ key: `u-${i}`, icon: 'arrowRight', bg: look.sky, fg: look.skyInk, title, meta: 'Unblocks' }));
  for (const r of countsToward) {
    rows.push({ key: `r-${r.id}`, icon: 'documentLines', bg: look.lavender, fg: look.lavenderInk, title: r.label, meta: 'Counts toward' });
  }
  if (rows.length === 0) return null;

  return (
    <Rise delay={180}>
      <Label style={styles.labGap}>Plan</Label>
      <View style={[card, styles.plan]}>
        {rows.map((row, i) => (
          <View key={row.key} style={styles.planRow} accessible accessibilityLabel={`${row.meta}: ${row.title}`}>
            {i > 0 ? <View style={styles.planDivider} /> : null}
            <View style={[styles.planIcon, { backgroundColor: row.bg }]}>
              <Icon name={row.icon} size={18} color={row.fg} strokeWidth={2} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.planTitle, row.done && styles.planDone]} numberOfLines={3}>
                {row.title}
              </Text>
              <Text style={styles.planMeta}>{row.meta}</Text>
            </View>
          </View>
        ))}
      </View>
    </Rise>
  );
}

/** A face to give the task to: a purple ring and a tick on the one who has it. */
function Pick({ label, selected, onPress, face }: { label: string; selected: boolean; onPress: () => void; face: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pick, pressed && styles.pickPressed]}
    >
      <View style={[styles.pickRing, selected && styles.pickRingOn]}>
        {face}
        {selected ? (
          <View style={styles.pickTick}>
            <Icon name="check" size={10} color="#FFFFFF" strokeWidth={3.4} />
          </View>
        ) : null}
      </View>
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
    backgroundColor: HEAD_GRADIENT[0],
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
  // The chapter page's header (ChapterPage s.head and its rings).
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 48,
    overflow: 'hidden',
  },
  headDeco: {
    position: 'absolute',
    right: -158,
    top: -188,
    width: 396,
    height: 396,
    borderRadius: 198,
    backgroundColor: 'rgba(255,255,255,0.035)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headDecoInner: { width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(255,255,255,0.07)' },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    marginTop: 12,
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.85)',
  },
  h1: {
    marginTop: 2,
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.4,
    color: '#FFFFFF',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 14,
  },
  // The chapter tabs' glass: white at 18% with a hairline rim.
  chip: {
    height: 28,
    paddingHorizontal: 11,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.35)',
  },
  chipUrgent: {
    backgroundColor: colors.red,
    boxShadow: 'none',
  },
  chipDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 16,
    color: '#FFFFFF',
  },
  body: {
    flexGrow: 1,
    marginTop: -30,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  // ProjectStats' tiles: 112 high, the number and word on the left, the icon top right.
  tiles: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    flex: 1,
    height: 112,
    borderRadius: 24,
    paddingVertical: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  tileIcon: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileNum: {
    fontFamily: font.semiBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  tileOf: {
    fontFamily: font.medium,
    fontSize: 18,
    letterSpacing: 0,
    color: colors.muted,
  },
  tileLabel: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: '#3C3A47',
  },
  labFirst: {
    marginTop: 0,
    marginBottom: 10,
  },
  labGap: {
    marginTop: 22,
    marginBottom: 10,
  },
  who: {
    paddingVertical: 14,
  },
  claimRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: look.hairline,
  },
  claimText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  claimButton: {
    height: 38,
    paddingHorizontal: 18,
    borderRadius: 19,
    backgroundColor: colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimButtonText: {
    fontFamily: font.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
    color: '#FFFFFF',
  },
  picksScroll: { flexGrow: 0 },
  picks: {
    paddingHorizontal: 12,
    gap: 6,
  },
  pick: {
    width: 64,
    alignItems: 'center',
    gap: 6,
  },
  pickPressed: {
    opacity: 0.7,
  },
  pickRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickRingOn: {
    borderColor: colors.purple,
  },
  pickTick: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickLabel: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  pickLabelOn: {
    color: colors.ink,
  },
  // What to write: SetHero's lavender tile with its lip.
  write: {
    marginTop: 22,
    borderRadius: 24,
  },
  writeFill: {
    borderRadius: 24,
    padding: 16,
  },
  writeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 36,
  },
  writeTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  writeLabel: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  writeText: {
    marginTop: 10,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  helpButton: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.purple,
  },
  helpButtonText: {
    fontFamily: font.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
    color: '#FFFFFF',
  },
  outline: {
    marginTop: 8,
  },
  outlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 46,
    paddingVertical: 8,
  },
  outlineDivider: {
    position: 'absolute',
    left: 36,
    right: 0,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(63,68,184,0.16)',
  },
  outlineMark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: look.periwinkle,
  },
  outlineText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  plan: {
    overflow: 'hidden',
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 11,
    paddingLeft: 12,
    paddingRight: 14,
  },
  planDivider: {
    position: 'absolute',
    left: 64,
    right: 14,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
  },
  planIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planTitle: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  planDone: {
    color: colors.muted,
  },
  planMeta: {
    marginTop: 2,
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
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
