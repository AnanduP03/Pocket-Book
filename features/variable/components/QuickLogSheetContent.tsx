"use client";

import Link from "next/link";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/lib/hooks/use-local-storage";
import { VariableQuickAdd } from "./VariableQuickAdd";
import { NumpadQuickLog } from "./NumpadQuickLog";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainQuickPreset } from "@/db/repositories/settings";

export type QuickLogSheetContentProps = {
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
  presets?: PlainQuickPreset[] | undefined;
  timeZone?: string | undefined;
  onLogged: () => void;
};

/**
 * Body of the global quick-log sheet, split into its own chunk (loaded by
 * GlobalQuickLog on first open / idle). It only ever renders on the client
 * after hydration, so the phone/desktop choice is made from the real
 * viewport — no SSR guess, no flash from one variant to the other.
 */
export default function QuickLogSheetContent({
  categories,
  defaultCurrency,
  defaultLocale,
  presets,
  timeZone,
  onLogged,
}: QuickLogSheetContentProps) {
  // Numpad on phone (thumb-reach optimized), keyboard form on desktop.
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  if (isDesktop) {
    return (
      <SheetContent
        className="max-w-lg gap-4 overflow-y-auto"
        aria-describedby="quick-log-desc"
      >
        <SheetHeader>
          <SheetTitle>
            <span className="font-display text-2xl tracking-tight">Quick log</span>
          </SheetTitle>
          <SheetDescription id="quick-log-desc">
            Log a variable expense for today &middot; press{" "}
            <kbd className="rounded-xs border border-(--border) bg-(--surface-2) px-1 font-mono text-caption">
              N
            </kbd>{" "}
            from anywhere
          </SheetDescription>
          <Link
            href="/income?add=oneoff"
            onClick={() => onLogged?.()}
            className="self-start text-sm font-medium text-(--accent-text) underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
          >
            Money came in? Log income
          </Link>
        </SheetHeader>
        <VariableQuickAdd
          categories={categories}
          defaultCurrency={defaultCurrency}
          defaultLocale={defaultLocale}
          timeZone={timeZone}
          compact
        />
      </SheetContent>
    );
  }

  return (
    <SheetContent
      side="bottom"
      className="max-h-[92dvh] gap-3 overflow-hidden rounded-t-card"
      aria-describedby="quick-log-desc"
    >
      <SheetHeader>
        <SheetTitle>
          <span className="font-display text-2xl tracking-tight">Quick log</span>
        </SheetTitle>
        <SheetDescription id="quick-log-desc">
          A variable expense — no keyboard needed.
        </SheetDescription>
        <Link
          href="/income?add=oneoff"
          onClick={() => onLogged?.()}
          className="self-start text-sm font-medium text-(--accent-text) underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
        >
          Money came in? Log income
        </Link>
      </SheetHeader>
      <NumpadQuickLog
        categories={categories}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
        timeZone={timeZone}
        {...(presets ? { presets } : {})}
        onLogged={onLogged}
      />
    </SheetContent>
  );
}
