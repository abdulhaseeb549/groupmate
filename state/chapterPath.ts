/**
 * The way through a chapter (study-pack, 22 Dec): each prep on a chapter takes
 * its next pages, not the same ones again. The server picks the pages and
 * saves them on the pack's book source as `part`; this reads the parts back:
 * which day comes next, and whether the chapter is through.
 *
 * Only sums here (no imports), so it can be run on its own.
 */

export type ChapterPart = {
  /** Day `no` of `of`. */
  no: number;
  of: number;
  from: number;
  to: number;
  /** The pages after these; null on the chapter's last day. */
  next: [number, number] | null;
  /** 1 the first time through, 2 when it starts again. */
  round: number;
};

/** One day's pack on a chapter. */
export type PartDay = {
  packId: string;
  /** The day it was last opened for (pack_on). */
  on: string;
  /** When it was made: the order of the days. */
  madeAt: string;
  ready: boolean;
  doneAt: string | null;
  mcqTotal: number | null;
  bookId: string;
  part: ChapterPart;
};

/** The next pages of a chapter that has been started. */
export type ChapterNext = { no: number; of: number; from: number; to: number; lastOn: string };

export type ChapterPlace = {
  /** The whole chapter was gone through: on that day, in these packs (in order). */
  learned: { on: string; packIds: string[] } | null;
  /** Part-way: what comes next. Null before the first day and after the last. */
  next: ChapterNext | null;
};

const page = (v: unknown): number | null => (Number.isInteger(v) && (v as number) >= 1 ? (v as number) : null);

/** `part` as saved on a pack's book source; null on packs from before 22 Dec. */
export function readPart(raw: unknown): ChapterPart | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const from = page(p.from);
  const to = page(p.to);
  if (from === null || to === null || to < from) return null;
  const no = page(p.no) ?? 1;
  const n = Array.isArray(p.next) ? [page(p.next[0]), page(p.next[1])] : null;
  return {
    no,
    of: Math.max(no, page(p.of) ?? 1),
    from,
    to,
    next: n && n[0] !== null && n[1] !== null && n[1] >= n[0] ? [n[0], n[1]] : null,
    round: page(p.round) ?? 1,
  };
}

/** The parts in a daily_packs row (id, pack_on, created_at, status, done_at, mcq_total, sources). */
export function partDays(row: any): PartDay[] {
  return (Array.isArray(row?.sources) ? row.sources : []).flatMap((s: any): PartDay[] => {
    const part = s?.kind === 'book' && typeof s.bookId === 'string' ? readPart(s.part) : null;
    if (!part) return [];
    return [
      {
        packId: String(row.id),
        on: String(row.pack_on ?? '').slice(0, 10),
        madeAt: String(row.created_at ?? ''),
        ready: row.status === 'ready',
        doneAt: row.done_at ?? null,
        mcqTotal: row.mcq_total ?? null,
        bookId: s.bookId,
        part,
      },
    ];
  });
}

/**
 * Is that day behind the student? Finished, or its MCQs were done on an
 * earlier day (a written answer left out doesn't hold the chapter back). The
 * server moves on by the same rule (study-pack/chapterPath.ts isCovered).
 */
export function isCovered(d: Pick<PartDay, 'doneAt' | 'mcqTotal' | 'on'>, today: string): boolean {
  return !!d.doneAt || (d.mcqTotal !== null && d.on < today);
}

/** Where a chapter stands: `days` of its book, the chapter's first and last page. */
export function chapterPlace(days: PartDay[], from: number | null, to: number | null, today: string): ChapterPlace {
  if (from === null) return { learned: null, next: null };
  const last = to ?? from;
  const own = days
    .filter((d) => d.ready && d.part.from >= from && d.part.to <= last)
    .sort((a, b) => (a.madeAt < b.madeAt ? -1 : a.madeAt > b.madeAt ? 1 : 0));
  const covered = own.filter((d) => isCovered(d, today));

  const end = covered.findIndex((d) => d.part.next === null);
  const learned =
    end < 0
      ? null
      : {
          on: covered[end].on,
          packIds: covered.slice(0, end + 1).filter((d) => d.part.round === covered[end].part.round).map((d) => d.packId),
        };

  const newest = own[own.length - 1];
  if (!newest) return { learned, next: null };
  const p = newest.part;
  if (!isCovered(newest, today)) return { learned, next: { no: p.no, of: p.of, from: p.from, to: p.to, lastOn: newest.on } };
  if (!p.next) return { learned, next: null };
  return { learned, next: { no: p.no + 1, of: Math.max(p.of, p.no + 1), from: p.next[0], to: p.next[1], lastOn: newest.on } };
}
