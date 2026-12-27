"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { emitAppEvent, onAppEvent } from "@/lib/events";
import { useQueuedLogCount } from "@/features/variable/lib/log-queue";
import { usePathname } from "next/navigation";
import { Home, Plus, Receipt, ListChecks, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { directionFromTo } from "@/lib/nav/tab-order";

type Tab = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that keep this tab highlighted. */
  also?: string[];
};

const LEFT: Tab[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/fixed", label: "Bills", icon: Receipt },
];

const RIGHT: Tab[] = [
  { href: "/variable", label: "Spending", icon: ListChecks, also: ["/groups"] },
  {
    href: "/money",
    label: "Money",
    icon: Wallet,
    also: ["/income", "/savings", "/receivables", "/budgets", "/cards"],
  },
];

function isActive(pathname: string, tab: Tab): boolean {
  return [tab.href, ...(tab.also ?? [])].some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Four destinations around a centre Add button. Add opens the same quick-log
 * sheet the desktop shortcut uses (see GlobalQuickLog), so logging is one tap
 * from anywhere.
 */
export function MobileTabBar() {
  const pathname = usePathname() ?? "";
  const [selectMode, setSelectMode] = useState(false);

  const pending = useQueuedLogCount();

  useEffect(
    () => onAppEvent("pocketbook:select-mode", (on) => setSelectMode(on === true)),
    [],
  );

  if (selectMode) return null;

  const renderTab = (tab: Tab) => {
    const Icon = tab.icon;
    const active = isActive(pathname, tab);
    const dir = directionFromTo(pathname, tab.href);
    return (
      <Link
        key={tab.href}
        href={tab.href}
        aria-current={active ? "page" : undefined}
        {...(dir ? { transitionTypes: [dir] } : {})}
        className={cn(
          // Press feedback on the icon only, so the label doesn't wobble.
          "group flex h-full flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors duration-(--dur-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)",
          active ? "text-(--text)" : "text-(--muted)",
        )}
      >
        <Icon
          className="h-[22px] w-[22px] transition-transform duration-(--dur-fast) group-active:scale-90 motion-reduce:transition-none"
          aria-hidden
          strokeWidth={active ? 2.3 : 1.8}
        />
        {tab.label}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-center border-t border-(--border) bg-(--surface)/95 backdrop-blur-sm lg:hidden"
      style={{
        height: "calc(var(--mobile-tabbar-h) + var(--safe-bottom))",
        paddingBottom: "var(--safe-bottom)",
        paddingLeft: "var(--safe-left)",
        paddingRight: "var(--safe-right)",
        viewTransitionName: "mobile-tabbar",
      }}
    >
      {LEFT.map(renderTab)}
      <div className="flex justify-center">
        <button
          type="button"
          aria-label="Add expense"
          onClick={() => emitAppEvent("pocketbook:open-quick-log")}
          className="relative flex h-14 w-14 items-center justify-center rounded-full bg-(--accent) text-(--on-accent) shadow-sheet transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)"
        >
          <Plus className="h-6 w-6" strokeWidth={2.4} aria-hidden />
          {pending > 0 ? (
            <span
              aria-label={`${pending} expense${pending === 1 ? "" : "s"} waiting to sync`}
              className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-(--warning) px-1 text-caption font-semibold text-(--on-warning)"
            >
              {pending}
            </span>
          ) : null}
        </button>
      </div>
      {RIGHT.map(renderTab)}
    </nav>
  );
}
