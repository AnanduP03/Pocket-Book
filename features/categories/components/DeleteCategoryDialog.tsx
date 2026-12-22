"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InlineError } from "@/components/ui/inline-error";
import type { PlainCategory } from "@/db/repositories/categories";
import { deleteCategoryAction, moveAndDeleteCategoryAction } from "../actions";
import { describeUse, isInUse, type CategoryStat } from "../lib/overview";
import { CategoryIcon } from "./CategoryIcon";

type Props = {
  category: PlainCategory | null;
  stat: CategoryStat | undefined;
  /** Every category; the ones of the same type are the move targets. */
  all: PlainCategory[];
  onOpenChange: (open: boolean) => void;
};

/**
 * Deleting a category. An unused one just goes. One in use can't leave
 * entries pointing nowhere, so the dialog asks where they should move,
 * says that past months change too, and moves then deletes in one step.
 */
export function DeleteCategoryDialog({ category, stat, all, onOpenChange }: Props) {
  const queryClient = useQueryClient();
  const [targetId, setTargetId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const inUse = stat !== undefined && isInUse(stat);
  const targets = category ? all.filter((c) => c.type === category.type && c.id !== category.id) : [];
  const kind = category?.type === "Fixed" ? "bill" : "spending";
  const target = targets.find((t) => t.id === targetId);

  const close = (open: boolean) => {
    if (!open) {
      setTargetId("");
      setError(null);
    }
    onOpenChange(open);
  };

  const mutation = useMutation({
    mutationFn: async () => {
      if (!category) throw new Error("No category");
      return inUse
        ? moveAndDeleteCategoryAction(category.id, targetId)
        : deleteCategoryAction(category.id);
    },
    onSuccess: async (res) => {
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
      toast.success(
        inUse && target ? `${category?.name} deleted; its ${describeUse(stat!)} moved to ${target.name}` : `${category?.name} deleted`,
      );
      close(false);
    },
    onError: (err) => setError(err.message),
  });

  if (!category) return null;

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent showClose={false} className="gap-5">
        <div className="flex flex-col gap-1.5">
          <DialogTitle>Delete {category.name}?</DialogTitle>
          <DialogDescription>
            {!inUse
              ? "Nothing uses this category. Deleting it can't be undone."
              : targets.length === 0
                ? `It holds ${describeUse(stat!)}. Add another ${kind} category to move them into, then delete this one.`
                : `It holds ${describeUse(stat!)}. Choose where they go, then it's deleted.`}
          </DialogDescription>
        </div>

        {inUse && targets.length > 0 ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="move-target">Move them to</Label>
            <Select value={targetId} onValueChange={setTargetId}>
              <SelectTrigger id="move-target" className="h-11">
                <SelectValue placeholder={`Pick a ${kind} category`} />
              </SelectTrigger>
              <SelectContent>
                {targets.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    <span className="flex items-center gap-2">
                      <CategoryIcon name={t.icon} color={t.color} size="sm" />
                      {t.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-(--muted)">
              Past months move too, so earlier totals will show them under the new category. A budget set on{" "}
              {category.name} is removed.
            </p>
          </div>
        ) : null}

        {error ? <InlineError message={error} /> : null}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => close(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          {!inUse || targets.length > 0 ? (
            <Button
              type="button"
              variant="danger"
              disabled={mutation.isPending || (inUse && !target)}
              onClick={() => {
                setError(null);
                mutation.mutate();
              }}
            >
              {mutation.isPending ? "Deleting…" : inUse ? "Move and delete" : "Delete"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
