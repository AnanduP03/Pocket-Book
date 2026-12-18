/**
 * CSV serialisation for data exports. Pure / isomorphic.
 *
 * Guards against CSV formula injection (CWE-1236): a user-controlled string
 * such as a note "=HYPERLINK(...)" would otherwise execute when the file is
 * opened in Excel / Sheets. Text cells starting with = + - @ TAB or CR are
 * prefixed with a single quote, which spreadsheets render as literal text.
 * Numbers, booleans and dates are emitted as-is (a negative number is data,
 * not a formula).
 */

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

export function neutraliseFormula(s: string): string {
  return FORMULA_TRIGGER.test(s) ? `'${s}` : s;
}

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  const s = neutraliseFormula(
    Array.isArray(value) ? value.map(String).join(",") : String(value),
  );
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function rowsToCsv(
  rows: Record<string, unknown>[],
  columns: string[],
): string {
  const header = columns.map(csvCell).join(",");
  const body = rows
    .map((r) => columns.map((c) => csvCell(r[c])).join(","))
    .join("\n");
  return rows.length === 0 ? header + "\n" : header + "\n" + body + "\n";
}
