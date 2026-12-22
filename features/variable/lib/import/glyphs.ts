/**
 * Pixel-level reading of an amount like "₹1,286.50" or "+₹249".
 *
 * Tesseract's English model has no ₹, so it reads the sign as "3", "%", "7"
 * or merges it into the first digit ("₹249" → "3249"). Every UPI app prints
 * amounts as [sign] ₹ digits, so instead of trusting the text we find the
 * characters in the pixels: the first full-height glyph is the ₹, small
 * glyphs before it are the +/− sign, and the digits are re-read from the
 * part after it. The glyph count doubles as a check on that second read.
 *
 * Pure functions over a grayscale buffer, so they're testable without a
 * canvas.
 */

export type Gray = {
  /** One byte per pixel, 0 = black, 255 = white, row-major. */
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
};

export type Glyph = { x0: number; x1: number; y0: number; y1: number };

/** Otsu's threshold over a histogram of the buffer. */
export function otsuThreshold(img: Gray): number {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < img.data.length; i++) hist[img.data[i]!]!++;
  const total = img.data.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t]!;
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * Ink mask: true where a pixel is text. Works for dark-on-light and
 * light-on-dark (dark mode) screenshots: the border is background.
 */
export function inkMask(img: Gray): Uint8Array {
  const { data, width, height } = img;
  const t = otsuThreshold(img);
  let borderSum = 0;
  let borderN = 0;
  for (let x = 0; x < width; x++) {
    borderSum += data[x]! + data[(height - 1) * width + x]!;
    borderN += 2;
  }
  for (let y = 0; y < height; y++) {
    borderSum += data[y * width]! + data[y * width + width - 1]!;
    borderN += 2;
  }
  const darkBackground = borderSum / borderN <= t;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++) {
    const v = data[i]!;
    mask[i] = (darkBackground ? v > t : v <= t) ? 1 : 0;
  }
  return mask;
}

/**
 * Split the mask into glyphs at empty columns, then trim each to its rows.
 * Glyphs narrower than `minWidth` px that touch nothing are noise.
 */
export function segmentGlyphs(img: Gray, minInk = 1): Glyph[] {
  const { width, height } = img;
  const mask = inkMask(img);
  const colInk = new Array<number>(width).fill(0);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) colInk[x]! += mask[y * width + x]!;
  }
  const glyphs: Glyph[] = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    const inked = x < width && colInk[x]! >= minInk;
    if (inked && start < 0) start = x;
    if (!inked && start >= 0) {
      let y0 = height;
      let y1 = -1;
      for (let y = 0; y < height; y++) {
        for (let xx = start; xx < x; xx++) {
          if (mask[y * width + xx]) {
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
            break;
          }
        }
      }
      if (y1 >= 0) glyphs.push({ x0: start, x1: x - 1, y0, y1 });
      start = -1;
    }
  }
  return glyphs;
}

export type AmountLayout = {
  sign: "+" | "-" | null;
  /** The ₹ glyph (first full-height glyph after any sign). */
  currency: Glyph;
  /** Full-height glyphs after the ₹: one per digit. */
  digitCount: number;
  /** Left edge of the first digit, in crop coordinates. */
  digitsX0: number;
  /** True when the ₹ looks fused with the next digit (no gap between them). */
  fused: boolean;
};

/**
 * Classify glyphs of one amount. "Full height" = at least 70% of the
 * tallest glyph: digits and ₹. Smaller ones are +, −, comma or dot.
 * Returns null when there is no plausible ₹ + digits sequence.
 */
export function analyzeAmount(all: readonly Glyph[]): AmountLayout | null {
  const glyphs = amountCluster(all);
  if (glyphs.length === 0) return null;
  const heights = glyphs.map((g) => g.y1 - g.y0 + 1);
  const tallest = Math.max(...heights);
  // The text line: where tall glyphs start and end. A digit or ₹ spans it;
  // a +/− floats in the middle, a comma or dot hangs at the bottom.
  const tall = glyphs.filter((g) => g.y1 - g.y0 + 1 >= tallest * 0.7);
  const top = median(tall.map((g) => g.y0));
  const base = median(tall.map((g) => g.y1));
  const lineH = base - top + 1;
  const isFull = (g: Glyph) =>
    g.y1 - g.y0 + 1 >= lineH * 0.7 &&
    Math.abs(g.y0 - top) <= lineH * 0.15 &&
    Math.abs(g.y1 - base) <= lineH * 0.15;
  const firstFull = glyphs.findIndex(isFull);
  if (firstFull < 0) return null;

  let sign: AmountLayout["sign"] = null;
  for (const g of glyphs.slice(0, firstFull)) {
    const h = g.y1 - g.y0 + 1;
    const w = g.x1 - g.x0 + 1;
    if (h <= lineH * 0.25 && w >= h * 2) sign = "-";
    else if (h > lineH * 0.25 && w >= h * 0.6) sign = "+";
  }

  const currency = glyphs[firstFull]!;
  const rest = glyphs.slice(firstFull + 1).filter(isFull);
  const widths = rest.map((g) => g.x1 - g.x0 + 1);
  const med = widths.length ? median(widths) : 0;
  const curWidth = currency.x1 - currency.x0 + 1;
  // ₹ is about one digit wide; much wider means it touches the next glyph.
  const fused = med > 0 && curWidth > med * 1.6;
  return {
    sign,
    currency,
    digitCount: rest.length,
    digitsX0: rest[0]?.x0 ?? currency.x1 + 1,
    fused,
  };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

/**
 * The amount is the right-most run of glyphs: walk left from the last
 * glyph while gaps stay small. A space after the ₹ ("₹ 340.00") is
 * kept; the wide gap to the payee text on the left ends the run.
 */
export function amountCluster(glyphs: readonly Glyph[]): Glyph[] {
  if (glyphs.length === 0) return [];
  const tallest = Math.max(...glyphs.map((g) => g.y1 - g.y0 + 1));
  const out = [glyphs[glyphs.length - 1]!];
  for (let i = glyphs.length - 2; i >= 0; i--) {
    const gap = out[0]!.x0 - glyphs[i]!.x1;
    if (gap > tallest * 0.9) break;
    out.unshift(glyphs[i]!);
  }
  return out;
}

/**
 * Parse the digits read from the part after the ₹ ("1,286.50", "1.286.50",
 * "249") into paise. The last separator followed by exactly two digits is
 * the decimal point; every other separator is grouping.
 */
export function digitsToPaise(text: string): number | null {
  const cleaned = text.replace(/[^\d.,]/g, "");
  if (!/\d/.test(cleaned)) return null;
  const m = /^(.*?)[.,](\d{2})$/.exec(cleaned);
  const whole = (m ? m[1]! : cleaned).replace(/[.,]/g, "");
  const frac = m ? m[2]! : "00";
  if (whole === "" || whole.length > 9) return null;
  const paise = Number(whole) * 100 + Number(frac);
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
}

/** Number of digits in a reading, for the glyph-count check. */
export function digitCount(text: string): number {
  return (text.match(/\d/g) ?? []).length;
}
