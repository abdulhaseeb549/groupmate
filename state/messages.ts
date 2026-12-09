import { supabase } from '../lib/supabase';

export type Message = {
  id: string;
  projectId: string;
  authorId: string;
  /** Plain-text message. Null for a shared-task card or a file attachment. */
  body: string | null;
  /** Set when this message shares a task rather than carrying text. Can go null later if the task is deleted — the message stays as chat history, just stops pointing at anything. */
  sharedTaskId: string | null;
  /** Null for the group conversation; a specific member's id for a direct message addressed to them. */
  recipientId: string | null;
  /** A private Storage object path (not a URL) — resolve with getAttachmentUrl before rendering/opening. Null unless this message carries a file. */
  attachmentPath: string | null;
  attachmentName: string | null;
  attachmentType: string | null;
  attachmentSize: number | null;
  createdAt: string;
};

export type MessageRow = {
  id: string;
  project_id: string;
  author_id: string;
  body: string | null;
  shared_task_id: string | null;
  recipient_id: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
  created_at: string;
};

/** Which thread a message belongs to — the one project-wide group chat, or a 1:1 with one other member. */
export type Conversation = { type: 'group' } | { type: 'dm'; otherUserId: string };

const SELECT_COLUMNS =
  'id, project_id, author_id, body, shared_task_id, recipient_id, attachment_path, attachment_name, attachment_type, attachment_size, created_at';

export function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    projectId: row.project_id,
    authorId: row.author_id,
    body: row.body,
    sharedTaskId: row.shared_task_id,
    recipientId: row.recipient_id,
    attachmentPath: row.attachment_path,
    attachmentName: row.attachment_name,
    attachmentType: row.attachment_type,
    attachmentSize: row.attachment_size,
    createdAt: row.created_at,
  };
}

/** True if a message (from anywhere in the project) belongs to the given conversation as currently viewed by currentUserId. */
export function belongsToConversation(message: Message, currentUserId: string, conversation: Conversation): boolean {
  if (conversation.type === 'group') return message.recipientId === null;
  const { otherUserId } = conversation;
  return (
    (message.authorId === currentUserId && message.recipientId === otherUserId) ||
    (message.authorId === otherUserId && message.recipientId === currentUserId)
  );
}

/** How many messages one page holds — the newest page on open, then older pages as you scroll up. */
export const MESSAGE_PAGE_SIZE = 50;

export type MessagePage = {
  /** Oldest first, ready to render. */
  messages: Message[];
  /** True when there are older messages than the oldest one in this page. */
  hasMore: boolean;
};

/**
 * One page of a conversation, newest first from the server and reversed
 * here for display. Without `before` it's the newest page; with it, the
 * page just older than that timestamp. Opening a long thread used to pull
 * its whole history in one request, which is what made chats slow to open.
 */
export async function fetchMessages(
  projectId: string,
  currentUserId: string,
  conversation: Conversation,
  options: { before?: string; limit?: number } = {}
): Promise<MessagePage> {
  const limit = options.limit ?? MESSAGE_PAGE_SIZE;
  let query = supabase.from('messages').select(SELECT_COLUMNS).eq('project_id', projectId);
  query =
    conversation.type === 'group'
      ? query.is('recipient_id', null)
      : query.or(
          `and(author_id.eq.${currentUserId},recipient_id.eq.${conversation.otherUserId}),` +
            `and(author_id.eq.${conversation.otherUserId},recipient_id.eq.${currentUserId})`
        );
  if (options.before) query = query.lt('created_at', options.before);
  // One extra row tells us whether an older page exists without a count query.
  const { data, error } = await query.order('created_at', { ascending: false }).limit(limit + 1);
  if (error) throw error;
  const rows = (data ?? []) as MessageRow[];
  const hasMore = rows.length > limit;
  return { messages: rows.slice(0, limit).map(toMessage).reverse(), hasMore };
}

/**
 * Folds a fresh newest page into what's already shown: everything older
 * than the fresh page is kept (older pages the user scrolled to), and the
 * fresh page replaces the rest — so a message unsent while we weren't
 * listening drops out, and anything missed arrives. If the fresh page is
 * full and doesn't reach back to what we had, there may be a gap between
 * them, so the fresh page wins outright.
 */
export function mergeLatestPage(existing: Message[], fresh: MessagePage): { messages: Message[]; hasMore: boolean } {
  if (fresh.messages.length === 0) return { messages: [], hasMore: false };
  const freshOldest = fresh.messages[0].createdAt;
  const reachedExisting = !fresh.hasMore || existing.some((m) => m.createdAt <= freshOldest);
  if (!reachedExisting) return { messages: fresh.messages, hasMore: true };
  const older = existing.filter((m) => m.createdAt < freshOldest);
  // Older rows we already hold only matter if the fresh page didn't reach the start of the thread.
  return { messages: fresh.hasMore ? [...older, ...fresh.messages] : fresh.messages, hasMore: fresh.hasMore };
}

/** Adds one message (ignored if already present), keeping oldest-first order. */
export function insertMessage(list: Message[], message: Message): Message[] {
  if (list.some((m) => m.id === message.id)) return list;
  const last = list[list.length - 1];
  if (!last || last.createdAt <= message.createdAt) return [...list, message];
  return [...list, message].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Inserts and returns the stored row, so the sender can show it at once instead of waiting for the Realtime echo. */
export async function sendMessage(
  projectId: string,
  authorId: string,
  body: string,
  recipientId: string | null = null
): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    .insert({ project_id: projectId, author_id: authorId, body, recipient_id: recipientId })
    .select(SELECT_COLUMNS)
    .single();
  if (error) throw error;
  return toMessage(data as MessageRow);
}

/** Shares a task into the group conversation — task-claim cards are always broadcast to the whole team, not sent as a DM. */
export async function shareTask(projectId: string, authorId: string, taskId: string): Promise<string> {
  const { data, error } = await supabase
    .from('messages')
    .insert({ project_id: projectId, author_id: authorId, shared_task_id: taskId })
    .select('id')
    .single();
  if (error) throw error;
  // The new message's id, for its push (send-push reads the message itself).
  return (data as { id: string }).id;
}

/**
 * Never sent in chat (migration 0054 refuses them too): apps, and pages or
 * scripts a browser would run.
 */
const BLOCKED_EXTENSIONS = new Set([
  'apk', 'apks', 'xapk', 'aab', 'dex', 'ipa', 'exe', 'msi', 'bat', 'cmd', 'com', 'scr',
  'ps1', 'vbs', 'sh', 'js', 'mjs', 'jar', 'html', 'htm', 'xhtml', 'svg', 'php',
]);

/**
 * The types the chat bucket keeps as they are (migration 0054). Anything
 * else is stored as plain bytes, which a browser downloads instead of
 * opening; the message row still carries the real type.
 */
const STORED_AS_IS = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
  'application/pdf', 'text/plain', 'text/csv', 'text/markdown', 'text/rtf', 'application/rtf',
  'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation', 'application/epub+zip',
  'application/zip', 'application/x-zip-compressed', 'application/vnd.rar',
  'application/x-rar-compressed', 'application/x-7z-compressed',
]);

/** "Notes.PDF" -> "pdf"; '' without a dot. */
function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 ? filename.slice(dot + 1).toLowerCase() : '';
}

function uploadType(mimeType: string): string {
  const type = mimeType.toLowerCase().split(';')[0].trim();
  if (STORED_AS_IS.has(type) || type.startsWith('video/') || type.startsWith('audio/')) return type;
  return 'application/octet-stream';
}

/**
 * Uploads file bytes to the private chat-attachments bucket, then inserts
 * the message row pointing at it. Two steps, not a transaction — if the
 * insert fails after a successful upload, the object is orphaned in
 * Storage (harmless, just unreferenced; no cleanup job exists for this
 * v1, matching this app's general no-offline-queue risk tolerance
 * elsewhere).
 */
export async function sendAttachment(
  projectId: string,
  authorId: string,
  file: { filename: string; mimeType: string; size: number; bytes: ArrayBuffer },
  recipientId: string | null = null
): Promise<Message> {
  if (BLOCKED_EXTENSIONS.has(extensionOf(file.filename))) {
    throw new Error("Apps and web pages can't be sent in chat.");
  }
  const path = `${projectId}/${authorId}-${Date.now()}-${file.filename}`;
  const { error: uploadError } = await supabase.storage
    .from('chat-attachments')
    .upload(path, file.bytes, { contentType: uploadType(file.mimeType) });
  if (uploadError) throw uploadError;

  const { data, error } = await supabase
    .from('messages')
    .insert({
      project_id: projectId,
      author_id: authorId,
      recipient_id: recipientId,
      attachment_path: path,
      attachment_name: file.filename,
      attachment_type: file.mimeType,
      attachment_size: file.size,
    })
    .select(SELECT_COLUMNS)
    .single();
  if (error) throw error;
  return toMessage(data as MessageRow);
}

/** A short-lived signed URL for a private attachment — resolved fresh each time it's opened, never stored. */
export async function getAttachmentUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('chat-attachments').createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}

/**
 * Unsends a message — a real delete, not a "deleted message" placeholder
 * row. RLS (migration 0020) scopes this to the caller's own messages, so
 * there's nothing to check client-side beyond only ever showing the action
 * on your own bubbles. message_reactions cascade-deletes with its parent
 * message (0014); an attachment's Storage object is left behind, same
 * accepted tradeoff as a failed upload leaving one orphaned (see
 * sendAttachment above) — no cleanup job exists for either in v1.
 */
export async function deleteMessage(messageId: string): Promise<void> {
  const { error } = await supabase.from('messages').delete().eq('id', messageId);
  if (error) throw error;
}

export type Reaction = { messageId: string; userId: string; emoji: string };

export type ReactionRow = { message_id: string; user_id: string; emoji: string };

export function toReaction(row: ReactionRow): Reaction {
  return { messageId: row.message_id, userId: row.user_id, emoji: row.emoji };
}

export async function fetchReactions(messageIds: string[]): Promise<Reaction[]> {
  if (messageIds.length === 0) return [];
  const { data, error } = await supabase
    .from('message_reactions')
    .select('message_id, user_id, emoji')
    .in('message_id', messageIds);
  if (error) throw error;
  return (data ?? []).map(toReaction);
}

export async function addReaction(
  messageId: string,
  projectId: string,
  userId: string,
  emoji: string
): Promise<void> {
  const { error } = await supabase
    .from('message_reactions')
    .insert({ message_id: messageId, project_id: projectId, user_id: userId, emoji });
  if (error) throw error;
}

export async function removeReaction(messageId: string, userId: string, emoji: string): Promise<void> {
  const { error } = await supabase
    .from('message_reactions')
    .delete()
    .eq('message_id', messageId)
    .eq('user_id', userId)
    .eq('emoji', emoji);
  if (error) throw error;
}

/** Stable identity for a conversation — the storage key for its read state and the lookup key for its summary. */
export function conversationKey(conversation: Conversation): string {
  return conversation.type === 'group' ? 'group' : `dm:${conversation.otherUserId}`;
}

export type ConversationSummary = {
  key: string;
  conversation: Conversation;
  /** One line for the chat-list row — the message text, or what it was if it carried no text. */
  preview: string;
  lastAt: string;
  lastAuthorId: string;
};

// One scan covers every conversation in a student project's chat many
// times over; paginating would buy nothing but a second round trip.
const SUMMARY_SCAN_LIMIT = 300;

/** What a message reduces to in a list row when it isn't plain text. */
export function messagePreview(message: Message): string {
  if (message.body) return message.body;
  if (message.attachmentName) return message.attachmentName;
  if (message.sharedTaskId) return 'Shared a task';
  return 'Message';
}

/** Which conversation a message belongs to, from the reader's point of view. */
export function conversationOf(message: Message, currentUserId: string): Conversation {
  if (message.recipientId === null) return { type: 'group' };
  return {
    type: 'dm',
    otherUserId: message.authorId === currentUserId ? message.recipientId : message.authorId,
  };
}

/**
 * Last activity per conversation in a single query, keyed by
 * conversationKey. RLS (0013) already narrows the rows to the group chat
 * plus DMs this user is a participant in, so no per-conversation query is
 * needed — the reduce below just keeps the newest row per thread.
 *
 * This is what lets the chat list show a real preview and an unread dot
 * instead of a static "Direct message" label on every row.
 */
export async function fetchConversationSummaries(
  projectId: string,
  currentUserId: string
): Promise<Record<string, ConversationSummary>> {
  const { data, error } = await supabase
    .from('messages')
    .select(SELECT_COLUMNS)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(SUMMARY_SCAN_LIMIT);
  if (error) throw error;

  const summaries: Record<string, ConversationSummary> = {};
  for (const row of data ?? []) {
    const message = toMessage(row as MessageRow);
    const conversation = conversationOf(message, currentUserId);
    const key = conversationKey(conversation);
    // Newest-first, so the first row seen for a thread is its latest.
    if (summaries[key]) continue;
    summaries[key] = {
      key,
      conversation,
      preview: messagePreview(message),
      lastAt: message.createdAt,
      lastAuthorId: message.authorId,
    };
  }
  return summaries;
}

/** Read state behind "Seen": the newest message one person has read in one thread (migration 0029). */
export type ChatRead = { userId: string; thread: string; lastReadAt: string };
export type ChatReadRow = { user_id: string; thread: string; last_read_at: string };

export function toChatRead(row: ChatReadRow): ChatRead {
  return { userId: row.user_id, thread: row.thread, lastReadAt: row.last_read_at };
}

/** The server's name for a thread from the reader's side: 'group', or the other person's id in a DM. */
export function readThread(conversation: Conversation): string {
  return conversation.type === 'group' ? 'group' : conversation.otherUserId;
}

/**
 * Who has read how far in this thread, other than you. Group: every member's
 * row for 'group'. DM: the other person's row for the DM with you.
 */
export async function fetchChatReads(projectId: string, currentUserId: string, conversation: Conversation): Promise<ChatRead[]> {
  let query = supabase.from('chat_reads').select('user_id, thread, last_read_at').eq('project_id', projectId);
  query =
    conversation.type === 'group'
      ? query.eq('thread', 'group').neq('user_id', currentUserId)
      : query.eq('user_id', conversation.otherUserId).eq('thread', currentUserId);
  const { data, error } = await query;
  if (error) throw error;
  return (data as ChatReadRow[]).map(toChatRead);
}

/** Records that you've read this thread up to a message (never moves backwards). */
export async function markChatRead(projectId: string, conversation: Conversation, readAt: string): Promise<void> {
  const { error } = await supabase.rpc('mark_chat_read', {
    p_project_id: projectId,
    p_thread: readThread(conversation),
    p_read_at: readAt,
  });
  if (error) throw error;
}
