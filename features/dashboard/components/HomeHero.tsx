import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format/money";
import { CLIMATE_LABEL, type HeroModel } from "../lib/home-hero";
import type { SpendingClimate } from "../queries";

type Props = {
  currency: string;
  locale: string;
  hero: HeroModel;
  climate: SpendingClimate;
  fixedPaise: number;
  variablePaise: number;
};

const CLIMATE_TONE: Record<SpendingClimate, string> = {
  surplus: "bg-(--success)/25 text-(--success-fg)",
  steady: "bg-(--surface-2) text-(--muted)",
  brisk: "bg-(--accent)/25 text-(--text)",
  tight: "bg-(--warning)/30 text-(--warning-fg)",
};

/**
 * The one number the app exists to show. Free cash leads; everything under
 * it (a per-day figure and a three-part bar) explains it without adding a
 * second thing to read. Replaces the old Free cash / Remaining / Burn rate /
 * Income allocation cards, which showed the same money from four angles.
 */
export function HomeHero({
  currency,
  locale,
  hero,
  climate,
  fixedPaise,
  variablePaise,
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
          {over ? "Over this month by" : "Free cash this month"}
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
          over ? "text-(--warning-fg)" : "text-(--text)",
        )}
      >
        {money(Math.abs(free))}
      </p>

      <p className="text-base leading-snug text-(--text)">
        {hero.safePerDayPaise !== null ? (
          <>
            Safe to spend about{" "}
            <b className="pb-amount pb-num">
              {money(hero.safePerDayPaise)}
            </b>{" "}
            a day for the next {hero.daysLeft}{" "}
            {hero.daysLeft === 1 ? "day" : "days"}.
          </>
        ) : (
          <>You&rsquo;ve used this month&rsquo;s free cash. Bills are still covered by your income.</>
        )}
      </p>

      <div
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={`This month's money: ${money(fixedPaise)} promised to bills, ${money(variablePaise)} spent, ${money(Math.abs(free))} ${over ? "over" : "free"}.`}
      >
        <span className="bg-(--series-fixed)" style={{ width: `${hero.bar.fixedPct}%` }} />
        <span className="bg-(--series-variable)" style={{ width: `${hero.bar.spentPct}%` }} />
        <span className="bg-(--series-free)" style={{ width: `${hero.bar.freePct}%` }} />
      </div>

      <dl className="grid grid-cols-3 gap-2 text-sm">
        {[
          { label: "Promised", value: fixedPaise, dot: "bg-(--series-fixed)" },
          { label: "Spent", value: variablePaise, dot: "bg-(--series-variable)" },
          {
            label: splitLabel,
            value: Math.abs(free),
            dot: over
              ? "border border-(--warning-fg) bg-transparent"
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
    </Card>
  );
}
