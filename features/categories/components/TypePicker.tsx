"use client";

import { SegmentedControl } from "@/components/ui/segmented-control";
import type { CategoryType } from "@/db/models/Category";

// Named after the tabs they feed (Spending, Bills), not the storage type.
const OPTIONS = [
  { value: "Variable", label: "Spending", title: "Things you log as you spend" },
  { value: "Fixed", label: "Bills", title: "Regular payments you track on Bills" },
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
      ariaLabel="Used for"
      fullWidth
      options={OPTIONS}
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
