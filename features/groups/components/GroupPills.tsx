"use client";

import { Check, Layers } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  groups: readonly { id: string; name: string }[];
  value: string | null;
  onChange: (id: string | null) => void;
  /** One scrolling row (sheets short on height) or as many rows as needed. */
  wrap?: boolean;
  disabled?: boolean;
};

/** At most one group: tapping the chosen one takes it off again. */
export function GroupPills({ groups, value, onChange, wrap = false, disabled }: Props) {
  return (
    <div
      role="group"
      aria-label="Group"
      className={cn("flex gap-1.5", wrap ? "flex-wrap" : "-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]")}
    >
      {groups.map((g) => {
        const on = g.id === value;
        const Icon = on ? Check : Layers;
        return (
          <button
            key={g.id}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(on ? null : g.id)}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors active:scale-[0.97] disabled:opacity-50",
              on
                ? "border-(--accent) bg-(--accent)/30 text-(--text)"
                : "border-(--border) bg-(--surface-2)/40 text-(--muted)",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {g.name}
          </button>
        );
      })}
    </div>
  );
}
