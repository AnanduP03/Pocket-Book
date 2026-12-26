"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { DatePicker } from "@/features/shared/components/DatePicker";
import type { ActionResult } from "@/lib/action-result";
import { toDateInputValue, todayInTimeZone } from "@/lib/format/date";
import {
  exportEverythingAction,
  exportSelectedAction,
  type ExportResult,
} from "../actions/export-data";
import { deliverExportFiles } from "../lib/export-download";
import {
  EXPORT_KINDS,
  KIND_LABELS,
  PERIOD_OPTIONS,
  listLabels,
  periodRange,
  undatedKinds,
  type ExportKind,
  type ExportPeriod,
} from "../lib/export-kinds";
import { SettingsGroupTitle } from "./SettingsSection";
import { SettingsScreen } from "./SettingsScreen";

type Format = "csv" | "json";

const FORMAT_OPTIONS: { value: Format; label: string }[] = [
  { value: "csv", label: "Spreadsheet" },
  { value: "json", label: "JSON" },
];

export function ExportScreen({ timeZone }: { timeZone: string }) {
  const [picked, setPicked] = useState<ReadonlySet<ExportKind>>(() => new Set(EXPORT_KINDS));
  const [period, setPeriod] = useState<ExportPeriod>("all");
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [format, setFormat] = useState<Format>("csv");
  const [busy, setBusy] = useState<"picked" | "everything" | null>(null);

  const kinds = EXPORT_KINDS.filter((k) => picked.has(k));
  const allPicked = kinds.length === EXPORT_KINDS.length;
  const datesReversed = period === "custom" && from !== null && to !== null && from > to;
  const undated = period === "all" ? [] : undatedKinds(kinds);

  function setKind(kind: ExportKind, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(kind);
      else next.delete(kind);
      return next;
    });
  }

  async function run(which: "picked" | "everything", load: () => Promise<ActionResult<ExportResult>>) {
    setBusy(which);
    try {
      const res = await load();
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      const { files, empty } = res.data;
      if (files.length === 0) {
        toast.info("Nothing to export for these dates");
        return;
      }
      const result = await deliverExportFiles(files);
      if (result === "cancelled") return;
      const count = `${files.length} ${files.length === 1 ? "file" : "files"}`;
      toast.success(
        result === "shared" ? `Shared ${count}` : `Downloaded ${count}`,
        empty.length > 0 ? { description: `Nothing to export for ${listLabels(empty)}.` } : undefined,
      );
    } catch {
      toast.error("Export failed. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  function exportPicked() {
    const range =
      period === "custom"
        ? { start: from ? toDateInputValue(from) : null, end: to ? toDateInputValue(to) : null }
        : periodRange(period, todayInTimeZone(timeZone));
    return run("picked", () => exportSelectedAction({ kinds, range, format }));
  }

  return (
    <SettingsScreen
      title="Export data"
      description="Download your data to keep, or to open in a spreadsheet."
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="export-kinds" className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <div id="export-kinds">
                <SettingsGroupTitle>What to include</SettingsGroupTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPicked(new Set(allPicked ? [] : EXPORT_KINDS))}
              >
                {allPicked ? "Clear all" : "Select all"}
              </Button>
            </div>
            <Card padding="none" className="grid grid-cols-2 p-1.5 sm:grid-cols-3">
              {EXPORT_KINDS.map((kind) => (
                // A real checkbox in its label: the browser keeps the tick in
                // step with every tap, however fast.
                <label
                  key={kind}
                  className="flex min-h-12 cursor-pointer select-none items-center gap-3 rounded-input px-2.5 text-sm font-medium text-(--text) hover:bg-(--surface-2)"
                >
                  <input
                    type="checkbox"
                    checked={picked.has(kind)}
                    onChange={(e) => setKind(kind, e.target.checked)}
                    className="h-5 w-5 shrink-0 cursor-pointer"
                  />
                  {KIND_LABELS[kind]}
                </label>
              ))}
            </Card>
          </section>

          <section aria-labelledby="export-dates" className="flex flex-col gap-2">
            <div id="export-dates">
              <SettingsGroupTitle>Dates</SettingsGroupTitle>
            </div>
            <div className="flex flex-wrap gap-2">
              {PERIOD_OPTIONS.map((p) => (
                <Chip
                  key={p.id}
                  selected={period === p.id}
                  aria-pressed={period === p.id}
                  onClick={() => setPeriod(p.id)}
                >
                  {p.label}
                </Chip>
              ))}
            </div>
            {period === "custom" ? (
              <div className="mt-1 grid grid-cols-2 gap-3 sm:max-w-sm">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="export-from">From</Label>
                  <DatePicker id="export-from" value={from} onChange={setFrom} ariaInvalid={datesReversed} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="export-to">To</Label>
                  <DatePicker id="export-to" value={to} onChange={setTo} ariaInvalid={datesReversed} />
                </div>
              </div>
            ) : null}
            {datesReversed ? (
              <p role="alert" className="px-1 text-xs text-(--danger)">
                The From date is after the To date.
              </p>
            ) : undated.length > 0 ? (
              <p className="px-1 text-xs text-(--muted)">
                {listLabels(undated)} {undated.length === 1 && undated[0] === "owed" ? "is" : "are"}{" "}
                included in full, whatever the dates.
              </p>
            ) : null}
          </section>

          <section aria-labelledby="export-format" className="flex flex-col gap-2">
            <div id="export-format">
              <SettingsGroupTitle>File type</SettingsGroupTitle>
            </div>
            <SegmentedControl
              options={FORMAT_OPTIONS}
              value={format}
              onChange={setFormat}
              ariaLabel="File type"
              fullWidth
              className="sm:max-w-sm"
            />
            <p className="px-1 text-xs text-(--muted)">
              {format === "csv"
                ? "A CSV file for each kind of data. Opens in Excel, Google Sheets or Numbers."
                : "One file with every detail, for other apps."}
            </p>
          </section>

          <Button
            size="lg"
            className="w-full sm:w-auto sm:self-start"
            onClick={exportPicked}
            disabled={busy !== null || kinds.length === 0 || datesReversed}
          >
            <Download className="h-4 w-4" aria-hidden />
            {busy === "picked"
              ? "Preparing…"
              : kinds.length === 0
                ? "Pick something to export"
                : "Download"}
          </Button>
        </div>

        <Card padding="md" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-(--text)">Full copy</h2>
            <p className="text-sm text-(--muted)">
              Everything you&apos;ve added, settings included, in one JSON file. It can&apos;t be
              imported back yet.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => run("everything", exportEverythingAction)}
            disabled={busy !== null}
          >
            {busy === "everything" ? "Preparing…" : "Download everything"}
          </Button>
        </Card>
      </div>
    </SettingsScreen>
  );
}
