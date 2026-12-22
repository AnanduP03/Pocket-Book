"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { AppIcon } from "@/components/brand/AppIcon";
import { Button } from "@/components/ui/button";
import { emitAppEvent } from "@/lib/events";
import { cn } from "@/lib/utils";
import type { OnboardingStep } from "../lib/steps";
import { setOnboardingDismissedAction } from "../actions";

export function GettingStartedCard({ steps }: { steps: OnboardingStep[] }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [pending, start] = useTransition();
  const required = steps.filter((s) => !s.optional);
  const done = required.filter((s) => s.done).length;
  // Progressive disclosure: only the next open step is expanded.
  const next = steps.find((s) => !s.done);

  if (hidden) return null;

  function skip() {
    setHidden(true);
    start(async () => {
      const res = await setOnboardingDismissedAction(true).catch(() => null);
      if (!res?.ok) {
        setHidden(false);
        toast.error("Couldn't save that. Try again.");
        return;
      }
      toast("Checklist hidden", {
        action: {
          label: "Undo",
          onClick: async () => {
            await setOnboardingDismissedAction(false).catch(() => null);
            router.refresh();
          },
        },
      });
    });
  }

  return (
    <section aria-labelledby="getting-started-title">
      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <AppIcon className="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <h2 id="getting-started-title" className="text-base font-semibold text-(--text)">
              Welcome to Pocketbook
            </h2>
            <p className="mt-1 text-sm text-pretty text-(--muted)">
              Pocketbook keeps money you&apos;ve promised (bills) apart from everyday
              spending, so the number on top is what&apos;s truly free this month.
            </p>
          </div>
          <span className="pb-num shrink-0 text-sm text-(--muted)" aria-label={`${done} of ${required.length} steps done`}>
            {done}/{required.length}
          </span>
        </div>

        <ol className="flex flex-col gap-1">
          {steps.map((s) => {
            const isNext = s === next;
            return (
              <li key={s.id} className={cn("rounded-tile", isNext && "bg-(--surface-2)/60")}>
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <span
                    aria-hidden
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
                      s.done
                        ? "border-(--success) bg-(--success)/30 text-(--success-text)"
                        : "border-(--control-border)",
                    )}
                  >
                    {s.done ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                  <span className={cn("min-w-0 flex-1 text-sm", s.done ? "text-(--muted) line-through" : "text-(--text)")}>
                    {s.title}
                    <span className="sr-only">{s.done ? " (done)" : ""}</span>
                  </span>
                  {!s.done && !isNext ? <ChevronRight aria-hidden className="h-4 w-4 text-(--muted)" /> : null}
                </div>
                {isNext ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-3 pl-12">
                    <p className="text-sm text-pretty text-(--muted)">{s.why}</p>
                    {"quickLog" in s.action ? (
                      <Button size="sm" onClick={() => emitAppEvent("pocketbook:open-quick-log")}>
                        {s.action.label}
                      </Button>
                    ) : (
                      <Button asChild size="sm">
                        <Link href={s.action.href}>{s.action.label}</Link>
                      </Button>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Link href="/settings/defaults" className="text-(--muted) underline-offset-2 hover:underline">
            Currency and time zone
          </Link>
          <Button variant="ghost" size="sm" onClick={skip} disabled={pending}>
            Skip for now
          </Button>
        </div>
      </Card>
    </section>
  );
}
