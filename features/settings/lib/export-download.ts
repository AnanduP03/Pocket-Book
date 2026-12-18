/**
 * Client-side delivery for data exports (Settings → Export).
 *
 *  - `addRupeeColumns(csv)`: after every `*Paise` column, insert a matching
 *    `*Rupees` column (paise / 100, two decimals) so spreadsheets show
 *    readable amounts while the exact integer column is kept.
 *  - `deliverExportFiles(files)`: one file → plain download; several →
 *    the native share sheet with all files (mobile, where multiple
 *    programmatic downloads are blocked), else one .zip download.
 *
 * Parsing/zip logic is pure; only `deliverExportFiles` / `downloadBlob`
 * touch the DOM.
 */
import { createZip } from "./zip";

export type ExportFile = { filename: string; text: string; mime: string };

/** RFC 4180 parse (quoted cells, doubled quotes, CRLF/LF). */
export function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i]!;
    if (quoted) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && csv[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function quote(cell: string): string {
  return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

/** Re-serialise already-neutralised cells (formula guards are preserved). */
export function serializeCsv(rows: string[][]): string {
  return rows.map((r) => r.map(quote).join(",")).join("\n") + "\n";
}

export function paiseToRupeesCell(cell: string): string {
  if (!/^-?\d+$/.test(cell)) return "";
  const n = BigInt(cell);
  const neg = n < BigInt(0);
  const abs = neg ? -n : n;
  const hundred = BigInt(100);
  const rupees = abs / hundred;
  const paise = (abs % hundred).toString().padStart(2, "0");
  return `${neg ? "-" : ""}${rupees.toString()}.${paise}`;
}

export function addRupeeColumns(csv: string): string {
  const rows = parseCsv(csv);
  const header = rows[0];
  if (!header) return csv;
  const paiseCols = header
    .map((h, i) => (h.endsWith("Paise") ? i : -1))
    .filter((i) => i >= 0);
  if (paiseCols.length === 0) return csv;
  const out = rows.map((r, rowIdx) => {
    const next: string[] = [];
    r.forEach((cell, i) => {
      next.push(cell);
      if (paiseCols.includes(i)) {
        next.push(
          rowIdx === 0 ? cell.replace(/Paise$/, "Rupees") : paiseToRupeesCell(cell),
        );
      }
    });
    return next;
  });
  return serializeCsv(out);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoke after the click has been handled (Safari needs a tick).
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type DeliveryResult = "downloaded" | "shared" | "zipped" | "cancelled";

export async function deliverExportFiles(
  files: ExportFile[],
  zipName = `pocketbook-export-${new Date().toISOString().slice(0, 10)}.zip`,
): Promise<DeliveryResult> {
  if (files.length === 0) return "cancelled";
  if (files.length === 1) {
    const f = files[0]!;
    downloadBlob(new Blob([f.text], { type: `${f.mime};charset=utf-8` }), f.filename);
    return "downloaded";
  }

  const asFiles =
    typeof File !== "undefined"
      ? files.map((f) => new File([f.text], f.filename, { type: f.mime }))
      : [];
  const nav = typeof navigator !== "undefined" ? navigator : null;
  const coarse =
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer: coarse)").matches;
  if (coarse && nav?.canShare?.({ files: asFiles }) && nav.share) {
    try {
      await nav.share({ files: asFiles, title: "Pocketbook export" });
      return "shared";
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return "cancelled";
      // Share failed for another reason: fall through to the zip.
    }
  }

  const enc = new TextEncoder();
  const zip = createZip(
    files.map((f) => ({ name: f.filename, data: enc.encode(f.text) })),
  );
  downloadBlob(new Blob([zip as BlobPart], { type: "application/zip" }), zipName);
  return "zipped";
}
