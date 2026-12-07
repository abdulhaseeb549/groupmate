import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { PressScale } from './homeMotion';
import { SHEEN, Sheen } from './Sheen';
import { Face } from '../projects/look';
import { FaceStack } from '../start/parts';
import { dueWords, useTeamChatGlance } from '../study/GroupWork';
import { FrontIcon, FrontIconName } from '../study/frontIcons';
import { Ring } from '../study/frontParts';
import { font } from '../study/ui';
import { Member } from '../../data/member';
import { Task } from '../../data/tasks';
import { useAuth } from '../../state/AuthProvider';
import { ProjectSchedule } from '../../state/projectSchedule';
import { useOptionalProject } from '../../state/ProjectRepository';
import { daysUntil, formatDay, ymd } from '../../state/deadlines';
import { look } from '../../theme';

/**
 * His ask, 7 Dec: the group project as a card beside To do in Home's swipe
 * row. The same shell and header as To do ("Group project · 5 days left",
 * the team's faces), then Study's Group work rows: the project (ring =
 * tasks done) and the team chat (newest line, unread badge). When the row is
 * three high, the team's next task too (whose, and the day it should be
 * done), or Invite teammates when nothing is open. Needs a group project.
 *
 * His note, 7 Dec ("too simple, flat"): the header's periwinkle with its
 * quiet gradient and faint circles (as on the project page's top), white
 * words, see-through white squares, a white ring. Matte: no shine.
 */

// On the periwinkle (no tokens: white at a few strengths).
const ON = '#FFFFFF';
const ON_SOFT = 'rgba(255,255,255,0.82)';
const GLASS = 'rgba(255,255,255,0.18)';
const ROW_LINE = 'rgba(255,255,255,0.2)';
const CHEVRON = 'rgba(255,255,255,0.72)';
// The gradient's colour behind the header, so overlapping faces look cut out.
const FACE_RING = '#6F7DF3';

type Props = {
  /** Rows under the header: 2, or 3 when the row's other cards are three high. */
  rows: number;
  onProject: () => void;
  onChat: () => void;
  onTask: (id: string) => void;
  onInvite: () => void;
  style?: StyleProp<ViewStyle>;
};

export function ProjectCard({ rows, onProject, onChat, onTask, onInvite, style }: Props) {
  const { project, projectState, members, membersById, tasks, schedule } = useOptionalProject()!;
  const { session } = useAuth();
  const me = session?.user.id;
  const { unread, line: chatLine } = useTeamChatGlance();
  const today = new Date();

  const due = dueWords(daysUntil(project.dueDate, today));
  const { done, total, pct } = projectState.taskProgress;
  // The project page's big ring (tasks done), so the two never disagree.
  const percent = Math.round(pct * 100);
  const progress = total === 0 ? 'No tasks yet' : `${done} of ${total} tasks done`;
  const projectMeta = [progress, project.course].filter(Boolean).join(' · ');
  const team = `${members.length} in the team`;
  const next = rows >= 3 ? nextTask(tasks, schedule) : null;

  return (
    <View style={[s.card, style]}>
      <Sheen fill={SHEEN.project} radius={28} />
      <View style={s.decor} pointerEvents="none">
        <Svg width={190} height={190} viewBox="0 0 190 190" style={s.circles}>
          <Circle cx={95} cy={95} r={93} fill={ON} opacity={0.08} />
          <Circle cx={95} cy={95} r={56} fill={ON} opacity={0.07} />
        </Svg>
      </View>
      <View style={s.head} accessible accessibilityRole="header" accessibilityLabel={`Group project, ${due}, ${team}`}>
        <View style={s.titleRow}>
          <Text style={s.h2} numberOfLines={1}>
            Group project
          </Text>
          <Text style={s.cnt} numberOfLines={1}>
            {due}
          </Text>
        </View>
        {members.length > 0 ? <FaceStack members={members} size={28} max={3} ring={FACE_RING} /> : null}
      </View>

      <PressScale
        onPress={onProject}
        to={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${project.name}, ${percent} percent done, ${projectMeta}`}
        style={s.row}
      >
        <Ring size={40} percent={percent} mark={ON} track="rgba(255,255,255,0.28)" ink={ON} />
        <Words title={project.name} meta={projectMeta} />
        <FrontIcon name="chevron" size={18} color={CHEVRON} strokeWidth={2.2} />
      </PressScale>

      <PressScale
        onPress={onChat}
        to={0.98}
        accessibilityRole="button"
        accessibilityLabel={`Team chat, ${chatLine}${unread > 0 ? `, ${unread} new` : ''}`}
        style={s.row}
      >
        <View style={s.line} />
        <Square icon="chat" />
        <Words title="Team chat" meta={chatLine} />
        {unread > 0 ? (
          <View style={s.badge}>
            <Text style={s.badgeText}>{unread}</Text>
          </View>
        ) : (
          <FrontIcon name="chevron" size={18} color={CHEVRON} strokeWidth={2.2} />
        )}
      </PressScale>

      {rows >= 3 ? (
        next ? (
          <NextTaskRow task={next} schedule={schedule} me={me} membersById={membersById} today={today} onPress={() => onTask(next.id)} />
        ) : (
          <PressScale onPress={onInvite} to={0.98} accessibilityRole="button" accessibilityLabel={`Invite teammates, ${team}`} style={s.row}>
            <View style={s.line} />
            <Square icon="userPlus" />
            <Words title="Invite teammates" meta={members.length > 1 ? team : 'Just you so far'} />
            <FrontIcon name="chevron" size={18} color={CHEVRON} strokeWidth={2.2} />
          </PressScale>
        )
      ) : null}
    </View>
  );
}

/** The open task that has to be done soonest (the schedule's latest safe finish), any teammate's. */
function nextTask(tasks: Task[], schedule: ProjectSchedule): Task | null {
  const at = (t: Task) => schedule.byTaskId[t.id]?.latestFinish?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const open = tasks.filter((t) => t.status !== 'completed').sort((a, b) => at(a) - at(b));
  return open[0] ?? null;
}

/** "Write the intro" / "Sara · due Fri" (You, Nobody yet; late, today, tomorrow). */
function NextTaskRow({
  task,
  schedule,
  me,
  membersById,
  today,
  onPress,
}: {
  task: Task;
  schedule: ProjectSchedule;
  me: string | undefined;
  membersById: Record<string, Member>;
  today: Date;
  onPress: () => void;
}) {
  const who = task.assigneeId ? membersById[task.assigneeId] : undefined;
  const name = !task.assigneeId ? 'Nobody yet' : task.assigneeId === me ? 'You' : (who?.name.split(' ')[0] ?? 'A teammate');
  const finish = schedule.byTaskId[task.id]?.latestFinish;
  let when = '';
  if (finish) {
    const day = ymd(finish);
    const n = daysUntil(day, today);
    when = n < 0 ? 'late' : n <= 1 ? `due ${formatDay(day, today).toLowerCase()}` : `due ${formatDay(day, today)}`;
  }
  const meta = [name, when].filter(Boolean).join(' · ');
  return (
    <PressScale
      onPress={onPress}
      to={0.98}
      accessibilityRole="button"
      accessibilityLabel={`Next task, ${task.title}, ${meta}`}
      accessibilityHint="Opens the task"
      style={s.row}
    >
      <View style={s.line} />
      {who ? (
        <Face initials={who.initials} bg={who.bg} fg={who.fg} size={40} />
      ) : (
        <View style={s.square}>
          <Text style={s.nobody}>?</Text>
        </View>
      )}
      <Words title={task.title} meta={meta} />
      <FrontIcon name="chevron" size={18} color={CHEVRON} strokeWidth={2.2} />
    </PressScale>
  );
}

function Square({ icon }: { icon: FrontIconName }) {
  return (
    <View style={s.square}>
      <FrontIcon name={icon} size={20} color={ON} strokeWidth={1.9} />
    </View>
  );
}

function Words({ title, meta }: { title: string; meta: string }) {
  return (
    <View style={s.text}>
      <Text style={s.title} numberOfLines={1}>
        {title}
      </Text>
      <Text style={s.meta} numberOfLines={1}>
        {meta}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  // To do's shell: 28 round, white, 12 / 14 / 10 / 6 inside, one header and 60 high rows.
  card: {
    borderRadius: 28,
    backgroundColor: look.periwinkle,
    paddingTop: 12,
    paddingRight: 14,
    paddingBottom: 10,
    paddingLeft: 6,
    boxShadow: '0 14px 28px rgba(84,90,225,0.26)',
  },
  // The circles stay inside the card's corners; the card itself does not clip (its shadow would go).
  decor: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 28,
    overflow: 'hidden',
  },
  circles: {
    position: 'absolute',
    top: -78,
    right: -62,
  },
  head: {
    height: 44,
    marginBottom: 4,
    paddingLeft: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  h2: {
    flexShrink: 1,
    fontFamily: font.medium,
    fontSize: 17,
    lineHeight: 22,
    color: ON,
  },
  cnt: {
    flexShrink: 0,
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: ON_SOFT,
  },
  // The round ring and squares sit 2 left of the title's edge (round shapes read as inset).
  row: {
    height: 60,
    paddingLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  line: {
    position: 'absolute',
    top: 0,
    left: 60,
    right: 0,
    height: 1,
    backgroundColor: ROW_LINE,
  },
  square: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: GLASS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nobody: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: ON,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: ON,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: ON_SOFT,
  },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: 12,
    backgroundColor: ON,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: font.semiBold,
    fontSize: 12,
    lineHeight: 16,
    color: look.periwinkleInk,
    fontVariant: ['tabular-nums'],
  },
});
