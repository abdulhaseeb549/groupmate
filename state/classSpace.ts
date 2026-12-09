import { supabase } from '../lib/supabase';
import { ymd } from './deadlines';

/**
 * Class spaces (backend migration 0025_class_spaces.sql): one rep adds the
 * class's deadlines once and every classmate who joined with the code sees
 * them. Two roles, 'rep' and 'follower'; every membership change goes
 * through the security-definer RPCs (create/join/leave/regenerate), never a
 * raw insert. Members can read each other's profiles; deadline completion
 * counts across the class are NOT readable (only your own), so the screen
 * shows none.
 *
 * Every call returns { data } or { error } and never throws: if 0025 is
 * not on the database yet, the class screen says so instead of crashing.
 */

export type SpaceRole = 'rep' | 'follower';

export type MySpace = {
  id: string;
  name: string;
  inviteCode: string;
  role: SpaceRole;
  joinedAt: string;
};

export type SpacePerson = {
  id: string;
  name: string;
  initials: string;
  bg: string;
  fg: string;
};

export type SpaceDeadline = {
  id: string;
  title: string;
  course: string | null;
  details: string | null;
  dueOn: string;
  dueTime: string | null;
  ownerId: string;
};

export type SpaceDetail = {
  memberCount: number;
  reps: SpacePerson[];
  /** From today on, soonest first. */
  deadlines: SpaceDeadline[];
  /** Who added what: the members whose profiles this account can read. */
  people: Record<string, SpacePerson>;
};

type Result<T> = { data: T; error: null } | { data: null; error: string };

const OFFLINE = 'Could not reach CapBuddy. Check your internet and try again.';

/** Missing table/function = 0025 not applied on this database yet. */
function friendly(err: { code?: string; message?: string } | null): string {
  if (!err) return OFFLINE;
  if (err.code === '42P01' || err.code === 'PGRST202' || err.code === 'PGRST205' || err.code === '42883') {
    return 'Classes are not switched on yet.';
  }
  if (err.code === 'P0002') return 'That class code is wrong or has been changed.';
  if (err.code === '54000') return 'You have made too many classes.';
  return err.message && err.message.length < 120 ? err.message : OFFLINE;
}

/** dev/PreviewGate swaps these for fixtures; unused in real builds. */
export const classSpaceDevOverrides: Partial<typeof classSpaceApi> = {};

async function mySpaces(): Promise<Result<MySpace[]>> {
  if (classSpaceDevOverrides.mySpaces) return classSpaceDevOverrides.mySpaces();
  const { data: auth } = await supabase.auth.getUser();
  const me = auth.user?.id;
  if (!me) return { data: null, error: 'Not signed in.' };
  const { data, error } = await supabase
    .from('class_space_members')
    .select('role, joined_at, class_spaces(id, name, invite_code)')
    .eq('user_id', me)
    .order('joined_at', { ascending: false });
  if (error) return { data: null, error: friendly(error) };
  const rows = (data ?? []) as unknown as {
    role: SpaceRole;
    joined_at: string;
    class_spaces: { id: string; name: string; invite_code: string } | null;
  }[];
  return {
    data: rows
      .filter((r) => r.class_spaces)
      .map((r) => ({
        id: r.class_spaces!.id,
        name: r.class_spaces!.name,
        inviteCode: r.class_spaces!.invite_code,
        role: r.role,
        joinedAt: r.joined_at,
      })),
    error: null,
  };
}

function toPerson(p: { id: string; full_name: string; initials: string; avatar_bg: string; avatar_fg: string }): SpacePerson {
  return { id: p.id, name: p.full_name, initials: p.initials, bg: p.avatar_bg, fg: p.avatar_fg };
}

async function detail(spaceId: string): Promise<Result<SpaceDetail>> {
  if (classSpaceDevOverrides.detail) return classSpaceDevOverrides.detail(spaceId);
  const [members, deadlines] = await Promise.all([
    supabase.from('class_space_members').select('user_id, role').eq('space_id', spaceId),
    // No source_text: it is the rep's own pasted message (0025, decision note).
    supabase
      .from('deadlines')
      .select('id, title, course, details, due_on, due_time, owner_id')
      .eq('class_space_id', spaceId)
      .gte('due_on', ymd(new Date()))
      .order('due_on', { ascending: true })
      .order('due_time', { ascending: true, nullsFirst: false }),
  ]);
  if (members.error) return { data: null, error: friendly(members.error) };
  if (deadlines.error) return { data: null, error: friendly(deadlines.error) };

  const roster = (members.data ?? []) as { user_id: string; role: SpaceRole }[];
  const rows = (deadlines.data ?? []) as {
    id: string;
    title: string;
    course: string | null;
    details: string | null;
    due_on: string;
    due_time: string | null;
    owner_id: string;
  }[];

  // Only the people the screen names: the reps, and whoever added a deadline.
  const ids = Array.from(new Set([...roster.filter((m) => m.role === 'rep').map((m) => m.user_id), ...rows.map((r) => r.owner_id)]));
  const people: Record<string, SpacePerson> = {};
  if (ids.length) {
    const { data: profiles } = await supabase.from('profiles').select('id, full_name, initials, avatar_bg, avatar_fg').in('id', ids);
    for (const p of profiles ?? []) people[p.id] = toPerson(p);
  }

  return {
    data: {
      memberCount: roster.length,
      reps: roster.filter((m) => m.role === 'rep' && people[m.user_id]).map((m) => people[m.user_id]),
      deadlines: rows.map((r) => ({
        id: r.id,
        title: r.title,
        course: r.course,
        details: r.details,
        dueOn: r.due_on,
        dueTime: r.due_time ? r.due_time.slice(0, 5) : null,
        ownerId: r.owner_id,
      })),
      people,
    },
    error: null,
  };
}

async function create(name: string): Promise<Result<{ id: string; inviteCode: string }>> {
  if (classSpaceDevOverrides.create) return classSpaceDevOverrides.create(name);
  const { data, error } = await supabase.rpc('create_class_space', { p_name: name.trim().slice(0, 80) });
  if (error) return { data: null, error: friendly(error) };
  const row = (Array.isArray(data) ? data[0] : data) as { space_id: string; invite_code: string } | undefined;
  if (!row) return { data: null, error: OFFLINE };
  return { data: { id: row.space_id, inviteCode: row.invite_code }, error: null };
}

/** "CSE 3B · 54 classmates", before joining. Null data = no class with that code. */
async function lookup(code: string): Promise<Result<{ name: string; memberCount: number } | null>> {
  if (classSpaceDevOverrides.lookup) return classSpaceDevOverrides.lookup(code);
  const { data, error } = await supabase.rpc('lookup_class_space', { p_code: code.trim().toUpperCase() });
  if (error) return { data: null, error: friendly(error) };
  const row = (Array.isArray(data) ? data[0] : data) as { space_name: string; member_count: number } | undefined;
  return { data: row ? { name: row.space_name, memberCount: Number(row.member_count) } : null, error: null };
}

async function join(code: string): Promise<Result<string>> {
  if (classSpaceDevOverrides.join) return classSpaceDevOverrides.join(code);
  const { data, error } = await supabase.rpc('join_class_space', { p_code: code.trim().toUpperCase() });
  if (error) return { data: null, error: friendly(error) };
  // A wrong code comes back empty (migration 0054 counts wrong guesses).
  if (typeof data !== 'string' || !data) return { data: null, error: 'That class code is wrong or has been changed.' };
  return { data, error: null };
}

async function leave(spaceId: string): Promise<Result<true>> {
  if (classSpaceDevOverrides.leave) return classSpaceDevOverrides.leave(spaceId);
  const { error } = await supabase.rpc('leave_class_space', { p_space_id: spaceId });
  if (error) return { data: null, error: friendly(error) };
  return { data: true, error: null };
}

/** Reps only: a fresh code when the old one has spread beyond the class. */
async function newCode(spaceId: string): Promise<Result<string>> {
  if (classSpaceDevOverrides.newCode) return classSpaceDevOverrides.newCode(spaceId);
  const { data, error } = await supabase.rpc('regenerate_space_code', { p_space_id: spaceId });
  if (error) return { data: null, error: friendly(error) };
  return { data: data as string, error: null };
}

export const classSpaceApi = { mySpaces, detail, create, lookup, join, leave, newCode };

/** The text the Share link button sends (WhatsApp, SMS…). */
export function classShareMessage(space: Pick<MySpace, 'name' | 'inviteCode'>): string {
  return (
    `Join our class "${space.name}" on CapBuddy, so the class deadlines show up in your Home.\n\n` +
    `In CapBuddy: Settings › Class › Join, code ${space.inviteCode}`
  );
}
