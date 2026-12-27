"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Receipt,
  ListChecks,
  Wallet,
  Tags,
  Settings,
  ChartColumn,
  FileText,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS: {
  href: string;
  label: string;
  icon: LucideIcon;
  also?: string[];
}[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/dashboard/insights", label: "Insights", icon: ChartColumn },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/fixed", label: "Bills", icon: Receipt },
  { href: "/variable", label: "Spending", icon: ListChecks, also: ["/groups"] },
  {
    href: "/money",
    label: "Money",
    icon: Wallet,
    also: ["/income", "/savings", "/receivables", "/budgets", "/cards"],
  },
  { href: "/categories", label: "Categories", icon: Tags },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Longest matching prefix wins, so /dashboard/insights highlights
 *  Insights rather than Home. */
function matchActive(pathname: string): string | null {
  let best: { href: string; len: number } | null = null;
  for (const item of ITEMS) {
    for (const p of [item.href, ...(item.also ?? [])]) {
      if (pathname === p || pathname.startsWith(`${p}/`)) {
        if (!best || p.length > best.len) best = { href: item.href, len: p.length };
      }
    }
  }
  return best?.href ?? null;
}

export function TabNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname() ?? "";
  const activeHref = matchActive(pathname);

  return (
    <nav aria-label="Primary" className="flex flex-col gap-1">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === activeHref;
        return (
          <Link
            key={href}
            href={href}
            {...(onNavigate ? { onClick: onNavigate } : {})}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-10 items-center gap-3 rounded-input px-3 py-2 text-sm font-medium transition-colors duration-(--dur-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
              active
                ? "bg-(--accent)/30 text-(--text)"
                : "text-(--muted) hover:bg-(--surface-2) hover:text-(--text)",
            )}
          >
            <Icon
              className={cn(
                "h-4 w-4",
                active ? "text-(--text)" : "text-(--muted)",
              )}
              aria-hidden
            />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
