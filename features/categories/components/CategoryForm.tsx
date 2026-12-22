"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { FormError, FormField } from "@/components/ui/form-field";
import { ColorPicker } from "./ColorPicker";
import { IconPicker } from "./IconPicker";
import { CategoryIcon } from "./CategoryIcon";
import { TypePicker } from "./TypePicker";
import { categoryInputSchema, type CategoryInput } from "../schema";
import { createCategoryAction, updateCategoryAction, type ActionResult } from "../actions";
import { describeUse, isInUse, type CategoryStat } from "../lib/overview";
import { suggestIcon } from "../lib/suggest-icon";
import type { PlainCategory } from "@/db/repositories/categories";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editing this one; omitted to create. */
  category?: PlainCategory;
  /** What the edited category holds: locks its type while in use. */
  stat?: CategoryStat;
  /** A new category's starting colour (the least used so far). */
  defaultColor: string;
  /** Type preselected for a new category (the section it was added from). */
  defaultType?: PlainCategory["type"];
  onDelete?: (c: PlainCategory) => void;
};

const TYPE_HINT = {
  Variable: "Things you log as you spend, like food, fuel or shopping.",
  Fixed: "Regular payments you track on Bills, like rent, EMIs or insurance.",
} as const;

export function CategoryForm({
  open,
  onOpenChange,
  category,
  stat,
  defaultColor,
  defaultType = "Variable",
  onDelete,
}: Props) {
  const editing = Boolean(category);
  const queryClient = useQueryClient();
  // Until the user picks an icon themselves, a new category's icon follows
  // its name ("Fuel" → fuel pump). Editing never changes an icon unasked.
  const [iconPicked, setIconPicked] = useState(false);

  const values: CategoryInput = {
    name: category?.name ?? "",
    icon: category?.icon ?? "ShoppingCart",
    color: category?.color ?? defaultColor,
    type: category?.type ?? defaultType,
  };
  const form = useForm<CategoryInput>({
    resolver: zodResolver(categoryInputSchema),
    defaultValues: values,
    values,
  });

  const icon = useWatch({ control: form.control, name: "icon" });
  const color = useWatch({ control: form.control, name: "color" });
  const type = useWatch({ control: form.control, name: "type" });

  const locked = editing && stat !== undefined && isInUse(stat);
  const kind = type === "Fixed" ? "bill" : "spending";

  const mutation = useMutation<ActionResult<PlainCategory>, Error, CategoryInput>({
    mutationFn: (v) =>
      editing && category ? updateCategoryAction(category.id, v) : createCategoryAction(v),
    onSuccess: async (res) => {
      if (!res.ok) {
        const field = res.error.field === "name" || res.error.field === "type" ? res.error.field : "root";
        form.setError(field, { message: res.error.message });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
      toast.success(editing ? "Changes saved" : `${res.data.name} added`);
      onOpenChange(false);
      setIconPicked(false);
      form.reset();
    },
    onError: (err) => form.setError("root", { message: err.message }),
  });

  const nameField = form.register("name", {
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      if (editing || iconPicked) return;
      const suggested = suggestIcon(e.target.value);
      if (suggested) form.setValue("icon", suggested);
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{editing ? "Edit category" : "New category"}</SheetTitle>
        </SheetHeader>

        <form
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="flex flex-1 flex-col gap-6"
          noValidate
        >
          <FormField>
            <Label htmlFor="category-name">Name</Label>
            <div className="flex items-center gap-3">
              <CategoryIcon name={icon} color={color} size="lg" />
              <Input
                id="category-name"
                autoFocus={!editing}
                autoComplete="off"
                placeholder={type === "Fixed" ? "Rent" : "Groceries"}
                className="flex-1"
                {...nameField}
              />
            </div>
            <FormError message={form.formState.errors.name?.message} />
          </FormField>

          <FormField>
            <Label>Used for</Label>
            <TypePicker
              value={type}
              disabled={locked}
              onChange={(t) => form.setValue("type", t, { shouldDirty: true })}
            />
            <p className="text-xs text-(--muted)">
              {locked && stat
                ? `Holds ${describeUse(stat)}, so it stays a ${kind} category.`
                : TYPE_HINT[type]}
            </p>
            <FormError message={form.formState.errors.type?.message} />
          </FormField>

          <FormField>
            <Label>Icon</Label>
            <IconPicker
              value={icon}
              color={color}
              onChange={(v) => {
                setIconPicked(true);
                form.setValue("icon", v, { shouldDirty: true });
              }}
            />
            <FormError message={form.formState.errors.icon?.message} />
          </FormField>

          <FormField>
            <Label>Colour</Label>
            <ColorPicker
              value={color}
              onChange={(v) => form.setValue("color", v, { shouldDirty: true })}
            />
            <FormError message={form.formState.errors.color?.message} />
          </FormField>

          <FormError message={form.formState.errors.root?.message} />

          <SheetFooter className="pt-2">
            {editing && category && onDelete ? (
              <Button
                type="button"
                variant="ghost"
                className="text-(--danger-text) sm:mr-auto"
                onClick={() => onDelete(category)}
                disabled={mutation.isPending}
              >
                <Trash2 className="h-4 w-4" aria-hidden /> Delete category
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : editing ? "Save changes" : "Add category"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
