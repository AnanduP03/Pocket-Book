"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { onAppEvent } from "@/lib/events";
import { useQueuedLogCount } from "@/features/variable/lib/log-queue";
import type { QuickLogSheetContentProps } from "@/features/variable/components/QuickLogSheetContent";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainQuickPreset } from "@/db/repositories/settings";
import type { CardOption } from "@/features/cards/lib/view";

const loadSheetContent = () =>
  import("@/features/variable/components/QuickLogSheetContent");

// Client-only chunk: the numpad / form, category chips and the log hook stay
// out of the initial bundle and load on first open (or when the browser is
// idle, so the first tap is still instant).
const QuickLogSheetContent = dynamic<QuickLogSheetContentProps>(loadSheetContent, {
  ssr: false,
});

type Props = {
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
  presets?: PlainQuickPreset[];
  /** Settings time zone (logs are dated with the user's "today"). */
  timeZone?: string | undefined;
  /** Cards to offer under "Paid with". */
  cards?: CardOption[];
};

export function GlobalQuickLog({
  categories,
  defaultCurrency,
  defaultLocale,
  presets,
  timeZone,
  cards,
}: Props) {
  const [open, setOpen] = useState(false);
  // Mount the sheet body once it has been opened; keep it mounted after so
  // the close animation and later opens don't re-suspend.
  const [everOpened, setEverOpened] = useState(false);
  const pathname = usePathname();
  // Hide the FAB while a page is in bulk-select mode — the bottom area
  // is taken over by a context-specific action bar there.
  const [selectMode, setSelectMode] = useState(false);
  const pending = useQueuedLogCount();

  const openSheet = () => {
    setEverOpened(true);
    setOpen(true);
  };

  useEffect(
    () =>
      onAppEvent("pocketbook:open-quick-log", () => {
        setEverOpened(true);
        setOpen(true);
      }),
    [],
  );
  useEffect(
    () => onAppEvent("pocketbook:select-mode", (on) => setSelectMode(on === true)),
    [],
  );

  // Warm the chunk when the main thread is idle.
  useEffect(() => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => void loadSheetContent());
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => void loadSheetContent(), 2000);
    return () => clearTimeout(t);
  }, []);

  // Keep the sheet mounted everywhere (the tab-bar Add button opens it from
  // any screen); only the desktop floating button steps aside on Settings.
  const hideFab = selectMode || (pathname?.startsWith("/settings") ?? false);

  return (
    <>
      {hideFab ? null : (
        <button
          type="button"
          aria-label={
            pending > 0
              ? `Quick log expense (${pending} waiting to sync)`
              : "Quick log expense"
          }
          onClick={openSheet}
          className="fixed right-4 z-30 hidden h-12 w-12 items-center justify-center rounded-full border border-(--border) bg-(--accent) text-(--on-accent) shadow-sheet transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bg) lg:right-8 lg:bottom-10 lg:flex"
          style={{ viewTransitionName: "global-fab" }}
        >
          <Plus className="h-5 w-5" aria-hidden />
          {pending > 0 ? (
            <span
              aria-hidden
              className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-(--warning) px-1 text-caption font-semibold pb-num text-(--on-warning)"
            >
              {pending}
            </span>
          ) : null}
          <span className="sr-only">Press N to quick log</span>
        </button>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        {everOpened ? (
          <QuickLogSheetContent
            categories={categories}
            defaultCurrency={defaultCurrency}
            defaultLocale={defaultLocale}
            presets={presets}
            timeZone={timeZone}
            cards={cards}
            onLogged={() => setOpen(false)}
          />
        ) : null}
      </Sheet>
    </>
  );
}
