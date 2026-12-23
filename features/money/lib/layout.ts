/**
 * Money page layout on wide screens: two columns that end level, whatever
 * is in them. Sections keep their order (it's also the reading and tab
 * order, and the phone's single column), so only the split point moves.
 * The shorter column then spends its spare room on more rows. Pure.
 */

/** Rows a section shows before "N more"; phones always stop here. */
export const PREVIEW_ROWS = 3;
/** Most rows a section grows to when its column has room. */
export const MAX_ROWS = 6;

export type SectionSize = {
  /** Items it has in total; 0 shows the empty message. */
  items: number;
  /** Its rows carry a progress bar. */
  hasBars: boolean;
  /** Its header shows a total. */
  hasTotal: boolean;
};

export type MoneyLayout = {
  /** Sections before this index go left, the rest right. */
  splitAt: number;
  /** Rows to show for each section on wide screens. */
  rows: number[];
};

// Rendered heights in px (MoneySection). Close is enough: the cards
// stretch to absorb the last few pixels.
const GAP = 16;
const HEADER = 53;
const HEADER_WITH_TOTAL = 60;
const ROW = 53;
const ROW_WITH_BAR = 62;
const EMPTY = 71;
const MORE = 36;

function heightOf(s: SectionSize, rows: number): number {
  const head = s.hasTotal ? HEADER_WITH_TOTAL : HEADER;
  if (s.items === 0) return head + EMPTY;
  return head + rows * (s.hasBars ? ROW_WITH_BAR : ROW) + (s.items > rows ? MORE : 0);
}

export function layoutMoney(sections: readonly SectionSize[]): MoneyLayout {
  const preview = sections.map((s) => Math.min(s.items, PREVIEW_ROWS));
  const n = sections.length;
  if (n < 2) return { splitAt: n, rows: preview };

  let best: (MoneyLayout & { uneven: number }) | null = null;
  for (let splitAt = 1; splitAt < n; splitAt++) {
    const rows = [...preview];
    const column = (from: number, to: number) => {
      let h = (to - from - 1) * GAP;
      for (let i = from; i < to; i++) h += heightOf(sections[i]!, rows[i]!);
      return h;
    };
    const left = () => column(0, splitAt);
    const right = () => column(splitAt, n);

    const leftIsShort = left() < right();
    const [from, to] = leftIsShort ? [0, splitAt] : [splitAt, n];
    const target = Math.max(left(), right());
    // One row at a time, to whichever section is hiding the most.
    for (;;) {
      const fits = Array.from({ length: to - from }, (_, k) => from + k)
        .filter((i) => {
          const s = sections[i]!;
          const r = rows[i]!;
          if (r >= s.items || r >= MAX_ROWS) return false;
          return column(from, to) - heightOf(s, r) + heightOf(s, r + 1) <= target;
        })
        .sort((a, b) => sections[b]!.items - rows[b]! - (sections[a]!.items - rows[a]!));
      if (fits.length === 0) break;
      rows[fits[0]!]! += 1;
    }

    const uneven = Math.abs(left() - right());
    if (!best || uneven < best.uneven) best = { splitAt, rows, uneven };
  }
  return { splitAt: best!.splitAt, rows: best!.rows };
}
