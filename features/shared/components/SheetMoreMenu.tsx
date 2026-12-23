"use client";

import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type SheetMoreItem = {
  label: string;
  onSelect: () => void;
  /** Destructive: listed last, after a separator, in the danger colour. */
  danger?: boolean;
};

/**
 * The "More" button in a detail sheet's header: the less common actions
 * (edit details, stop, delete), so the sheet itself can show only what
 * you do most.
 */
export function SheetMoreMenu({
  items,
  label,
  disabled,
}: {
  items: SheetMoreItem[];
  /** Accessible name, e.g. "More for Salary". */
  label: string;
  disabled?: boolean;
}) {
  const normal = items.filter((i) => !i.danger);
  const danger = items.filter((i) => i.danger);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} disabled={disabled}>
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[12rem]">
        {normal.map((i) => (
          <DropdownMenuItem key={i.label} onSelect={i.onSelect}>
            {i.label}
          </DropdownMenuItem>
        ))}
        {danger.length > 0 && normal.length > 0 ? <DropdownMenuSeparator /> : null}
        {danger.map((i) => (
          <DropdownMenuItem key={i.label} onSelect={i.onSelect} className="text-(--danger-text)">
            {i.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
