/**
 * The PDF reader that runs inside a hidden web view (an iframe on web).
 *
 * Why a web view: pdf.js — the reader every browser uses — needs a browser
 * (canvas, workers). It loads from a CDN on first use, then the phone reads
 * the student's PDF itself: text page by page, scanned pages as small
 * pictures, and figures cut out of the page. Only that goes to the AI, so a
 * 300 MB textbook costs a few hundred KB of upload instead of being refused.
 *
 * The file never enters the web view whole: pdf.js asks the host for byte
 * ranges (PDFDataRangeTransport) and the host reads just those from disk.
 *
 * Messages are JSON strings both ways. Host → reader: window.__gm(json), or
 * window.postMessage(json) in an iframe. Reader → host: ReactNativeWebView
 * .postMessage, or parent.postMessage in an iframe. Protocol in reader.ts.
 *
 * Plain JS in a string: no backticks or dollar-brace inside, so it can sit in
 * this template literal untouched.
 *
 * pdf.js comes from a pinned CDN path and is checked against its known
 * hash (Subresource Integrity) before it runs, the same way the book
 * reader (viewer.ts) loads it: a changed file is refused and the reader
 * says it couldn't start (10 Dec, after the 9 Dec security check).
 */
import { PDFJS_VERSION, SRI_LIB, SRI_WORKER } from './viewer';

const ENGINE_JS = String.raw`
const VERSION = '__V__';
const SRI = { lib: '__SRI_LIB__', worker: '__SRI_WORKER__' };
const CDNS = [
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + VERSION + '/',
  'https://unpkg.com/pdfjs-dist@' + VERSION + '/',
];
let lib = null;
let base = '';
let doc = null;
let transport = null;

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

function tidy(out) {
  return out.replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function cleanText(items) {
  let out = '';
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    out += it.str;
    out += it.hasEOL ? '\n' : (it.str && !/\s$/.test(it.str) ? ' ' : '');
  }
  return tidy(out);
}

// ---- 8 Dec: three checks on what pdf.js reads, still without any AI.
// 1. Junk letters (Hindi typed in an old font, a font with no letter map,
//    Indian scripts read in glyph order): the page goes as a picture instead.
// 2. Two columns read across the page: put back in column order.
// 3. Small raised or lowered numbers (H2O, x2): kept as H₂O and x², and the
//    pieces of one word (letter-spaced lines, kerning) joined back up.

const SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '–': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ' };
const SUB = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', '−': '₋', '–': '₋', '=': '₌', '(': '₍', ')': '₎', 'a': 'ₐ', 'e': 'ₑ', 'o': 'ₒ', 'x': 'ₓ', 'h': 'ₕ', 'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ', 'n': 'ₙ', 'p': 'ₚ', 's': 'ₛ', 't': 'ₜ' };

/** Each piece of text with where it sits (PDF units, y up) and its size. */
function boxesOf(items) {
  const out = [];
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    const t = it.transform || [1, 0, 0, 1, 0, 0];
    const size = Math.hypot(t[2], t[3]) || Math.abs(t[3]) || 10;
    const w = Number(it.width) > 0 ? Number(it.width) : 0;
    const flat = Math.abs(t[1]) < 0.01 && Math.abs(t[2]) < 0.01 && t[0] > 0 && t[3] > 0;
    out.push({ s: unspace(it.str), x0: t[4], x1: t[4] + w, y: t[5], size: size, w: w, eol: !!it.hasEOL, flat: flat });
  }
  return out;
}

/** "b a l a n c e d" (a stretched line, read with a space after every letter) back to "balanced". */
function unspace(s) {
  return /^\s*[A-Za-z](?: [a-z]){2,}\s*$/.test(s) ? s.replace(/(\S) (?=\S)/g, '$1') : s;
}

function sameLine(a, b) {
  return Math.abs(a.y - b.y) <= Math.max(a.size, b.size) * 0.5;
}

/** 'sup' or 'sub' when b is a small piece just after base, raised or lowered (the 2 in H2O). */
function scriptKind(b, base) {
  const s = b.s.trim();
  if (!s || s.length > 6 || !b.flat || !base.flat || !base.w) return null;
  if (b.size > base.size * 0.85) return null;
  if (!/^[0-9a-z+\-−–=()*′]+$/i.test(s)) return null;
  const gap = b.x0 - base.x1;
  if (gap < -base.size * 0.3 || gap > base.size * 0.15) return null;
  const dy = b.y - base.y;
  if (dy > base.size * 0.15 && dy < base.size * 0.8) return 'sup';
  if (dy < -base.size * 0.05 && dy > -base.size * 0.6) return 'sub';
  return null;
}

/** A small raised number printed before what it belongs to (the 12 of ¹²C). */
function leadsInto(b, next) {
  const s = b.s.trim();
  if (!next || !/^\d{1,3}$/.test(s) || !b.flat || !next.flat || !b.w) return false;
  if (b.size > next.size * 0.85 || !/^[A-Z]/.test(next.s)) return false;
  const gap = next.x0 - b.x1;
  if (gap < -next.size * 0.3 || gap > next.size * 0.15) return false;
  const dy = b.y - next.y;
  return dy > next.size * 0.15 && dy < next.size * 0.8;
}

function toScript(s, kind) {
  // 17th, 2nd: the ending reads fine as it is.
  if (kind === 'sup' && /^(st|nd|rd|th)$/i.test(s)) return s;
  const map = kind === 'sup' ? SUP : SUB;
  let out = '';
  for (const ch of s) {
    if (!map[ch]) return (kind === 'sup' ? '^' : '_') + (s.length > 1 ? '(' + s + ')' : s);
    out += map[ch];
  }
  return out;
}

/** Two pieces of one word: same line, the second starting where the first ends. */
function glued(a, b) {
  if (!a.flat || !b.flat || !a.w || !sameLine(a, b)) return false;
  if (!/\S$/.test(a.s) || !/^\S/.test(b.s)) return false;
  const size = Math.max(a.size, b.size);
  const gap = b.x0 - a.x1;
  return gap > -size * 0.25 && gap < size * 0.1;
}

/** The pieces in the order given, as text: line ends kept, raised and lowered pieces marked, split words joined. */
function joinFlow(seq) {
  let out = '';
  let base = null;
  let prev = null;
  let sep = false;
  // A space piece waits for what follows: pdf.js adds one after a small number even when nothing is between (H2 O).
  let space = false;
  // Set by a raised number that leads into the next piece (¹²C): no space after it.
  let lead = false;
  for (let i = 0; i < seq.length; i++) {
    const b = seq[i];
    if (!b.eol && !b.s.trim()) {
      space = true;
      continue;
    }
    if (base && !sameLine(b, base)) base = null;
    const kind = base && b.s.trim() ? scriptKind(b, base) : null;
    let next = null;
    if (!kind && !b.eol) for (let j = i + 1; j < seq.length && !next; j++) if (seq[j].s.trim()) next = seq[j];
    if (kind) {
      out = out.replace(/[ \t]+$/, '') + toScript(b.s.trim(), kind);
    } else if (leadsInto(b, next)) {
      if (sep || space) out += ' ';
      out += toScript(b.s.trim(), 'sup');
      lead = true;
    } else {
      if ((sep || space) && !lead && !(prev && glued(prev, b))) out += ' ';
      out += b.s;
      if (b.s.trim()) base = b;
      lead = false;
    }
    space = false;
    prev = b.s.trim() ? b : prev;
    if (b.eol) {
      out += '\n';
      base = null;
      prev = null;
      sep = false;
    } else sep = !/\s$/.test(b.s);
  }
  return out;
}

/** Lines from top to bottom (pieces at about the same height, both columns together). */
function linesOf(bs) {
  const items = bs.filter(function (b) { return b.s.trim(); }).sort(function (a, b) { return b.y - a.y || a.x0 - b.x0; });
  const lines = [];
  for (const b of items) {
    const L = lines[lines.length - 1];
    if (L && Math.abs(L.y - b.y) <= Math.max(L.size, b.size) * 0.5) {
      L.items.push(b);
      if (b.size > L.size) { L.size = b.size; L.y = b.y; }
    } else lines.push({ y: b.y, size: b.size, items: [b] });
  }
  return lines;
}

/** The white strip between two columns of running text, or null for a one-column page (or a table). */
function gutterOf(lines, bs, view) {
  const W = view[2] - view[0];
  const txt = bs.filter(function (b) { return b.s.trim(); });
  if (!(W > 0) || txt.length < 20 || lines.length < 12) return null;
  let measured = 0;
  for (const b of txt) if (b.flat && b.w) measured++;
  if (measured < txt.length * 0.9) return null;
  const d = W * 0.006;
  let best = null;
  for (let i = 30; i <= 70; i++) {
    const g = view[0] + (W * i) / 100;
    let blocked = 0, both = 0, lc = 0, ln = 0, rc = 0, rn = 0;
    for (const L of lines) {
      let hit = false, l = 0, r = 0;
      for (const b of L.items) {
        if (b.x1 > g - d && b.x0 < g + d) hit = true;
        else if (b.x1 <= g) l += b.s.trim().length;
        else r += b.s.trim().length;
      }
      if (hit) { blocked++; continue; }
      if (l) { lc += l; ln++; }
      if (r) { rc += r; rn++; }
      if (l && r) both++;
    }
    if (!best || blocked < best.blocked || (blocked === best.blocked && both > best.both)) {
      best = { g: g, d: d, blocked: blocked, both: both, lc: lc, ln: ln, rc: rc, rn: rn };
    }
  }
  if (!best || best.blocked > lines.length * 0.25 || best.both < 6 || !best.ln || !best.rn) return null;
  // Running text, not a two-column table: long lines on both sides, and plenty on each.
  if (best.lc / best.ln < 20 || best.rc / best.rn < 20) return null;
  const all = best.lc + best.rc;
  if (best.lc < all * 0.25 || best.rc < all * 0.25) return null;
  return best;
}

/** Does the file's own order jump between the columns line by line? Most PDFs keep columns whole. */
function readsAcross(bs, gut) {
  let side = 0, switches = 0;
  for (const b of bs) {
    if (!b.s.trim() || (b.x1 > gut.g - gut.d && b.x0 < gut.g + gut.d)) continue;
    const now = (b.x0 + b.x1) / 2 < gut.g ? 1 : 2;
    if (side && now !== side) switches++;
    side = now;
  }
  return switches > Math.max(8, gut.both * 0.5);
}

/** Left column, then right, between full-width lines (titles, captions); each line's pieces left to right. */
function columnLines(lines, gut) {
  const out = [];
  let left = [], right = [];
  function flush() {
    for (const L of left) out.push(L);
    for (const L of right) out.push(L);
    left = [];
    right = [];
  }
  for (const L of lines) {
    if (L.items.some(function (b) { return b.x1 > gut.g - gut.d && b.x0 < gut.g + gut.d; })) {
      flush();
      out.push(L.items);
      continue;
    }
    const l = [], r = [];
    for (const b of L.items) ((b.x0 + b.x1) / 2 < gut.g ? l : r).push(b);
    if (l.length) left.push(l);
    if (r.length) right.push(r);
  }
  flush();
  return out.map(function (items) { return items.slice().sort(function (a, b) { return a.x0 - b.x0; }); });
}

/** A page's text: in column order when the file reads across, with raised and lowered pieces kept. */
function pageText(items, page) {
  const bs = boxesOf(items);
  const turned = ((page.rotate || 0) % 180) !== 0;
  const lines = turned ? null : linesOf(bs);
  const gut = lines ? gutterOf(lines, bs, page.view) : null;
  const text = gut && readsAcross(bs, gut)
    ? columnLines(lines, gut).map(function (line) { return joinFlow(line); }).join('\n')
    : joinFlow(bs);
  return tidy(text);
}

function isLetter(c) {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 0xc0 && c <= 0x24f) || (c >= 0x370 && c <= 0x4ff) || (c >= 0x900 && c <= 0xdff) || (c >= 0x4e00 && c <= 0x9fff);
}

/** Text that is not readable words, though the page looks fine: send the page as a picture. */
function looksJunk(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  const chars = t.replace(/ /g, '');
  if (chars.length < 60) return false;
  let bad = 0, letters = 0, marks = 0;
  for (const ch of chars) {
    const c = ch.charCodeAt(0);
    if (c === 0xfffd || (c >= 0xe000 && c <= 0xf8ff) || c < 0x20 || (c >= 0x7f && c <= 0x9f)) bad++;
    else if (isLetter(c)) letters++;
    else if ((c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126)) marks++;
  }
  // Boxes and unknown signs where letters should be.
  if (bad / chars.length > 0.05) return true;
  // A font with no letter map: mostly symbols.
  if (letters / chars.length < 0.3 && marks / chars.length > 0.45) return true;
  // Indian scripts read in glyph order: words that start with a vowel sign (the ि of कि before its letter).
  let indic = 0, broken = 0;
  for (const w of t.split(' ')) {
    let has = false;
    for (const ch of w) { const c = ch.charCodeAt(0); if (c >= 0x900 && c <= 0xdff) { has = true; break; } }
    if (!has) continue;
    indic++;
    const c = w.charCodeAt(0);
    if (c >= 0x900 && c <= 0xdff) {
      const o = (c - 0x900) % 0x80;
      if ((o >= 0x01 && o <= 0x03) || (o >= 0x3a && o <= 0x4d) || (o >= 0x55 && o <= 0x57) || o === 0x62 || o === 0x63) broken++;
    }
  }
  if (indic >= 12 && broken / indic > 0.08) return true;
  // Hindi or Marathi typed in an old font (Kruti Dev and the like): Latin letters full of k, short of vowels.
  const low = t.match(/[a-z]/g) || [];
  if (low.length >= 80) {
    let k = 0, v = 0;
    for (const ch of low) {
      if (ch === 'k') k++;
      else if (ch === 'a' || ch === 'e' || ch === 'i' || ch === 'o' || ch === 'u') v++;
    }
    if (k / low.length > 0.06 && v / low.length < 0.3) return true;
  }
  return false;
}

async function pageNumberOf(dest) {
  try {
    let d = dest;
    if (typeof d === 'string') d = await doc.getDestination(d);
    if (!Array.isArray(d) || !d[0]) return null;
    if (typeof d[0] === 'number') return d[0] + 1;
    return (await doc.getPageIndex(d[0])) + 1;
  } catch (e) {
    return null;
  }
}

/** Chapters from the PDF's bookmarks: top level, or one level down when the top is just the book's title. */
async function readOutline() {
  let items = null;
  try { items = await doc.getOutline(); } catch (e) { items = null; }
  if (!items || !items.length) return [];
  let level = items;
  if (items.length <= 2) {
    const kids = [];
    for (const it of items) for (const k of (it.items || [])) kids.push(k);
    if (kids.length >= 3) level = kids;
  }
  const out = [];
  for (const it of level.slice(0, 80)) {
    const page = await pageNumberOf(it.dest);
    const title = String(it.title || '').replace(/\s+/g, ' ').trim();
    if (page && title) out.push({ title: title.slice(0, 90), page: page });
  }
  out.sort(function (a, b) { return a.page - b.page; });
  const seen = new Set();
  return out.filter(function (c) { if (seen.has(c.page)) return false; seen.add(c.page); return true; });
}

/** Text pages or picture pages: a few pages spread through the book. */
async function looksScanned() {
  const n = doc.numPages;
  const picks = Array.from(new Set([1, 2, Math.ceil(n / 3), Math.ceil(n / 2), Math.ceil((2 * n) / 3)])).filter(function (p) { return p >= 1 && p <= n; });
  let textPages = 0;
  for (const p of picks) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const text = cleanText(tc.items);
    if (text.length >= 80 && !looksJunk(text)) textPages++;
    page.cleanup();
  }
  return textPages * 2 < picks.length;
}

async function open(msg) {
  const m = await loadLib();
  class Transport extends m.PDFDataRangeTransport {
    requestDataRange(begin, end) { send({ type: 'range', begin: begin, end: end }); }
  }
  // The worker was fetched and checked with the library, from either CDN.
  doc = await openWith(m, Transport, msg);
  const outline = await readOutline();
  const scanned = await looksScanned();
  send({ type: 'opened', pages: doc.numPages, outline: outline, scanned: scanned });
}

async function openWith(m, Transport, msg) {
  transport = new Transport(msg.length, b64ToBytes(msg.head));
  const task = m.getDocument({
    range: transport,
    length: msg.length,
    rangeChunkSize: 262144,
    disableAutoFetch: true,
    disableStream: true,
    isEvalSupported: false,
    cMapUrl: base + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: base + 'standard_fonts/',
  });
  task.onPassword = function () { send({ type: 'error', code: 'password' }); };
  return task.promise;
}

async function toJpeg(canvas, quality) {
  return canvas.toDataURL('image/jpeg', quality).split(',')[1];
}

async function renderPage(page, width) {
  const v1 = page.getViewport({ scale: 1 });
  const scale = Math.min(width / v1.width, 2.5);
  const vp = page.getViewport({ scale: scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return toJpeg(canvas, 0.6);
}

/** Where each picture sits on the page (viewport units at scale 1). */
function imageBoxes(ops, vp) {
  const OPS = lib.OPS;
  const U = lib.Util;
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const boxes = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) ctm = U.transform(ctm, args);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm);
      if (args && Array.isArray(args[0]) && args[0].length === 6) ctm = U.transform(ctm, args[0]);
    } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(function (p) { return vp.convertToViewportPoint.apply(vp, U.applyTransform(p, ctm)); });
      const xs = pts.map(function (p) { return p[0]; });
      const ys = pts.map(function (p) { return p[1]; });
      boxes.push({ x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) });
    }
  }
  return boxes;
}

const CAPTION = /^\s*(fig(ure)?|table|chart|diagram|graph|source|image|photo)\b/i;

/** Grows a picture's box to take in the short labels printed around it ("Nucleus", "A"), never its caption. */
function withLabels(box, items, vp) {
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const near = { x0: box.x0 - w * 0.18, y0: box.y0 - h * 0.12, x1: box.x1 + w * 0.18, y1: box.y1 + h * 0.06 };
  const out = { x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, floor: Infinity };
  const rects = [];
  for (const it of items) {
    const s = (it.str || '').trim();
    if (!s) continue;
    const t = it.transform;
    const r = vp.convertToViewportRectangle([t[4], t[5], t[4] + (it.width || 0), t[5] + (it.height || Math.abs(t[3]) || 8)]);
    rects.push({ s: s, x0: Math.min(r[0], r[2]), x1: Math.max(r[0], r[2]), y0: Math.min(r[1], r[3]), y1: Math.max(r[1], r[3]) });
  }
  for (const r of rects) {
    const x0 = r.x0, x1 = r.x1, y0 = r.y0, y1 = r.y1;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (r.s.length > 28 || CAPTION.test(r.s)) continue;
    if (cx < near.x0 || cx > near.x1 || cy < near.y0 || cy > near.y1) continue;
    out.x0 = Math.min(out.x0, x0); out.y0 = Math.min(out.y0, y0);
    out.x1 = Math.max(out.x1, x1); out.y1 = Math.max(out.y1, y1);
  }
  // The crop stops above the first longer line of text under the figure
  // (its caption, which often names the answer).
  for (const r of rects) {
    if (r.s.length <= 28 && !CAPTION.test(r.s)) continue;
    if (r.y0 < out.y1 - 2 || r.x1 < out.x0 || r.x0 > out.x1) continue;
    out.floor = Math.min(out.floor, r.y0);
  }
  return out;
}

async function cropFigure(f) {
  const page = await doc.getPage(f.page);
  const v1 = page.getViewport({ scale: 1 });
  const pad = 6;
  const floor = Number.isFinite(f.box.floor) ? f.box.floor - 1 : v1.height;
  const b = { x0: Math.max(0, f.box.x0 - pad), y0: Math.max(0, f.box.y0 - pad), x1: Math.min(v1.width, f.box.x1 + pad), y1: Math.min(v1.height, floor, f.box.y1 + pad) };
  const w = b.x1 - b.x0, h = b.y1 - b.y0;
  const scale = Math.min(900 / Math.max(w, h), 3);
  const vp = page.getViewport({ scale: scale, offsetX: -b.x0 * scale, offsetY: -b.y0 * scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return { data: await toJpeg(canvas, 0.72), w: canvas.width, h: canvas.height };
}

function spread(list, max) {
  if (list.length <= max) return list;
  const out = [];
  for (let i = 0; i < max; i++) out.push(list[Math.floor((i * list.length) / max)]);
  return out;
}

async function extract(msg) {
  const from = Math.max(1, msg.from), to = Math.min(doc.numPages, msg.to);
  const total = to - from + 1;
  const pages = [];
  const scans = [];
  let scansSkipped = 0;
  const textOnly = new Map();
  for (let p = from; p <= to; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const text = pageText(tc.items, page);
    // No text layer, or text that is not readable words: the page goes as a picture.
    if (text.length < 60 || looksJunk(text)) {
      if (scans.length < msg.maxScans) scans.push({ page: p, data: await renderPage(page, 1100) });
      else scansSkipped++;
    } else {
      pages.push({ n: p, text: text });
      textOnly.set(p, tc.items);
    }
    page.cleanup();
    send({ type: 'progress', stage: 'text', done: p - from + 1, total: total });
  }

  const figures = [];
  if (msg.maxFigures > 0 && textOnly.size > 0) {
    // Looking for pictures is the slow part, so only some pages are searched.
    const searchPages = spread(Array.from(textOnly.keys()), 48);
    const found = [];
    const seenAt = new Map();
    let i = 0;
    for (const p of searchPages) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const area = vp.width * vp.height;
      let boxes = [];
      try { boxes = imageBoxes(await page.getOperatorList(), vp); } catch (e) { boxes = []; }
      const keep = [];
      for (const raw of boxes) {
        const bw = raw.x1 - raw.x0, bh = raw.y1 - raw.y0;
        const share = (bw * bh) / area;
        if (bw < vp.width * 0.2 || bh < vp.height * 0.08 || share < 0.04 || share > 0.7) continue;
        const key = [raw.x0, raw.y0, raw.x1, raw.y1].map(function (v) { return Math.round(v / 12); }).join(',');
        seenAt.set(key, (seenAt.get(key) || 0) + 1);
        keep.push({ page: p, key: key, share: share, box: withLabels(raw, textOnly.get(p) || [], vp) });
      }
      keep.sort(function (a, b) { return b.share - a.share; });
      for (const k of keep.slice(0, 2)) found.push(k);
      page.cleanup();
      i++;
      send({ type: 'progress', stage: 'figures', done: i, total: searchPages.length });
    }
    // The same picture in the same spot on many pages is a logo or a border.
    const real = found.filter(function (f) { return (seenAt.get(f.key) || 0) < 3; });
    const chosen = spread(real, msg.maxFigures);
    const perPage = new Map();
    for (const f of chosen) {
      const n = (perPage.get(f.page) || 0) + 1;
      perPage.set(f.page, n);
      try {
        const img = await cropFigure(f);
        figures.push({ id: 'p' + f.page + '-' + n, page: f.page, data: img.data, w: img.w, h: img.h });
      } catch (e) { /* a figure that will not draw is skipped */ }
    }
  }
  send({ type: 'extracted', pages: pages, scans: scans, scansSkipped: scansSkipped, figures: figures });
}

async function handle(raw) {
  let msg;
  try { msg = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
  try {
    if (msg.type === 'ping') send({ type: 'ready' });
    else if (msg.type === 'open') await open(msg);
    else if (msg.type === 'rangeData') transport.onDataRange(msg.begin, b64ToBytes(msg.data));
    else if (msg.type === 'extract') await extract(msg);
    else if (msg.type === 'close') { if (doc) await doc.destroy(); doc = null; }
  } catch (e) {
    const text = e && e.message ? e.message : String(e);
    const code = /password/i.test(text) ? 'password' : /reader-load/.test(text) ? 'offline' : /Invalid PDF|FormatError|corrupt/i.test(text) ? 'broken' : 'failed';
    send({ type: 'error', code: code, message: text.slice(0, 300) });
  }
}

window.__gm = handle;
window.addEventListener('message', function (e) { if (typeof e.data === 'string') handle(e.data); });
send({ type: 'ready' });
`
  .replace('__V__', PDFJS_VERSION)
  .replace('__SRI_LIB__', SRI_LIB)
  .replace('__SRI_WORKER__', SRI_WORKER);

export const ENGINE_HTML =
  '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
  '</head><body><script type="module">' +
  ENGINE_JS +
  '</script></body></html>';
