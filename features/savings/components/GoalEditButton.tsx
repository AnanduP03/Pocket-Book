"use client";

import { useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GoalEditor } from "./GoalEditor";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

type Props = {
  /** The goal to edit, or null to create a new one. */
  goal: PlainNamedSavingsGoal | null;
  allGoals: PlainNamedSavingsGoal[];
  currency: string;
  locale: string;
  /** Visual treatment of the trigger. */
  variant?: "primary" | "outline" | "ghost";
  size?: "default" | "sm";
  label?: string;
};

/**
 * The single entry point to the goal editor. Renders a trigger button (Add on
 * the overview, Edit on the detail screen) and hosts the editor sheet, so the
 * sheet-open logic isn't duplicated across screens.
 */
export function GoalEditButton({
  goal,
  allGoals,
  currency,
  locale,
  variant = "primary",
  size = "default",
  label,
}: Props) {
  const [open, setOpen] = useState(false);
  const isNew = goal === null;
  const text = label ?? (isNew ? "Add goal" : "Edit");

  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
        {isNew ? (
          <Plus className="h-4 w-4" aria-hidden />
        ) : (
          <Pencil className="h-4 w-4" aria-hidden />
        )}
        {text}
      </Button>
      <GoalEditor
        open={open}
        onOpenChange={setOpen}
        goal={goal}
        allGoals={allGoals}
        currency={currency}
        locale={locale}
      />
    </>
  );
}
