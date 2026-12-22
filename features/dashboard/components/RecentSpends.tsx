import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format/money";
import { formatDateRelative } from "@/lib/format/date";
import type { PlainVariable } from "@/db/repositories/variable";
import type { PlainCategory } from "@/db/repositories/categories";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { HomeSection } from "./HomeSection";

type Props = {
  spends: PlainVariable[];
  categories: Pick<PlainCategory, "id" | "name" | "icon" | "color">[];
  locale: string;
  /** The user's day, so "Today" / "Yesterday" follow their time zone. */
  today: Date;
};

/** The last few logged spends, so a just-logged entry is visibly there. */
export function RecentSpends({ spends, categories, locale, today }: Props) {
  if (spends.length === 0) return null;
  const byId = new Map(categories.map((c) => [c.id, c]));
  return (
    <HomeSection title="Recent spending" link={{ href: "/variable", label: "All spending" }}>
      <Card padding="none" className="overflow-hidden">
        <ul className="divide-y divide-(--border)">
          {spends.map((s) => {
            const c = byId.get(s.categoryId);
            return (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                {c ? (
                  <CategoryIcon name={c.icon} color={c.color} size="md" />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-(--text)">
                    {s.note || c?.name || "Expense"}
                  </p>
                  <p className="truncate text-xs text-(--muted)">
                    {s.note && c ? `${c.name} · ` : ""}
                    {formatDateRelative(new Date(s.date), locale, today)}
                  </p>
                </div>
                <span className="pb-amount pb-num text-sm font-medium text-(--text)">
                  {formatCurrency(s.amountPaise, s.currency, locale)}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
    </HomeSection>
  );
}
