import { booksApi } from '../state/books';
import { readingApi, ReadingSpot } from '../state/bookReading';
import { bookFiles } from '../utils/bookFiles';
import { blobSource } from '../utils/pdfReader/reader';

/**
 * The book reader in DEV_PREVIEW (boards KBooks, KReader, KSelect, KAnswer,
 * KPhoto). A sample PDF is built here, page by page, so the web preview
 * runs the real pdf.js page view on it; the photo book's pages are drawn
 * pictures. Installed by dev/packFixtures; nothing here runs in a release
 * build. `?pack=reader` opens the PDF book, `?pack=readerPhoto` the photos.
 */

export const PREVIEW_CHEM_ID = 'book-chem';
export const PREVIEW_BIO_ID = 'book-bio';
const CHEM_PAGES = 280;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* A sample PDF: Type 1 base fonts, WinAnsi text, a page at a time      */
/* ------------------------------------------------------------------ */

type Font = 'F1' | 'F2' | 'F3' | 'F4';
type Seg = { t: string; f?: Font; s?: number; rise?: number };

const PW = 320;
const PH = 560;
const LEFT = 22;
const RIGHT = PW - 22;
const BODY = 11;
const LEAD = 14.6;

function esc(t: string) {
  return t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrap(text: string, size: number, width: number, charW = 0.41): string[] {
  const max = Math.floor(width / (size * charW));
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    if (line && (line + ' ' + word).length > max) {
      out.push(line);
      line = word;
    } else line = line ? line + ' ' + word : word;
  }
  if (line) out.push(line);
  return out;
}

class PageInk {
  ops: string[] = [];
  y = PH - 34;

  text(x: number, y: number, segs: Seg[]) {
    let s = `BT ${x.toFixed(1)} ${y.toFixed(1)} Td`;
    for (const g of segs) s += ` /${g.f ?? 'F1'} ${g.s ?? BODY} Tf ${g.rise ?? 0} Ts (${esc(g.t)}) Tj`;
    this.ops.push(s + ' 0 Ts ET');
  }

  header(n: number, subject: string) {
    this.text(n % 2 ? RIGHT - 12 : LEFT, this.y, [{ t: String(n), f: 'F3', s: 7 }]);
    this.text(n % 2 ? LEFT : RIGHT - subject.length * 5.2, this.y, [{ t: subject.split('').join(' '), f: 'F3', s: 6.5 }]);
    this.ops.push(`0.72 G 0.6 w ${LEFT} ${this.y - 6} m ${RIGHT} ${this.y - 6} l S 0 G`);
    this.y -= 26;
  }

  heading(t: string) {
    this.text(LEFT, this.y, [{ t, f: 'F2', s: 9.5 }]);
    this.y -= 17;
  }

  para(t: string, indent = false) {
    const lines = wrap(t, BODY, RIGHT - LEFT - (indent ? 6 : 0));
    lines.forEach((l, i) => {
      this.text(LEFT + (indent && i === 0 ? 12 : 0), this.y, [{ t: l }]);
      this.y -= LEAD;
    });
    this.y -= 4;
  }

  line(segs: Seg[], x = LEFT) {
    this.text(x, this.y, segs);
    this.y -= LEAD;
  }
}

const SUP = (t: string): Seg => ({ t, s: 7, rise: 4.6 });

function chemPage184(ink: PageInk) {
  ink.heading('1.8   MOLE CONCEPT AND MOLAR MASSES');
  ink.para(
    'Atoms and molecules are far too small to be counted one at a time. Even a pinch of salt holds an enormous number of them, so chemists use a special unit for counting particles. This unit is the mole (symbol mol), one of the seven base units of the SI system.'
  );
  ink.para(
    'One mole is the amount of a substance that has as many particles (atoms, molecules or ions) as there are atoms in exactly 12 g of the carbon-12 isotope. This number has been measured very carefully. It is known as the Avogadro constant, NA, after the Italian scientist Amedeo Avogadro:',
    true
  );
  ink.line([{ t: 'NA = 6.022 × 10', f: 'F4' }, { ...SUP('23'), f: 'F4' }, { t: ' mol', f: 'F4' }, { ...SUP('-1'), f: 'F4' }], 92);
  ink.text(RIGHT - 24, ink.y + LEAD, [{ t: '(1.9)' }]);
  ink.line([{ t: 'Thus, one mole contains 6.022 × 10' }, SUP('23'), { t: ' particles, whatever' }]);
  ink.line([{ t: 'the substance. For example,' }]);
  ink.y -= 2;
  ink.line([{ t: '1 mol of hydrogen atoms = 6.022 × 10' }, SUP('23'), { t: ' atoms' }], LEFT + 12);
  ink.line([{ t: '1 mol of water molecules = 6.022 × 10' }, SUP('23'), { t: ' molecules' }], LEFT + 12);
  ink.line([{ t: '1 mol of sodium chloride = 6.022 × 10' }, SUP('23'), { t: ' formula units' }], LEFT + 12);
  // Three beakers: carbon, water, salt.
  const top = ink.y - 6;
  const fills = ['0.24 0.23 0.21', '0.81 0.88 0.92', '0.91 0.89 0.85'];
  const levels = [12, 22, 14];
  [64, 142, 220].forEach((x, i) => {
    ink.ops.push(`${fills[i]} rg ${x + 1} ${top - 46} 34 ${levels[i]} re f 0 g`);
    ink.ops.push(`0.33 G 0.9 w ${x} ${top} m ${x} ${top - 46} l ${x + 36} ${top - 46} l ${x + 36} ${top} l S 0 G`);
  });
  ['12.0 g C', '18.0 g H2O', '58.5 g NaCl'].forEach((t, i) =>
    ink.text([66, 140, 216][i], top - 58, [{ t, f: 'F3', s: 6.5 }])
  );
  ink.text(70, top - 72, [{ t: 'Fig. 1.9 One mole each of carbon, water and sodium chloride', f: 'F3', s: 6 }]);
  ink.y = top - 92;
  ink.para(
    'The mass of one mole of a substance in grams is called its molar mass. It is equal in number to the atomic, molecular or formula mass in u. The molar mass of water is 18.02 g per mol and that of sodium chloride is 58.5 g per mol.',
    true
  );
  ink.ops.push(`0.94 0.93 0.91 rg ${LEFT - 4} ${ink.y - 26} ${RIGHT - LEFT + 8} 40 re f 0 g`);
  ink.text(LEFT + 6, ink.y, [{ t: 'Problem 1.3', f: 'F2', s: 8.5 }]);
  ink.text(LEFT + 6, ink.y - 16, [{ t: 'How many molecules are present in 9 g of water?' }]);
}

const FILLER = [
  'Chemistry describes what matter is made of and how it changes. Every change that we see around us, from rusting iron to the cooking of food, happens because atoms rearrange themselves into new substances.',
  'Careful measurement is the heart of the subject. A chemist records how much of each substance takes part in a change, and the numbers show simple patterns that led to the laws of chemical combination.',
  'Each law can be tested in a laboratory. Weigh the starting substances, carry out the change, and weigh what is left. The totals agree, which tells us that mass is neither created nor destroyed.',
  'These ideas prepare the ground for the atomic theory. If matter is made of tiny particles that combine in fixed ratios, then the patterns in the measurements follow naturally.',
];

function fillerPage(ink: PageInk, n: number) {
  if (n % 6 === 1) ink.heading(`1.${Math.floor(n / 6) % 9 + 1}   LAWS OF CHEMICAL COMBINATION`);
  for (let i = 0; i < 4; i++) ink.para(FILLER[(n + i) % FILLER.length], i > 0);
}

function latin1(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

let chemPdf: Uint8Array | null = null;

/** The sample book: 280 pages, page 184 the board's page. Built once. */
export function sampleChemistryPdf(): Uint8Array {
  if (chemPdf) return chemPdf;
  const objects: string[] = [];
  const font = (base: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`;
  const kids: string[] = [];
  // 1 catalog, 2 pages, 3-6 fonts, then a page and its contents for each page.
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[3] = font('Times-Roman');
  objects[4] = font('Helvetica-Bold');
  objects[5] = font('Helvetica');
  objects[6] = font('Times-Italic');
  for (let n = 1; n <= CHEM_PAGES; n++) {
    const pageObj = 5 + n * 2;
    const ink = new PageInk();
    ink.header(n, 'CHEMISTRY');
    if (n === 184) chemPage184(ink);
    else fillerPage(ink, n);
    const stream = ink.ops.join('\n');
    objects[pageObj] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${pageObj + 1} 0 R >>`;
    objects[pageObj + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    kids.push(`${pageObj} 0 R`);
  }
  objects[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${CHEM_PAGES} >>`;

  let out = '%PDF-1.4\n%âãÏÓ\n';
  const offsets: number[] = [];
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  chemPdf = latin1(out);
  return chemPdf;
}

/** Page text, as the reader's text layer would give it (for asks and questions). */
function chemText(n: number): string {
  if (n === 184) {
    return 'MOLE CONCEPT AND MOLAR MASSES. Atoms and molecules are far too small to be counted one at a time. One mole is the amount of a substance that has as many particles as there are atoms in exactly 12 g of carbon-12. NA = 6.022 × 10²³ mol⁻¹. Thus, one mole contains 6.022 × 10²³ particles, whatever the substance. The mass of one mole of a substance in grams is called its molar mass.';
  }
  return FILLER.join(' ');
}

/* ------------------------------------------------------------------ */
/* The photo book: drawn page photos (board KPhoto)                     */
/* ------------------------------------------------------------------ */

function photoPage(n: number): string {
  const lines = [
    'Eukaryotic cells have a well-defined nucleus, wrapped in a',
    'nuclear envelope. Protists, plants, animals and fungi are all',
    'made of such cells. Inside, the cytoplasm is divided into many',
    'compartments by membrane-bound organelles.',
    '',
    'Plant and animal cells differ in a few ways. Plant cells have a',
    'cell wall, plastids and a large central vacuole. Animal cells',
    'have centrioles, which plant cells mostly lack.',
  ];
  const text = lines
    .map((l, i) => `<text x='70' y='${250 + i * 34}' font-family='Times New Roman,serif' font-size='25' fill='#2A2723'>${l}</text>`)
    .join('');
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='900' height='1200' viewBox='0 0 900 1200'>` +
    `<defs><radialGradient id='d' cx='.3' cy='.2' r='1'><stop offset='0' stop-color='#7A5E45'/><stop offset='.55' stop-color='#5A4231'/><stop offset='1' stop-color='#3B2B20'/></radialGradient>` +
    `<linearGradient id='s' x1='0' x2='1'><stop offset='0' stop-color='#3C2D1E' stop-opacity='.35'/><stop offset='.6' stop-color='#3C2D1E' stop-opacity='0'/></linearGradient></defs>` +
    `<rect width='900' height='1200' fill='url(#d)'/>` +
    `<g transform='rotate(-1.4 450 0)'><rect x='14' y='70' width='900' height='1220' fill='#F2EDE1'/><rect x='14' y='70' width='70' height='1220' fill='url(#s)'/>` +
    `<text x='70' y='160' font-family='Arial,sans-serif' font-size='19' letter-spacing='3' fill='#6B675F'>BIOLOGY</text>` +
    `<text x='840' y='160' font-family='Arial,sans-serif' font-size='19' fill='#6B675F' text-anchor='end'>${n}</text>` +
    `<line x1='70' y1='172' x2='850' y2='172' stroke='#B4AE9F' stroke-width='2'/>` +
    `<text x='70' y='212' font-family='Arial,sans-serif' font-size='27' font-weight='600' fill='#2A2723'>8.5 EUKARYOTIC CELLS</text>` +
    text +
    `<ellipse cx='420' cy='690' rx='230' ry='150' fill='#EAE3D3' stroke='#55514A' stroke-width='3'/>` +
    `<circle cx='400' cy='690' r='60' fill='#D9CFBA' stroke='#55514A' stroke-width='3'/><circle cx='400' cy='690' r='18' fill='#8E8576'/>` +
    `<text x='330' y='900' font-family='Arial,sans-serif' font-size='17' fill='#3A372F'>Figure 8.6 Diagram of an animal cell</text>` +
    `</g></svg>`;
  // Base64: the web Image re-encodes a `utf8,` SVG URI itself.
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/* ------------------------------------------------------------------ */
/* Install                                                             */
/* ------------------------------------------------------------------ */

let installed = false;

const TINY_JPEG =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

export function installReaderFixtures() {
  if (installed) return;
  installed = true;

  const now = Date.now();
  const spots: Record<string, ReadingSpot> = {
    [PREVIEW_CHEM_ID]: { page: 184, total: CHEM_PAGES, at: now },
    [PREVIEW_BIO_ID]: { page: 12, total: 48, at: now - 86_400_000 },
  };
  readingApi.all = async () => ({ ...spots });
  readingApi.get = async (id) => spots[id] ?? null;
  readingApi.save = async (id, page, total) => {
    spots[id] = { page, total, at: Date.now() };
  };
  readingApi.forget = async (id) => {
    delete spots[id];
  };

  bookFiles.supported = true;
  bookFiles.open = async (id, source, pageCount) => {
    await wait(150);
    if (id === PREVIEW_BIO_ID) return { kind: 'photos', uris: Array.from({ length: pageCount }, (_, i) => photoPage(i + 1)) };
    if (id !== PREVIEW_CHEM_ID || source !== 'pdf') return null;
    const bytes = sampleChemistryPdf();
    return { kind: 'pdf', source: blobSource(new Blob([bytes as BlobPart], { type: 'application/pdf' })), size: bytes.length };
  };
  bookFiles.savePdf = async () => true;
  bookFiles.savePhotos = async () => true;
  bookFiles.remove = async () => {};
  // The smallest JPEG there is: enough to be sent again ("Try again" on a photo book).
  bookFiles.photo = async () => TINY_JPEG;

  booksApi.pageTexts = async (id, from, to) => {
    await wait(150);
    const out: { n: number; text: string }[] = [];
    for (let n = from; n <= to; n++) out.push({ n, text: id === PREVIEW_CHEM_ID ? chemText(n) : FILLER.join(' ') });
    return { ok: true, data: out };
  };
}

/** study-agent `ask` with a page (the answer sheet), for the preview. */
export function previewBookAnswer(body: Record<string, any>) {
  const ctx = body.context ?? {};
  const page = Number(ctx.page) || 1;
  const q = String(body.text ?? '');
  const selection = String(ctx.selection ?? '');
  let lines: string[];
  if (/Remember:/.test(q)) {
    // Explain under a missed question (TestReview): steps from the page, then the trick.
    lines = [
      'This page says the medial pectoral nerve comes from the medial cord.',
      'It goes straight through pectoralis minor, then supplies pectoralis major.',
      'The lateral pectoral nerve stays above the muscle and pierces the clavipectoral fascia instead.',
      'Remember: Medial goes through the Middle of the Minor.',
    ];
  } else if (/example/i.test(q)) {
    lines = [
      'Take 18 g of water. Its molar mass is 18 g per mole, so this is exactly 1 mole.',
      'So it holds 6.022 × 10²³ water molecules.',
      'Half of that, 9 g of water, holds 3.011 × 10²³ molecules.',
    ];
  } else if (/mole/i.test(selection) || page === 184) {
    lines = [
      'A mole is a counting unit, like a dozen. A dozen is 12; a mole is 6.022 × 10²³.',
      'This number is called the Avogadro constant, Nₐ.',
      'It is the number of atoms in exactly 12 g of carbon-12.',
      'So 18 g of water, which is one mole, holds 6.022 × 10²³ molecules.',
    ];
  } else {
    lines = [
      `Page ${page} is about how matter changes when atoms rearrange.`,
      'Chemists measure how much of each substance takes part.',
      'Mass stays the same before and after a change.',
    ];
  }
  return { intent: 'book', answer: { kind: 'book', title: `From p. ${page}`, page, lines }, change: null };
}
