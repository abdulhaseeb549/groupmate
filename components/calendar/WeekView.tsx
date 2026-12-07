import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PressScale } from '../home/homeMotion';
import { CheckPill } from './CheckPill';
import { font, ink, Tone } from './parts';
import { CalItem, fromYmd, minutesOf, SubjectRow, WEEKDAY_SHORT } from '../../state/calendar';
import { shortClock, subjectForCourse, Todo } from '../../state/todos';
import { colors, look } from '../../theme';

type Props = {
  /** The seven days, Monday first. */
  days: string[];
  today: string;
  /** The day the Day view shows: its label is the navy pill. */
  selected: string;
  /** This week's calendar items (classes are counted, not drawn). */
  items: CalItem[];
  todos: Todo[];
  subjects: SubjectRow[];
  toneFor: (subjectId: string | null) => Tone;
  onOpenDay: (day: string) => void;
  onToggleTodo: (todo: Todo) => void;
  onOpenTodo: (todo: Todo) => void;
  onToggleDeadline: (item: CalItem) => void;
  onExam: (item: CalItem) => void;
};

type Row =
  | { type: 'todo'; key: string; at: number; todo: Todo }
  | { type: 'deadline'; key: string; at: number; item: CalItem }
  | { type: 'exam'; key: string; at: number; item: CalItem };

/**
 * Board PlanWeek: the week down a rail. Each day says how many classes it
 * has and how many things were ticked ("4 classes · 1 done"), then what is
 * still open: to-dos and deadlines as pills, exams as coral cards. A ticked
 * one leaves this list (it is counted instead). A day's name opens it in
 * the Day view.
 */
export function WeekView({ days, today, selected, items, todos, subjects, toneFor, onOpenDay, onToggleTodo, onOpenTodo, onToggleDeadline, onExam }: Props) {
  const nameOf = (id: string | null) => (id ? (subjects.find((s) => s.id === id)?.name ?? null) : null);
  return (
    <View style={styles.wk}>
      <View style={styles.rail} pointerEvents="none" />
      {days.map((d) => {
        const date = fromYmd(d);
        const on = d === selected;
        const dayItems = items.filter((i) => i.onDate === d);
        const dayTodos = todos.filter((t) => t.dueOn === d);
        const classes = dayItems.filter((i) => i.kind === 'class' && i.status !== 'cancelled').length;
        const done = dayTodos.filter((t) => t.doneAt).length + dayItems.filter((i) => i.kind === 'deadline' && i.status === 'done').length;
        const rows: Row[] = [
          ...dayTodos.filter((t) => !t.doneAt).map((todo): Row => ({ type: 'todo', key: `t-${todo.id}`, at: minutesOf(todo.dueAt) ?? -1, todo })),
          ...dayItems
            .filter((i) => i.kind === 'deadline' && i.status !== 'done')
            .map((item): Row => ({ type: 'deadline', key: `d-${item.id}`, at: minutesOf(item.startsAt) ?? -1, item })),
          ...dayItems.filter((i) => i.kind === 'exam').map((item): Row => ({ type: 'exam', key: `e-${item.id}`, at: minutesOf(item.startsAt) ?? -1, item })),
        ].sort((a, b) => a.at - b.at);
        const line = `${classes === 0 ? 'No classes' : `${classes} ${classes === 1 ? 'class' : 'classes'}`}${done > 0 ? ` · ${done} done` : ''}`;
        const spokenDay = `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.getDay()]} ${date.getDate()}`;
        return (
          <View key={d} style={styles.day}>
            <Pressable
                onPress={() => onOpenDay(d)}
                accessibilityRole="button"
                accessibilityLabel={`${spokenDay}${d === today ? ', today' : ''}. ${line}`}
                accessibilityHint="Opens this day"
                hitSlop={6}
                style={({ pressed }) => [styles.label, on && styles.labelOn, pressed && styles.pressed]}
              >
                <Text style={[styles.lw, d < today && styles.lwPast, on && styles.lwOn]}>{WEEKDAY_SHORT[date.getDay()]}</Text>
                <Text style={[styles.ln, d < today && styles.lnPast, on && styles.lnOn]}>{date.getDate()}</Text>
              </Pressable>
            <View style={styles.body}>
              <View style={styles.head}>
                <View style={styles.dotCol}>
                  <View style={[styles.dot, on && styles.dotOn]} />
                </View>
                <Text style={styles.line} numberOfLines={1}>
                  {line}
                </Text>
              </View>
            {rows.length > 0 ? (
              <View style={styles.rows}>
                {rows.map((r) => {
                  if (r.type === 'todo') {
                    const name = nameOf(r.todo.subjectId);
                    const meta = [name, r.todo.dueAt ? shortClock(r.todo.dueAt) : null].filter(Boolean).join(' · ') || null;
                    return (
                      <CheckPill
                        key={r.key}
                        title={r.todo.title}
                        done={false}
                        meta={meta}
                        dot={name ? toneFor(r.todo.subjectId).art : null}
                        onToggle={() => onToggleTodo(r.todo)}
                        onOpen={() => onOpenTodo(r.todo)}
                      />
                    );
                  }
                  if (r.type === 'deadline') {
                    const sid = subjectForCourse(r.item.detail, subjects);
                    const meta = [r.item.detail, r.item.startsAt ? shortClock(r.item.startsAt) : null].filter(Boolean).join(' · ') || null;
                    return (
                      <CheckPill
                        key={r.key}
                        title={r.item.title}
                        done={false}
                        meta={meta}
                        dot={sid ? toneFor(sid).art : null}
                        due={d <= today ? 'urgent' : 'ahead'}
                        onToggle={() => onToggleDeadline(r.item)}
                      />
                    );
                  }
                  const sub = [r.item.startsAt ? shortTime(r.item.startsAt) : null, r.item.place].filter(Boolean).join(' · ');
                  return (
                    <PressScale
                      key={r.key}
                      onPress={() => onExam(r.item)}
                      accessibilityRole="button"
                      accessibilityLabel={`Exam: ${r.item.title}${sub ? `, ${sub}` : ''}`}
                      style={styles.exam}
                    >
                      <View style={styles.examTop}>
                        <Text style={styles.examTitle} numberOfLines={1}>
                          {r.item.title}
                        </Text>
                        <View style={styles.examb}>
                          <Text style={styles.exambText}>Exam</Text>
                        </View>
                      </View>
                      {sub ? (
                        <Text style={styles.examSub} numberOfLines={1}>
                          {sub}
                        </Text>
                      ) : null}
                    </PressScale>
                  );
                })}
              </View>
            ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** "10:00 AM" (the exam card keeps its minutes, as drawn). */
function shortTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const LABEL_W = 46;
const LEFT = 66;

const styles = StyleSheet.create({
  wk: {
    gap: 18,
  },
  rail: {
    position: 'absolute',
    left: LEFT + 8,
    top: 24,
    bottom: 40,
    width: 1.5,
    borderRadius: 1,
    backgroundColor: ink.rail,
  },
  day: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 10,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minHeight: 24,
  },
  label: {
    width: LABEL_W,
    marginRight: LEFT - LABEL_W,
    minHeight: 44,
    marginTop: -8,
    paddingVertical: 4,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  labelOn: {
    height: 64,
    backgroundColor: look.navy,
    boxShadow: '0 12px 22px rgba(30,34,87,0.26)',
  },
  pressed: {
    opacity: 0.6,
  },
  lw: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 15,
    color: ink.dayLabel,
  },
  lwPast: {
    color: ink.pastText,
  },
  lwOn: {
    color: 'rgba(255,255,255,0.7)',
  },
  ln: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 20,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  lnPast: {
    color: ink.pastText,
  },
  lnOn: {
    color: '#fff',
  },
  dotCol: {
    width: 20,
    height: 20,
    marginTop: 2,
  },
  dot: {
    position: 'absolute',
    left: 4,
    top: 5,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: colors.bg,
    borderWidth: 2,
    borderColor: ink.ring,
  },
  dotOn: {
    left: 2,
    top: 3,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 0,
    backgroundColor: look.navy,
    boxShadow: `0 0 0 4px ${colors.bg}`,
  },
  line: {
    flex: 1,
    marginTop: 2,
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.muted,
  },
  rows: {
    marginLeft: 20,
    gap: 10,
  },
  exam: {
    minHeight: 76,
    borderRadius: 22,
    backgroundColor: colors.redSoft,
    paddingHorizontal: 16,
    paddingVertical: 13,
    justifyContent: 'center',
    gap: 4,
  },
  examTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  examTitle: {
    flex: 1,
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: ink.examTitle,
  },
  examb: {
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.red,
    justifyContent: 'center',
  },
  exambText: {
    fontFamily: font.medium,
    fontSize: 11.5,
    lineHeight: 15,
    color: '#fff',
  },
  examSub: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 18,
    color: ink.examSub,
    fontVariant: ['tabular-nums'],
  },
});
