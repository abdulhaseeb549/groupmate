import { booksApi } from '../state/books';
import { packApi, PackTopic } from '../state/studyPack';
import { syllabusApi, TodaysClass } from '../state/syllabus';
import { learnedLookup, learnedPreviewSeed } from '../screens/PackScreen';
import type { StudyPhoto } from '../utils/studyPhotos';

/**
 * Fake "what you learned today" for DEV_PREVIEW (board LLearned), first-year
 * MBBS, Mon 7 Dec: today's classes, the notebook pages and what reading them
 * finds. Installed by installPackFixtures (dev/packFixtures.tsx); nothing
 * here runs in a release build. On web, `?pack=learned` plus
 *   &learned=none        no pages yet (the default): today's classes only
 *   &learned=reading     three pages, still being read
 *   &learned=found       three pages read: Axilla (AN 10), Haematology (PY 2), Cardiovascular (PY 5, left out)
 *   &learned=unreadable  three pages that couldn't be read
 *   &learned=failed      the read didn't reach the server
 */

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = <T,>(data: T) => ({ ok: true as const, data });

type Mode = 'none' | 'reading' | 'found' | 'unreadable' | 'failed';

function mode(): Mode {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
    const m = new URLSearchParams(search).get('learned');
    return m === 'reading' || m === 'found' || m === 'unreadable' || m === 'failed' ? m : 'none';
  } catch {
    return 'none';
  }
}

/** NMC's own unit titles, so the cards show "AN 10" / "PY 2" / "PY 5" / "BC 2". */
const UNITS: Record<string, string> = {
  'u-an-10': 'Axilla, shoulder and scapular region',
  'u-py-2': 'Haematology',
  'u-py-5': 'Cardiovascular physiology',
  'u-bc-2': 'Enzyme',
};

/** A photo of a ruled notebook page with blue handwriting (board `note_page`). */
function notebookPage(seed: number): StudyPhoto {
  let r = seed * 9301 + 49297;
  const rand = (a: number, b: number) => {
    r = (r * 9301 + 49297) % 233280;
    return a + Math.floor((r / 233280) * (b - a + 1));
  };
  const parts = ['<rect width="164" height="212" fill="#FFFDF4"/><path d="M28 0v212" stroke="#F3A9A4" stroke-width="2"/>'];
  for (let i = 0; i < 9; i++) {
    const y = 30 + i * 20;
    parts.push(`<path d="M0 ${y + 6}h164" stroke="#D8E3F2" stroke-width="1.6"/>`);
    if (i === 0) {
      parts.push(`<path d="M40 ${y}q12-10 24 0t24 0" fill="none" stroke="#1E3FA8" stroke-width="3.6" stroke-linecap="round"/>`);
      continue;
    }
    let x = 36;
    const end = rand(100, 144);
    const d: string[] = [];
    while (x < end) {
      const w = rand(10, 22);
      d.push(`M${x} ${y}q${w / 4}-${rand(4, 8)} ${w / 2} 0t${w / 2} 0`);
      x += w + rand(4, 8);
    }
    parts.push(`<path d="${d.join(' ')}" fill="none" stroke="#2B4BB5" stroke-width="2.2" stroke-linecap="round"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="164" height="212" viewBox="0 0 164 212">${parts.join('')}</svg>`;
  return { uri: `data:image/svg+xml;base64,${btoa(svg)}`, base64: `preview-page-${seed}` };
}

/** Subject ids from the preview's own subject list (builder C's fakes), by name. */
async function subjectIds(): Promise<Record<string, string | null>> {
  const out = await syllabusApi.subjects();
  const list = out.ok ? out.data : [];
  const id = (name: string) => list.find((s) => s.name === name)?.id ?? null;
  return { AN: id('Anatomy'), PY: id('Physiology'), BC: id('Biochemistry') };
}

export function installLearnedFixtures() {
  const m = mode();
  if (m !== 'none') {
    learnedPreviewSeed.photos = [notebookPage(3), notebookPage(4), notebookPage(2)];
    // As on the board: Cardiovascular physiology is left out.
    if (m === 'found') learnedPreviewSeed.dropped = ['u:u-py-5'];
  }

  syllabusApi.todaysClasses = async () => {
    const ids = await subjectIds();
    await wait(200);
    const classes: TodaysClass[] = [
      {
        slotId: 'slot-an',
        subjectId: ids.AN ?? 'sub-anat',
        subjectName: 'Anatomy',
        subjectCode: 'AN',
        startsAt: '09:00:00',
        topics: [{ topicId: 't-an-10-1', unitId: 'u-an-10', title: 'Identify and describe boundaries and contents of axilla' }],
      },
      {
        slotId: 'slot-py',
        subjectId: ids.PY ?? 'sub-physio',
        subjectName: 'Physiology',
        subjectCode: 'PY',
        startsAt: '11:00:00',
        topics: [{ topicId: 't-py-2-1', unitId: 'u-py-2', title: 'Describe the composition and functions of blood and its components' }],
      },
      {
        slotId: 'slot-bc',
        subjectId: ids.BC ?? 'sub-biochem',
        subjectName: 'Biochemistry',
        subjectCode: 'BC',
        startsAt: '14:00:00',
        topics: [{ topicId: 't-bc-2-1', unitId: 'u-bc-2', title: 'Describe and discuss enzyme kinetics, enzyme inhibition and regulation' }],
      },
    ];
    return ok(classes);
  };

  packApi.readNotebook = async (images) => {
    if (m === 'reading') {
      // Still reading, for the screenshot.
      await wait(10 * 60_000);
    }
    await wait(700);
    if (m === 'failed') return { ok: false as const, error: "Couldn't reach GroupMate. Check your internet and try again.", code: 'offline' };
    if (m === 'unreadable') return ok({ notebookText: '', topics: [], readable: false });
    const ids = await subjectIds();
    // As read-study returns them: the student's NMC points (syllabus topics), each with its unit (NMC topic).
    const topics: PackTopic[] = [
      { title: 'Identify and describe boundaries and contents of axilla', subjectId: ids.AN, unitId: 'u-an-10', topicId: 't-an-10-1', from: 'notebook' },
      {
        title: 'Identify, describe and demonstrate the origin, extent, course, parts, relations and branches of axillary artery and tributaries of axillary vein',
        subjectId: ids.AN,
        unitId: 'u-an-10',
        topicId: 't-an-10-2',
        from: 'notebook',
      },
      { title: 'Describe the composition and functions of blood and its components', subjectId: ids.PY, unitId: 'u-py-2', topicId: 't-py-2-1', from: 'notebook' },
      {
        title: 'Describe the functional anatomy of heart including chambers and coronary circulation',
        subjectId: ids.PY,
        unitId: 'u-py-5',
        topicId: 't-py-5-1',
        from: 'notebook',
      },
    ];
    const text = images.map((_, k) => `[Notebook page ${k + 1}]\nAxilla: boundaries, contents, axillary artery…`).join('\n\n');
    return ok({ notebookText: text, topics, readable: true });
  };

  learnedLookup.units = async (unitIds) => {
    await wait(150);
    return ok(Object.fromEntries(unitIds.filter((id) => UNITS[id]).map((id) => [id, UNITS[id]])));
  };

  learnedLookup.bookLines = async (unitIds) => {
    // The Anatomy book from the preview's shelf (builder C's fakes), at the axilla's pages.
    const books = await booksApi.list();
    const anatomy = books.ok ? books.data.find((b) => b.subjectName === 'Anatomy') : undefined;
    const lines: Record<string, string> = {};
    if (anatomy && unitIds.includes('u-an-10')) lines['u-an-10'] = `${anatomy.title} · p. 59–74`;
    return ok(lines);
  };
}

