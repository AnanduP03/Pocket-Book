import type { IntervalUnit } from "@/db/models/FixedExpense";

export type FrequencyBucket = "monthly" | "quarterly" | "yearly" | "other";

/**
 * Human label for a billing interval. Names the common cadences
 * ("Monthly", "Quarterly", "Yearly", "Weekly", "Daily") and falls back
 * to an "Every N units" phrasing for everything else.
 */
export function frequencyLabel(unit: IntervalUnit, value: number): string {
  switch (unit) {
    case "day":
      return value === 1 ? "Daily" : `Every ${value} days`;
    case "week":
      return value === 1 ? "Weekly" : `Every ${value} weeks`;
    case "month":
      if (value === 1) return "Monthly";
      if (value === 3) return "Quarterly";
      if (value === 6) return "Every 6 months";
      return `Every ${value} months`;
    case "year":
      return value === 1 ? "Yearly" : `Every ${value} years`;
  }
}

/**
 * Coarse bucket used by the frequency filter. Collapses the long tail
 * of custom intervals into "other" so the filter stays a short list.
 */
export function frequencyBucket(unit: IntervalUnit, value: number): FrequencyBucket {
  if (unit === "month" && value === 1) return "monthly";
  if (unit === "month" && value === 3) return "quarterly";
  if (unit === "year" && value === 1) return "yearly";
  return "other";
}

export const FREQUENCY_FILTERS: { bucket: FrequencyBucket; label: string }[] = [
  { bucket: "monthly", label: "Monthly" },
  { bucket: "quarterly", label: "Quarterly" },
  { bucket: "yearly", label: "Yearly" },
  { bucket: "other", label: "Other" },
];
