import Link from "next/link";
import { ChevronRight, CreditCard } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { cardsGlance } from "../lib/view";
import { fetchCards } from "../queries";

/** Home: money already spent on cards that hasn't left the bank yet. */
export async function CardsGlance() {
  const data = await fetchCards();
  const g = cardsGlance(data);
  if (!g) return null;
  const money = (p: number) => formatCurrency(p, data.currency, data.locale);
  const n = g.next;
  const when = n
    ? n.daysToDue < 0
      ? "overdue"
      : n.daysToDue === 0
        ? "due today"
        : `due ${new Intl.DateTimeFormat(data.locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(n.dueOn)}`
    : null;
  return (
    <Card padding="none" className="overflow-hidden">
      <Link
        href="/cards"
        className="flex min-h-11 items-center gap-3 px-4 py-3 transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
      >
        <CreditCard className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-(--text)">
            <span className="pb-amount pb-num font-medium">{money(g.totalPaise)}</span> on cards, still to pay
          </span>
          <span
            className={cn(
              "block text-xs",
              n && n.daysToDue < 0 ? "text-(--danger-text)" : n && n.daysToDue <= 3 ? "text-(--warning-text)" : "text-(--muted)",
            )}
          >
            {n ? `${n.name} ${money(n.amountPaise)} ${when}` : "No bill to pay yet"}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
      </Link>
    </Card>
  );
}
