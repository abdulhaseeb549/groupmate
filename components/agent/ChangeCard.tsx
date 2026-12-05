import { StyleSheet, Text, View } from 'react-native';
import { AgentChange, clock12, ExamPlanPreview, moveRows, parseYmd, weekdayShort } from '../../state/studyAgent';
import { colors, look } from '../../theme';
import { DateTile, ErrorLine, F, FromTo, Glyph, MiniButton, tint } from './parts';
import { moveWords, useChange } from './useChange';

type Props = {
  change: AgentChange;
  onChanged?: (c: AgentChange) => void;
  /** "See plan" on an added exam. */
  onSeePlan?: (examId: string, plan: ExamPlanPreview | null) => void;
  /** More than a few moves: the whole list in the change sheet. */
  onSeeAll?: (c: AgentChange) => void;
};

const MAX_ROWS = 3;

/**
 * A change the agent proposes from the ask box (board AAsk's `.a-it`), as
 * a bubble on the left: what would be added or moved, with Apply and Not
 * now. Nothing changes until Apply; an applied change keeps Undo.
 */
export function ChangeCard({ change: initial, onChanged, onSeePlan, onSeeAll }: Props) {
  const { change, busy, error, apply, undo, dismiss } = useChange(initial, onChanged);
  const p = change.preview;
  const applied = change.status === 'applied';
  const proposed = change.status === 'proposed';
  const ended = change.status === 'undone' || change.status === 'dismissed';
  const endedWord = change.status === 'undone' ? 'Undone' : 'Not now';

  const proposedRow = proposed ? (
    <View style={styles.buttons}>
      <MiniButton label="Apply" tone="purple" onPress={apply} busy={busy === 'apply'} style={styles.grow} />
      <MiniButton label="Not now" onPress={dismiss} busy={busy === 'dismiss'} />
    </View>
  ) : null;

  const rightSide = applied ? (
    <MiniButton label="Undo" onPress={undo} busy={busy === 'undo'} />
  ) : ended ? (
    <Text style={styles.ended}>{endedWord}</Text>
  ) : null;

  // ---- An exam, with its first days and Undo (AAsk's first card).
  if (p?.kind === 'exam_added') {
    const e = p.exam;
    const d = parseYmd(e.examOn);
    const sub = [e.examTime ? clock12(e.examTime) : null, e.unitsLabel].filter(Boolean).join(' · ');
    const plan = 'byDay' in p.plan ? (p.plan as ExamPlanPreview) : null;
    return (
      <View style={styles.bubble}>
        <View style={styles.row}>
          <DateTile top={weekdayShort(e.examOn).toUpperCase()} day={d.getDate()} bg={colors.redSoft} ink={colors.redText} />
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={2}>
              {e.title}
            </Text>
            {sub ? <Text style={styles.sub}>{sub}</Text> : null}
          </View>
          {applied ? (
            <View style={styles.added}>
              <Glyph name="check" size={10} color={look.mintInk} strokeWidth={3.6} />
              <Text style={styles.addedText}>Added</Text>
            </View>
          ) : ended ? (
            <Text style={styles.ended}>{endedWord}</Text>
          ) : null}
        </View>
        {p.sessions > 0 ? (
          <View style={styles.days}>
            {p.firstDays.map((day, i) => (
              <View key={`${day}-${i}`} style={styles.dayDot}>
                <Text style={styles.dayDotText}>{day}</Text>
              </View>
            ))}
            <Text style={styles.daysRight}>
              {p.sessions} {p.sessions === 1 ? 'session' : 'sessions'} · {p.minutes} min
            </Text>
          </View>
        ) : null}
        {applied ? (
          <View style={styles.buttons}>
            {onSeePlan ? (
              <MiniButton label="See plan" tone="purple" onPress={() => onSeePlan(e.id, plan)} style={styles.grow} />
            ) : null}
            <MiniButton label="Undo" onPress={undo} busy={busy === 'undo'} />
          </View>
        ) : null}
        {proposedRow}
        {error ? <ErrorLine text={error} style={styles.error} /> : null}
      </View>
    );
  }

  // ---- Moved study (AAsk's second card), or several moves.
  if (p?.kind === 'moved' || p?.kind === 'replan') {
    const rows = moveRows(p);
    const missed = p.kind === 'replan' ? p.missed : [];
    if (rows.length === 1 && missed.length === 0) {
      const w = moveWords(rows[0]);
      return (
        <View style={styles.bubble}>
          <View style={styles.row}>
            <IconTile />
            <View style={styles.text}>
              <Text style={styles.title} numberOfLines={2}>
                {rows[0].title}
              </Text>
              <FromTo from={w.from} to={w.to} />
            </View>
            {rightSide}
          </View>
          {proposedRow}
          {error ? <ErrorLine text={error} style={styles.error} /> : null}
        </View>
      );
    }
    const shown = rows.slice(0, MAX_ROWS);
    return (
      <View style={styles.bubble}>
        <View style={styles.row}>
          <IconTile />
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={2}>
              {change.summary}
            </Text>
          </View>
          {rightSide}
        </View>
        <View style={styles.list}>
          {shown.map((r) => {
            const w = moveWords(r);
            return (
              <View key={r.id} style={styles.listRow}>
                <Text style={styles.listTitle} numberOfLines={1}>
                  {r.title}
                </Text>
                <FromTo from={w.from} to={w.to} />
              </View>
            );
          })}
        </View>
        {rows.length > MAX_ROWS && onSeeAll ? (
          <View style={styles.buttons}>
            <MiniButton label={`See all ${rows.length}`} tone="purple" onPress={() => onSeeAll(change)} style={styles.grow} />
          </View>
        ) : null}
        {proposedRow}
        {error ? <ErrorLine text={error} style={styles.error} /> : null}
      </View>
    );
  }

  // ---- One added row: a study session, a deadline, a marked class.
  let lead = <IconTile />;
  let title = change.summary;
  let sub: string | null = change.reason;
  if (p?.kind === 'session_added') {
    title = p.session.title;
    sub = `${weekdayShort(p.session.date)} · ${clock12(p.session.time)} · ${p.session.minutes} min`;
  } else if (p?.kind === 'deadline_added') {
    const dl = p.deadline;
    lead = (
      <DateTile top={weekdayShort(dl.dueOn).toUpperCase()} day={parseYmd(dl.dueOn).getDate()} bg={look.blush} ink={look.blushInk} />
    );
    title = dl.title;
    sub = [dl.course, dl.dueTime ? clock12(dl.dueTime) : null].filter(Boolean).join(' · ') || null;
  } else if (p?.kind === 'attendance') {
    lead = <IconTile glyph="calendar" />;
    title = p.subject;
    const what = p.status === 'absent' ? 'Absent' : 'Cancelled';
    const catchUp = p.catchUp?.date && p.catchUp?.time ? ` · catch-up ${weekdayShort(p.catchUp.date)} ${clock12(p.catchUp.time)}` : '';
    sub = `${what} · ${weekdayShort(p.date)}${catchUp}`;
  }

  return (
    <View style={styles.bubble}>
      <View style={styles.row}>
        {lead}
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {sub ? (
            <Text style={styles.sub} numberOfLines={2}>
              {sub}
            </Text>
          ) : null}
        </View>
        {rightSide}
      </View>
      {proposedRow}
      {error ? <ErrorLine text={error} style={styles.error} /> : null}
    </View>
  );
}

function IconTile({ glyph = 'book' }: { glyph?: 'book' | 'calendar' }) {
  return (
    <View style={styles.iconTile}>
      <Glyph name={glyph} size={20} color={tint.iconInk} strokeWidth={1.9} />
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    alignSelf: 'flex-start',
    width: 300,
    maxWidth: '100%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
    borderBottomLeftRadius: 6,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
    padding: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: F.medium,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.ink,
  },
  sub: {
    fontFamily: F.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  added: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: look.mintPale,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addedText: {
    fontFamily: F.medium,
    fontSize: 11.5,
    lineHeight: 15,
    color: look.mintInk,
  },
  ended: {
    fontFamily: F.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
    paddingHorizontal: 6,
  },
  days: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: tint.daysBg,
  },
  dayDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: look.sky,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotText: {
    fontFamily: F.medium,
    fontSize: 11,
    lineHeight: 14,
    color: look.skyInk,
  },
  daysRight: {
    flex: 1,
    textAlign: 'right',
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.ink,
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  grow: {
    flex: 1,
  },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    marginTop: 8,
  },
  listRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 0.5,
    borderTopColor: look.hairline,
    paddingVertical: 8,
  },
  listTitle: {
    flex: 1,
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  error: {
    marginTop: 8,
  },
});
