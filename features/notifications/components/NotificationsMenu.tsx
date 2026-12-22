"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { AlertTriangle, Bell, CheckCircle2, Info, Settings2, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { AppNotification, NotificationTone } from "../lib/build";

const KEY = "pocketbook:dismissed-notifications:v1";
const EVENT = "pocketbook:dismissed-changed";

function readDismissed(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

const TONE: Record<NotificationTone, { icon: typeof Info; className: string; label: string }> = {
  warning: { icon: AlertTriangle, className: "bg-(--warning)/20 text-(--warning-text)", label: "Warning" },
  info: { icon: Info, className: "bg-(--surface-2) text-(--muted)", label: "Info" },
  success: { icon: CheckCircle2, className: "bg-(--success)/25 text-(--success-text)", label: "Done" },
};

export function NotificationsMenu({ items }: { items: AppNotification[] }) {
  const [open, setOpen] = useState(false);
  const raw = useSyncExternalStore(subscribe, readDismissed, () => "[]");
  const dismissed = useMemo(() => new Set<string>(JSON.parse(raw) as string[]), [raw]);
  const visible = items.filter((n) => !dismissed.has(n.id));

  function dismiss(ids: string[]) {
    // Keep only ids that still exist, so the stored list can't grow forever.
    const live = new Set(items.map((n) => n.id));
    const next = [...new Set([...dismissed, ...ids])].filter((id) => live.has(id));
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* private mode: dismissals last for this page only */
    }
    window.dispatchEvent(new Event(EVENT));
  }

  const count = visible.length;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={count > 0 ? `Notifications, ${count} new` : "Notifications"}
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-(--border) bg-(--surface) text-(--text) transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
      >
        <Bell aria-hidden className="h-4 w-4" />
        {count > 0 ? (
          <span
            aria-hidden
            className="pb-num absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-(--accent) px-1 text-[11px] font-semibold text-(--on-accent)"
          >
            {count}
          </span>
        ) : null}
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Notifications</SheetTitle>
            <SheetDescription>
              Bills coming up, budgets to watch and spends that stand out.
            </SheetDescription>
          </SheetHeader>

          {count === 0 ? (
            <p className="rounded-card border border-dashed border-(--border) p-4 text-sm text-(--muted)">
              You&apos;re all caught up.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-(--border)">
              {visible.map((n) => {
                const t = TONE[n.tone];
                const Icon = t.icon;
                return (
                  <li key={n.id} className="flex items-start gap-3 py-3">
                    <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full", t.className)}>
                      <Icon aria-hidden className="h-4 w-4" />
                      <span className="sr-only">{t.label}:</span>
                    </span>
                    <Link href={n.href} onClick={() => setOpen(false)} className="min-w-0 flex-1 rounded-xs">
                      <span className="block text-sm font-medium text-pretty text-(--text)">{n.title}</span>
                      <span className="block text-sm text-pretty text-(--muted)">{n.detail}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => dismiss([n.id])}
                      aria-label={`Dismiss: ${n.title}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-(--muted) hover:bg-(--surface-2) hover:text-(--text)"
                    >
                      <X aria-hidden className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <Link
              href="/settings/defaults#notifications"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 text-sm text-(--muted) hover:text-(--text)"
            >
              <Settings2 aria-hidden className="h-4 w-4" /> Preferences
            </Link>
            {count > 1 ? (
              <button
                type="button"
                onClick={() => dismiss(visible.map((n) => n.id))}
                className="text-sm text-(--accent-text) hover:underline"
              >
                Dismiss all
              </button>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
