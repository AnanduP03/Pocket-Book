import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format/money";
import { CLIMATE_LABEL, type HeroModel } from "../lib/home-hero";
import type { SpendingClimate } from "../queries";

type Props = {
  /** This month's income: the total the three figures below split. */
  incomePaise: number;
  currency: string;
  locale: string;
  hero: HeroModel;
  climate: SpendingClimate;
  fixedPaise: number;
  variablePaise: number;
  todaySpendPaise: number;
};

const CLIMATE_TONE: Record<SpendingClimate, string> = {
  surplus: "bg-(--success)/25 text-(--success-text)",
  steady: "bg-(--surface-2) text-(--muted)",
  brisk: "bg-(--accent)/25 text-(--text)",
  tight: "bg-(--warning)/30 text-(--warning-text)",
};

/**
 * The one number the app exists to show. Free cash leads; everything under
 * it (a per-day figure and a three-part bar) explains it without adding a
 * second thing to read. Replaces the old Free cash / Remaining / Burn rate /
 * Income allocation cards, which showed the same money from four angles.
 */
/** Today's spend against the safe daily amount: the one comparison the
 *  hero's "safe per day" figure exists for. */
function TodayMeter({
  todayPaise,
  safePaise,
  daysLeft,
  billsCovered,
  money,
}: {
  todayPaise: number;
  safePaise: number | null;
  daysLeft: number;
  /** Income still covers this month's bills (only spending pushed it under). */
  billsCovered: boolean;
  money: (p: number) => string;
}) {
  const pct =
    safePaise && safePaise > 0
      ? Math.min(100, Math.round((todayPaise / safePaise) * 100))
      : todayPaise > 0
        ? 100
        : 0;
  const over = safePaise === null ? todayPaise > 0 : todayPaise > safePaise;
  // Lead with the comparison the meter exists for ("₹X left" / "₹X over"),
  // not "₹7,117 of ₹758", which hides that today is 9× the safe amount.
  const delta = safePaise !== null ? Math.abs(safePaise - todayPaise) : 0;
  return (
    <div className="rounded-input bg-(--bg) p-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-(--text)">
          Today <span className="pb-amount pb-num text-(--muted)">· {money(todayPaise)} spent</span>
        </span>
        {safePaise !== null ? (
          <span
            className={cn(
              "pb-amount pb-num font-medium",
              over ? "text-(--warning-text)" : "text-(--text)",
            )}
          >
            {money(delta)} {over ? "over" : "left"}
          </span>
        ) : null}
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-(--surface-2)"
        role="img"
        aria-label={
          safePaise !== null
            ? `Spent ${money(todayPaise)} today of ${money(safePaise)} safe to spend`
            : `Spent ${money(todayPaise)} today`
        }
      >
        <div
          className={cn(
            "pb-bar h-full rounded-full",
            over ? "bg-(--warning)" : "bg-(--series-free)",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-2 text-caption text-(--muted)">
        {safePaise !== null
          ? `Safe to spend: ${money(safePaise)} a day for the next ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`
          : billsCovered
            ? "Free cash is used up for this month. Your income still covers your bills."
            : "Free cash is used up, and this month’s income doesn’t cover your bills."}
      </p>
    </div>
  );
}

export function HomeHero({
  currency,
  locale,
  hero,
  climate,
  incomePaise,
  fixedPaise,
  variablePaise,
  todaySpendPaise,
}: Props) {
  const money = (p: number) => formatCurrency(p, currency, locale);

  if (hero.state === "no-income") {
    return (
      <Card
        role="region"
        aria-label="Free cash"
        padding="lg"
        dashed
        className="flex flex-col gap-3"
      >
        <h2 className="font-display text-2xl tracking-tight text-(--text)">
          What&rsquo;s free this month?
        </h2>
        <p className="text-sm text-(--muted)">
          Add this month&rsquo;s income and Pocketbook will show what&rsquo;s
          left after your bills and spending, and a daily amount that&rsquo;s
          safe to spend.
        </p>
        <Button asChild size="lg" className="w-fit">
          <Link href="/income">Add income</Link>
        </Button>
      </Card>
    );
  }

  const free = hero.freeCashPaise;
  const over = free < 0;
  // One vocabulary: the headline and the third legend item both say "Free"
  // when there is money left and "Over" when the month is overspent, and
  // both show the same (positive) amount.
  const splitLabel = over ? "Over" : "Free";
  return (
    <Card
      role="region"
      aria-label="Free cash"
      padding="lg"
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-(--muted)">
          {over ? "Over this month by" : "Free cash"}
        </h2>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-semibold",
            CLIMATE_TONE[climate],
          )}
        >
          {CLIMATE_LABEL[climate]}
        </span>
      </div>

      <p
        className={cn(
          "pb-amount pb-num font-display text-5xl leading-none tracking-tight sm:text-6xl",
          over ? "text-(--warning-text)" : "text-(--text)",
        )}
      >
        {money(Math.abs(free))}
      </p>

      <TodayMeter
        todayPaise={todaySpendPaise}
        safePaise={hero.safePerDayPaise}
        daysLeft={hero.daysLeft}
        billsCovered={incomePaise >= fixedPaise}
        money={money}
      />

      <div
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={`This month's money: ${money(fixedPaise)} promised to bills, ${money(variablePaise)} spent, ${money(Math.abs(free))} ${over ? "over" : "free"}.`}
      >
        <span className="pb-bar bg-(--series-fixed)" style={{ width: `${hero.bar.fixedPct}%` }} />
        <span className="pb-bar bg-(--series-variable)" style={{ width: `${hero.bar.spentPct}%` }} />
        <span className="pb-bar bg-(--series-free)" style={{ width: `${hero.bar.freePct}%` }} />
      </div>

      <dl className="grid grid-cols-3 gap-2 text-sm">
        {[
          { label: "Promised", value: fixedPaise, dot: "bg-(--series-fixed)" },
          { label: "Spent", value: variablePaise, dot: "bg-(--series-variable)" },
          {
            label: splitLabel,
            value: Math.abs(free),
            dot: over
              ? "border border-(--warning-text) bg-transparent"
              : "bg-(--series-free)",
          },
        ].map((item) => (
          <div key={item.label}>
            <dt className="flex items-center gap-1.5 text-xs text-(--muted)">
              <span aria-hidden className={cn("h-2 w-2 rounded-full", item.dot)} />
              {item.label}
            </dt>
            <dd className="pb-amount pb-num font-semibold text-(--text)">
              {money(item.value)}
            </dd>
          </div>
        ))}
      </dl>
      {/* The reconciliation the three figures add up to. */}
      <p className="pb-num -mt-1 text-xs text-(--muted)">
        {over
          ? `Income ${money(incomePaise)} − promised − spent = −${money(Math.abs(free))}`
          : `Promised + spent + free = ${money(incomePaise)} income this month`}
      </p>
    </Card>
  );
}
