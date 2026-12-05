import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { freshChannel } from './chatRealtime';
import { TimerMode } from './focusTimer';

/**
 * Class focus rooms (boards QClass, QRoom, and "11 classmates with you" on
 * TTimer): who in a class is focusing right now. Realtime presence on the
 * channel `focus:<space_id>`, the same way the project presence (presence.ts)
 * shows who is online: live connection state, no table.
 *
 * Each phone in the room tracks one small payload (first name, initials and
 * colours, mode, and its focus time measured at a moment), and every phone
 * works the minutes out from that moment, so nobody has to re-send every
 * minute. A phone sends again only when something changes (pause, a new
 * phase, a new round).
 *
 * One channel per room on a phone, shared by everything that shows it (the
 * timer, QClass's Focus now card, QRoom), counted by how many use it: two
 * channels on one topic would close each other.
 *
 * What the channel does not know: a phone whose connection dropped (the
 * screen off for long, no internet) leaves the room until the app is
 * opened again, even if its timer is still running.
 */

export type RoomPayload = {
  v: 1;
  name: string;
  initials: string;
  bg: string;
  fg: string;
  mode: TimerMode;
  /** 'break' covers short and long breaks. */
  phase: 'focus' | 'break';
  paused: boolean;
  /** Focus so far, measured at `at`. */
  focusedMs: number;
  at: number;
  /** The current phase's end and length, for the ring (null for the stopwatch). */
  endsAt: number | null;
  lenMs: number | null;
};

export type RoomPerson = RoomPayload & { id: string; isMe: boolean };

export type RoomState = {
  status: 'off' | 'connecting' | 'live' | 'error';
  people: RoomPerson[];
};

const OFF: RoomState = { status: 'off', people: [] };

/** Minutes in, as of `now`. */
export function personMinutes(p: RoomPerson, now: number = Date.now()): number {
  const running = p.phase === 'focus' && !p.paused;
  const ms = p.focusedMs + (running ? Math.max(0, now - p.at) : 0);
  return Math.max(0, Math.floor(ms / 60_000));
}

/** How full their ring is, 0-1: the current phase, or the stopwatch's quarter hour. */
export function personFraction(p: RoomPerson, now: number = Date.now()): number {
  if (p.endsAt !== null && p.lenMs) {
    const at = p.paused ? p.at : now;
    return Math.min(1, Math.max(0, 1 - (p.endsAt - at) / p.lenMs));
  }
  const m = personMinutes(p, now) % 25;
  return (m === 0 ? 25 : m) / 25;
}

/** The web preview's fake room (dev/focusTimerFixtures.tsx). */
export const focusRoomDevOverrides: { people?: (spaceId: string) => RoomPerson[] } = {};

type Room = {
  spaceId: string;
  userId: string;
  refs: number;
  channel: RealtimeChannel | null;
  joined: boolean;
  payload: RoomPayload | null;
  state: RoomState;
  listeners: Set<(s: RoomState) => void>;
  stopApp: (() => void) | null;
};

const rooms = new Map<string, Room>();

function publish(room: Room, state: RoomState) {
  room.state = state;
  room.listeners.forEach((l) => l(state));
}

function readPeople(room: Room): RoomPerson[] {
  if (!room.channel) return [];
  const raw = room.channel.presenceState() as Record<string, unknown[]>;
  const out: RoomPerson[] = [];
  for (const [id, metas] of Object.entries(raw)) {
    // The newest of a person's phones.
    const list = Array.isArray(metas) ? metas : [];
    const meta = list[list.length - 1] as Partial<RoomPayload> | undefined;
    if (!meta || meta.v !== 1 || typeof meta.name !== 'string') continue;
    out.push({
      v: 1,
      id,
      isMe: id === room.userId,
      name: meta.name.slice(0, 40),
      initials: typeof meta.initials === 'string' ? meta.initials.slice(0, 3) : '?',
      bg: typeof meta.bg === 'string' ? meta.bg : '#ECEBFF',
      fg: typeof meta.fg === 'string' ? meta.fg : '#3F44B8',
      mode: meta.mode === 'timer' || meta.mode === 'stopwatch' ? meta.mode : 'pomodoro',
      phase: meta.phase === 'break' ? 'break' : 'focus',
      paused: !!meta.paused,
      focusedMs: typeof meta.focusedMs === 'number' ? meta.focusedMs : 0,
      at: typeof meta.at === 'number' ? meta.at : Date.now(),
      endsAt: typeof meta.endsAt === 'number' ? meta.endsAt : null,
      lenMs: typeof meta.lenMs === 'number' ? meta.lenMs : null,
    });
  }
  return out;
}

function sendPayload(room: Room) {
  if (!room.channel || !room.joined) return;
  if (room.payload) void room.channel.track(room.payload).catch(() => {});
  else void room.channel.untrack().catch(() => {});
}

function fakeState(room: Room): RoomState {
  const others = focusRoomDevOverrides.people?.(room.spaceId) ?? [];
  const me = room.payload ? [{ ...room.payload, id: room.userId, isMe: true }] : [];
  return { status: 'live', people: [...me, ...others.filter((p) => p.id !== room.userId)] };
}

function open(spaceId: string, userId: string): Room {
  const key = `${spaceId}|${userId}`;
  const existing = rooms.get(key);
  if (existing) {
    existing.refs += 1;
    return existing;
  }
  const room: Room = {
    spaceId,
    userId,
    refs: 1,
    channel: null,
    joined: false,
    payload: null,
    state: { status: 'connecting', people: [] },
    listeners: new Set(),
    stopApp: null,
  };
  rooms.set(key, room);

  if (focusRoomDevOverrides.people) {
    room.state = fakeState(room);
    return room;
  }

  void freshChannel(`focus:${spaceId}`, { config: { presence: { key: userId } } })
    .then((channel) => {
      if (room.refs <= 0) {
        void supabase.removeChannel(channel);
        return;
      }
      room.channel = channel;
      channel
        .on('presence', { event: 'sync' }, () => publish(room, { status: 'live', people: readPeople(room) }))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            room.joined = true;
            // Also after a rejoin: presence is not re-sent by itself.
            sendPayload(room);
            publish(room, { status: 'live', people: readPeople(room) });
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            room.joined = false;
            publish(room, { status: 'error', people: room.state.people });
          } else if (status === 'CLOSED') {
            room.joined = false;
          }
        });
    })
    .catch(() => publish(room, { status: 'error', people: [] }));

  // Back in the app: say again where we are (the socket may have rejoined while away).
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') sendPayload(room);
  });
  room.stopApp = () => sub.remove();
  return room;
}

function close(room: Room) {
  room.refs -= 1;
  if (room.refs > 0) return;
  rooms.delete(`${room.spaceId}|${room.userId}`);
  room.stopApp?.();
  room.listeners.clear();
  const ch = room.channel;
  room.channel = null;
  if (ch) {
    void ch.untrack().catch(() => {});
    void supabase.removeChannel(ch);
  }
}

/**
 * Who is in the class's focus room. With a `payload`, this phone is in the
 * room too (the running timer); without, it only looks (QClass, QRoom
 * before Join, TStart's "With CSE 3B" faces). `spaceId` null = off.
 */
export function useFocusRoom(spaceId: string | null, userId: string | null, payload: RoomPayload | null = null): RoomState {
  const [state, setState] = useState<RoomState>(OFF);
  const roomRef = useRef<Room | null>(null);
  const payloadKey = payload ? JSON.stringify(payload) : '';

  useEffect(() => {
    if (!spaceId || !userId) {
      setState(OFF);
      return;
    }
    const room = open(spaceId, userId);
    roomRef.current = room;
    setState(room.state);
    const listener = (s: RoomState) => setState(s);
    room.listeners.add(listener);
    return () => {
      room.listeners.delete(listener);
      if (roomRef.current === room) roomRef.current = null;
      close(room);
    };
  }, [spaceId, userId]);

  // Only the phone that tracks sets the payload; lookers leave it alone.
  const tracks = payload !== null;
  useEffect(() => {
    const room = roomRef.current;
    if (!room || !tracks) return;
    room.payload = payload;
    if (focusRoomDevOverrides.people) publish(room, fakeState(room));
    else sendPayload(room);
    // payloadKey stands for payload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payloadKey, tracks, spaceId, userId]);

  // Leaving the room (the timer ended or moved): stop being seen in it.
  useEffect(() => {
    if (!tracks) return;
    const room = roomRef.current;
    return () => {
      if (!room) return;
      room.payload = null;
      if (focusRoomDevOverrides.people) publish(room, fakeState(room));
      else sendPayload(room);
    };
  }, [tracks, spaceId, userId]);

  return state;
}
