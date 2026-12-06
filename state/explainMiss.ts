import { askAboutPage, askAgent, ExplainBlock } from './studyAgent';

/**
 * Explain under a missed question in a test's review (6 Dec design): why
 * the right answer is right and the student's pick isn't, in short steps,
 * then one memory trick. A question from the student's own book is
 * explained from that very page (the reader's page ask); any other (a
 * notebook page) goes through Ask's explain. Either way it is one of the
 * day's asks. No new server call: both already exist.
 */

export type Miss = {
  prompt: string;
  right: string;
  /** null: not answered (the clock ran out). */
  picked: string | null;
  bookId: string | null;
  page: number | null;
};

export type MissExplained = { points: string[]; trick: string | null };

const AGAIN = 'No answer came back. Try again.';
const TRICK = /^remember(\s+it)?\s*[:\-–—,]\s*/i;

function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** The points as they came, with the "Remember: …" one taken out as the trick. */
function withTrick(lines: string[]): MissExplained {
  let trick: string | null = null;
  const points: string[] = [];
  for (const line of lines) {
    const l = line.trim();
    if (!l) continue;
    if (!trick && TRICK.test(l)) trick = l.replace(TRICK, '').trim() || null;
    else points.push(l);
  }
  return { points: points.slice(0, 5), trick };
}

/** Ask's typed blocks as plain points; its tip is the trick. */
function fromBlocks(blocks: ExplainBlock[]): MissExplained {
  let trick: string | null = null;
  const points: string[] = [];
  for (const b of blocks) {
    const text = String(b.text ?? '').trim();
    if (!text) continue;
    if (b.type === 'tip' && !trick) trick = text.replace(TRICK, '').trim() || null;
    else points.push(b.type === 'step' && b.label ? `${b.label}: ${text}` : text);
  }
  return { points: points.slice(0, 5), trick };
}

export async function explainMiss(m: Miss): Promise<{ explained: MissExplained | null; error: string | null }> {
  const right = clip(m.right, 70);
  const picked = m.picked ? clip(m.picked, 70) : null;
  const why = picked ? `Why is it "${right}" and not "${picked}"?` : `Why is it "${right}"?`;

  if (m.bookId && m.page) {
    const out = await askAboutPage(
      { bookId: m.bookId, page: m.page, text: '', selection: clip(m.prompt, 500) },
      `${why} Explain in short steps from this page. Last point: one memory trick that starts "Remember:".`
    );
    if (!out.points) return { explained: null, error: out.error?.message ?? AGAIN };
    const explained = withTrick(out.points);
    return explained.points.length ? { explained, error: null } : { explained: null, error: AGAIN };
  }

  const out = await askAgent(clip(`${clip(m.prompt, 140)} ${why} Give a memory trick too.`, 300));
  const r = out.result;
  if (!r) return { explained: null, error: out.error?.message ?? AGAIN };
  if (r.type === 'explain') {
    const explained = fromBlocks(r.explain.blocks);
    return explained.points.length ? { explained, error: null } : { explained: null, error: AGAIN };
  }
  if (r.type === 'answer') {
    return r.answer.lines.length ? { explained: withTrick(r.answer.lines), error: null } : { explained: null, error: r.answer.title || AGAIN };
  }
  if (r.type === 'reply' && r.reply) return { explained: null, error: r.reply };
  return { explained: null, error: AGAIN };
}
