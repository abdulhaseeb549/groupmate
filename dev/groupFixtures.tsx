import { useEffect, useRef } from 'react';
import { groupDevOverrides, GroupMember, GroupMessage, GroupSummary } from '../state/groups';
import { useNavigation } from '../state/NavigationProvider';
import { PREVIEW_USER_ID } from './previewFixtures';

/**
 * Study groups (migration 0043) for the preview. Anatomy squad (6, two
 * new), Physio night owls (muted), Biochem 101 (a set was shared).
 * ?group=list opens Groups; ?group=chat the Anatomy squad chat;
 * ?group=empty a group just made; ?group=join the join sheet with a code;
 * ?group=none: no groups yet. Settings › Blocked people lists two people;
 * ?blocked=none: nobody. Nothing reaches a server. Preview only.
 */

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = <T,>(data: T) => ({ ok: true as const, data });
const param = (key: string): string | null => {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get(key) : null;
  } catch {
    return null;
  }
};

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const PEOPLE: GroupMember[] = [
  { userId: PREVIEW_USER_ID, name: 'Sk Rahman', initials: 'SK', bg: '#EDE7FF', fg: '#6D4AFF', role: 'admin', joinedAt: ago(9000), blocked: false },
  { userId: 'preview-ayesha', name: 'Ayesha Khan', initials: 'AK', bg: '#E4F6EE', fg: '#147A52', role: 'member', joinedAt: ago(8000), blocked: false },
  { userId: 'preview-bilal', name: 'Bilal Ahmed', initials: 'BA', bg: '#FFF0EF', fg: '#C4403B', role: 'member', joinedAt: ago(7000), blocked: false },
  { userId: 'preview-rohan', name: 'Rohan Mehta', initials: 'RM', bg: '#ECEBFF', fg: '#3F44B8', role: 'member', joinedAt: ago(6000), blocked: false },
  { userId: 'preview-fatima', name: 'Fatima Ali', initials: 'FA', bg: '#FFF1CC', fg: '#6B5000', role: 'member', joinedAt: ago(5000), blocked: false },
  { userId: 'preview-kabir', name: 'Kabir Singh', initials: 'KS', bg: '#E1EEFF', fg: '#2B5FB0', role: 'member', joinedAt: ago(4000), blocked: false },
];

const face = (id: string) => {
  const p = PEOPLE.find((x) => x.userId === id)!;
  return { authorId: id, authorName: p.name, initials: p.initials, bg: p.bg, fg: p.fg };
};

const THREAD: GroupMessage[] = [
  { id: 'gm-1', ...face('preview-bilal'), body: 'Did anyone finish the brachial plexus notes?', createdAt: ago(60 * 22), set: null },
  { id: 'gm-2', ...face(PREVIEW_USER_ID), body: 'Halfway. I will share MCQs after', createdAt: ago(60 * 21), set: null },
  {
    id: 'gm-3',
    ...face('preview-ayesha'),
    body: null,
    createdAt: ago(95),
    set: { quizId: 'shared-pectoral', title: 'Pectoral region', subject: 'Anatomy', count: 10, difficulty: 'medium', took: 4, best: 9, myScore: null },
  },
  { id: 'gm-4', ...face('preview-rohan'), body: '9/10 on the first try. Beat that', createdAt: ago(80), set: null },
  { id: 'gm-5', ...face('preview-ayesha'), body: "Who's doing the upper limb MCQs tonight?", createdAt: ago(12), set: null },
  { id: 'gm-6', ...face('preview-ayesha'), body: "I'm in after 8", createdAt: ago(11), set: null },
];

const GROUPS: GroupSummary[] = [
  {
    groupId: 'grp-anatomy',
    name: 'Anatomy squad',
    inviteCode: 'ANAT2024',
    role: 'admin',
    members: 6,
    muted: false,
    lastAt: ago(11),
    lastKind: 'text',
    lastText: "I'm in after 8",
    lastAuthorId: 'preview-ayesha',
    lastAuthorName: 'Ayesha Khan',
    unread: 2,
    faces: PEOPLE.slice(1, 4).map((p) => ({ initials: p.initials, bg: p.bg, fg: p.fg })),
  },
  {
    groupId: 'grp-physio',
    name: 'Physio night owls',
    inviteCode: 'PHYS7788',
    role: 'member',
    members: 4,
    muted: true,
    lastAt: ago(60 * 26),
    lastKind: 'text',
    lastText: 'See you at 9',
    lastAuthorId: PREVIEW_USER_ID,
    lastAuthorName: 'Sk Rahman',
    unread: 0,
    faces: PEOPLE.slice(3, 6).map((p) => ({ initials: p.initials, bg: p.bg, fg: p.fg })),
  },
  {
    groupId: 'grp-biochem',
    name: 'Biochem 101',
    inviteCode: 'BIOC1010',
    role: 'member',
    members: 3,
    muted: false,
    lastAt: ago(60 * 24 * 4),
    lastKind: 'set',
    lastText: 'Enzymes',
    lastAuthorId: 'preview-rohan',
    lastAuthorName: 'Rohan Mehta',
    unread: 0,
    faces: PEOPLE.slice(2, 4).map((p) => ({ initials: p.initials, bg: p.bg, fg: p.fg })),
  },
];

const NEW_GROUP: GroupSummary = {
  ...GROUPS[0],
  groupId: 'grp-new',
  name: 'Pharma pals',
  inviteCode: 'PHAR5521',
  members: 1,
  lastAt: null,
  lastKind: null,
  lastText: null,
  lastAuthorId: null,
  lastAuthorName: null,
  unread: 0,
  faces: [],
};

let installed = false;
let sent = 0;

export function installGroupFixtures() {
  if (installed) return;
  installed = true;
  groupDevOverrides.quiet = true;
  groupDevOverrides.list = async () => {
    await wait(250);
    if (param('group') === 'none') return ok([]);
    return ok(param('group') === 'empty' ? [NEW_GROUP, ...GROUPS] : GROUPS);
  };
  groupDevOverrides.members = async (groupId) => {
    await wait(250);
    return ok(groupId === 'grp-new' ? PEOPLE.slice(0, 1) : PEOPLE);
  };
  groupDevOverrides.thread = async (groupId) => {
    await wait(350);
    return ok(groupId === 'grp-anatomy' ? THREAD : []);
  };
  groupDevOverrides.send = async (_groupId, body) => {
    await wait(300);
    sent += 1;
    return ok({ id: `gm-sent-${sent}`, ...face(PREVIEW_USER_ID), body, createdAt: new Date().toISOString(), set: null });
  };
  groupDevOverrides.create = async () => {
    await wait(500);
    return ok({ groupId: 'grp-new', inviteCode: 'PHAR5521' });
  };
  groupDevOverrides.blocks = async () => {
    await wait(300);
    if (param('blocked') === 'none') return ok([]);
    return ok(
      ['preview-bilal', 'preview-kabir'].map((id, i) => {
        const p = PEOPLE.find((x) => x.userId === id)!;
        return { userId: id, name: p.name, initials: p.initials, bg: p.bg, fg: p.fg, blockedAt: ago(60 * 24 * (2 + i * 9)) };
      })
    );
  };
  groupDevOverrides.lookup = async (code) => {
    await wait(400);
    return code.startsWith('ANAT')
      ? ok({ groupId: 'grp-anatomy', name: 'Anatomy squad', members: 6, isMember: false })
      : { ok: false as const, error: 'That code is wrong, or the link was reset.', code: 'not_found' };
  };
}

/** ?group=list|chat|empty|join on web: opens that page, inside the preview's NavigationProvider. */
export function GroupPreviewStart() {
  const { openPack } = useNavigation();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const which = param('group');
    if (which === 'list' || which === 'none') openPack({ name: 'groups' });
    else if (which === 'chat') openPack({ name: 'group', groupId: 'grp-anatomy' });
    else if (which === 'empty') openPack({ name: 'group', groupId: 'grp-new' });
    else if (which === 'join') openPack({ name: 'groups', join: 'ANAT2024' });
  }, [openPack]);
  return null;
}
