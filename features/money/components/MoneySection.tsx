import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SectionItem = {
  key: string;
  title: string;
  detail: string;
  amount: string;
  /** 0..1 progress for goals and budgets; omitted for plain rows. */
  progress?: number;
  tone?: "danger" | "warn" | undefined;
};

/**
 * One area of the Money page: its total, then the first few things in it,
 * so the page answers "what needs me here?" without opening each screen.
 */
export function MoneySection({
  href,
  title,
  icon: Icon,
  total,
  caption,
  items,
  more,
  empty,
}: {
  href: string;
  title: string;
  icon: LucideIcon;
  total: string | null;
  caption: string;
  items: SectionItem[];
  /** How many items aren't shown. */
  more: number;
  /** Shown instead of the list when there's nothing yet. */
  empty: { text: string; action: string };
}) {
  const id = `money-${href.slice(1)}`;
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col overflow-hidden rounded-card border border-(--border) bg-(--surface)"
    >
      <Link
        href={href}
        className="group flex items-center gap-3 px-4 pt-4 pb-3 transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
      >
        <span
          aria-hidden
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-(--accent)/30"
        >
          <Icon className="h-4 w-4 text-(--text)" />
        </span>
        <h2 id={id} className="flex-1 text-base font-semibold text-(--text)">
          {title}
        </h2>
        {total !== null ? (
          <span className="flex flex-col items-end leading-tight">
            <span className="pb-num text-base font-semibold text-(--text)">{total}</span>
            <span className="text-xs text-(--muted)">{caption}</span>
          </span>
        ) : null}
        <ChevronRight
          className="h-4 w-4 shrink-0 text-(--muted) transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </Link>

      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-start gap-2 border-t border-(--border) px-4 py-4">
          <p className="text-sm text-(--muted)">{empty.text}</p>
          <Link
            href={href}
            className="text-sm font-medium text-(--accent-text) underline-offset-4 hover:underline"
          >
            {empty.action}
          </Link>
        </div>
      ) : (
        <ul className="flex-1 divide-y divide-(--border) border-t border-(--border)">
          {items.map((it) => (
            <li key={it.key} className="flex flex-col gap-1.5 px-4 py-3">
              <div className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-(--text)">{it.title}</span>
                  <span
                    className={cn(
                      "block truncate text-xs",
                      it.tone === "danger"
                        ? "text-(--danger-text)"
                        : it.tone === "warn"
                          ? "text-(--warning-text)"
                          : "text-(--muted)",
                    )}
                  >
                    {it.detail}
                  </span>
                </span>
                <span className="pb-num shrink-0 text-sm text-(--text)">{it.amount}</span>
              </div>
              {it.progress !== undefined ? (
                <div aria-hidden className="h-1 overflow-hidden rounded-full bg-(--surface-2)">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      it.tone === "danger" ? "bg-(--danger)" : "bg-(--accent)",
                    )}
                    style={{ width: `${Math.round(Math.min(1, Math.max(0, it.progress)) * 100)}%` }}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {more > 0 ? (
        <Link
          href={href}
          className="border-t border-(--border) px-4 py-2.5 text-sm text-(--muted) transition-colors hover:text-(--text)"
        >
          {more} more
        </Link>
      ) : null}
    </section>
  );
}
