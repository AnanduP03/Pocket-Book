"use client";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { OptionList, type Option } from "./OptionList";

type Props<T extends string | number> = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  options: Option<T>[];
  value: T;
  onSelect: (value: T) => void;
};

/**
 * A bottom-sheet value picker: an OptionList in a native-feeling sheet. Selecting
 * an option fires `onSelect` and closes the sheet.
 */
export function SettingPickerSheet<T extends string | number>({
  open,
  onOpenChange,
  title,
  description,
  options,
  value,
  onSelect,
}: Props<T>) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="gap-4 overflow-y-auto rounded-t-[var(--radius-card)]"
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          {description ? (
            <SheetDescription>{description}</SheetDescription>
          ) : null}
        </SheetHeader>
        <OptionList
          options={options}
          value={value}
          ariaLabel={title}
          onChange={(v) => {
            onSelect(v);
            onOpenChange(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
