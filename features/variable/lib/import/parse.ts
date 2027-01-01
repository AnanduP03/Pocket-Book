/**
 * Turn OCR words from a UPI history screenshot (GPay, BHIM and similar
 * list layouts) into transaction rows. Pure: no image access. Amounts are
 * located here and read precisely from pixels by the caller (glyphs.ts).
 *
 * Layout assumption shared by these apps: one transaction per row, the
 * amount right-aligned, the payee and date stacked on the left.
 */

export type Box = { x0: number; y0: number; x1: number; y1: number };
export type OcrWord = Box & { text: string };

export type AmountAnchor = {
  box: Box;
  /** Tesseract's own reading, ₹ misreads and all; a fallback only. */
  text: string;
  /** Indices into the words array that make up this amount. */
  wordIndices: number[];
};

export type RawRow = {
  anchor: AmountAnchor;
  /** Left-hand text lines in the row, top to bottom. */
  lines: string[];
  /** Vertical band of the row, for cropping a preview. */
  band: { y0: number; y1: number };
};

const AMOUNT_CHARS = /^[+\-−–]?[₹%&FXxzR7]?[\d.,]*\d[\d.,]*$/;
const SIGN_OR_CURRENCY = /^[+\-−–]?[₹%&FXR]?$/;

const centerY = (b: Box) => (b.y0 + b.y1) / 2;
const height = (b: Box) => b.y1 - b.y0;

/** Words in the right part of the screen that look like an amount. */
export function findAmountAnchors(
  words: readonly OcrWord[],
  imageWidth: number,
): AmountAnchor[] {
  const anchors: AmountAnchor[] = [];
  const used = new Set<number>();
  // Right-most first so a split "₹ 249" joins onto its digits.
  const order = words
    .map((w, i) => i)
    .filter((i) => words[i]!.x1 > imageWidth * 0.6)
    .sort((a, b) => words[b]!.x1 - words[a]!.x1);
  for (const i of order) {
    if (used.has(i)) continue;
    const w = words[i]!;
    if (!AMOUNT_CHARS.test(w.text.trim())) continue;
    // A time like "08:15" or a year on the right is not an amount.
    if (/:/.test(w.text) || /^(19|20)\d\d$/.test(w.text.trim())) continue;
    const members = [i];
    let box: Box = { x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 };
    // Pull in a detached sign or ₹ just to the left on the same line.
    for (let j = 0; j < words.length; j++) {
      if (j === i || used.has(j)) continue;
      const o = words[j]!;
      const sameLine = Math.abs(centerY(o) - centerY(w)) < height(w) * 0.6;
      const gap = box.x0 - o.x1;
      if (
        sameLine &&
        gap >= 0 &&
        gap < height(w) * 1.2 &&
        SIGN_OR_CURRENCY.test(o.text.trim())
      ) {
        members.push(j);
        box = {
          x0: Math.min(box.x0, o.x0),
          y0: Math.min(box.y0, o.y0),
          x1: box.x1,
          y1: Math.max(box.y1, o.y1),
        };
      }
    }
    // The amount is the right-most thing on its line.
    const rightOfIt = words.some(
      (o, j) =>
        !members.includes(j) &&
        o.x0 > box.x1 &&
        Math.abs(centerY(o) - centerY(box)) < height(box) * 0.6,
    );
    if (rightOfIt) continue;
    members.forEach((j) => used.add(j));
    anchors.push({
      box,
      text: members
        .sort((a, b) => words[a]!.x0 - words[b]!.x0)
        .map((j) => words[j]!.text)
        .join(""),
      wordIndices: members,
    });
  }
  return anchors.sort((a, b) => a.box.y0 - b.box.y0);
}

/**
 * Group the left-hand words around each amount into a row. A row's band
 * runs halfway to the neighbouring amounts (capped, so headers above the
 * first row stay out).
 */
export function groupRows(
  words: readonly OcrWord[],
  anchors: readonly AmountAnchor[],
): RawRow[] {
  if (anchors.length === 0) return [];
  const centers = anchors.map((a) => centerY(a.box));
  const gaps = centers.slice(1).map((c, i) => c - centers[i]!);
  // One row's height: the lower median of the gaps. A larger gap means an
  // ad or an unread amount in between; a smaller one, a header total.
  const sortedGaps = [...gaps].sort((a, b) => a - b);
  const typicalGap = sortedGaps.length
    ? sortedGaps[Math.floor((sortedGaps.length - 1) / 2)]!
    : height(anchors[0]!.box) * 4;
  const anchorWords = new Set(anchors.flatMap((a) => a.wordIndices));
  const column = textColumn(words, anchors);

  // Both apps put the amount on the payee's line with the date below it,
  // so a row reaches further down than up: the boundary between two
  // amounts sits 62% of the way to the next one. Rows are also capped at
  // one row-height, so an ad between two payments joins neither.
  const DOWN = 0.62;
  return anchors.map((anchor, k) => {
    const c = centers[k]!;
    const y0 =
      k > 0
        ? Math.max(centers[k - 1]! + (c - centers[k - 1]!) * DOWN, c - typicalGap * (1 - DOWN))
        : c - typicalGap * (1 - DOWN);
    const y1 =
      k < anchors.length - 1
        ? Math.min(c + (centers[k + 1]! - c) * DOWN, c + typicalGap * DOWN)
        : c + typicalGap * DOWN;
    const inRow = words
      .map((w, i) => ({ w, i }))
      .filter(
        ({ w, i }) =>
          // Words under the amount (a "Failed" label) count too.
          !anchorWords.has(i) &&
          // Avatar letters and icons sit left of the names.
          w.x1 >= column &&
          centerY(w) >= y0 &&
          centerY(w) < y1,
      )
      .map(({ w }) => w);
    return { anchor, lines: toLines(inRow), band: { y0, y1 } };
  });
}

/**
 * Left edge of the payee/date column: the most common start position of
 * words on the left half, among words level with an amount's row. Names
 * and dates share it; a GPay avatar letter or BHIM arrow starts further
 * left.
 */
export function textColumn(
  words: readonly OcrWord[],
  anchors: readonly AmountAnchor[],
): number {
  const right = Math.min(...anchors.map((a) => a.box.x0));
  const bins = new Map<number, number>();
  for (const w of words) {
    if (w.x0 >= right * 0.6) continue;
    const bin = Math.round(w.x0 / 12);
    bins.set(bin, (bins.get(bin) ?? 0) + 1);
  }
  let best = -1;
  let bestCount = 0;
  for (const [bin, n] of bins) {
    // Ties go to the left-most bin.
    if (n > bestCount || (n === bestCount && bin < best)) {
      best = bin;
      bestCount = n;
    }
  }
  return best < 0 ? 0 : best * 12 - 12;
}

/** Join words into text lines by vertical position. */
function toLines(words: readonly OcrWord[]): string[] {
  const sorted = [...words].sort((a, b) => centerY(a) - centerY(b));
  const lines: OcrWord[][] = [];
  for (const w of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(centerY(last[0]!) - centerY(w)) < height(w) * 0.6) {
      last.push(w);
    } else {
      lines.push([w]);
    }
  }
  return lines
    .map((ws) =>
      ws
        .sort((a, b) => a.x0 - b.x0)
        .map((w) => w.text)
        .join(" ")
        .trim(),
    )
    .filter((t) => /[A-Za-z0-9]/.test(t));
}

// ---------------------------------------------------------------- dates

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

export type DateContext = {
  /** Today in the user's zone, as UTC midnight. */
  today: Date;
  /** A "December 2025" style section header above the row, if any. */
  yearHint?: number | undefined;
};

const iso = (y: number, m: number, d: number): string | null => {
  const dt = new Date(Date.UTC(y, m, d));
  if (dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
};

/** Year for a day-month with no year: the latest one not after today. */
function inferYear(m: number, d: number, ctx: DateContext): number {
  if (ctx.yearHint) return ctx.yearHint;
  const y = ctx.today.getUTCFullYear();
  const candidate = Date.UTC(y, m, d);
  return candidate > ctx.today.getTime() ? y - 1 : y;
}

/** Find a date in a line of text; returns YYYY-MM-DD or null. */
export function parseDate(text: string, ctx: DateContext): string | null {
  const t = text.toLowerCase();
  if (/\btoday\b/.test(t)) return ctx.today.toISOString().slice(0, 10);
  if (/\byesterday\b/.test(t)) {
    return new Date(ctx.today.getTime() - 86_400_000).toISOString().slice(0, 10);
  }
  // 21 Dec, 21 Dec 2025, 21 December, 2025
  // OCR sometimes drops the space: "21Dec".
  let m = /\b(\d{1,2})(?:st|nd|rd|th)?\s*([a-z]{3,9})\.?,?\s*(\d{4})?\b/.exec(t);
  if (m && MONTHS[m[2]!.slice(0, m[2]!.startsWith("sept") ? 4 : 3)] !== undefined) {
    const mon = MONTHS[m[2]!.slice(0, m[2]!.startsWith("sept") ? 4 : 3)]!;
    const day = Number(m[1]);
    const year = m[3] ? Number(m[3]) : inferYear(mon, day, ctx);
    return iso(year, mon, day);
  }
  // Dec 21, 2025
  m = /\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?\b/.exec(t);
  if (m && MONTHS[m[1]!.slice(0, 3)] !== undefined) {
    const mon = MONTHS[m[1]!.slice(0, 3)]!;
    const day = Number(m[2]);
    const year = m[3] ? Number(m[3]) : inferYear(mon, day, ctx);
    return iso(year, mon, day);
  }
  // 21/12/2025, 21-12-25 (Indian day-first)
  m = /\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/.exec(t);
  if (m) {
    const year = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return iso(year, Number(m[2]) - 1, Number(m[1]));
  }
  return null;
}

/** "December 2025" headers: their y position and year. */
export function findYearHeaders(
  words: readonly OcrWord[],
): { y: number; year: number }[] {
  const isMonth = (t: string) => {
    const a = t.toLowerCase().replace(/[^a-z]/g, "");
    return a.length >= 3 && MONTHS[a.slice(0, 3)] !== undefined;
  };
  const isYear = (t: string) => /^(19|20)\d\d$/.test(t.trim());
  const out: { y: number; year: number }[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i]!.text;
    const b = words[i + 1]!.text;
    // "December 2025" (BHIM) or "2025" above "December" (GPay).
    if (isMonth(a) && isYear(b)) out.push({ y: words[i]!.y0, year: Number(b.trim()) });
    else if (isYear(a) && isMonth(b)) out.push({ y: words[i]!.y0, year: Number(a.trim()) });
  }
  return out;
}

// ---------------------------------------------------------------- rows

export type Direction = "debit" | "credit";
export type RowStatus = "ok" | "failed" | "pending";

export type ParsedRow = {
  date: string | null;
  payee: string | null;
  direction: Direction;
  status: RowStatus;
};

const CREDIT_WORDS = /\b(received|credited|refund(ed)?|cashback|reversed)\b/i;
const DEBIT_WORDS = /\b(paid|sent|debited|transferred)\b/i;
export const FAILED_WORDS = /\b(failed|declined|cancel(l)?ed|unsuccessful|expired)\b/i;
export const PENDING_WORDS = /\b(pending|processing|in progress)\b/i;
const PREFIXES =
  /^(paid to|received from|sent to|payment to|payment from|money sent to|money received from|to|from)\s+/i;

/** Read payee, date, direction and status from a row's text lines. */
export function interpretRow(
  lines: readonly string[],
  sign: "+" | "-" | null,
  ctx: DateContext,
): ParsedRow {
  let date: string | null = null;
  const nameParts: string[] = [];
  for (const line of lines) {
    const d = parseDate(line, ctx);
    if (d) {
      date ??= d;
      continue;
    }
    // Lines after the date are status, ads or the next row's label.
    if (date) continue;
    // A label ("Money sent to") starts the row: anything above it is a
    // header or the previous row, never the name.
    if (isLabelLine(line)) {
      nameParts.length = 0;
      continue;
    }
    const name = cleanPayee(line);
    if (name && nameParts.length < 2) nameParts.push(name);
  }
  const all = lines.join(" ");
  const status: RowStatus = FAILED_WORDS.test(all)
    ? "failed"
    : PENDING_WORDS.test(all)
      ? "pending"
      : "ok";
  const direction: Direction =
    sign === "+" || (CREDIT_WORDS.test(all) && !DEBIT_WORDS.test(all))
      ? "credit"
      : "debit";
  return { date, payee: nameParts.length ? nameParts.join(" ") : null, direction, status };
}

/** "Money sent to", "Paid to", "Received from": direction, not a name. */
export function isLabelLine(line: string): boolean {
  return /^(money\s+)?(sent|paid|received|transferred|payment)(\s+(to|from))?\s*[:.]?$/i.test(
    line.replace(/[^A-Za-z\s]/g, " ").replace(/\s+/g, " ").trim(),
  );
}

const NOISE_WORDS =
  /\b(total|cashback|earned|balance|rewards?|offers?|eligible|analytics|search|spent this|transaction history)\b/i;

/**
 * Rows that aren't payments: the month total next to a header, a cashback
 * pill, the status bar's battery level, an offer. Kept only with a date.
 */
export function isNoiseRow(lines: readonly string[], row: ParsedRow): boolean {
  if (row.date) return false;
  if (!row.payee) return true;
  const all = lines.join(" ");
  if (NOISE_WORDS.test(all)) return true;
  return lines.every((l) =>
    l.split(/\s+/).every((w) => /^(19|20)\d\d$/.test(w) || MONTHS[w.toLowerCase().slice(0, 3)] !== undefined),
  );
}

/** Strip "Paid to", status words and OCR edge noise from a payee line. */
export function cleanPayee(line: string): string | null {
  let s = line
    .replace(/[|•·_~`'"’‘“”]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(PREFIXES, "")
    .replace(/\b(successful|success|completed|failed|pending|declined)\b/gi, "")
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.)]+$/g, "")
    .trim();
  if (s.length < 2 || !/[A-Za-z]{2}/.test(s)) return null;
  if (s.length > 80) s = s.slice(0, 80).trim();
  return s;
}
