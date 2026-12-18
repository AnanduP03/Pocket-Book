"use client";

import {
  addRupeeColumns,
  deliverExportFiles,
  type ExportFile,
} from "@/features/settings/lib/export-download";

import { useState } from "react";
import { toast } from "sonner";
import { Download, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { SettingsScreen } from "./SettingsScreen";
import { OptionList, type Option } from "./OptionList";
import {
  daysAgoUtc,
  endOfMonthUtc,
  formatDate,
  startOfMonthUtc,
  todayUtc,
  toDateInputValue,
} from "@/lib/format/date";
import {
  exportAllJsonAction,
  exportDomainCsvAction,
  type ExportDomain,
  type ExportRange,
} from "../actions/export-data";
import { cn } from "@/lib/utils";

const DOMAINS: { key: ExportDomain; label: string }[] = [
  { key: "income", label: "Income" },
  { key: "fixed", label: "Fixed expenses" },
  { key: "variable", label: "Variable expenses" },
  { key: "payments", label: "Bill payments" },
  { key: "savings", label: "Savings entries" },
  { key: "categories", label: "Categories" },
];

const TYPE_OPTIONS: Option<string>[] = [
  {
    value: "full",
    label: "Full backup",
    description: "Everything, as one JSON archive",
  },
  {
    value: "selected",
    label: "Selected data",
    description: "Choose data types, range, and format",
  },
];

const FORMAT_OPTIONS: Option<string>[] = [
  { value: "json", label: "JSON", description: "One archive file" },
  { value: "csv", label: "CSV", description: "One file per data type" },
];

type Range = { start: Date | null; end: Date | null };

type Preset = {
  id: "this-month" | "last-month" | "last-90" | "all";
  label: string;
  range: () => Range;
};

const PRESETS: Preset[] = [
  {
    id: "this-month",
    label: "This month",
    range: () => ({ start: startOfMonthUtc(), end: endOfMonthUtc() }),
  },
  {
    id: "last-month",
    label: "Last month",
    range: () => {
      const now = new Date();
      const prev = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
      );
      return { start: startOfMonthUtc(prev), end: endOfMonthUtc(prev) };
    },
  },
  {
    id: "last-90",
    label: "Last 90 days",
    range: () => ({ start: daysAgoUtc(90), end: todayUtc() }),
  },
  { id: "all", label: "All time", range: () => ({ start: null, end: null }) },
];

function rangesEqual(a: Range, b: Range): boolean {
  return (
    (a.start?.getTime() ?? null) === (b.start?.getTime() ?? null) &&
    (a.end?.getTime() ?? null) === (b.end?.getTime() ?? null)
  );
}

function toExportRange(range: Range): ExportRange {
  return {
    start: range.start ? toDateInputValue(range.start) : null,
    end: range.end ? toDateInputValue(range.end) : null,
  };
}

export function ExportScreen() {
  const [type, setType] = useState<string>("full");
  const [selected, setSelected] = useState<Set<ExportDomain>>(
    new Set(DOMAINS.map((d) => d.key)),
  );
  const [format, setFormat] = useState<string>("json");
  const [range, setRange] = useState<Range>({ start: null, end: null });
  const [busy, setBusy] = useState(false);

  const isSelected = type === "selected";
  const activePreset = PRESETS.find((p) => rangesEqual(p.range(), range));
  const isFiltered = Boolean(range.start || range.end);
  const rangeLabel = !isFiltered
    ? "All time"
    : activePreset && activePreset.id !== "all"
      ? activePreset.label
      : `${range.start ? formatDate(range.start) : "the start"} – ${range.end ? formatDate(range.end) : "now"}`;

  const chosenDomains = DOMAINS.filter((d) => selected.has(d.key)).map(
    (d) => d.key,
  );

  function toggleDomain(key: ExportDomain) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function runExport() {
    if (!isSelected) {
      const res = await exportAllJsonAction();
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      await deliverExportFiles([
        { filename: res.data.filename, text: res.data.json, mime: "application/json" },
      ]);
      toast.success("Exported full backup");
      return;
    }

    if (chosenDomains.length === 0) {
      toast.error("Pick at least one data type");
      return;
    }
    const exportRange = toExportRange(range);

    if (format === "json") {
      const res = await exportAllJsonAction(exportRange, chosenDomains);
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      await deliverExportFiles([
        { filename: res.data.filename, text: res.data.json, mime: "application/json" },
      ]);
      toast.success("Exported selected data");
      return;
    }

    // CSV: one file per selected domain, delivered together (share sheet /
    // zip when several) with a rupees column next to every paise column.
    const files: ExportFile[] = [];
    for (const domain of chosenDomains) {
      const res = await exportDomainCsvAction(domain, exportRange);
      if (!res.ok) {
        toast.error(res.error.message);
        continue;
      }
      files.push({
        filename: res.data.filename,
        text: addRupeeColumns(res.data.csv),
        mime: "text/csv",
      });
    }
    if (files.length > 0) {
      await deliverExportFiles(files);
      toast.success(
        `Exported ${files.length} file${files.length === 1 ? "" : "s"}`,
      );
    }
  }

  async function onExport() {
    setBusy(true);
    try {
      await runExport();
    } finally {
      setBusy(false);
    }
  }

  const exportDisabled = busy || (isSelected && chosenDomains.length === 0);

  return (
    <SettingsScreen
      title="Export data"
      description="Back up everything, or export a slice for spreadsheets. CSV files include both paise (exact) and rupees columns."
    >
      <div className="flex flex-col gap-2">
        <SectionLabel>Export type</SectionLabel>
        <OptionList
          options={TYPE_OPTIONS}
          value={type}
          onChange={setType}
          ariaLabel="Export type"
        />
      </div>

      {isSelected ? (
        <>
          <div className="flex flex-col gap-2">
            <SectionLabel>Data</SectionLabel>
            <div className="divide-y divide-(--border) overflow-hidden rounded-[var(--radius-card)] border border-(--border) bg-(--surface)">
              {DOMAINS.map((d) => {
                const on = selected.has(d.key);
                return (
                  <button
                    key={d.key}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggleDomain(d.key)}
                    className="flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-(--surface-2) active:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-inset"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors",
                        on
                          ? "border-(--accent) bg-(--accent) text-(--accent-fg)"
                          : "border-(--border) bg-(--surface)",
                      )}
                    >
                      {on ? <Check className="h-3.5 w-3.5" /> : null}
                    </span>
                    <span className="flex-1 text-sm font-medium text-(--text)">
                      {d.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <SectionLabel>Date range</SectionLabel>
            <Card padding="md" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {PRESETS.map((p) => {
                  const active = activePreset?.id === p.id;
                  return (
                    <Button
                      key={p.id}
                      type="button"
                      variant={active ? "secondary" : "ghost"}
                      size="sm"
                      aria-pressed={active}
                      onClick={() => setRange(p.range())}
                    >
                      {p.label}
                    </Button>
                  );
                })}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="export-start">From</Label>
                  <DatePicker
                    id="export-start"
                    value={range.start}
                    onChange={(d) => setRange((r) => ({ ...r, start: d }))}
                    {...(range.end ? { max: range.end } : {})}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="export-end">To</Label>
                  <DatePicker
                    id="export-end"
                    value={range.end}
                    onChange={(d) => setRange((r) => ({ ...r, end: d }))}
                    {...(range.start ? { min: range.start } : {})}
                  />
                </div>
              </div>
              <p className="text-xs text-(--muted)">
                Exporting{" "}
                <span className="font-medium text-(--text)">{rangeLabel}</span>.
                The range filters income, variable expenses, bill payments, and
                savings; categories and fixed-expense definitions always export
                in full.
              </p>
            </Card>
          </div>

          <div className="flex flex-col gap-2">
            <SectionLabel>Format</SectionLabel>
            <OptionList
              options={FORMAT_OPTIONS}
              value={format}
              onChange={setFormat}
              ariaLabel="Format"
            />
          </div>
        </>
      ) : null}

      <div>
        <Button type="button" onClick={onExport} disabled={exportDisabled}>
          <Download className="h-3.5 w-3.5" aria-hidden />
          {busy ? "Preparing…" : "Export"}
        </Button>
      </div>
    </SettingsScreen>
  );
}
