import { supabase } from '../lib/supabase';

/**
 * One way to call the study-agent backend (docs/STUDY_AGENT_API.md):
 * the Edge Functions `read-study` and `study-pack`, and the RPCs beside
 * them. Every call ends in `{ ok: true, data }` or `{ ok: false, error, code }`,
 * where `error` is written for the student and shown as it is.
 *
 * Codes: auth, input, cap (daily limit, HTTP 429), unreadable, not_found,
 * no_material, quality, ai, server, plus `offline` when nothing came back
 * and `timeout` when nothing came back in time.
 */

export type Fail = { ok: false; error: string; code: string };
export type Result<T> = { ok: true; data: T } | Fail;

const OFFLINE = "Couldn't reach GroupMate. Check your internet and try again.";
const TOO_LONG = 'That took too long. Try again.';
/**
 * The longest a function call may take. The server stops a call at 150 s,
 * so past this nothing more will come back; without it, a network that
 * drops halfway would leave the spinner going forever.
 */
const CALL_LIMIT_MS = 140_000;

export function fail(error: string, code = 'server'): Fail {
  return { ok: false, error, code };
}

/** `limitMs`: a shorter wait where a late answer is no use (the viva call's follow-up). */
export async function callFn<T>(name: string, body: Record<string, unknown>, limitMs = CALL_LIMIT_MS): Promise<Result<T>> {
  const started = Date.now();
  try {
    const { data, error } = await supabase.functions.invoke(name, { body, timeout: limitMs });
    if (error) {
      if (Date.now() - started >= limitMs - 1000) return fail(TOO_LONG, 'timeout');
      // A non-2xx (the 429 daily cap) carries its message in the body;
      // invoke() only says "non-2xx", so read the body when there is one.
      const ctx = (error as { context?: Response }).context;
      let message: string | undefined;
      let code: string | undefined;
      try {
        const b = await ctx?.json();
        if (b && typeof b.error === 'string') message = b.error;
        if (b && typeof b.code === 'string') code = b.code;
      } catch {
        // not JSON
      }
      const status = ctx?.status;
      if (!message) {
        if (status === 429) return fail("You've hit today's limit. Try again tomorrow.", 'cap');
        if (!ctx) return fail(OFFLINE, 'offline');
        return fail('Something went wrong. Try again.', code ?? 'server');
      }
      return fail(message, code ?? (status === 429 ? 'cap' : 'server'));
    }
    if (!data || typeof data !== 'object') return fail('Something went wrong. Try again.');
    const d = data as { error?: unknown; code?: unknown };
    if (typeof d.error === 'string') return fail(d.error, typeof d.code === 'string' ? d.code : 'server');
    return { ok: true, data: data as T };
  } catch {
    const late = Date.now() - started >= limitMs - 1000;
    return fail(late ? TOO_LONG : OFFLINE, late ? 'timeout' : 'offline');
  }
}

/** SQL functions: `GM409` and friends arrive as error.code. */
export async function callRpc<T>(name: string, args?: Record<string, unknown>): Promise<Result<T>> {
  try {
    const { data, error } = await supabase.rpc(name, args ?? {});
    if (error) {
      if (error.code === 'GM409') return fail('This changed since. Ask again.', error.code);
      return fail(error.message || 'Something went wrong. Try again.', error.code || 'server');
    }
    return { ok: true, data: data as T };
  } catch {
    return fail(OFFLINE, 'offline');
  }
}

/** Wraps a table query so a thrown or returned error becomes a Fail. */
export async function query<T>(run: () => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<Result<T>> {
  try {
    const { data, error } = await run();
    if (error) return fail(error.message || 'Something went wrong. Try again.', error.code || 'server');
    return { ok: true, data: data as T };
  } catch {
    return fail(OFFLINE, 'offline');
  }
}

/** The student's local date as YYYY-MM-DD (dates in this backend are local). */
export function localIso(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Thu, 12 Nov" */
export function dayLabel(d: Date = new Date()): string {
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "9 Nov" from YYYY-MM-DD (or an ISO timestamp). */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${d} ${MONTHS[m - 1]}`;
}

/** "09:30:00" → "9:30" (12-hour, no AM/PM, as the boards write class times). */
export function clockLabel(time: string | null | undefined): string {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h)) return '';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m ?? 0).padStart(2, '0')}`;
}
