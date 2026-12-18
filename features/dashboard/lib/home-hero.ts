import type { SpendingClimate } from "../queries";

export type HeroInput = {
  incomePaise: number;
  fixedPaise: number;
  variablePaise: number;
  daysInMonth: number;
  /** 1-based day of the month, today included. */
  daysElapsed: number;
};

export type HeroModel = {
  freeCashPaise: number;
  /** null when there is nothing safe to spend (no free cash left). */
  safePerDayPaise: number | null;
  /** Days left in the month, today included (always ≥ 1). */
  daysLeft: number;
  /** Share of the bar, in percent, one decimal. They sum to ~100. */
  bar: { fixedPct: number; spentPct: number; freePct: number };
  state: "no-income" | "over" | "ok";
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Numbers behind the Home hero. Free cash already nets out this month's
 * fixed commitments, so spreading it over the days left (today included)
 * gives a calm "you can spend about X a day". The bar is sized against
 * max(income, fixed + variable) so an overspent month still draws sanely.
 */
export function homeHero(input: HeroInput): HeroModel {
  const { incomePaise, fixedPaise, variablePaise, daysInMonth, daysElapsed } =
    input;
  const freeCashPaise = incomePaise - fixedPaise - variablePaise;
  const daysLeft = Math.max(1, daysInMonth - daysElapsed + 1);
  const safePerDayPaise =
    freeCashPaise > 0 ? Math.floor(freeCashPaise / daysLeft) : null;

  const out = fixedPaise + variablePaise;
  const total = Math.max(incomePaise, out);
  const bar =
    total <= 0
      ? { fixedPct: 0, spentPct: 0, freePct: 0 }
      : {
          fixedPct: round1((fixedPaise / total) * 100),
          spentPct: round1((variablePaise / total) * 100),
          freePct: round1((Math.max(0, freeCashPaise) / total) * 100),
        };

  const state: HeroModel["state"] =
    incomePaise <= 0 ? "no-income" : freeCashPaise < 0 ? "over" : "ok";
  return { freeCashPaise, safePerDayPaise, daysLeft, bar, state };
}

export const CLIMATE_LABEL: Record<SpendingClimate, string> = {
  surplus: "Room to spare",
  steady: "Steady",
  brisk: "A little brisk",
  tight: "Tight",
};
