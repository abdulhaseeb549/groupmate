import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../Icon';
import { TaskDetailModal } from '../TaskDetailModal';
import { TaskFormModal } from '../TaskFormModal';
import { Task } from '../../data/tasks';
import { Member } from '../../data/member';
import { useAuth } from '../../state/AuthProvider';
import { useProject } from '../../state/ProjectRepository';
import { ProjectSchedule } from '../../state/projectSchedule';
import { colors, look } from '../../theme';
import { formatShortDate } from '../../utils/dates';
import { card, Face, font, Label, toneFor } from './look';

type Props = {
  tasks: Task[];
  schedule: ProjectSchedule;
  dueDate: string;
  today: Date;
  /** Members already nudged this session (owned by ProjectsScreen, shared with the workload list). */
  nudgedIds?: Set<string>;
  onNudge?: (memberId: string) => void;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 86_400_000;

type Kind = 'done' | 'behind' | 'mine' | 'theirs' | 'nobody';

type Row = {
  task: Task;
  kind: Kind;
  /** The day the row is filed under: the real latest-safe finish (or the day it was done). */
  date: Date | null;
  meta: string;
  assignee?: Member;
};

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Monday of the week `d` falls in. */
function weekStart(d: Date) {
  const day = startOfDay(d);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - ((day.getDay() + 6) % 7));
}

/**
 * Board NProjects "Timeline": every task on the day the backward scheduler
 * says it must be finished by, grouped by week. Open work that has slipped
 * past its day sits in this week (that is when it has to happen) and says
 * so in coral. Rows open the task; an unclaimed task can be claimed from
 * the row, and a teammate who is behind can be nudged from theirs.
 */
export function ProjectTimeline({ tasks, schedule, today, nudgedIds, onNudge }: Props) {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const { membersById, claimTask } = useProject();
  const { session } = useAuth();
  const me = session?.user.id;
  const day0 = startOfDay(today);
  const thisWeek = weekStart(today).getTime();

  const rows: Row[] = tasks.map((task) => {
    const s = schedule.byTaskId[task.id];
    const assignee = task.assigneeId ? membersById[task.assigneeId] : undefined;
    const first = assignee ? assignee.name.split(' ')[0] : null;
    if (task.status === 'completed') {
      const at = task.completedAt ? new Date(task.completedAt) : s?.latestFinish ?? null;
      return { task, kind: 'done', date: at, meta: doneWords(at, day0), assignee };
    }
    const kind: Kind = s?.atRisk ? 'behind' : !assignee ? 'nobody' : task.assigneeId === me ? 'mine' : 'theirs';
    const blocks = s?.blocks.length ?? 0;
    const meta =
      kind === 'behind'
        ? first
          ? `Behind · ${task.assigneeId === me ? 'start this now' : `${first} should start now`}`
          : 'Behind · nobody yet'
        : kind === 'nobody'
          ? 'Nobody yet'
          : blocks > 0
            ? `Unblocks ${blocks} ${blocks === 1 ? 'task' : 'tasks'}`
            : task.status === 'in_progress'
              ? 'In progress'
              : kind === 'mine'
                ? 'Yours'
                : 'Not started';
    return { task, kind, date: s ? s.latestFinish : null, meta, assignee };
  });

  // Group by week. Open work never files before this week; finished work
  // from earlier weeks goes in one group at the end.
  const groups = new Map<string, { label: string; order: number; rows: Row[] }>();
  for (const row of rows) {
    let key: string;
    let label: string;
    let order: number;
    if (!row.date) {
      key = 'none';
      label = 'No date yet';
      order = Number.MAX_SAFE_INTEGER - 1;
    } else {
      const filed = row.kind === 'done' ? row.date : new Date(Math.max(row.date.getTime(), day0.getTime()));
      const ws = weekStart(filed).getTime();
      if (row.kind === 'done' && ws < thisWeek) {
        key = 'done-earlier';
        label = 'Done earlier';
        order = Number.MAX_SAFE_INTEGER;
      } else {
        const weeks = Math.round((ws - thisWeek) / (7 * DAY_MS));
        key = `w${weeks}`;
        label = weeks === 0 ? 'This week' : weeks === 1 ? 'Next week' : `Week of ${formatShortDate(new Date(ws), today)}`;
        order = weeks;
      }
    }
    const g = groups.get(key) ?? { label, order, rows: [] };
    g.rows.push(row);
    groups.set(key, g);
  }
  const ordered = [...groups.values()].sort((a, b) => a.order - b.order);
  for (const g of ordered) g.rows.sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));

  async function claim(task: Task) {
    if (claimingId) return;
    setClaimingId(task.id);
    const result = await claimTask(task.id);
    setClaimingId(null);
    // The task page shows what went wrong and can try again.
    if (result.error) setOpenTaskId(task.id);
  }

  return (
    <>
      {ordered.length === 0 ? (
        <View style={[card, styles.empty]}>
          <View style={styles.emptyIcon}>
            <Icon name="clipboard" size={20} color={look.periwinkleInk} strokeWidth={1.8} />
          </View>
          <Text style={styles.emptyText}>No tasks yet</Text>
        </View>
      ) : (
        ordered.map((group, gi) => (
          <View key={group.label}>
            <Label style={gi === 0 ? styles.firstLabel : undefined}>{group.label}</Label>
            <View style={[card, styles.list]}>
              {group.rows.map((row, i) => (
                <TimelineRow
                  key={row.task.id}
                  row={row}
                  first={i === 0}
                  me={me}
                  claiming={claimingId === row.task.id}
                  nudged={row.assignee ? (nudgedIds?.has(row.assignee.id) ?? false) : false}
                  onOpen={() => setOpenTaskId(row.task.id)}
                  onClaim={me ? () => void claim(row.task) : undefined}
                  onNudge={onNudge}
                />
              ))}
            </View>
          </View>
        ))
      )}

      <Pressable
        onPress={() => setAdding(true)}
        accessibilityRole="button"
        accessibilityLabel="Add task"
        style={({ pressed }) => [styles.add, pressed && styles.addPressed]}
      >
        <Icon name="plus" size={16} color={colors.purple} strokeWidth={2.4} />
        <Text style={styles.addText}>Add task</Text>
      </Pressable>

      <TaskDetailModal taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
      <TaskFormModal visible={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function TimelineRow({
  row,
  first,
  me,
  claiming,
  nudged,
  onOpen,
  onClaim,
  onNudge,
}: {
  row: Row;
  first: boolean;
  me?: string;
  claiming: boolean;
  nudged: boolean;
  onOpen: () => void;
  onClaim?: () => void;
  onNudge?: (memberId: string) => void;
}) {
  const { task, kind, date, meta, assignee } = row;
  const tone = toneFor(task);
  const done = kind === 'done';
  const canNudge = kind === 'behind' && assignee && assignee.id !== me && onNudge;
  const spokenDate = date ? `${WEEKDAYS[date.getDay()]} ${date.getDate()}` : 'no date';
  // The row tints while its open area is held. Claim / Nudge sit beside that
  // area, not inside it: a button inside a button breaks on web and for screen readers.
  const [pressed, setPressed] = useState(false);

  return (
    <View style={[styles.row, pressed && styles.rowPressed]}>
      {first ? null : <View style={styles.divider} />}
      <View style={[styles.rowInner, done && styles.rowDone]}>
        <Pressable
          onPress={onOpen}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          accessibilityRole="button"
          accessibilityLabel={`${task.title}, ${meta}${done ? '' : `, by ${spokenDate}`}`}
          style={styles.open}
        >
          {done ? (
            <View style={styles.doneSlot}>
              <View style={styles.doneDot}>
                <Icon name="tick" size={13} color="#FFFFFF" strokeWidth={3.2} />
              </View>
            </View>
          ) : (
            <View style={[styles.tile, { backgroundColor: tone.bg }]}>
              <Text style={[styles.tileDay, { color: tone.ink }]}>{date ? WEEKDAYS[date.getDay()].toUpperCase() : '—'}</Text>
              {date ? <Text style={[styles.tileNum, { color: tone.ink }]}>{date.getDate()}</Text> : null}
            </View>
          )}
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={1}>
              {task.title}
            </Text>
            <Text style={[styles.meta, kind === 'behind' && styles.metaBehind]} numberOfLines={1}>
              {meta}
            </Text>
          </View>
        </Pressable>
        {kind === 'nobody' && onClaim ? (
          <Pressable
            onPress={onClaim}
            disabled={claiming}
            accessibilityRole="button"
            accessibilityLabel={`Claim ${task.title}`}
            hitSlop={4}
            style={({ pressed }) => [styles.claim, pressed && styles.pillPressed]}
          >
            {claiming ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.claimText}>Claim</Text>}
          </Pressable>
        ) : canNudge ? (
          <Pressable
            onPress={() => onNudge!(assignee!.id)}
            disabled={nudged}
            accessibilityRole="button"
            accessibilityLabel={nudged ? `Nudged ${assignee!.name}` : `Nudge ${assignee!.name}`}
            hitSlop={4}
            style={({ pressed }) => [styles.nudge, nudged && styles.nudgeSent, pressed && styles.pillPressed]}
          >
            <Icon
              name={nudged ? 'tick' : 'bell'}
              size={13}
              color={nudged ? colors.mintText : colors.purple}
              strokeWidth={2.2}
            />
            <Text style={[styles.nudgeText, nudged && styles.nudgeTextSent]}>{nudged ? 'Nudged' : 'Nudge'}</Text>
          </Pressable>
        ) : assignee ? (
          <Face initials={assignee.initials} bg={assignee.bg} fg={assignee.fg} size={28} />
        ) : null}
      </View>
    </View>
  );
}

/** "Done today", "Done yesterday", else "Done Mon 16". */
function doneWords(at: Date | null, day0: Date): string {
  if (!at) return 'Done';
  const days = Math.round((day0.getTime() - startOfDay(at).getTime()) / DAY_MS);
  if (days <= 0) return 'Done today';
  if (days === 1) return 'Done yesterday';
  return `Done ${WEEKDAYS[at.getDay()]} ${at.getDate()}`;
}

const styles = StyleSheet.create({
  firstLabel: {
    marginTop: 22,
  },
  list: {
    overflow: 'hidden',
  },
  // .f-row
  row: {
    minHeight: 64,
    justifyContent: 'center',
  },
  rowPressed: {
    backgroundColor: '#F7F5FB',
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingLeft: 12,
    paddingRight: 14,
    paddingVertical: 8,
  },
  rowDone: {
    opacity: 0.55,
  },
  // The tappable part of a row: date tile and words. Fills the row's height so it stays a big target.
  open: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  divider: {
    position: 'absolute',
    left: 66,
    right: 14,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
  },
  // .a-dtile at 44
  tile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileDay: {
    fontFamily: font.medium,
    fontSize: 9.5,
    lineHeight: 11,
    letterSpacing: 0.3,
  },
  tileNum: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 17,
    marginTop: 2,
  },
  doneSlot: {
    width: 44,
    alignItems: 'center',
  },
  doneDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  meta: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  metaBehind: {
    color: colors.redText,
  },
  claim: {
    height: 40,
    minWidth: 68,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimText: {
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: '#FFFFFF',
  },
  nudge: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#F0ECFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  nudgeSent: {
    backgroundColor: look.mintPale,
  },
  nudgeText: {
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.purple,
  },
  nudgeTextSent: {
    color: colors.mintText,
  },
  pillPressed: {
    transform: [{ scale: 0.97 }],
  },
  // .add
  add: {
    alignSelf: 'flex-start',
    marginTop: 12,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addPressed: {
    backgroundColor: '#F0ECFF',
  },
  addText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.purple,
  },
  // .empty
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 20,
    marginTop: 22,
  },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
});
