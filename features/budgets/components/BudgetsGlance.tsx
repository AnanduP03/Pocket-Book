import Link from "next/link";
import { Card } from "@/components/ui/card";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { HomeSection } from "@/features/dashboard/components/HomeSection";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { fetchBudgets } from "../queries";
import { BudgetBar, budgetCaption } from "./BudgetBar";

const SHOWN = 3;

/** Home: the budgets that most need a look. Renders nothing when the user
 *  has no budgets, so Home stays as it was for them. */
export async function BudgetsGlance() {
  const data = await fetchBudgets();
  if (data.rows.length === 0) return null;
  const money = (p: number) => formatCurrency(p, data.currency, data.locale);
  const byId = new Map(data.categories.map((c) => [c.id, c] as const));

  return (
    <HomeSection title="Budgets" link={{ href: "/budgets", label: "All budgets" }}>
      <Card padding="none" className="overflow-hidden">
        <ul className="divide-y divide-(--border)">
          {data.rows.slice(0, SHOWN).map((r) => {
            const cat = byId.get(r.categoryId);
            return (
              <li key={r.categoryId}>
                <Link
                  href="/budgets"
                  className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
                >
                  <span className="flex items-center gap-2 text-sm">
                    {cat ? <CategoryIcon name={cat.icon} color={cat.color} size="sm" /> : null}
                    <span className="min-w-0 flex-1 truncate font-medium text-(--text)">
                      {cat?.name ?? "Category"}
                      {r.status.period === "year" ? (
                        <span className="font-normal text-(--muted)"> · yearly</span>
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        "pb-num shrink-0",
                        r.status.state === "over" ? "text-(--danger-text)" : "text-(--muted)",
                      )}
                    >
                      {budgetCaption(r.status.remainingPaise, r.status.state, money)}
                    </span>
                  </span>
                  <BudgetBar
                    usedRatio={r.status.usedRatio}
                    elapsedRatio={r.status.elapsedRatio}
                    state={r.status.state}
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
    </HomeSection>
  );
}
