import { useEffect, useRef } from 'react';
import * as Linking from 'expo-linking';
import { supabase } from '../lib/supabase';
import { callRpc, fail, Result } from './studyCall';
import type { Difficulty } from './studyQuiz';
import type { Face } from './sharedSets';

/**
 * Study groups (backend migration 0043_study_groups.sql): a chat without a
 * project. Make a group, invite friends with a WhatsApp link, talk, and
 * post a chapter's MCQs (the 0042 shared copy) that everyone plays with one
 * ranking. Report and block live here too (Google Play needs both in any
 * app with chat).
 *
 * Every call returns { ok, data } or { ok: false, error } and never throws.
 */

export type GroupRole = 'admin' | 'member';

export type GroupSummary = {
  groupId: string;
  name: string;
  inviteCode: string;
  role: GroupRole;
  members: number;
  muted: boolean;
  /** The newest message, or null in a new group. */
  lastAt: string | null;
  lastKind: 'text' | 'set' | null;
  lastText: string | null;
  lastAuthorId: string | null;
  lastAuthorName: string | null;
  unread: number;
  faces: Face[];
};

export type GroupMember = {
  userId: string;
  name: string;
  initials: string;
  bg: string | null;
  fg: string | null;
  role: GroupRole;
  joinedAt: string;
  /** You blocked them: their messages are hidden from you. */
  blocked: boolean;
};

export type GroupSetCard = {
  quizId: string;
  title: string;
  subject: string | null;
  count: number;
  difficulty: Difficulty;
  took: number;
  best: number | null;
  myScore: number | null;
};

export type GroupMessage = {
  id: string;
  authorId: string;
  authorName: string;
  initials: string;
  bg: string | null;
  fg: string | null;
  body: string | null;
  createdAt: string;
  set: GroupSetCard | null;
};

export type GroupPreview = { groupId: string; name: string; members: number; isMember: boolean };

/** Someone you blocked (Settings › Blocked people). */
export type BlockedPerson = { userId: string; name: string; initials: string; bg: string | null; fg: string | null; blockedAt: string };

export type ReportReason = 'spam' | 'abuse' | 'sexual' | 'other';
export type ReportKind = 'group_message' | 'shared_set' | 'user';

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'spam', label: 'Spam' },
  { value: 'abuse', label: 'Bullying or hate' },
  { value: 'sexual', label: 'Sexual content' },
  { value: 'other', label: 'Something else' },
];

/** dev/PreviewGate swaps these for fixtures; unused in real builds. */
export const groupDevOverrides: {
  list?: () => Promise<Result<GroupSummary[]>>;
  members?: (groupId: string) => Promise<Result<GroupMember[]>>;
  thread?: (groupId: string, before: string | null) => Promise<Result<GroupMessage[]>>;
  send?: (groupId: string, body: string) => Promise<Result<GroupMessage>>;
  create?: (name: string) => Promise<Result<{ groupId: string; inviteCode: string }>>;
  lookup?: (code: string) => Promise<Result<GroupPreview>>;
  blocks?: () => Promise<Result<BlockedPerson[]>>;
  /** Anything else: succeed and do nothing (the preview reaches no server). */
  quiet?: boolean;
} = {};

const PAGE = 50;

/** Missing table/function = 0043 not on this database yet. */
function friendly<T>(out: Result<T>): Result<T> {
  if (out.ok) return out;
  if (out.code === 'PGRST202' || out.code === '42883' || out.code === '42P01') {
    return fail('Groups are not switched on yet.', 'not_ready');
  }
  if (out.code === 'P0002') return fail(out.error, 'not_found');
  return out;
}

const done: Result<null> = { ok: true, data: null };

function toFace(f: any): Face {
  return { initials: typeof f?.initials === 'string' ? f.initials : '··', bg: f?.bg ?? null, fg: f?.fg ?? null };
}

function toSummary(r: any): GroupSummary {
  return {
    groupId: r.group_id,
    name: r.name ?? 'Group',
    inviteCode: r.invite_code ?? '',
    role: r.role === 'admin' ? 'admin' : 'member',
    members: r.members ?? 0,
    muted: !!r.muted,
    lastAt: r.last_at ?? null,
    lastKind: r.last_kind === 'set' ? 'set' : r.last_kind === 'text' ? 'text' : null,
    lastText: r.last_text ?? null,
    lastAuthorId: r.last_author_id ?? null,
    lastAuthorName: r.last_author_name ?? null,
    unread: r.unread ?? 0,
    faces: (Array.isArray(r.faces) ? r.faces : []).slice(0, 3).map(toFace),
  };
}

function toMessage(r: any): GroupMessage {
  return {
    id: r.id,
    authorId: r.author_id,
    authorName: r.author_name ?? 'Someone',
    initials: r.initials ?? '··',
    bg: r.avatar_bg ?? null,
    fg: r.avatar_fg ?? null,
    body: r.body ?? null,
    createdAt: r.created_at,
    set: r.quiz_id
      ? {
          quizId: r.quiz_id,
          title: r.set_title ?? 'MCQs',
          subject: r.set_subject ?? null,
          count: r.set_count ?? 0,
          difficulty: (['easy', 'medium', 'hard'].includes(r.set_difficulty) ? r.set_difficulty : 'medium') as Difficulty,
          took: r.set_took ?? 0,
          best: r.set_best ?? null,
          myScore: r.my_score ?? null,
        }
      : null,
  };
}

export const groupApi = {
  /** Your groups, newest talk first. */
  async list(): Promise<Result<GroupSummary[]>> {
    if (groupDevOverrides.list) return groupDevOverrides.list();
    const out = friendly(await callRpc<any[]>('my_groups'));
    if (!out.ok) return out;
    return { ok: true, data: (out.data ?? []).map(toSummary) };
  },

  async create(name: string): Promise<Result<{ groupId: string; inviteCode: string }>> {
    if (groupDevOverrides.create) return groupDevOverrides.create(name);
    const out = friendly(await callRpc<any[]>('create_group', { p_name: name.trim() }));
    if (!out.ok) return out;
    const row = Array.isArray(out.data) ? out.data[0] : out.data;
    if (!row?.group_id) return fail('Could not make the group. Try again.');
    return { ok: true, data: { groupId: row.group_id, inviteCode: row.invite_code } };
  },

  /** "Anatomy squad · 6 people" before you join. */
  async lookup(code: string): Promise<Result<GroupPreview>> {
    if (groupDevOverrides.lookup) return groupDevOverrides.lookup(code);
    const out = friendly(await callRpc<any[]>('lookup_group', { p_code: cleanCode(code) }));
    if (!out.ok) return out;
    const row = Array.isArray(out.data) ? out.data[0] : out.data;
    if (!row?.group_id) return fail('That code is wrong, or the link was reset.', 'not_found');
    return { ok: true, data: { groupId: row.group_id, name: row.name, members: row.members ?? 0, isMember: !!row.is_member } };
  },

  async join(code: string): Promise<Result<string>> {
    if (groupDevOverrides.quiet) return { ok: true, data: 'grp-new' };
    const out = friendly(await callRpc<string>('join_group', { p_code: cleanCode(code) }));
    if (!out.ok) return out;
    // A wrong code comes back empty (migration 0054 counts wrong guesses).
    if (!out.data) return fail('That code is wrong, or the link was reset.', 'not_found');
    return { ok: true, data: out.data };
  },

  async leave(groupId: string): Promise<Result<null>> {
    if (groupDevOverrides.quiet) return done;
    const out = friendly(await callRpc('leave_group', { p_group_id: groupId }));
    return out.ok ? done : out;
  },

  async rename(groupId: string, name: string): Promise<Result<null>> {
    if (groupDevOverrides.quiet) return done;
    const out = friendly(await callRpc('rename_group', { p_group_id: groupId, p_name: name.trim() }));
    return out.ok ? done : out;
  },

  async removeMember(groupId: string, userId: string): Promise<Result<null>> {
    if (groupDevOverrides.quiet) return done;
    const out = friendly(await callRpc('remove_group_member', { p_group_id: groupId, p_user_id: userId }));
    return out.ok ? done : out;
  },

  /** A new link; the old one stops working. */
  async resetCode(groupId: string): Promise<Result<string>> {
    if (groupDevOverrides.quiet) return { ok: true, data: 'NEWCODE1' };
    const out = friendly(await callRpc<string>('reset_group_code', { p_group_id: groupId }));
    if (!out.ok) return out;
    return out.data ? { ok: true, data: out.data } : fail('Could not reset the link. Try again.');
  },

  async setMuted(groupId: string, muted: boolean): Promise<Result<null>> {
    if (groupDevOverrides.quiet) return done;
    const out = friendly(await callRpc('set_group_muted', { p_group_id: groupId, p_muted: muted }));
    return out.ok ? done : out;
  },

  /** Fire and forget: the unread count on Study catches up next time. */
  markRead(groupId: string): void {
    if (groupDevOverrides.quiet) return;
    void callRpc('mark_group_read', { p_group_id: groupId });
  },

  async members(groupId: string): Promise<Result<GroupMember[]>> {
    if (groupDevOverrides.members) return groupDevOverrides.members(groupId);
    const out = friendly(await callRpc<any[]>('group_members', { p_group_id: groupId }));
    if (!out.ok) return out;
    return {
      ok: true,
      data: (out.data ?? []).map((r) => ({
        userId: r.user_id,
        name: r.full_name ?? 'Someone',
        initials: r.initials ?? '··',
        bg: r.avatar_bg ?? null,
        fg: r.avatar_fg ?? null,
        role: r.role === 'admin' ? 'admin' : 'member',
        joinedAt: r.joined_at,
        blocked: !!r.blocked,
      })),
    };
  },

  /** A page of the chat, oldest first. `before`: the oldest you have, for the page above it. */
  async thread(groupId: string, before: string | null = null): Promise<Result<{ messages: GroupMessage[]; hasMore: boolean }>> {
    if (groupDevOverrides.thread) {
      const dev = await groupDevOverrides.thread(groupId, before);
      return dev.ok ? { ok: true, data: { messages: dev.data, hasMore: false } } : dev;
    }
    const out = friendly(await callRpc<any[]>('group_thread', { p_group_id: groupId, p_before: before, p_limit: PAGE }));
    if (!out.ok) return out;
    const rows = out.data ?? [];
    return { ok: true, data: { messages: rows.map(toMessage).reverse(), hasMore: rows.length === PAGE } };
  },

  /** One message, with its author and set (a set card arriving live). */
  async message(groupId: string, messageId: string): Promise<Result<GroupMessage | null>> {
    if (groupDevOverrides.quiet) return { ok: true, data: null };
    const out = friendly(await callRpc<any[]>('group_thread', { p_group_id: groupId, p_message_id: messageId, p_limit: 1 }));
    if (!out.ok) return out;
    const row = (out.data ?? [])[0];
    return { ok: true, data: row ? toMessage(row) : null };
  },

  async send(groupId: string, authorId: string, body: string): Promise<Result<GroupMessage>> {
    if (groupDevOverrides.send) return groupDevOverrides.send(groupId, body);
    const text = body.trim();
    if (!text) return fail('Type a message first.');
    const { data, error } = await supabase
      .from('group_messages')
      .insert({ group_id: groupId, author_id: authorId, body: text.slice(0, 2000) })
      .select('id, author_id, body, created_at')
      .single();
    if (error || !data) {
      return fail(error?.code === '54000' ? 'Slow down a little, then send again.' : "Couldn't send. Check your connection and try again.");
    }
    notifyGroup(data.id);
    return {
      ok: true,
      data: { id: data.id, authorId: data.author_id, authorName: '', initials: '', bg: null, fg: null, body: data.body, createdAt: data.created_at, set: null },
    };
  },

  /** Unsend yours, or (an admin) delete anyone's. */
  async remove(messageId: string): Promise<Result<null>> {
    if (groupDevOverrides.quiet) return done;
    const { error } = await supabase.from('group_messages').delete().eq('id', messageId);
    return error ? fail("Couldn't delete it. Try again.") : done;
  },

  /** Puts a shared set (the copy share_set made) in the group's chat, and tells the group. */
  async postSet(groupId: string, quizId: string): Promise<Result<string>> {
    if (groupDevOverrides.quiet) return { ok: true, data: 'msg-new' };
    const out = friendly(await callRpc<string>('post_group_set', { p_group_id: groupId, p_quiz_id: quizId }));
    if (!out.ok) return out;
    if (!out.data) return fail('Could not post it. Try again.');
    notifyGroup(out.data);
    return { ok: true, data: out.data };
  },

  async report(kind: ReportKind, targetId: string, reason: ReportReason, note?: string): Promise<Result<null>> {
    if (groupDevOverrides.quiet) return done;
    const out = friendly(await callRpc('report_content', { p_kind: kind, p_target_id: targetId, p_reason: reason, p_note: note ?? null }));
    return out.ok ? done : out;
  },

  async block(userId: string): Promise<Result<null>> {
    if (groupDevOverrides.quiet) return done;
    const out = friendly(await callRpc('block_user', { p_user_id: userId }));
    return out.ok ? done : out;
  },

  /** Everyone you blocked, newest first. */
  async blocks(): Promise<Result<BlockedPerson[]>> {
    if (groupDevOverrides.blocks) return groupDevOverrides.blocks();
    const out = friendly(await callRpc<any[]>('my_blocks'));
    if (!out.ok) return out;
    return {
      ok: true,
      data: (out.data ?? []).map((r) => ({
        userId: r.user_id,
        name: r.full_name ?? 'Someone',
        initials: r.initials ?? '··',
        bg: r.avatar_bg ?? null,
        fg: r.avatar_fg ?? null,
        blockedAt: r.created_at,
      })),
    };
  },

  async unblock(userId: string): Promise<Result<null>> {
    if (groupDevOverrides.quiet) return done;
    const out = friendly(await callRpc('unblock_user', { p_user_id: userId }));
    return out.ok ? done : out;
  },

  /**
   * New and deleted messages, live. A new one comes as a bare row: text is
   * shown as it is; a set card (or a stranger's line) is fetched whole.
   */
  subscribe(groupId: string, handlers: { onInsert: (row: { id: string; author_id: string; body: string | null; created_at: string; shared_quiz_id: string | null }) => void; onDelete: (id: string) => void }): () => void {
    if (groupDevOverrides.quiet) return () => undefined;
    const channel = supabase
      .channel(`group:${groupId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'group_messages', filter: `group_id=eq.${groupId}` }, (payload) => {
        handlers.onInsert(payload.new as any);
      })
      // Delete events can't be filtered: match by id on the phone.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'group_messages' }, (payload) => {
        const id = (payload.old as { id?: string })?.id;
        if (id) handlers.onDelete(id);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  },
};

/** Tells the group (send-push writes the words and picks who). Fire and forget. */
function notifyGroup(messageId: string): void {
  void supabase.functions.invoke('send-push', { body: { groupMessageId: messageId } }).catch(() => undefined);
}

/** "abcd 1234" -> "ABCD1234". */
function cleanCode(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * The invite link: a web page on Cloudflare Pages (source in the backend
 * repo's invite-page folder) that WhatsApp makes tappable. It opens the app
 * on groupmate://group/CODE, or shows the code and Get GroupMate when the
 * app isn't installed.
 */
export function groupLink(code: string): string {
  return `https://groupmate-app.pages.dev/g/${code}`;
}

/** The WhatsApp invite. */
export function groupInviteMessage(name: string, code: string): string {
  return (
    `Join my study group "${name}" on CapBuddy.\n` +
    `${groupLink(code)}\n\n` +
    `No link? Open CapBuddy, tap Study, then Groups, Join with a code, and type ${code}.`
  );
}

/** Pulls the code out of a groupmate://group/CODE (or invite page /g/CODE) link. Null for any other URL. */
export function parseGroupCode(url: string | null): string | null {
  if (!url) return null;
  const match = /(?:\/\/group\/|groupmate-app\.pages\.dev\/g\/)([A-Za-z0-9]{6,12})\b/.exec(url);
  return match ? match[1].toUpperCase() : null;
}

/** "Anatomy squad" -> "AS"; "Bio" -> "BI". */
export function groupInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'G';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** One soft colour per group, from its name (the same group keeps its colour). */
export function groupTone(name: string, tones: readonly { bg: string; fg: string }[]): { bg: string; fg: string } {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return tones[h % tones.length];
}

/** Links already opened in this run of the app (a cold-start link is read again on every mount). */
const handled = new Set<string>();

/**
 * A groupmate://group/CODE link (an invite a friend sent on WhatsApp):
 * hands over the code. Covers a cold start and a link arriving while the
 * app is open. Signed-in only: mounted by PushNotificationRegistrar.
 */
export function useIncomingGroupLinks(onCode: (code: string) => void): void {
  const open = useRef(onCode);
  open.current = onCode;

  useEffect(() => {
    const take = (url: string | null) => {
      const code = parseGroupCode(url);
      if (!url || !code || handled.has(url)) return;
      handled.add(url);
      open.current(code);
    };
    void Linking.getInitialURL().then(take);
    const subscription = Linking.addEventListener('url', ({ url }) => take(url));
    return () => subscription.remove();
  }, []);
}
