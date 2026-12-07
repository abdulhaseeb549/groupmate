import { supabase } from '../lib/supabase';
import { Result } from './studyCall';

/**
 * "Remember it" tricks (boards PrepTrick and PrepStudy, his pick 8 Dec): the
 * memory-trick cards the notes already make (kind 'trick': a line, and what
 * each first letter stands for), gathered from today's prep and every set of
 * the student's own notes, and the tricks made for questions they keep
 * missing (mistake_tricks, migration 0049: state/mistakeTricks).
 */

export type TrickLetter = { letter: string; word: string; detail: string };

/** One row of a "link" trick: the words of the line it explains. */
type CardLetter = TrickLetter & { cue?: string };

export type Trick = {
  heading: string;
  phrase: string;
  letters: TrickLetter[];
  /** "BD Chaurasia · p. 61" when the card says where it came from. */
  source: string | null;
  /**
   * A picture-line trick ("link", made for a mistake): each row's words in
   * the line, so the card colours them. Null for a first-letter trick.
   */
  cues: string[] | null;
  /** Made for this mistake (mistake_tricks): the card offers "New trick". */
  questionId?: string | null;
};

type Card = {
  kind?: string;
  heading?: string;
  phrase?: string;
  form?: string;
  letters?: CardLetter[];
  source?: { kind?: string; bookTitle?: string | null; page?: number | null; label?: string | null } | null;
};

/** DEV_PREVIEW only (dev/prepFixtures.ts). */
export const tricksDevOverrides: { load?: () => Promise<Trick[]> } = {};

/** The trick cards among a set of note cards. */
export function tricksIn(cards: unknown[]): Trick[] {
  const out: Trick[] = [];
  for (const raw of cards) {
    const c = raw as Card;
    const letters = Array.isArray(c.letters) ? c.letters.filter((l) => l && l.letter && l.word) : [];
    const phrase = c.phrase?.trim() ?? '';
    // A picture line names, for each row, the words of the line it explains.
    const link = c.form === 'link' && letters.length > 0 && letters.every((l) => typeof l.cue === 'string' && l.cue && phrase.toLowerCase().includes(l.cue.toLowerCase()));
    if (c.kind !== 'trick' || !phrase || (!link && letters.length < 2)) continue;
    const src = c.source;
    const source =
      src?.label?.trim() ||
      (src?.bookTitle ? [src.bookTitle, src.page ? `p. ${src.page}` : null].filter(Boolean).join(' · ') : null) ||
      (src?.kind === 'notebook' ? 'Your notebook' : null);
    out.push({
      heading: (c.heading ?? '').replace(/\s*\n\s*/g, ' ').trim(),
      phrase,
      letters: letters.map((l) => ({ letter: String(l.letter), word: String(l.word), detail: String(l.detail ?? '') })),
      source: source || null,
      cues: link ? letters.map((l) => String(l.cue)) : null,
    });
  }
  return out;
}

/** Every trick the student has, newest first, each line once. */
export async function loadTricks(): Promise<Result<Trick[]>> {
  try {
    if (tricksDevOverrides.load) return { ok: true, data: await tricksDevOverrides.load() };
    const { data: auth } = await supabase.auth.getSession();
    const me = auth.session?.user.id ?? null;
    const [packs, sets, fixes] = await Promise.all([
      supabase.from('daily_packs').select('notes, created_at').order('created_at', { ascending: false }).limit(60),
      me
        ? supabase.from('quizzes').select('notes, created_at').eq('owner_id', me).order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [], error: null }),
      // Tricks for mistakes (0049). Before it is live this errors: no such tricks yet.
      supabase.from('mistake_tricks').select('question_id, card, created_at').not('card', 'is', null).order('created_at', { ascending: false }).limit(100),
    ]);
    if (packs.error) return { ok: false, error: "Couldn't read your tricks.", code: 'server' };
    const fixed = fixes.error
      ? []
      : ((fixes.data ?? []) as { question_id: string; card: unknown; created_at: string }[]).map((r) => ({
          notes: [r.card],
          created_at: r.created_at,
          questionId: r.question_id,
        }));
    const rows: { notes: unknown; created_at: string; questionId?: string }[] = [
      ...((packs.data ?? []) as { notes: unknown; created_at: string }[]),
      ...((sets.data ?? []) as { notes: unknown; created_at: string }[]),
      ...fixed,
    ];
    rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const seen = new Set<string>();
    const data: Trick[] = [];
    for (const r of rows) {
      for (const t of tricksIn(Array.isArray(r.notes) ? r.notes : [])) {
        const key = t.phrase.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        data.push(r.questionId ? { ...t, questionId: r.questionId } : t);
      }
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Couldn't read your tricks.", code: 'network' };
  }
}
