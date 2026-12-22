/**
 * Makes a page photo small enough to send. A phone photo is 2 to 6 MB; the
 * quiz maker takes about 650 KB a picture, and a smaller one uploads in a
 * moment and reads as well (a scanned PDF page goes at 1100 px wide).
 *
 * The app has no picture library of its own, so a hidden web view does it on
 * a canvas, the way the PDF reader draws scanned pages. The host
 * (components/study/PhotoShrinkHost) mounts that web view only while a photo
 * is waiting, and takes it away again a little later.
 *
 * Messages are JSON strings both ways. Host to page: window.__shrink(json)
 * on the phone, postMessage in the web preview's iframe. A photo goes over
 * in pieces, so no single message is megabytes long.
 *
 * Plain JS in a string: no backticks or dollar-brace inside.
 */

const SHRINK_JS = String.raw`
const pieces = new Map();

function send(msg) {
  const text = JSON.stringify(msg);
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
  else if (window.parent && window.parent !== window) window.parent.postMessage(text, '*');
}

function load(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
  return new Promise(function (resolve, reject) {
    const img = new Image();
    img.onload = function () { resolve({ img: img, url: url }); };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('picture')); };
    img.src = url;
  });
}

function draw(img, side, quality) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const k = Math.min(1, side / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const out = canvas.toDataURL('image/jpeg', quality).split(',')[1];
  canvas.width = 0;
  canvas.height = 0;
  return out;
}

async function shrink(data, maxChars) {
  const photo = await load(data);
  try {
    // Small print and handwriting stay readable at 1600; a busy page steps down until it fits.
    for (const step of [[1600, 0.7], [1600, 0.55], [1300, 0.6], [1000, 0.6]]) {
      const out = draw(photo.img, step[0], step[1]);
      if (out && out.length <= maxChars) return out;
    }
    throw new Error('size');
  } finally {
    URL.revokeObjectURL(photo.url);
  }
}

window.__shrink = function (raw) {
  let msg = null;
  try { msg = JSON.parse(raw); } catch (e) { return; }
  if (!msg) return;
  if (msg.type === 'ping') return send({ type: 'ready' });
  if (msg.type !== 'piece') return;
  const list = pieces.get(msg.id) || [];
  list[msg.n] = msg.data;
  pieces.set(msg.id, list);
  if (msg.n < msg.of - 1) return;
  pieces.delete(msg.id);
  shrink(list.join(''), msg.maxChars).then(
    function (data) { send({ type: 'done', id: msg.id, data: data }); },
    function () { send({ type: 'failed', id: msg.id }); }
  );
};
window.addEventListener('message', function (e) { if (typeof e.data === 'string') window.__shrink(e.data); });
send({ type: 'ready' });
`;

export const SHRINK_HTML =
  '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '</head><body><script>' +
  SHRINK_JS +
  '</script></body></html>';

/** What the quiz maker takes for one picture, as base64 characters, with a little room. */
export const MAX_PHOTO_CHARS = 880_000;
/** Already this small: sent as it is. */
const SMALL_CHARS = 450_000;
const PIECE = 256 * 1024;
/** Start-up included. A photo takes well under a second once the page is up. */
const LIMIT_MS = 25_000;
/** The web view stays this long after the last photo, for the next one. */
const IDLE_MS = 20_000;

type Job = { id: number; data: string; maxChars: number; done: (out: string | null) => void };

let deliver: ((json: string) => void) | null = null;
let ready = false;
let wanted = false;
let nextId = 1;
let current: Job | null = null;
let idle: ReturnType<typeof setTimeout> | null = null;
const queue: Job[] = [];
const watchers = new Set<() => void>();

function setWanted(value: boolean) {
  if (wanted === value) return;
  wanted = value;
  watchers.forEach((fn) => fn());
}

/** For the host: whether its web view is needed now. */
export const shrinkHost = {
  subscribe(fn: () => void) {
    watchers.add(fn);
    return () => {
      watchers.delete(fn);
    };
  },
  wanted: () => wanted,
  attach(send: (json: string) => void) {
    deliver = send;
    send(JSON.stringify({ type: 'ping' }));
  },
  detach() {
    deliver = null;
    ready = false;
  },
  receive(raw: string) {
    let msg: { type?: string; id?: number; data?: string } | null = null;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg) return;
    if (msg.type === 'ready') {
      if (ready) return;
      ready = true;
      hand();
    } else if (current && msg.id === current.id) {
      if (msg.type === 'done') current.done(typeof msg.data === 'string' && msg.data ? msg.data : null);
      else if (msg.type === 'failed') current.done(null);
    }
  },
};

/** The photo in hand, over to the page once both are there. */
function hand() {
  if (!current || !ready || !deliver) return;
  const { id, data, maxChars } = current;
  const of = Math.ceil(data.length / PIECE);
  for (let n = 0; n < of; n++) {
    deliver(JSON.stringify({ type: 'piece', id, n, of, maxChars, data: data.slice(n * PIECE, (n + 1) * PIECE) }));
  }
}

function next() {
  if (current) return;
  const job = queue.shift() ?? null;
  if (!job) {
    idle = setTimeout(() => setWanted(false), IDLE_MS);
    return;
  }
  if (idle) clearTimeout(idle);
  idle = null;
  current = job;
  setWanted(true);
  hand();
}

function run(data: string, maxChars: number): Promise<string | null> {
  return new Promise((resolve) => {
    const job: Job = {
      id: nextId++,
      data,
      maxChars,
      done: (out) => {
        clearTimeout(timer);
        const at = queue.indexOf(job);
        if (at >= 0) queue.splice(at, 1);
        if (current === job) current = null;
        resolve(out);
        next();
      },
    };
    const timer = setTimeout(() => job.done(null), LIMIT_MS);
    queue.push(job);
    next();
  });
}

/** The photo (JPEG base64) at most `maxChars` long; null when it couldn't be made that small. */
export async function shrinkPhoto(base64: string, maxChars = MAX_PHOTO_CHARS): Promise<string | null> {
  if (base64.length <= Math.min(SMALL_CHARS, maxChars)) return base64;
  const small = await run(base64, maxChars);
  if (small) return small;
  return base64.length <= maxChars ? base64 : null;
}
