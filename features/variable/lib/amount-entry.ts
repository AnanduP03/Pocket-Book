/**
 * Pure state machine behind the numpad amount entry. The amount is held as
 * the string the user has typed so far ("", "12", "12.5") and converted to
 * integer paise only at the edge, so decimals never go through float math.
 */
export type EntryKey = number | "00" | "." | "back";

const MAX_INT_DIGITS = 8;
const MAX_FRAC_DIGITS = 2;

function appendDigit(s: string, ch: string): string {
  const dot = s.indexOf(".");
  if (dot >= 0) {
    return s.length - dot - 1 >= MAX_FRAC_DIGITS ? s : s + ch;
  }
  const next = s === "0" ? ch : s + ch;
  return next.length > MAX_INT_DIGITS ? s : next;
}

export function pressEntryKey(s: string, key: EntryKey): string {
  if (key === "back") return s.slice(0, -1);
  if (key === ".") {
    if (s.includes(".")) return s;
    return s === "" ? "0." : `${s}.`;
  }
  let out = s;
  for (const ch of key === "00" ? "00" : String(key)) {
    out = appendDigit(out, ch);
  }
  return out;
}

export function entryToPaise(s: string): number {
  const [int = "", frac = ""] = s.split(".");
  const rupees = int === "" ? 0 : Number(int);
  const paise = Number(`${frac}00`.slice(0, 2));
  return rupees * 100 + paise;
}

/** Display string: grouped integer part, fraction exactly as typed. */
export function formatEntry(
  s: string,
  formatInt: (n: number) => string,
): string {
  const [int = "", frac] = s.split(".");
  const head = formatInt(int === "" ? 0 : Number(int));
  return frac === undefined ? head : `${head}.${frac}`;
}

/** The typed string for an existing amount, so editing starts from it:
 *  12000 → "120", 12050 → "120.5", 12005 → "120.05", 0 → "". */
export function paiseToEntry(paise: number): string {
  if (!Number.isFinite(paise) || paise <= 0) return "";
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  if (rest === 0) return String(rupees);
  const frac = String(rest).padStart(2, "0").replace(/0$/, "");
  return `${rupees}.${frac}`;
}
