import { useEffect, useRef, useState } from 'react';
import { AgentChange, applyChange, dismissChange, MoveRow, parseYmd, undoChange, clock12, weekdayShort } from '../../state/studyAgent';

type Op = 'apply' | 'undo' | 'dismiss';

/**
 * One change card's buttons: Apply, Undo, Not now. Keeps the card's own copy
 * of the change (its status moves with each tap) and the student-facing
 * error, e.g. GM409 "This changed since. Ask again."
 */
export function useChange(initial: AgentChange, onChanged?: (c: AgentChange) => void) {
  const [change, setChange] = useState(initial);
  const [busy, setBusy] = useState<Op | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    setChange(initial);
    setError(null);
    // Only a different change resets the card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.id]);

  async function run(op: Op) {
    if (busy) return;
    setBusy(op);
    setError(null);
    const call = op === 'apply' ? applyChange : op === 'undo' ? undoChange : dismissChange;
    const { change: next, error: err } = await call(change);
    if (!alive.current) return;
    setBusy(null);
    if (err || !next) {
      setError(err?.message ?? "Couldn't reach GroupMate. Try again.");
      return;
    }
    setChange(next);
    onChanged?.(next);
  }

  return {
    change,
    busy,
    error,
    apply: () => run('apply'),
    undo: () => run('undo'),
    dismiss: () => run('dismiss'),
  };
}

/** The "from" and "to" words for a moved row: times on the same day, weekdays across days. */
export function moveWords(row: MoveRow): { from: string; to: string | null } {
  if (!row.to) return { from: whenWords(row.from.date, row.from.time, false), to: null };
  if (row.from.date === row.to.date) {
    const sameHalf = (Number(row.from.time.split(':')[0]) >= 12) === (Number(row.to.time.split(':')[0]) >= 12);
    return { from: clock12(row.from.time, !sameHalf), to: clock12(row.to.time) };
  }
  const sameTime = row.from.time === row.to.time;
  return {
    from: whenWords(row.from.date, row.from.time, false),
    to: whenWords(row.to.date, row.to.time, !sameTime),
  };
}

function whenWords(date: string, time: string, withTime: boolean): string {
  const d = parseYmd(date);
  const days = Math.round((d.getTime() - parseYmd(ymdToday()).getTime()) / 86_400_000);
  const day = days >= 0 && days < 7 ? weekdayShort(date) : `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}`;
  return withTime && time ? `${day} ${clock12(time)}` : day;
}

function ymdToday(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
