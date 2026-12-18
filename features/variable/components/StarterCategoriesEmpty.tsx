"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { seedStarterCategoriesAction } from "@/features/categories/actions";

/**
 * Quick-log empty state: one tap seeds the starter categories (idempotent
 * server action), or jump to /categories to make your own.
 */
export function StarterCategoriesEmpty({
  hasAnyCategory,
  onNavigate,
}: {
  /** The user has categories, just none of type Variable. */
  hasAnyCategory: boolean;
  /** Called before following the /categories link (e.g. close the sheet). */
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [seeding, startSeeding] = useTransition();

  function addStarterCategories() {
    startSeeding(async () => {
      const res = await seedStarterCategoriesAction().catch(() => null);
      if (!res || !res.ok) {
        toast.error(res?.error.message ?? "Couldn't add categories — try again");
        return;
      }
      toast.success(
        res.data.added > 0 ? "Starter categories added" : "You already have categories",
      );
      // Categories come from the server-rendered app shell; refresh it.
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-dashed border-(--border) bg-(--surface) p-4 text-sm text-(--muted)">
      <p>
        {hasAnyCategory
          ? "Add a Variable category to start quick-logging expenses."
          : "Pick a few categories to start logging — Food, Travel, Health and more."}
      </p>
      {hasAnyCategory ? null : (
        <Button
          type="button"
          onClick={addStarterCategories}
          disabled={seeding}
          className="min-h-11 w-full"
        >
          {seeding ? "Adding…" : "Add starter categories"}
        </Button>
      )}
      <Link
        href="/categories"
        {...(onNavigate ? { onClick: onNavigate } : {})}
        className="inline-flex min-h-11 items-center justify-center text-sm text-(--text) underline underline-offset-2"
      >
        Create your own categories
      </Link>
    </div>
  );
}
