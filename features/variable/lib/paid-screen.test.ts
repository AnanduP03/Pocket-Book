import { describe, expect, it } from "vitest";
import {
  alreadyLogged,
  amountQuestion,
  categoryByName,
  categoryChoices,
  paiseToRupees,
  readPaidScreen,
  rupeesToPaise,
  startingAmount,
  suggestCategory,
} from "./paid-screen";

// Made-up names; layouts follow the GPay and BHIM "paid" screens.
const today = new Date("2027-01-01T00:00:00Z");
const read = (...lines: string[]) => readPaidScreen(lines.join("\n"), today);

describe("readPaidScreen", () => {
  it("reads a GPay screen", () => {
    expect(
      read("5:12", "87", "To RAVI STORES", "₹1,250", "Completed", "1 Jan 2027, 5:12 pm", "HDFC Bank 1234", "UPI transaction ID", "700112345678", "To: RAVI STORES", "ravi@okaxis", "From: A PERSON (HDFC Bank)"),
    ).toEqual({ isPayment: true, amountPaise: 125000, payee: "RAVI STORES", date: "2027-01-01", status: "ok", moneyIn: false });
  });

  it("reads a BHIM screen with the name under its label", () => {
    expect(read("9:41", "Payment Successful", "₹ 80.50", "Paid to", "Meena Tea Shop", "meena@upi", "31/12/2026 09:40 PM")).toMatchObject({
      amountPaise: 8050, payee: "Meena Tea Shop", date: "2026-12-31", status: "ok",
    });
  });

  // As an iPhone read a real BHIM screen while charging; name, amount and id changed.
  const bhim = (battery: string, amount: string, when = "1st Jan 27, 12:06") =>
    read("9:54", battery, "BHIM - Bharat's Own Payments App", "• Paid", amount, "Banking Name", "LunchPoint", "Transaction ID", "120600001111", "Date & Time", when, "pm", "More details", "Split this", "expense", "Share", "screenshot", "UPI Help", "BHIM", "POWERED BY", "UPI", "UNIFIED PAYMENTS INTERFACE", "Home");

  it("reads a BHIM receipt when the ₹ is misread and the battery is charging", () => {
    expect(bhim("484", "₴145.00")).toEqual({
      isPayment: true, amountPaise: 14500, payee: "LunchPoint", date: "2027-01-01", status: "ok", moneyIn: false,
    });
    expect(bhim("1004", "₹145.00").amountPaise).toBe(14500);
  });

  it("never takes a charging battery for the amount, even with no ₹ at all", () => {
    expect(bhim("484", "145.00").amountPaise).toBe(14500);
    expect(bhim("484", "unreadable").amountPaise).toBeNull();
    expect(read("484", "Paid to Ravi").amountPaise).toBeNull();
    expect(read("9:54", "484", "250", "Paid to Ravi").amountPaise).toBe(25000);
  });

  it("reads BHIM's two digit year", () => {
    expect(bhim("48", "₹145.00", "30th Dec 26, 12:06").date).toBe("2026-12-30");
    expect(bhim("48", "₹145.00", "5th Mar 26, 12:06").date).toBe("2026-03-05");
  });

  it("copes with a ₹ on its own line or lost", () => {
    expect(read("₹", "250", "Paid to Ravi").amountPaise).toBe(25000);
    expect(read("9:41", "87", "Paid to Ravi", "250", "Completed").amountPaise).toBe(25000);
  });

  it("leaves the amount blank instead of using a battery level, id, year or cashback", () => {
    expect(read("9:41", "87", "Paid to Ravi", "700112345678", "2027", "You won ₹5 cashback").amountPaise).toBeNull();
  });

  it("never takes a UPI ID or phone number as the payee", () => {
    expect(read("₹50", "Paid to ravi@okaxis").payee).toBeNull();
    expect(read("₹50", "To +91 98765 43210", "Banking name: RAVI K").payee).toBe("RAVI K");
  });

  it("notices failed payments and money in", () => {
    expect(read("₹50", "To Ravi", "Payment failed").status).toBe("failed");
    expect(read("₹50", "Received from Ravi").moneyIn).toBe(true);
  });

  it("reads nothing from any other screen", () => {
    expect(read("9:41", "Photos", "Calendar", "1", "₹999 offer")).toMatchObject({ isPayment: false, amountPaise: null, payee: null, date: "2027-01-01" });
  });

  it("uses today for a date that can't be right", () => {
    expect(read("₹50", "Paid to Ravi", "1 Jan 2031, 5:12 pm").date).toBe("2027-01-01");
    expect(read("₹50", "Paid to 24 Mart").date).toBe("2027-01-01");
  });
});

describe("amounts", () => {
  it("converts both ways", () => {
    expect(rupeesToPaise("₹1,250.50")).toBe(125050);
    expect(rupeesToPaise("0")).toBeNull();
    expect(rupeesToPaise("-5")).toBeNull();
    expect(rupeesToPaise("abc")).toBeNull();
    expect(paiseToRupees(25000)).toBe("250");
    expect(paiseToRupees(8050)).toBe("80.50");
    expect(paiseToRupees(null)).toBe("");
  });
});

describe("startingAmount", () => {
  it("is always a number, and an unread one can't be saved as it is", () => {
    expect(startingAmount(8050)).toBe("80.50");
    expect(startingAmount(null)).toBe("0");
    expect(rupeesToPaise(startingAmount(null))).toBeNull();
    expect(rupeesToPaise("0250")).toBe(25000);
  });

  it("asks for the amount when it wasn't read", () => {
    const screen = read("Paid to Ravi");
    expect(amountQuestion(screen, today, false)).toBe("Paid to Ravi. How much was it?");
  });
});

describe("suggestCategory", () => {
  const valid = new Set(["food", "travel"]);
  const past = (note: string | null, payee: string | null, categoryId: string) => ({ note, payee, categoryId });

  it("remembers the payee even when a label was typed", () => {
    expect(suggestCategory("RAVI STORES", [past("Lunch", "Ravi Stores", "food")], valid)).toBe("food");
  });
  it("takes the payee's most used category, then the latest", () => {
    const h = [past(null, "Ravi", "travel"), past(null, "Ravi", "food"), past(null, "Ravi", "food")];
    expect(suggestCategory("Ravi", h, valid)).toBe("food");
    expect(suggestCategory("Ravi", h.slice(0, 2), valid)).toBe("travel");
  });
  it("falls back to shared words, and to nothing", () => {
    expect(suggestCategory("Uber India", [past("uber to office", null, "travel")], valid)).toBe("travel");
    expect(suggestCategory("Someone New", [past("lunch", "Ravi", "food")], valid)).toBeNull();
    expect(suggestCategory("Ravi", [past(null, "Ravi", "deleted")], valid)).toBeNull();
  });
});

describe("categories in the list", () => {
  const cats = [{ id: "a", name: "Fun" }, { id: "b", name: "Food" }, { id: "c", name: "Travel" }];
  it("puts the suggestion first with a tick, then the most used", () => {
    expect(categoryChoices(cats, "b", [{ categoryId: "c" }])).toEqual(["✓ Food", "Travel", "Fun"]);
    expect(categoryChoices(cats, null, [])).toEqual(["Food", "Fun", "Travel"]);
  });
  it("finds the picked one again", () => {
    expect(categoryByName(cats, "✓ Food")?.id).toBe("b");
    expect(categoryByName(cats, " food ")?.id).toBe("b");
    expect(categoryByName(cats, "Nope")).toBeNull();
  });
});

describe("amountQuestion", () => {
  const ok = read("₹50", "Paid to Ravi");
  const existing = [{ id: "1", date: "2027-01-01", amountPaise: 5000, note: null, clientId: null }];
  it("names the payee, and the day when it isn't today", () => {
    expect(amountQuestion(ok, today, false)).toBe("Paid to Ravi. Is the amount right?");
    expect(amountQuestion({ ...ok, date: "2026-12-30" }, today, false)).toBe("Paid to Ravi on 30 Dec 2026. Is the amount right?");
  });
  it("warns about repeats and failures", () => {
    expect(alreadyLogged(ok, existing)).toBe(true);
    expect(alreadyLogged({ ...ok, date: "2026-12-31" }, existing)).toBe(false);
    expect(amountQuestion(ok, today, true)).toContain("already logged");
    expect(amountQuestion({ ...ok, status: "failed" }, today, false)).toContain("looks failed");
  });
  it("just asks on any other screen", () => {
    expect(amountQuestion(read("Photos"), today, false)).toBe("How much did you spend?");
  });
});
