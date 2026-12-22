/**
 * Reads UPI history screenshots on the device with Tesseract.js. Browser
 * only: images never leave the phone. Engine and model come from
 * /ocr/<version>/ on this site (scripts/copy-ocr-assets.mjs).
 *
 * Two passes per screenshot:
 *   1. the whole image, for layout: payees, dates, where the amounts are;
 *   2. each amount again, starting just after its ₹ (found in the pixels,
 *      see glyphs.ts), with only digits and separators allowed.
 */

import type { Worker } from "tesseract.js";
import { analyzeAmount, digitCount, digitsToPaise, segmentGlyphs, type Gray } from "./glyphs";
import {
  findAmountAnchors,
  findYearHeaders,
  groupRows,
  interpretRow,
  isNoiseRow,
  type Direction,
  type OcrWord,
  type RowStatus,
} from "./parse";

export const OCR_ASSET_VERSION = "7.0.0";
const BASE = `/ocr/${OCR_ASSET_VERSION}`;

/** Wider screenshots are scaled down to this; phone screenshots are ~1080. */
const MAX_WIDTH = 1600;

/** `localStorage.setItem("pb-import-debug", "1")` logs every step. */
const debug = (...args: unknown[]) => {
  try {
    if (localStorage.getItem("pb-import-debug") === "1") console.debug("[import]", ...args);
  } catch {
    /* storage blocked */
  }
};

export type ReadRow = {
  image: number;
  date: string | null;
  payee: string | null;
  direction: Direction;
  status: RowStatus;
  amountPaise: number | null;
  /** "ok" when the digits read match the characters found in the pixels. */
  amountCheck: "ok" | "unclear";
  /** A small JPEG of the row, so the user can check the reading. */
  preview: string;
};

export type ReadProgress = {
  stage: "loading" | "reading";
  /** 0..1 within the current stage. */
  progress: number;
  image?: number;
};

export type Reader = {
  read: (file: Blob, image: number, today: Date) => Promise<ReadRow[]>;
  close: () => Promise<void>;
};

/** Start the engine. The first call downloads ~6 MB, cached afterwards. */
export async function createReader(
  onProgress: (p: ReadProgress) => void,
): Promise<Reader> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  let currentImage = 0;
  const worker: Worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: `${BASE}/worker.min.js`,
    corePath: `${BASE}/core`,
    langPath: `${BASE}/lang`,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status.startsWith("loading") || m.status.startsWith("initializing")) {
        onProgress({ stage: "loading", progress: m.progress });
      } else if (m.status === "recognizing text") {
        onProgress({ stage: "reading", progress: m.progress, image: currentImage });
      }
    },
  });

  async function read(file: Blob, image: number, today: Date): Promise<ReadRow[]> {
    currentImage = image;
    const canvas = await toCanvas(file);
    const gray = toGray(canvas);

    // Pass 1: layout.
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist: "",
    });
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    const words: OcrWord[] = [];
    for (const b of data.blocks ?? [])
      for (const p of b.paragraphs)
        for (const l of p.lines)
          for (const w of l.words) {
            const text = w.text.trim();
            if (text) words.push({ text, ...w.bbox });
          }

    // Pixel layout of every candidate amount first: icons that pass 1 read
    // as a digit (BHIM's bank logo → "0") have no digits after a ₹, and must
    // go before rows are grouped or they split real rows in two.
    const candidates = findAmountAnchors(words, canvas.width).map((anchor) => {
      const { box } = anchor;
      const h = box.y1 - box.y0;
      // Reach well left: BHIM puts a space after the ₹, which pass 1 may
      // have read as a separate word outside the box.
      const crop = {
        x0: Math.max(0, Math.round(box.x0 - h * 2.5)),
        y0: Math.max(0, Math.round(box.y0 - h * 0.3)),
        x1: Math.min(canvas.width - 1, Math.round(box.x1 + h * 0.3)),
        y1: Math.min(canvas.height - 1, Math.round(box.y1 + h * 0.3)),
      };
      return { anchor, crop, layout: analyzeAmount(segmentGlyphs(cropGray(gray, crop))) };
    });
    debug("size", canvas.width, canvas.height);
    debug("words", words.map((w) => `${w.text}@${w.x0},${w.y0}-${w.x1},${w.y1}`).join(" | "));
    debug("anchors", candidates.map((c) => `${c.anchor.text}@${c.anchor.box.y0} digits=${c.layout?.digitCount}`).join(" | "));
    const real = candidates.filter((c) => c.layout && c.layout.digitCount + (c.layout.fused ? 1 : 0) > 0);
    const rows = groupRows(words, real.map((c) => c.anchor));
    const headers = findYearHeaders(words);

    // Pass 2: amounts, digits only.
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: "0123456789.,",
    });
    const out: ReadRow[] = [];
    for (const [k, row] of rows.entries()) {
      const { crop, layout } = real[k]!;

      let amountPaise: number | null = null;
      let amountCheck: ReadRow["amountCheck"] = "unclear";
      if (layout) {
        const glyphWidth = layout.currency.x1 - layout.currency.x0 + 1;
        // Fused ₹+digit: start about one ₹-width in, and say so.
        const startX = layout.fused
          ? crop.x0 + layout.currency.x0 + Math.round(glyphWidth / 2)
          : crop.x0 + layout.digitsX0;
        const left = Math.max(0, startX - 2);
        // Tesseract reads small text far better enlarged (a "." stops
        // turning into a "4"), so the digits are re-read at 2x.
        const { data: d } = await worker.recognize(
          enlarge(canvas, left, crop.y0, crop.x1 - left + 1, crop.y1 - crop.y0 + 1),
        );
        const text = d.text.trim();
        amountPaise = digitsToPaise(text);
        debug("amount", row.anchor.text, "→", JSON.stringify(text), "glyphs", layout.digitCount, "sign", layout.sign, "start", left);
        const expected = layout.digitCount + (layout.fused ? 1 : 0);
        amountCheck =
          amountPaise !== null && !layout.fused && digitCount(text) === expected
            ? "ok"
            : "unclear";
      }

      const yearHint = [...headers].reverse().find((hd) => hd.y < row.band.y0)?.year;
      const sign = layout?.sign ?? (row.anchor.text.startsWith("+") ? "+" : null);
      const parsed = interpretRow(row.lines, sign, { today, yearHint });
      debug("row", JSON.stringify(row.lines), parsed);
      if (isNoiseRow(row.lines, parsed)) continue;
      // No date and no readable amount: too little to call it a payment
      // (a battery level, a badge).
      if (!parsed.date && amountCheck !== "ok") continue;
      out.push({
        image,
        ...parsed,
        amountPaise,
        amountCheck,
        preview: previewOf(canvas, row.band),
      });
    }
    return out;
  }

  return { read, close: () => worker.terminate().then(() => undefined) };
}

async function toCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

function toGray(canvas: HTMLCanvasElement): Gray {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const out = new Uint8ClampedArray(canvas.width * canvas.height);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) {
    out[j] = (data[i]! * 299 + data[i + 1]! * 587 + data[i + 2]! * 114) / 1000;
  }
  return { data: out, width: canvas.width, height: canvas.height };
}

function cropGray(
  img: Gray,
  r: { x0: number; y0: number; x1: number; y1: number },
): Gray {
  const width = r.x1 - r.x0 + 1;
  const height = r.y1 - r.y0 + 1;
  const data = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const from = (r.y0 + y) * img.width + r.x0;
    data.set(img.data.subarray(from, from + width), y * width);
  }
  return { data, width, height };
}

function enlarge(
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = w * 2;
  out.height = h * 2;
  const ctx = out.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, x, y, w, h, 0, 0, out.width, out.height);
  }
  return out;
}

function previewOf(
  canvas: HTMLCanvasElement,
  band: { y0: number; y1: number },
): string {
  const y0 = Math.max(0, Math.floor(band.y0));
  const y1 = Math.min(canvas.height, Math.ceil(band.y1));
  const w = 480;
  const scale = w / canvas.width;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = Math.max(1, Math.round((y1 - y0) * scale));
  out.getContext("2d")?.drawImage(canvas, 0, y0, canvas.width, y1 - y0, 0, 0, out.width, out.height);
  return out.toDataURL("image/jpeg", 0.72);
}
