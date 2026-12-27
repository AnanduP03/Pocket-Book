"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImagePlus } from "lucide-react";
import { NavHeader } from "@/components/layout/BackLink";
import { Button } from "@/components/ui/button";
import { SettingsGroupTitle } from "@/features/settings/components/SettingsSection";
import type { PlainCategory } from "@/db/repositories/categories";
import { todayInTimeZone } from "@/lib/format/date";
import { invalidateFor } from "@/lib/query-keys";
import { GroupPills } from "@/features/groups/components/GroupPills";
import { useGroups } from "@/features/groups/components/GroupsContext";
import { pickableGroups } from "@/features/groups/lib/options";
import { fetchImportContext, importVariableAction } from "../../import-actions";
import { blockingIssue, buildReview, dateSpan, type ReviewRow, type Section } from "../../lib/import/review";
import type { ReadProgress, ReadRow, Reader } from "../../lib/import/ocr";
import { ImportRow } from "./ImportRow";

type Props = {
  categories: PlainCategory[];
  currency: string;
  locale: string;
  timeZone: string;
};

type Stage =
  | { kind: "pick" }
  | { kind: "reading"; progress: ReadProgress; total: number }
  | { kind: "review" }
  | { kind: "saving" };

const SECTION_COPY: Record<Section, { title: string; note?: string }> = {
  new: { title: "Ready to add" },
  check: {
    title: "Check these",
    note: "The amount or date wasn't clear. Compare with the snippet, correct it, then tick it.",
  },
  logged: {
    title: "Already in Pocketbook",
    note: "These match expenses you've already logged. Tick one only if it's a separate payment.",
  },
  skipped: {
    title: "Not added",
    note: "Money you received and payments that failed or are still pending aren't spending.",
  },
};

export function ImportScreen({ categories, currency, locale, timeZone }: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const readerRef = useRef<Reader | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: "pick" });
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [repeats, setRepeats] = useState(0);
  const [existingNotes, setExistingNotes] = useState<Map<string, { note: string | null; date: string }>>(new Map());
  const categoryIds = useMemo(() => new Set(categories.map((c) => c.id)), [categories]);

  useEffect(() => () => void readerRef.current?.close(), []);

  const readFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setStage({ kind: "reading", progress: { stage: "loading", progress: 0 }, total: files.length });
      const onProgress = (progress: ReadProgress) =>
        setStage((s) => (s.kind === "reading" ? { ...s, progress } : s));
      let reader: Reader;
      try {
        reader =
          readerRef.current ??
          (await import("../../lib/import/ocr").then((m) => m.createReader(onProgress)));
        readerRef.current = reader;
      } catch {
        readerRef.current = null;
        toast.error("Couldn't start the reader. Check your connection and try again.");
        setStage({ kind: "pick" });
        return;
      }

      const today = todayInTimeZone(timeZone);
      const readings: ReadRow[] = [];
      let failed = 0;
      for (const [i, file] of files.entries()) {
        onProgress({ stage: "reading", progress: 0, image: i });
        try {
          readings.push(...(await reader.read(file, i, today)));
        } catch {
          failed++;
        }
      }
      if (failed > 0) {
        toast.error(failed === 1 ? "Couldn't read 1 screenshot." : `Couldn't read ${failed} screenshots.`);
      }
      if (readings.length === 0) {
        toast.error("No payments found. Use screenshots of the history list in GPay or BHIM.");
        setStage({ kind: "pick" });
        return;
      }

      const span = dateSpan(readings) ?? {
        start: today.toISOString().slice(0, 10),
        end: today.toISOString().slice(0, 10),
      };
      const ctx = await fetchImportContext(span);
      if (!ctx.ok) {
        toast.error(ctx.error.message);
        setStage({ kind: "pick" });
        return;
      }
      const review = buildReview(readings, ctx.data, categoryIds);
      setExistingNotes(new Map(ctx.data.existing.map((e) => [e.id, { note: e.note, date: e.date }])));
      setRows(review.rows);
      setRepeats(review.repeats);
      setStage({ kind: "review" });
    },
    [categoryIds, timeZone],
  );

  const updateRow = useCallback((id: string, patch: Partial<ReviewRow>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  const groupChoices = pickableGroups(useGroups(), null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const chosen = rows.filter((r) => r.selected);
  const issue = stage.kind === "review" ? blockingIssue(rows) : null;

  async function save() {
    setStage({ kind: "saving" });
    const result = await importVariableAction(
      chosen.map((r) => ({
        clientId: r.id,
        date: r.date,
        amountPaise: r.amountPaise,
        categoryId: r.categoryId,
        note: r.payee,
      })),
      groupId,
    );
    if (!result.ok) {
      toast.error(result.error.message);
      setStage({ kind: "review" });
      return;
    }
    const { added, skipped } = result.data;
    const addedText = added === 1 ? "Added 1 expense" : `Added ${added} expenses`;
    toast.success(
      skipped > 0
        ? `${addedText}. ${skipped} ${skipped === 1 ? "was" : "were"} added before.`
        : addedText,
    );
    await invalidateFor(queryClient, "variable");
    router.push("/variable");
  }

  const sections = (["new", "check", "logged", "skipped"] as const)
    .map((s) => ({ section: s, rows: rows.filter((r) => r.section === s) }))
    .filter((g) => g.rows.length > 0);
  const counts = Object.fromEntries(sections.map((g) => [g.section, g.rows.length])) as Partial<
    Record<Section, number>
  >;

  return (
    <div className="flex flex-col gap-6 pb-40">
      <NavHeader
        back={{ href: "/variable", label: "Spending" }}
        title="Import from screenshots"
        description="Pick screenshots of your GPay or BHIM history. They're read on this phone and never uploaded."
      />

      {stage.kind === "pick" ? <Picker onFiles={readFiles} /> : null}

      {stage.kind === "reading" ? <Reading stage={stage} /> : null}

      {stage.kind === "review" || stage.kind === "saving" ? (
        <>
          <p className="px-1 text-sm text-(--text)">
            {summaryLine(rows.length, counts, repeats)}
          </p>
          {groupChoices.length > 0 ? (
            <section className="flex flex-col gap-2">
              <SettingsGroupTitle>Put them all in a group</SettingsGroupTitle>
              <GroupPills groups={groupChoices} value={groupId} onChange={setGroupId} wrap disabled={stage.kind === "saving"} />
            </section>
          ) : null}
          {sections.map(({ section, rows: rs }) => (
            <section key={section} className="flex flex-col gap-2">
              <SettingsGroupTitle>{SECTION_COPY[section].title}</SettingsGroupTitle>
              {SECTION_COPY[section].note ? (
                <p className="px-1 text-xs text-(--muted)">{SECTION_COPY[section].note}</p>
              ) : null}
              <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
                {rs.map((r) => (
                  <ImportRow
                    key={r.id}
                    row={r}
                    categories={categories}
                    currency={currency}
                    locale={locale}
                    matched={r.match.kind === "new" ? null : (existingNotes.get(r.match.existingId) ?? null)}
                    onChange={updateRow}
                    disabled={stage.kind === "saving"}
                  />
                ))}
              </ul>
            </section>
          ))}

          <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 border-t border-(--border) bg-(--bg)/95 px-4 py-3 backdrop-blur lg:bottom-0">
            <div className="mx-auto flex max-w-2xl flex-col gap-2">
              {issue && chosen.length > 0 ? (
                <p className="text-xs text-(--muted)">{issue}</p>
              ) : null}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setRows([]);
                    setStage({ kind: "pick" });
                  }}
                  disabled={stage.kind === "saving"}
                >
                  Start over
                </Button>
                <Button
                  type="button"
                  className="flex-1"
                  onClick={() => void save()}
                  disabled={Boolean(issue) || stage.kind === "saving"}
                >
                  {stage.kind === "saving"
                    ? "Adding…"
                    : chosen.length === 1
                      ? "Add 1 expense"
                      : `Add ${chosen.length} expenses`}
                </Button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function summaryLine(total: number, counts: Partial<Record<Section, number>>, repeats: number) {
  const parts: string[] = [];
  if (counts.new) parts.push(`${counts.new} ready to add`);
  if (counts.check) parts.push(`${counts.check} to check`);
  if (counts.logged) parts.push(`${counts.logged} already logged`);
  if (counts.skipped) parts.push(`${counts.skipped} not spending`);
  const found = total === 1 ? "Found 1 payment" : `Found ${total} payments`;
  const merged = repeats > 0 ? ` ${repeats} repeated across screenshots ${repeats === 1 ? "was" : "were"} merged.` : "";
  return `${found}: ${parts.join(", ")}.${merged}`;
}

function Picker({ onFiles }: { onFiles: (files: File[]) => void }) {
  return (
    <div className="flex flex-col gap-4 rounded-card border border-(--border) bg-(--surface) p-5">
      <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-input border border-dashed border-(--control-border) bg-(--surface-2) p-6 text-center focus-within:ring-2 focus-within:ring-(--ring)">
        <ImagePlus className="h-7 w-7 text-(--muted)" aria-hidden />
        <span className="text-base font-semibold text-(--text)">Choose screenshots</span>
        <span className="text-xs text-(--muted)">You can pick several at once</span>
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            onFiles(files);
          }}
        />
      </label>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-(--muted)">
        <li>Open the transaction history in GPay or BHIM and screenshot the list.</li>
        <li>Scroll and take more if you need to. Payments that appear twice are merged.</li>
        <li>Nothing is saved until you review the list and tap Add.</li>
      </ul>
    </div>
  );
}

function Reading({ stage }: { stage: Extract<Stage, { kind: "reading" }> }) {
  const { progress, total } = stage;
  const label =
    progress.stage === "loading"
      ? "Getting the reader ready. The first time takes a moment."
      : total === 1
        ? "Reading your screenshot…"
        : `Reading screenshot ${(progress.image ?? 0) + 1} of ${total}…`;
  const pct = Math.round(progress.progress * 100);
  return (
    <div className="flex flex-col gap-3 rounded-card border border-(--border) bg-(--surface) p-5" role="status">
      <p className="text-sm text-(--text)">{label}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-(--surface-2)">
        <div
          className="h-full rounded-full bg-(--accent) transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
