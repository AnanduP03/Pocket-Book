"use client";

import { SegmentedControl } from "@/components/ui/segmented-control";
import type { CategoryType } from "@/db/models/Category";

const OPTIONS = [
  { value: "Fixed", label: "Fixed", title: "Recurring commitments" },
  { value: "Variable", label: "Variable", title: "One-off spending" },
] as const satisfies readonly {
  value: CategoryType;
  label: string;
  title: string;
}[];

export function TypePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: CategoryType;
  onChange: (t: CategoryType) => void;
  disabled?: boolean;
}) {
  return (
    <SegmentedControl
      ariaLabel="Category type"
      size="sm"
      fullWidth
      options={OPTIONS}
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
