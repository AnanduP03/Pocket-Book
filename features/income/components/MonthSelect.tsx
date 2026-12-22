"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { shiftPeriod, type Period } from "../lib/ledger";
import { monthLabel } from "../lib/view-model";

type Props = {
  id?: string;
  value: Period;
  onChange: (p: Period) => void;
  /** The user's current month; the list runs `back` months before it to `ahead` after. */
  current: Period;
  back?: number;
  ahead?: number;
  locale: string;
  ariaLabel?: string;
};

/** A month picker: newest first, with the current month marked. */
export function MonthSelect({ id, value, onChange, current, back = 24, ahead = 6, locale, ariaLabel }: Props) {
  const months: Period[] = [];
  for (let i = ahead; i >= -back; i--) months.push(shiftPeriod(current, i));
  if (!months.includes(value)) months.push(value);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} aria-label={ariaLabel} className="h-11">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {months.map((p) => (
          <SelectItem key={p} value={p}>
            {monthLabel(p, locale)}
            {p === current ? " (this month)" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
