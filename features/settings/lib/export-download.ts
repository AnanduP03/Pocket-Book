/**
 * Client-side delivery for data exports (Settings → Export).
 *
 *  - `paiseToRupeesCell(cell)`: integer paise as rupees with two decimals.
 *  - `deliverExportFiles(files)`: one file → plain download; several →
 *    the native share sheet with all files (mobile, where multiple
 *    programmatic downloads are blocked), else one .zip download.
 *
 * Everything else is pure; only `deliverExportFiles` / `downloadBlob`
 * touch the DOM.
 */
import { createZip } from "./zip";

export type ExportFile = { filename: string; text: string; mime: string };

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
