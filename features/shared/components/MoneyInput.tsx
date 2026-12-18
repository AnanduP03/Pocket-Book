"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  currencySymbol,
  minorToInputString,
  parseAmountToMinor,
} from "@/lib/format/money";

type Props = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> & {
  valueMinor: number;
  onChangeMinor: (minor: number) => void;
  currency?: string;
  locale?: string;
};

export function MoneyInput({
  valueMinor,
  onChangeMinor,
  currency = "INR",
  locale = "en-IN",
  className,
  ...props
}: Props) {
  const symbol = currencySymbol(currency, locale);
  const [draft, setDraft] = React.useState(() =>
    minorToInputString(valueMinor, currency),
  );

  // Re-sync the draft only when the parent changes the value out from under
  // us (form reset, preset tap) — never because the draft is mid-typing.
  // Comparing against the draft alone would wipe "0" / "0." (they parse to
  // nothing), so a user could never type an amount like 0.50.
  // Adjusting state during render is the React pattern for this.
  const [prevValue, setPrevValue] = React.useState(valueMinor);
  if (prevValue !== valueMinor) {
    setPrevValue(valueMinor);
    if ((parseAmountToMinor(draft, currency) ?? 0) !== valueMinor) {
      setDraft(minorToInputString(valueMinor, currency));
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const next = e.target.value;
    setDraft(next);
    const minor = parseAmountToMinor(next, currency);
    onChangeMinor(minor ?? 0);
  }

  function handleBlur() {
    if (valueMinor > 0) {
      setDraft(minorToInputString(valueMinor, currency));
    }
  }

  return (
    <div className="relative">
      <span
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-(--muted)"
      >
        {symbol}
      </span>
      <Input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        value={draft}
        onChange={handleChange}
        onBlur={handleBlur}
        className={cn("pl-8 tabular-nums", className)}
        {...props}
      />
    </div>
  );
}
