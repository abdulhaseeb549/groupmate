/**
 * The book reader's page view (6 Dec): pdf.js drawing a book's pages inside
 * a web view (an iframe on web), with a text layer for selecting text.
 * Shown full screen by components/books/reader/PdfPages.
 *
 * pdf.js is fetched from a pinned CDN path with Subresource Integrity, then
 * run from a blob: URL. Why not bundled: an Expo app can only hand a web
 * view its JS as a string or a file:// URL, and module scripts and workers
 * don't load from file:// (null origin), so bundling would mean ~1.7 MB of
 * pdf.js inside the app's JS bundle. The pinned version is the one the
 * quiz reader (engine.ts) already loads, so the phone usually has it
 * cached. The SRI hashes below are of the npm package's files, checked
 * against both CDNs: a changed file is refused and the reader says it
 * couldn't start.
 *
 * Big books: the file never enters the web view whole. pdf.js asks the host
 * for 256 KB byte ranges (PDFDataRangeTransport, no auto-fetch) and the host
 * reads just those from the copy on the phone (utils/bookFiles). Only the
 * page on screen and the one either side are drawn; every other page is an
 * empty box of the right size, so a 30 MB, 300-page NCERT book costs a few
 * MB of memory, not the whole file.
 *
 * Messages are JSON strings both ways (same as engine.ts).
 *   Host → page: open, rangeData, goto, pads, text, clear.
 *   Page → host: ready, range, opened, shown, page, tap, selection, text,
 *                error, perf.
 * The selection menu itself is drawn by the host in React Native; the page
 * reports the selected text and where it sits on screen.
 *
 * Plain JS in a string: no backticks or dollar-brace inside.
 */
/** The one pinned pdf.js both readers load (engine.ts imports these three). */
export const PDFJS_VERSION = '4.10.38';
/** sha384 of pdfjs-dist@4.10.38 build/pdf.min.mjs and build/pdf.worker.min.mjs (npm, jsDelivr and unpkg all match). */
export const SRI_LIB = 'sha384-+0ti2moQlmLN7WZHE2RHIf5lV8hHxhxEalN0il3YZceG26fUPyOkR0hp9daxk1i7';
export const SRI_WORKER = 'sha384-ToeVvShCxKc6CEvhHeMt0Q8A06pSPDbAlngO9nokrDmh914gk/pYd0N7D0a4Lz2o';

const VIEWER_JS = String.raw`
const VERSION = '__V__';
const SRI = { lib: '__SRI_LIB__', worker: '__SRI_WORKER__' };
const CDNS = [
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + VERSION + '/',
  'https://unpkg.com/pdfjs-dist@' + VERSION + '/',
];
const GAP = 8;
const CHUNK = 262144;

let lib = null;
let base = '';
let doc = null;
let transport = null;
let total = 0;
let ratio = 1.414;
let W = 0;
const pads = { top: 0, bottom: 0 };
const views = [];
let current = 0;
let wanted = new Set();
let busy = false;
let t0 = 0;
let bytes = 0;
let chunks = 0;
let shown = false;
const textCache = new Map();
const pagesEl = document.getElementById('pages');

function send(msg) {
  const text = JSON.stringify(msg);
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
  else if (window.parent && window.parent !== window) window.parent.postMessage(text, '*');
}

async function fetchVerified(path, sri) {
  let last = null;
  for (const root of CDNS) {
    try {
      const res = await fetch(root + path, { integrity: sri, mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error('http ' + res.status);
      const blob = await res.blob();
      return { root: root, url: URL.createObjectURL(new Blob([blob], { type: 'text/javascript' })) };
    } catch (e) {
      last = e;
    }
  }
  throw new Error('reader-load: ' + (last && last.message ? last.message : 'offline'));
}

async function loadLib() {
  if (lib) return lib;
  const main = await fetchVerified('build/pdf.min.mjs', SRI.lib);
  const m = await import(main.url);
  const worker = await fetchVerified('build/pdf.worker.min.mjs', SRI.worker);
  m.GlobalWorkerOptions.workerPort = new Worker(worker.url, { type: 'module' });
  base = main.root;
  lib = m;
  return m;
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function cleanText(items) {
  let out = '';
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    out += it.str;
    out += it.hasEOL ? '\n' : (it.str && !/\s$/.test(it.str) ? ' ' : '');
  }
  return out.replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function width() {
  return Math.max(200, document.documentElement.clientWidth - 2 * GAP);
}

function build() {
  pagesEl.textContent = '';
  views.length = 0;
  W = width();
  pagesEl.style.paddingTop = pads.top + 'px';
  pagesEl.style.paddingBottom = pads.bottom + 'px';
  const h = Math.round(W * ratio) + 'px';
  for (let n = 1; n <= total; n++) {
    const el = document.createElement('div');
    el.className = 'pg';
    el.dataset.n = String(n);
    el.style.width = W + 'px';
    el.style.height = h;
    pagesEl.appendChild(el);
    views.push({ el: el, ratio: null, state: 'empty', task: null, canvas: null, layer: null, gen: 0 });
  }
}

/** The page under the reading line (a third of the way down, below the top bar). */
function pageAt(y) {
  let lo = 0;
  let hi = views.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (views[mid].el.offsetTop <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

let frame = 0;
function onScroll() {
  if (frame) return;
  frame = requestAnimationFrame(function () {
    frame = 0;
    update();
  });
}

function update() {
  if (!views.length) return;
  const line = window.scrollY + pads.top + (window.innerHeight - pads.top) * 0.3;
  const n = pageAt(line);
  if (n !== current) {
    current = n;
    send({ type: 'page', n: n });
  }
  wanted = new Set([n - 1, n, n + 1].filter(function (k) { return k >= 1 && k <= total; }));
  for (let i = 0; i < views.length; i++) {
    if (views[i].state !== 'empty' && !wanted.has(i + 1)) release(i + 1);
  }
  pump();
  if (selTimer === null) reportSelection();
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    for (;;) {
      const order = [current, current + 1, current - 1].filter(function (n) {
        return wanted.has(n) && views[n - 1].state === 'empty';
      });
      if (!order.length) break;
      await renderPage(order[0]);
    }
  } finally {
    busy = false;
  }
}

function setRatio(v, r) {
  v.ratio = r;
  const oldH = v.el.offsetHeight;
  const newH = Math.round(W * r);
  if (oldH === newH) return;
  const above = v.el.offsetTop + oldH <= window.scrollY + pads.top;
  v.el.style.height = newH + 'px';
  if (above) window.scrollBy(0, newH - oldH);
}

async function renderPage(n) {
  const v = views[n - 1];
  v.state = 'rendering';
  const gen = ++v.gen;
  let page = null;
  try {
    page = await doc.getPage(n);
    if (v.gen !== gen) return;
    const v1 = page.getViewport({ scale: 1 });
    const r = v1.height / v1.width;
    if (v.ratio === null || Math.abs(r - v.ratio) > 0.002) setRatio(v, r);
    const scale = W / v1.width;
    const vp = page.getViewport({ scale: scale });
    let dpr = Math.min(window.devicePixelRatio || 1, 3);
    const most = 6000000;
    if (vp.width * vp.height * dpr * dpr > most) dpr = Math.sqrt(most / (vp.width * vp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width * dpr);
    canvas.height = Math.floor(vp.height * dpr);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    v.task = page.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null });
    await v.task.promise;
    v.task = null;
    if (v.gen !== gen) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    v.el.appendChild(canvas);
    v.canvas = canvas;
    if (!shown) {
      shown = true;
      send({ type: 'shown' });
      send({ type: 'perf', firstPageMs: Math.round(performance.now() - t0), bytes: bytes, chunks: chunks, pages: total });
    }

    const tc = await page.getTextContent();
    if (v.gen !== gen) return;
    keepText(n, cleanText(tc.items));
    const layer = document.createElement('div');
    layer.className = 'textLayer';
    layer.style.setProperty('--scale-factor', String(scale));
    v.el.appendChild(layer);
    v.layer = layer;
    await new lib.TextLayer({ textContentSource: tc, container: layer, viewport: vp }).render();
    const end = document.createElement('div');
    end.className = 'endOfContent';
    layer.appendChild(end);
    v.state = 'done';
  } catch (e) {
    if (e && e.name === 'RenderingCancelledException') return;
    if (v.gen !== gen) return;
    v.state = 'failed';
    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = "Couldn't show this page.";
    v.el.appendChild(note);
    if (!shown) {
      shown = true;
      send({ type: 'shown' });
    }
  } finally {
    if (page) page.cleanup();
  }
}

function release(n) {
  const v = views[n - 1];
  v.gen++;
  if (v.task) {
    try { v.task.cancel(); } catch (e) { /* already done */ }
    v.task = null;
  }
  if (v.canvas) {
    v.canvas.width = 0;
    v.canvas.height = 0;
    v.canvas.remove();
    v.canvas = null;
  }
  if (v.layer) {
    v.layer.remove();
    v.layer = null;
  }
  const note = v.el.querySelector('.note');
  if (note) note.remove();
  v.state = 'empty';
}

function keepText(n, text) {
  textCache.delete(n);
  textCache.set(n, text);
  if (textCache.size > 40) textCache.delete(textCache.keys().next().value);
}

async function pageText(n) {
  if (textCache.has(n)) return textCache.get(n);
  const page = await doc.getPage(n);
  const tc = await page.getTextContent();
  page.cleanup();
  const text = cleanText(tc.items);
  keepText(n, text);
  return text;
}

function goto(n) {
  if (!views.length) return;
  const k = Math.min(Math.max(1, Math.round(n)), total);
  window.scrollTo(0, Math.max(0, views[k - 1].el.offsetTop - pads.top));
  update();
}

async function open(msg) {
  t0 = performance.now();
  pads.top = msg.top || 0;
  pads.bottom = msg.bottom || 0;
  const m = await loadLib();
  class Transport extends m.PDFDataRangeTransport {
    requestDataRange(begin, end) { send({ type: 'range', begin: begin, end: end }); }
  }
  const head = b64ToBytes(msg.head);
  bytes += head.length;
  transport = new Transport(msg.length, head);
  const task = m.getDocument({
    range: transport,
    length: msg.length,
    rangeChunkSize: CHUNK,
    disableAutoFetch: true,
    disableStream: true,
    isEvalSupported: false,
    cMapUrl: base + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: base + 'standard_fonts/',
  });
  task.onPassword = function () { send({ type: 'error', code: 'password' }); };
  doc = await task.promise;
  total = doc.numPages;
  const start = Math.min(Math.max(1, msg.page || 1), total);
  const first = await doc.getPage(start);
  const v1 = first.getViewport({ scale: 1 });
  ratio = v1.height / v1.width;
  build();
  send({ type: 'opened', pages: total });
  goto(start);
}

function setPads(top, bottom) {
  const dy = top - pads.top;
  pads.top = top;
  pads.bottom = bottom;
  pagesEl.style.paddingTop = top + 'px';
  pagesEl.style.paddingBottom = bottom + 'px';
  if (dy) window.scrollBy(0, dy);
}

/* ---- the selection: reported to the host, which draws the menu ---- */

let selTimer = null;
let lastSel = '';

// A text layer flattens 10 with a small raised 23 into "1023". Spans that
// are smaller than the text beside them and sit above (or below) it are
// turned into superscript (subscript) characters, so the quote and the
// question read "10²³".
const SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ' };
const SUB = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎', 'a': 'ₐ', 'e': 'ₑ', 'o': 'ₒ', 'x': 'ₓ', 'n': 'ₙ', 'm': 'ₘ' };

function shift(t, map) {
  let out = '';
  for (const ch of t) {
    if (ch === ' ') continue;
    if (!map[ch]) return null;
    out += map[ch];
  }
  return out;
}

function rangeText(range, plain) {
  const node = range.commonAncestorContainer;
  const el = node.nodeType === 1 ? node : node.parentElement;
  const layer = el && el.closest ? el.closest('.textLayer') : null;
  if (!layer) return plain;
  const parts = [];
  for (const n of layer.querySelectorAll('span, br')) {
    if (!range.intersectsNode(n)) continue;
    if (n.tagName === 'BR') { parts.push({ text: ' ' }); continue; }
    const t = n.firstChild;
    if (!t || t.nodeType !== 3) continue;
    let s = t.textContent;
    if (t === range.endContainer) s = s.slice(0, range.endOffset);
    if (t === range.startContainer && t === range.endContainer) s = t.textContent.slice(range.startOffset, range.endOffset);
    else if (t === range.startContainer) s = t.textContent.slice(range.startOffset);
    if (!s) continue;
    parts.push({ text: s, rect: n.getBoundingClientRect() });
  }
  if (!parts.length) return plain;
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p.rect) { out += p.text; continue; }
    const nb = (parts[i - 1] && parts[i - 1].rect) || (parts[i + 1] && parts[i + 1].rect);
    let text = p.text;
    if (nb && p.rect.height > 0 && p.rect.height < nb.height * 0.8) {
      const up = p.rect.bottom < nb.bottom - nb.height * 0.2;
      const down = p.rect.top > nb.top + nb.height * 0.2;
      const t = up ? shift(text, SUP) : down ? shift(text, SUB) : null;
      if (t) text = t;
      else if (up) text = '^' + text.trim();
    }
    out += text;
  }
  return out;
}

function selectionNow() {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const text = rangeText(range, sel.toString()).replace(/\s+/g, ' ').trim();
  if (text.length < 2) return null;
  const node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const pg = node && node.closest ? node.closest('.pg') : null;
  if (!pg) return null;
  const r = range.getBoundingClientRect();
  const vv = window.visualViewport;
  const s = vv ? vv.scale : 1;
  const ox = vv ? vv.offsetLeft : 0;
  const oy = vv ? vv.offsetTop : 0;
  return {
    text: text.slice(0, 500),
    page: Number(pg.dataset.n),
    rect: { x: (r.left - ox) * s, y: (r.top - oy) * s, w: r.width * s, h: r.height * s },
  };
}

function reportSelection() {
  selTimer = null;
  const now = selectionNow();
  const key = now ? now.text + '|' + Math.round(now.rect.x) + '|' + Math.round(now.rect.y) : '';
  if (key === lastSel) return;
  lastSel = key;
  send(now ? { type: 'selection', text: now.text, page: now.page, rect: now.rect } : { type: 'selection', text: null });
}

document.addEventListener('selectionchange', function () {
  if (selTimer !== null) clearTimeout(selTimer);
  // Hide straight away while the handles move; show again once they stop.
  if (lastSel) {
    lastSel = '';
    send({ type: 'selection', text: null });
  }
  selTimer = setTimeout(reportSelection, 260);
});

function clearSelection() {
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  lastSel = '';
}

/* ---- a tap (not a scroll, not a long press) shows or hides the bars ---- */

let down = null;
document.addEventListener('pointerdown', function (e) {
  const sel = window.getSelection();
  down = { x: e.clientX, y: e.clientY, t: Date.now(), hadSel: !!(sel && !sel.isCollapsed) };
}, { passive: true });
document.addEventListener('pointercancel', function () { down = null; }, { passive: true });
document.addEventListener('pointerup', function (e) {
  const d = down;
  down = null;
  if (!d || d.hadSel) return;
  if (Math.abs(e.clientX - d.x) > 10 || Math.abs(e.clientY - d.y) > 10 || Date.now() - d.t > 400) return;
  setTimeout(function () {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) send({ type: 'tap' });
  }, 200);
}, { passive: true });
document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

window.addEventListener('scroll', onScroll, { passive: true });
if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (lastSel) reportSelection(); });
let lastWidth = document.documentElement.clientWidth;
window.addEventListener('resize', function () {
  const w = document.documentElement.clientWidth;
  if (!doc || w === lastWidth) return;
  lastWidth = w;
  const keep = current || 1;
  for (let i = 0; i < views.length; i++) if (views[i].state !== 'empty') release(i + 1);
  W = width();
  for (const v of views) {
    v.el.style.width = W + 'px';
    v.el.style.height = Math.round(W * (v.ratio || ratio)) + 'px';
  }
  goto(keep);
});

/* ---- messages from the host ---- */

async function handle(raw) {
  let msg;
  try { msg = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
  try {
    if (msg.type === 'open') await open(msg);
    else if (msg.type === 'rangeData') {
      const data = b64ToBytes(msg.data);
      bytes += data.length;
      chunks++;
      transport.onDataRange(msg.begin, data);
    }
    else if (msg.type === 'goto') goto(msg.page);
    else if (msg.type === 'pads') setPads(msg.top || 0, msg.bottom || 0);
    else if (msg.type === 'text') {
      let text = '';
      try { text = doc ? await pageText(Math.min(Math.max(1, msg.page), total)) : ''; } catch (e) { text = ''; }
      send({ type: 'text', id: msg.id, page: msg.page, text: text });
    }
    else if (msg.type === 'clear') clearSelection();
  } catch (e) {
    const text = e && e.message ? e.message : String(e);
    const code = /password/i.test(text) ? 'password' : /reader-load/.test(text) ? 'offline' : /Invalid PDF|FormatError|corrupt/i.test(text) ? 'broken' : 'failed';
    send({ type: 'error', code: code, message: text.slice(0, 300) });
  }
}

window.__gmv = handle;
window.addEventListener('message', function (e) { if (typeof e.data === 'string') handle(e.data); });
send({ type: 'ready' });
`
  .replace('__V__', PDFJS_VERSION)
  .replace('__SRI_LIB__', SRI_LIB)
  .replace('__SRI_WORKER__', SRI_WORKER);

/** pdf.js's own text-layer rules (web/pdf_viewer.css, 4.10), and the reader's page. */
const VIEWER_CSS = `
html,body{margin:0;padding:0;background:#E9E7E2;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;font-family:system-ui,sans-serif}
#pages{padding:0 8px}
.pg{position:relative;margin:0 auto 8px;background:#FFFEFB;box-shadow:0 1px 3px rgba(0,0,0,.08),0 8px 24px rgba(0,0,0,.06);overflow:hidden}
.pg canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
.pg .note{position:absolute;left:0;right:0;top:45%;text-align:center;color:#6A6780;font-size:13px}
.textLayer{position:absolute;text-align:initial;inset:0;overflow:clip;opacity:1;line-height:1;-webkit-text-size-adjust:none;text-size-adjust:none;forced-color-adjust:none;transform-origin:0 0;caret-color:CanvasText;z-index:0;-webkit-user-select:text;user-select:text}
.textLayer :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0% 0%}
.textLayer > :not(.markedContent),.textLayer .markedContent span:not(.markedContent){z-index:1}
.textLayer span.markedContent{top:0;height:0}
.textLayer span[role="img"]{-webkit-user-select:none;user-select:none;cursor:default}
.textLayer ::selection{background:rgba(116,121,238,.3)}
.textLayer br::selection{background:transparent}
.textLayer .endOfContent{display:block;position:absolute;inset:100% 0 0;z-index:0;cursor:default;-webkit-user-select:none;user-select:none}
`;

export const VIEWER_HTML =
  '<!doctype html><html><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=4, user-scalable=yes">' +
  '<style>' +
  VIEWER_CSS +
  '</style></head><body><div id="pages"></div><script type="module">' +
  VIEWER_JS +
  '</script></body></html>';
