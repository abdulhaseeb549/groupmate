/**
 * The viva call's steps (docs/VIVA_CALL_PLAN.md). Pure: no React, no voice,
 * no network, so it can be tested on its own (scratch vivaCallTest). The
 * call screen (components/viva/VivaCall.tsx) speaks, listens and keeps the
 * timers; this file only says what comes next.
 *
 * greet → ask 1 → your turn → "Okay." (+ the follow-up is written) →
 * follow-up → your turn → ask 2 → … → close → over.
 *
 * `beat` goes up every time a step starts (or starts again: Repeat, Resume,
 * Keep going); the screen runs the step's job once per beat.
 */

export type Turn = 'answer' | 'follow';

export type Phase =
  | { at: 'connecting' }
  | { at: 'greet' }
  | { at: 'ask'; q: number; lead: string }
  | { at: 'listen'; q: number; turn: Turn }
  | { at: 'nudge'; q: number; turn: Turn }
  /** "Okay." is being said (`said` once it ends) while the follow-up is written (`follow`: undefined = not back yet, null = none). */
  | { at: 'thinking'; q: number; said: boolean; follow: string | null | undefined }
  | { at: 'askFollow'; q: number }
  | { at: 'close' }
  | { at: 'over' };

export type CallAnswer = {
  /** What they said to the question. */
  said: string;
  /** The follow-up the cap asked ('' = none). */
  followUp: string;
  /** What they said to the follow-up. */
  saidFollow: string;
};

export type CallState = {
  n: number;
  phase: Phase;
  answers: CallAnswer[];
  /** This turn already had its "Take your time." */
  nudged: boolean;
  paused: boolean;
  /** The "End the viva?" sheet is open (the call waits). */
  ending: boolean;
  beat: number;
  endedEarly: boolean;
};

export type CallEvent =
  | { type: 'ready' }
  | { type: 'spoken' }
  | { type: 'heard'; text: string }
  | { type: 'done'; text: string }
  | { type: 'silent' }
  | { type: 'skip' }
  | { type: 'followUp'; text: string | null }
  | { type: 'repeat' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'end' }
  | { type: 'keepGoing' }
  | { type: 'endNow' };

export const LINES = {
  nudge: 'Take your time.',
  thinking: 'Okay.',
  close: "That's the end of the viva. Well done for talking it through.",
  skipAnswer: "Let's try the next one. ",
  skipFollow: "Let's move on. ",
  next: 'Next question. ',
  last: 'Last question. ',
} as const;

export function startCall(n: number): CallState {
  return {
    n,
    phase: { at: 'connecting' },
    answers: Array.from({ length: n }, () => ({ said: '', followUp: '', saidFollow: '' })),
    nudged: false,
    paused: false,
    ending: false,
    beat: 0,
    endedEarly: false,
  };
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** The call is running: not paused, no End sheet, not over. */
export function isLive(s: CallState): boolean {
  return !s.paused && !s.ending && s.phase.at !== 'over';
}

/** Anything said at all (decides "Mark my answers" or "End the call"). */
export function saidAnything(s: CallState): boolean {
  return s.answers.some((a) => wordCount(a.said) > 0 || wordCount(a.saidFollow) > 0);
}

function go(s: CallState, phase: Phase, patch: Partial<CallState> = {}): CallState {
  return { ...s, ...patch, phase, beat: s.beat + 1 };
}

function setAnswer(s: CallState, q: number, patch: Partial<CallAnswer>): CallAnswer[] {
  return s.answers.map((a, i) => (i === q ? { ...a, ...patch } : a));
}

/** After question q: the next question, or the goodbye. */
function advance(s: CallState, q: number, lead: string | null, answers = s.answers): CallState {
  const next = q + 1;
  if (next >= s.n) return go(s, { at: 'close' }, { answers, nudged: false });
  const plain = next === s.n - 1 ? LINES.last : LINES.next;
  return go(s, { at: 'ask', q: next, lead: lead ?? plain }, { answers, nudged: false });
}

function resolveThinking(s: CallState, q: number, said: boolean, follow: string | null | undefined): CallState {
  if (!said || follow === undefined) {
    // Still waiting for one of the two: stay, without a new beat (nothing new to start).
    return { ...s, phase: { at: 'thinking', q, said, follow } };
  }
  if (follow) return go(s, { at: 'askFollow', q }, { answers: setAnswer(s, q, { followUp: follow }), nudged: false });
  return advance(s, q, null);
}

export function callStep(s: CallState, e: CallEvent): CallState {
  const p = s.phase;
  if (p.at === 'over') return s;

  switch (e.type) {
    case 'ready':
      return p.at === 'connecting' ? go(s, { at: 'greet' }) : s;

    case 'spoken':
      switch (p.at) {
        case 'greet':
          return go(s, { at: 'ask', q: 0, lead: '' });
        case 'ask':
          return go(s, { at: 'listen', q: p.q, turn: 'answer' });
        case 'nudge':
          return go(s, { at: 'listen', q: p.q, turn: p.turn });
        case 'askFollow':
          return go(s, { at: 'listen', q: p.q, turn: 'follow' });
        case 'thinking':
          return resolveThinking(s, p.q, true, p.follow);
        case 'close':
          return go(s, { at: 'over' });
        default:
          return s;
      }

    case 'heard':
      if (p.at !== 'listen') return s;
      return { ...s, answers: setAnswer(s, p.q, p.turn === 'answer' ? { said: e.text } : { saidFollow: e.text }) };

    case 'done': {
      if (p.at !== 'listen' && p.at !== 'nudge') return s;
      const text = e.text.trim();
      if (p.turn === 'answer') {
        const answers = setAnswer(s, p.q, { said: text });
        if (!wordCount(text)) return advance(s, p.q, LINES.skipAnswer, answers);
        return go(s, { at: 'thinking', q: p.q, said: false, follow: undefined }, { answers });
      }
      const answers = setAnswer(s, p.q, { saidFollow: text });
      return advance(s, p.q, wordCount(text) ? null : LINES.skipFollow, answers);
    }

    case 'silent':
      if (p.at !== 'listen' || s.nudged) return s;
      return go(s, { at: 'nudge', q: p.q, turn: p.turn }, { nudged: true });

    case 'skip':
      if (p.at !== 'listen' && p.at !== 'nudge') return s;
      return advance(s, p.q, p.turn === 'answer' ? LINES.skipAnswer : LINES.skipFollow);

    case 'followUp':
      if (p.at !== 'thinking') return s;
      return resolveThinking(s, p.q, p.said, e.text?.trim() ? e.text.trim() : null);

    case 'repeat':
      switch (p.at) {
        case 'ask':
        case 'askFollow':
          return go(s, p);
        case 'listen':
        case 'nudge':
          return p.turn === 'answer' ? go(s, { at: 'ask', q: p.q, lead: '' }) : go(s, { at: 'askFollow', q: p.q });
        default:
          return s;
      }

    case 'pause':
      return p.at === 'connecting' ? s : { ...s, paused: true };

    case 'resume':
      return s.paused ? { ...s, paused: false, beat: s.beat + 1 } : s;

    case 'end':
      return { ...s, ending: true };

    case 'keepGoing':
      return s.ending ? { ...s, ending: false, beat: s.beat + 1 } : s;

    case 'endNow':
      return go(s, { at: 'over' }, { ending: false, paused: false, endedEarly: true });
  }
}

/* ------------------------------------------------------------------ */
/* What the cap says                                                    */
/* ------------------------------------------------------------------ */

const COUNT = ['', 'One question', 'Two questions', 'Three questions'];

/** "Brachial plexus · Axilla · Arm" → "Brachial plexus, Axilla and Arm". */
export function topicsLine(title: string): string {
  const parts = title
    .split(/\s*·\s*/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export function greeting(n: number, title: string): string {
  const count = COUNT[n] ?? `${n} questions`;
  const on = topicsLine(title);
  return `Hi! ${count}${on ? ` on ${on}` : ''}. Answer out loud, like a real viva. ${n === 1 ? 'Here it is.' : "Here's the first one."}`;
}

/** The line for this step, or null when the cap is quiet (listening, over). */
export function lineFor(s: CallState, prompts: string[], title: string): string | null {
  const p = s.phase;
  switch (p.at) {
    case 'greet':
      return greeting(s.n, title);
    case 'ask':
      return `${p.lead}${prompts[p.q] ?? ''}`.trim();
    case 'nudge':
      return LINES.nudge;
    case 'thinking':
      return LINES.thinking;
    case 'askFollow':
      return s.answers[p.q]?.followUp || null;
    case 'close':
      return LINES.close;
    default:
      return null;
  }
}

/** Which question the call is on (for "Question 2 of 3"), or null before the first. */
export function questionAt(p: Phase): number | null {
  return 'q' in p ? p.q : null;
}
