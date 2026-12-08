import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule as Mic } from 'expo-speech-recognition';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as FS from 'expo-file-system/legacy';

/**
 * The viva call's voice (docs/VIVA_CALL_PLAN.md, his pick 8 Dec "Free phone
 * voice"): the phone's own text-to-speech for the cap (expo-speech) and its
 * own speech recognition for the student (expo-speech-recognition). Nothing
 * here costs money. Everything else talks to this file only.
 *
 * Android 13+ and iOS listen in one go ("continuous") and can keep a
 * recording of the answer; Android 12 and older stop after each sentence,
 * so the listener starts again by itself and joins the pieces.
 */

/* ------------------------------------------------------------------ */
/* Language                                                            */
/* ------------------------------------------------------------------ */

/** Hindi when the question is written in Devanagari, else Indian English. */
export function vivaLanguage(text: string): string {
  return /[ऀ-ॿ]/.test(text) ? 'hi-IN' : 'en-IN';
}

const voiceLang = new Map<string, string | undefined>();

/** The language code the phone can speak: the one asked for, else the same language anywhere, else the phone's own. */
async function speakable(lang: string): Promise<string | undefined> {
  if (voiceLang.has(lang)) return voiceLang.get(lang);
  let pick: string | undefined;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const codes = voices.map((v) => String(v.language ?? '').replace('_', '-'));
    const want = lang.toLowerCase();
    pick =
      codes.find((c) => c.toLowerCase() === want) ??
      codes.find((c) => c.toLowerCase().split('-')[0] === want.split('-')[0]) ??
      (codes.length === 0 ? lang : undefined);
  } catch {
    pick = lang;
  }
  voiceLang.set(lang, pick);
  return pick;
}

/** Looks the voices up before the call starts, so the first line isn't late. */
export function warmVoice(lang: string) {
  void speakable(lang);
}

/* ------------------------------------------------------------------ */
/* Speaking                                                            */
/* ------------------------------------------------------------------ */

/** About how fast the phone reads at rate 0.95: 2.5 words a second. */
const WORDS_PER_SECOND = 2.5;

export type Speaking = { stop: () => void };

/**
 * Says `text`. `onProgress(chars)`: how much of it has been said, for the
 * captions (the phone's word marks where it gives them, else timed).
 * `onDone` runs once, when the line ends; never after `stop()`.
 */
export function speak(
  text: string,
  opts: { lang: string; onProgress?: (chars: number) => void; onDone: () => void }
): Speaking {
  let over = false;
  let marked = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let failsafe: ReturnType<typeof setTimeout> | null = null;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const expectMs = (words / WORDS_PER_SECOND) * 1000;

  const clear = () => {
    if (timer) clearInterval(timer);
    if (failsafe) clearTimeout(failsafe);
    timer = null;
    failsafe = null;
  };
  const finish = () => {
    if (over) return;
    over = true;
    clear();
    opts.onProgress?.(text.length);
    opts.onDone();
  };
  const startTimer = () => {
    if (timer || marked || over) return;
    const started = Date.now();
    timer = setInterval(() => {
      if (marked || over) return;
      const share = Math.min(0.97, (Date.now() - started) / Math.max(600, expectMs));
      opts.onProgress?.(Math.round(text.length * share));
    }, 120);
  };

  void speakable(opts.lang).then((language) => {
    if (over) return;
    Speech.stop();
    Speech.speak(text, {
      language,
      rate: 0.95,
      pitch: 1,
      // iOS: its own audio session, so it never fights the microphone's.
      useApplicationAudioSession: false,
      onStart: () => startTimer(),
      onBoundary: (ev: any) => {
        const at = typeof ev?.charIndex === 'number' ? ev.charIndex + (typeof ev.charLength === 'number' ? ev.charLength : 0) : null;
        if (at === null || over) return;
        marked = true;
        if (timer) clearInterval(timer);
        timer = null;
        opts.onProgress?.(Math.min(text.length, at));
      },
      onDone: finish,
      onError: finish,
    });
    // Some engines never call onStart or onDone: time it, and end it anyway.
    setTimeout(startTimer, 500);
    failsafe = setTimeout(finish, expectMs * 1.6 + 4000);
  });

  return {
    stop() {
      if (over) return;
      over = true;
      clear();
      Speech.stop();
    },
  };
}

export function stopSpeaking() {
  Speech.stop();
}

/** "0:35": about how long the phone takes to read `text`. */
export function readingTime(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.round((words / WORDS_PER_SECOND) * 1000);
}

/* ------------------------------------------------------------------ */
/* Listening                                                           */
/* ------------------------------------------------------------------ */

export type MicAccess = 'granted' | 'denied' | 'blocked';

export async function askForMic(): Promise<MicAccess> {
  try {
    const r = await Mic.requestPermissionsAsync();
    if (r.granted) return 'granted';
    return r.canAskAgain === false ? 'blocked' : 'denied';
  } catch {
    return 'denied';
  }
}

export function canListen(): boolean {
  try {
    return Mic.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/** A recording of the answer can be kept (Android 13+ and iOS). */
export function canRecord(): boolean {
  try {
    return Mic.supportsRecording();
  } catch {
    return false;
  }
}

const continuous = Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 33);

export type ListenProblem = 'mic' | 'unavailable' | 'network' | 'language';

export type Listener = {
  /** Starts (or starts again) listening. The words heard so far are kept. */
  start: () => void;
  /** Stops and waits a moment for the last words; the whole answer. */
  stop: () => Promise<string>;
  /** Stops at once (the call pauses or the cap speaks); the words are kept. */
  pause: () => void;
  /** A new turn: forgets the words. */
  reset: () => void;
  text: () => string;
  dispose: () => void;
};

export function createListener(opts: {
  lang: string;
  /** Words the answer needs ("C5", "brachial plexus"): hints for the recogniser. */
  hints: () => string[];
  record: boolean;
  /** All the words so far; `pending`: the last ones, still being heard (they may change). */
  onText: (text: string, pending: string) => void;
  /** 0 (silent) to 1 (loud), several times a second. */
  onLevel: (level: number) => void;
  /** A finished recording of one listening stretch, and how long it was. */
  onRecording: (uri: string, ms: number | null) => void;
  onProblem: (problem: ListenProblem) => void;
}): Listener {
  let finals: string[] = [];
  let partial = '';
  let want = false;
  let running = false;
  let lang = opts.lang;
  let networkFails = 0;
  let audioFrom: number | null = null;
  let waiters: (() => void)[] = [];
  let restart: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const whole = () =>
    [...finals, partial]
      .map((x) => x.trim())
      .filter(Boolean)
      .join(' ');

  function begin() {
    if (disposed || running) return;
    running = true;
    try {
      Mic.start({
        lang,
        interimResults: true,
        continuous,
        maxAlternatives: 1,
        contextualStrings: opts.hints().slice(0, 20),
        iosTaskHint: 'dictation',
        iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth'], mode: 'default' },
        recordingOptions: opts.record ? { persist: true } : undefined,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 120 },
      });
    } catch {
      running = false;
      want = false;
      opts.onProblem('unavailable');
    }
  }

  const subs = [
    Mic.addListener('result', (e) => {
      const t = e.results?.[0]?.transcript ?? '';
      if (e.isFinal) {
        if (t.trim()) finals.push(t.trim());
        partial = '';
      } else partial = t;
      networkFails = 0;
      opts.onText(whole(), partial.trim());
    }),
    Mic.addListener('end', () => {
      running = false;
      // Words that never became final are still the student's words.
      if (partial.trim()) {
        finals.push(partial.trim());
        partial = '';
        opts.onText(whole(), '');
      }
      const w = waiters;
      waiters = [];
      w.forEach((f) => f());
      if (want && !disposed) {
        if (restart) clearTimeout(restart);
        restart = setTimeout(() => {
          restart = null;
          if (want && !running) begin();
        }, 250);
      }
    }),
    Mic.addListener('error', (e) => {
      switch (e.error) {
        case 'not-allowed':
        case 'audio-capture':
          want = false;
          opts.onProblem('mic');
          break;
        case 'service-not-allowed':
          want = false;
          opts.onProblem('unavailable');
          break;
        case 'language-not-supported':
          if (lang !== 'en-US') lang = 'en-US';
          else {
            want = false;
            opts.onProblem('language');
          }
          break;
        case 'network':
          networkFails += 1;
          if (networkFails >= 3) {
            want = false;
            opts.onProblem('network');
          }
          break;
        default:
        // no-speech, speech-timeout, busy, interrupted…: the "end" after it starts again while wanted.
      }
    }),
    Mic.addListener('volumechange', (e) => {
      const v = typeof e.value === 'number' ? e.value : -2;
      opts.onLevel(Math.max(0, Math.min(1, (v + 2) / 12)));
    }),
    Mic.addListener('audiostart', (e: any) => {
      audioFrom = typeof e?.timestamp === 'number' ? e.timestamp : Date.now();
    }),
    Mic.addListener('audioend', (e: any) => {
      if (!e?.uri) return;
      const to = typeof e.timestamp === 'number' ? e.timestamp : Date.now();
      opts.onRecording(e.uri, audioFrom ? Math.max(0, to - audioFrom) : null);
      audioFrom = null;
    }),
  ];

  return {
    start() {
      if (disposed) return;
      want = true;
      networkFails = 0;
      begin();
    },
    stop() {
      want = false;
      if (restart) clearTimeout(restart);
      restart = null;
      if (!running) return Promise.resolve(whole());
      return new Promise<string>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve(whole());
        };
        waiters.push(finish);
        setTimeout(finish, 1500);
        try {
          Mic.stop();
        } catch {
          finish();
        }
      });
    },
    pause() {
      want = false;
      if (restart) clearTimeout(restart);
      restart = null;
      if (running) {
        try {
          Mic.abort();
        } catch {
          running = false;
        }
      }
    },
    reset() {
      finals = [];
      partial = '';
    },
    text: whole,
    dispose() {
      disposed = true;
      want = false;
      if (restart) clearTimeout(restart);
      subs.forEach((s) => s.remove());
      try {
        Mic.abort();
      } catch {
        // already stopped
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Playing back                                                        */
/* ------------------------------------------------------------------ */

export type Playing = { stop: () => void };

/** Plays a recording of the student's answer; `onEnd` when it ends or fails. */
export function playRecording(uri: string, onEnd: () => void): Playing {
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    try {
      player.remove();
    } catch {
      // gone
    }
    onEnd();
  };
  void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
  const player = createAudioPlayer(uri);
  const sub = player.addListener('playbackStatusUpdate', (s) => {
    if (s.didJustFinish) {
      sub.remove();
      end();
    }
  });
  try {
    player.play();
  } catch {
    end();
  }
  return {
    stop() {
      sub.remove();
      try {
        player.pause();
      } catch {
        // gone
      }
      end();
    },
  };
}

/** The call's recordings are the student's voice: they go when the result closes. */
export function deleteRecordings(uris: string[]) {
  for (const uri of uris) void FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
}
