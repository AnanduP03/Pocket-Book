"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { downloadBlob } from "@/features/settings/lib/export-download";
import { reportToCsv, type Report } from "../lib/report";

type Props = {
  from: string;
  to: string;
  thisMonth: string;
  report: Report;
  currency: string;
  generatedAt: string;
};

const ym = (y: number, m0: number) => {
  const d = new Date(Date.UTC(y, m0, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

export function ReportToolbar({ from, to, thisMonth, report, currency, generatedAt }: Props) {
  const router = useRouter();
  const [range, setRange] = useState({ from, to });
  const [y, m] = thisMonth.split("-").map(Number) as [number, number];
  const presets = [
    { label: "This month", from: thisMonth, to: thisMonth },
    { label: "Last month", from: ym(y, m - 2), to: ym(y, m - 2) },
    { label: "This year", from: ym(y, 0), to: thisMonth },
    { label: "Last year", from: ym(y - 1, 0), to: ym(y - 1, 11) },
    { label: "Last 12 months", from: ym(y, m - 12), to: thisMonth },
  ];
  const go = (f: string, t: string) => {
    const [a, b] = f <= t ? [f, t] : [t, f];
    setRange({ from: a, to: b });
    router.replace(`/reports?from=${a}&to=${b}`, { scroll: false });
  };

  return (
    <div data-print-hide className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => {
          const active = p.from === from && p.to === to;
          return (
            <Button
              key={p.label}
              size="sm"
              variant={active ? "secondary" : "ghost"}
              aria-pressed={active}
              onClick={() => go(p.from, p.to)}
            >
              {p.label}
            </Button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="report-from">From</Label>
          <Input
            id="report-from"
            type="month"
            max={thisMonth}
            value={range.from}
            onChange={(e) => e.target.value && go(e.target.value, range.to)}
            className="w-40"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="report-to">To</Label>
          <Input
            id="report-to"
            type="month"
            max={thisMonth}
            value={range.to}
            onChange={(e) => e.target.value && go(range.from, e.target.value)}
            className="w-40"
          />
        </div>
        <div className="ml-auto flex gap-2">
          <Button
            variant="outline"
            onClick={() =>
              downloadBlob(
                new Blob(
                  [
                    reportToCsv(report, {
                      currency,
                      generatedAt: new Date(generatedAt),
                      from,
                      to,
                    }),
                  ],
                  { type: "text/csv;charset=utf-8" },
                ),
                `pocketbook-report-${from}-to-${to}.csv`,
              )
            }
          >
            <Download aria-hidden className="h-4 w-4" /> CSV
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer aria-hidden className="h-4 w-4" /> Print or PDF
          </Button>
        </div>
      </div>
    </div>
  );
}
