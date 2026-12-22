import Link from "next/link";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format/money";
import type { UpcomingBill } from "../lib/upcoming-bills";

type Props = {
  bills: UpcomingBill[];
  currency: string;
  locale: string;
};

const monthFmt = (locale: string) =>
  new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });

/** The next few bill renewals, so "what's due soon" is visible without
 *  opening Bills. Renders nothing when no bill renews in the next 30 days. */
export function UpcomingBills({ bills, currency, locale }: Props) {
  if (bills.length === 0) return null;
  const fmt = monthFmt(locale);
  return (
    <section aria-label="Coming up" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="font-medium eyebrow text-(--muted)">
          Coming up
        </h2>
        <Link
          href="/fixed"
          className="-my-3 -mr-2 inline-flex min-h-11 items-center px-2 text-xs text-(--accent-text) underline-offset-2 hover:underline"
        >
          All bills
        </Link>
      </div>
      <Card padding="none" className="overflow-hidden">
        <ul className="divide-y divide-(--border)">
          {bills.map((b) => {
            const due = new Date(b.dueDate);
            return (
              <li key={b.id} className="flex items-center gap-3 px-4 py-3">
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-tile bg-(--surface-2) leading-none"
                >
                  <span className="text-caption uppercase text-(--muted)">
                    {fmt.format(due)}
                  </span>
                  <span className="pb-num text-sm font-medium text-(--text)">
                    {due.getUTCDate()}
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-(--text)">{b.name}</p>
                  <p className="text-xs text-(--muted)">
                    {b.daysAway === 1 ? "Tomorrow" : `In ${b.daysAway} days`}
                  </p>
                </div>
                <span className="pb-amount pb-num text-sm font-medium text-(--text)">
                  {formatCurrency(b.amountPaise, currency, locale)}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
