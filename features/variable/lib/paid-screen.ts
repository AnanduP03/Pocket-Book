/**
 * Logging from an iPhone Shortcut: turn the text of a UPI app's "paid" screen
 * (read by the phone, so there are no word positions here) into an amount, a
 * payee and a suggested category. Pure. The Shortcut always asks before
 * saving, so an unsure reading is left blank instead of guessed.
 */
import {
  FAILED_WORDS,
  PENDING_WORDS,
  cleanPayee,
  isLabelLine,
  parseDate,
  type RowStatus,
} from "./import/parse";
import { matchExisting, normalizePayee, type ExistingExpense } from "./import/dedupe";
import { buildCategoryIndex, predictCategory } from "./predict-category";

export type PaidScreen = {
  /** False for any other screen: nothing is read from it. */
  isPayment: boolean;
  amountPaise: number | null;
  payee: string | null;
  /** YYYY-MM-DD; today when the screen doesn't say. */
  date: string;
  status: RowStatus;
  moneyIn: boolean;
};

const PAYMENT_WORDS =
  /\b(paid|sent to|payment|transaction id|upi|transferred|received from|money received|debited)\b/i;
const MONEY_IN = /\b(received from|money received|credited to you)\b/i;
const MONEY_OUT = /\b(paid to|paid|sent to|debited)\b/i;
const NOT_THE_AMOUNT = /\b(cashback|balance|rewards?|won|earned|offers?|off|save|limit|loan|fee)\b/i;
/** Any currency sign: iPhones read ₹ as ₴ and the like. */
const MARKED = /(?:\p{Sc}|\bRs\.?|\bINR)\s*(\d[\d,]*(?:\.\d{1,2})?)(?![\d.])/iu;
const MARK_ALONE = /^(\p{Sc}|Rs\.?|INR)$/iu;
const CLOCK = /^\d{1,2}[:.]\d\d(\s*[ap]m)?$/i;
/** A line that is only a number, perhaps with a ₹ misread as a letter. */
const BARE = /^[%&FRXxzt]?\s?(\d[\d,]*(?:\.\d{1,2})?)$/;
const TO_LINE =
  /^(?:\S*\d\s+)?(?:paid to|money sent to|sent to|payment to|paying|transferred to|to)\s*[:\s]\s*(.+)$/i;
const DAY_MS = 86_400_000;
/** One crore, as in the API: anything above is a misread or an id. */
const MAX_PAISE = 1_000_000_000;

/** "1,250.50" in rupees to paise; null when it isn't a positive amount. */
export function rupeesToPaise(text: string): number | null {
  const s = text.replace(/[₹,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  const paise = Math.round(Number(s) * 100);
  return paise > 0 && paise <= MAX_PAISE ? paise : null;
}

/** Paise as the plain rupee number the Shortcut's amount box starts with. */
export function paiseToRupees(paise: number | null): string {
  if (paise === null) return "";
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

/**
 * Where the status bar's battery level is, or -1. Charging, its bolt reads as
 * another digit ("48⚡" becomes 484), so go by place and not by size.
 */
function batteryLine(lines: readonly string[]): number {
  const clock = lines.slice(0, 3).findIndex((l) => CLOCK.test(l));
  const end = clock < 0 ? 1 : clock + 4;
  return lines.findIndex((l, i) => i > clock && i < end && /^\d{1,4}$/.test(l));
}

/**
 * What the Shortcut's number box opens with. It fails on empty text, so an
 * unread amount is "0", which saving refuses until it's changed.
 */
export function startingAmount(paise: number | null): string {
  return paiseToRupees(paise) || "0";
}

function readAmount(lines: readonly string[]): number | null {
  const battery = batteryLine(lines);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (NOT_THE_AMOUNT.test(line)) continue;
    // The ₹ sometimes lands on a line of its own.
    const text = MARK_ALONE.test(line) ? `${line} ${lines[i + 1] ?? ""}` : line;
    const m = MARKED.exec(text);
    const paise = m ? rupeesToPaise(m[1]!) : null;
    if (paise !== null) return paise;
  }
  for (let i = 0; i < lines.length; i++) {
    const digits = BARE.exec(lines[i]!)?.[1];
    if (!digits || i === battery) continue;
    const plain = !/[.,]/.test(digits);
    // Years, ids, and other small numbers in the status bar.
    if (plain && (digits.length > 6 || /^(19|20)\d\d$/.test(digits))) continue;
    if (plain && i < 3 && Number(digits) <= 100) continue;
    const paise = rupeesToPaise(digits);
    if (paise !== null) return paise;
  }
  return null;
}

/** A person or shop, not a UPI ID, phone number or "your account". */
function asName(text: string): string | null {
  if (/@/.test(text) || /\d{6,}/.test(text.replace(/\s/g, "")) || /^your\b/i.test(text)) return null;
  return cleanPayee(text);
}

function readPayee(lines: readonly string[]): string | null {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const inline = TO_LINE.exec(line);
    const name = inline ? asName(inline[1]!) : null;
    if (name) return name;
    if (/\bto\b/i.test(line) && isLabelLine(line)) {
      for (const next of lines.slice(i + 1, i + 3)) {
        const below = MARKED.test(next) ? null : asName(next);
        if (below) return below;
      }
    }
  }
  for (let i = 0; i < lines.length; i++) {
    const m = /^banking name\s*:?\s*(.*)$/i.exec(lines[i]!);
    // GPay has the name on the same line, BHIM on the next one.
    const name = m ? asName(m[1] || (lines[i + 1] ?? "")) : null;
    if (name) return name;
  }
  return null;
}

function readDate(lines: readonly string[], today: Date): string {
  const fallback = today.toISOString().slice(0, 10);
  for (const line of lines) {
    // A year or a time next to it, so "24 Mart" isn't the 24th of March.
    if (!/\b(19|20)\d\d\b|\d:\d\d|\btoday\b|\byesterday\b/i.test(line)) continue;
    // BHIM writes "1st Jan 27, 12:06".
    const full = line.replace(/(\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9})\s+(\d\d),/i, "$1 20$2,");
    const date = parseDate(full, { today });
    if (!date) continue;
    const age = today.getTime() - Date.parse(`${date}T00:00:00Z`);
    return age >= 0 && age <= 365 * DAY_MS ? date : fallback;
  }
  return fallback;
}

export function readPaidScreen(text: string, today: Date): PaidScreen {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const all = lines.join("\n");
  const blank: PaidScreen = {
    isPayment: false,
    amountPaise: null,
    payee: null,
    date: today.toISOString().slice(0, 10),
    status: "ok",
    moneyIn: false,
  };
  const toSomeone = lines.some((l) => /^to\b/i.test(l)) && MARKED.test(all);
  if (!PAYMENT_WORDS.test(all) && !toSomeone) return blank;
  return {
    isPayment: true,
    amountPaise: readAmount(lines),
    payee: readPayee(lines),
    date: readDate(lines, today),
    status: FAILED_WORDS.test(all) ? "failed" : PENDING_WORDS.test(all) ? "pending" : "ok",
    moneyIn: MONEY_IN.test(all) && !MONEY_OUT.test(all),
  };
}

// ----------------------------------------------------------- categories

export type PastExpense = { note: string | null; payee: string | null; categoryId: string };

/**
 * The category this payee usually gets: the same payee's own history first,
 * then words shared with other notes and payees. Null when there's no signal.
 */
export function suggestCategory(
  payee: string | null,
  history: readonly PastExpense[],
  valid: ReadonlySet<string>,
): string | null {
  const key = normalizePayee(payee);
  if (!key) return null;
  const counts = new Map<string, number>();
  for (const h of history) {
    if (!valid.has(h.categoryId)) continue;
    if (normalizePayee(h.payee) !== key && normalizePayee(h.note) !== key) continue;
    counts.set(h.categoryId, (counts.get(h.categoryId) ?? 0) + 1);
  }
  // History is newest first and sort is stable, so a tie goes to the latest.
  const own = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (own) return own[0];
  return predictCategory(payee, buildCategoryIndex(history.map(historyText)), new Set(valid));
}

/** A past expense's words: what was typed plus who was paid. */
export function historyText(h: PastExpense): { note: string; categoryId: string } {
  return { note: [h.note, h.payee].filter(Boolean).join(" "), categoryId: h.categoryId };
}

const MARK = "✓ ";

/**
 * Names for the Shortcut's list. iPhone lists can't open with a row already
 * chosen, so the suggestion goes first with a tick; the rest by use.
 */
export function categoryChoices(
  categories: readonly { id: string; name: string }[],
  suggestedId: string | null,
  history: readonly { categoryId: string }[],
): string[] {
  const uses = new Map<string, number>();
  for (const h of history) uses.set(h.categoryId, (uses.get(h.categoryId) ?? 0) + 1);
  const rest = categories
    .filter((c) => c.id !== suggestedId)
    .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  const suggested = categories.find((c) => c.id === suggestedId);
  return [...(suggested ? [MARK + suggested.name] : []), ...rest.map((c) => c.name)];
}

/** The category for a picked or typed name, tick or not, any case. */
export function categoryByName<T extends { name: string }>(
  categories: readonly T[],
  name: string,
): T | null {
  const key = (s: string) => s.replace(/^✓/, "").trim().toLowerCase();
  return categories.find((c) => key(c.name) === key(name)) ?? null;
}

// -------------------------------------------------------------- wording

/** Is this payment already in Pocketbook (same amount, within a day)? */
export function alreadyLogged(screen: PaidScreen, existing: readonly ExistingExpense[]): boolean {
  if (screen.amountPaise === null) return false;
  const row = { id: "screen", date: screen.date, amountPaise: screen.amountPaise, payee: screen.payee };
  const sameDay = existing.filter((e) => e.date === screen.date);
  return matchExisting([row], sameDay)[0]!.kind !== "new";
}

/** The question above the amount box, which also carries any warning. */
export function amountQuestion(screen: PaidScreen, today: Date, logged: boolean): string {
  if (!screen.isPayment) return "How much did you spend?";
  const who = screen.payee ? ` to ${screen.payee}` : "";
  if (screen.status === "failed") return `This payment${who} looks failed. Log it anyway?`;
  if (screen.moneyIn) return "This looks like money you received. Log it as spending anyway?";
  if (logged) return `A payment of this amount is already logged for that day. Log this one${who} too?`;
  if (screen.status === "pending") return `This payment${who} is still pending. How much was it?`;
  const day =
    screen.date === today.toISOString().slice(0, 10)
      ? ""
      : ` on ${new Date(`${screen.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;
  if (!screen.payee && !day) return "How much did you pay?";
  return `Paid${who}${day}. ${screen.amountPaise === null ? "How much was it?" : "Is the amount right?"}`;
}
