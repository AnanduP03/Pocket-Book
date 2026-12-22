import Link from "next/link";
import {
  ChevronRight,
  Info,
  Repeat,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { fetchInsights } from "../insights-queries";
import type { Insight } from "../lib/insights";
import { HomeSection } from "./HomeSection";

const TONE: Record<Insight["tone"], string> = {
  warning: "bg-(--warning)/20 text-(--warning-text)",
  good: "bg-(--success)/25 text-(--success-text)",
  neutral: "bg-(--surface-2) text-(--muted)",
};

function iconFor(i: Insight): LucideIcon {
  if (i.kind === "subscription") return Repeat;
  if (i.tone === "warning") return TrendingUp;
  if (i.tone === "good") return TrendingDown;
  return Info;
}

/** "What stands out": rule-based observations with the figures behind
 *  each one. Server component; streamed in under a Suspense boundary. */
export async function InsightsList() {
  const { result } = await fetchInsights();

  return (
    <HomeSection title="What stands out">
      {result.status === "not-enough-data" ? (
        <Card dashed className="text-sm text-(--muted)">
          Observations start once there are {result.needed} full months of
          entries to compare against
          {result.monthsWithData > 0
            ? ` (you have ${result.monthsWithData} so far)`
            : ""}
          . Keep logging and they&rsquo;ll appear here on their own.
        </Card>
      ) : result.insights.length === 0 ? (
        <Card className="text-sm text-(--muted)">
          Nothing stands out this month. Spending, categories and income are
          all close to your usual.
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <ul className="divide-y divide-(--border)">
            {result.insights.map((i) => {
              const Icon = iconFor(i);
              const body = (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-tile",
                      TONE[i.tone],
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-pretty text-(--text)">
                      {i.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-pretty text-(--muted)">
                      {i.why}
                    </span>
                  </span>
                  {i.href ? (
                    <ChevronRight
                      aria-hidden
                      className="mt-2 h-4 w-4 shrink-0 text-(--muted)"
                    />
                  ) : null}
                </>
              );
              return (
                <li key={i.id}>
                  {i.href ? (
                    <Link
                      href={i.href}
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-start gap-3 px-4 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <p className="px-1 text-xs text-(--muted)">
        Based only on what you&rsquo;ve logged. Observations, not advice.
      </p>
    </HomeSection>
  );
}
