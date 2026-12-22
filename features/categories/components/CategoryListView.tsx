"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/layout/PageHeader";
import type { CategoryType } from "@/db/models/Category";
import type { PlainCategory } from "@/db/repositories/categories";
import { CATEGORY_PALETTE } from "@/lib/theme/palette";
import { fetchCategoryOverview } from "../actions";
import { buildSection, leastUsedColor } from "../lib/overview";
import type { CategoryOverview } from "../queries";
import { CategorySection } from "./CategorySection";

// The sheet and dialog are closed on first paint; loading them as their own
// chunks keeps the form stack (react-hook-form, zod, Radix Select) out of
// this page's entry scripts.
const CategoryForm = dynamic(() => import("./CategoryForm").then((m) => m.CategoryForm), {
  ssr: false,
});
const DeleteCategoryDialog = dynamic(
  () => import("./DeleteCategoryDialog").then((m) => m.DeleteCategoryDialog),
  { ssr: false },
);

const PALETTE = CATEGORY_PALETTE.map((p) => p.hex);

export function CategoryListView({ initial }: { initial: CategoryOverview }) {
  const [editing, setEditing] = useState<PlainCategory | null>(null);
  const [creating, setCreating] = useState<CategoryType | null>(null);
  const [deleting, setDeleting] = useState<PlainCategory | null>(null);

  const { data = initial } = useQuery({
    queryKey: ["categories", "overview"],
    queryFn: () => fetchCategoryOverview(),
    initialData: initial,
  });
  const { categories, stats, currency, locale } = data;

  const spending = useMemo(() => buildSection(categories, stats, "Variable"), [categories, stats]);
  const bills = useMemo(() => buildSection(categories, stats, "Fixed"), [categories, stats]);
  const defaultColor = useMemo(
    () => leastUsedColor(PALETTE, categories.map((c) => c.color)),
    [categories],
  );

  const addButton = (type: CategoryType, label: string) => (
    <Button variant="outline" size="sm" onClick={() => setCreating(type)}>
      <Plus className="h-4 w-4" aria-hidden /> {label}
    </Button>
  );

  return (
    <div className="flex flex-col gap-8 pb-20">
      <PageHeader
        title="Categories"
        description="Spending categories sort what you log day to day. Bill categories group the payments you've committed to."
        action={
          <Button onClick={() => setCreating("Variable")}>
            <Plus className="h-4 w-4" aria-hidden /> New
          </Button>
        }
      />

      <CategorySection
        id="spending-categories"
        title="Spending"
        totalLabel="this month"
        section={spending}
        currency={currency}
        locale={locale}
        onOpen={setEditing}
        empty={
          <EmptyState
            size="sm"
            title="No spending categories yet"
            description="Add one for each kind of thing you buy, like food, fuel or shopping."
            action={addButton("Variable", "Add a spending category")}
          />
        }
      />

      <CategorySection
        id="bill-categories"
        title="Bills"
        totalLabel="a month on average"
        section={bills}
        currency={currency}
        locale={locale}
        onOpen={setEditing}
        empty={
          <EmptyState
            size="sm"
            title="No bill categories yet"
            description="Add one for each kind of regular payment, like rent, EMIs or insurance."
            action={addButton("Fixed", "Add a bill category")}
          />
        }
      />

      <CategoryForm
        open={creating !== null}
        onOpenChange={(open) => !open && setCreating(null)}
        defaultColor={defaultColor}
        defaultType={creating ?? "Variable"}
      />
      <CategoryForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        defaultColor={defaultColor}
        onDelete={(c) => {
          setEditing(null);
          setDeleting(c);
        }}
        {...(editing ? { category: editing, stat: stats[editing.id] } : {})}
      />
      {deleting ? (
        <DeleteCategoryDialog
          category={deleting}
          stat={stats[deleting.id]}
          all={categories}
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
