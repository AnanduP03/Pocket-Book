"use client";

import { useRef, useState } from "react";
import { Plus, ChevronRight, GripVertical, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { formatCurrency } from "@/lib/format/money";
import { SettingsScreen } from "./SettingsScreen";
import { QuickPresetEditSheet, type PresetDraft } from "./QuickPresetEditSheet";
import { useSettingsAutosave } from "../hooks/useSettingsAutosave";
import type { PlainSettings, PlainQuickPreset } from "@/db/repositories/settings";
import type { PlainCategory } from "@/db/repositories/categories";
import { cn } from "@/lib/utils";

type Props = {
  initial: PlainSettings;
  categories: PlainCategory[];
};

const MAX_PRESETS = 6;

function sameOrder(a: PlainQuickPreset[], b: PlainQuickPreset[]): boolean {
  return a.length === b.length && a.every((p, i) => p.id === b[i]?.id);
}

export function PresetsScreen({ initial, categories }: Props) {
  const { settings, save } = useSettingsAutosave(initial);
  const variableCategories = categories.filter((c) => c.type === "Variable");
  const categoryById = new Map(categories.map((c) => [c.id, c] as const));

  const [editing, setEditing] = useState<number | "new" | null>(null);
  // While dragging, this holds the in-progress order; otherwise null.
  const [dragOrder, setDragOrder] = useState<PlainQuickPreset[] | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const rowRefs = useRef<(HTMLLIElement | null)[]>([]);

  const presets = dragOrder ?? settings.quickPresets;
  const editingPreset =
    typeof editing === "number" ? presets[editing] ?? null : null;

  function commitPresets(next: PlainQuickPreset[]) {
    save({ quickPresets: next });
  }

  // --- Pointer-based drag reordering (no external dependency) ---
  function startDrag(e: React.PointerEvent, index: number) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragIndex(index);
    setDragOrder(settings.quickPresets);
  }

  function moveDrag(e: React.PointerEvent) {
    if (dragIndex === null) return;
    const items = dragOrder ?? settings.quickPresets;
    const y = e.clientY;
    let target = items.length - 1;
    for (let j = 0; j < items.length; j++) {
      const el = rowRefs.current[j];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (y < r.top + r.height / 2) {
        target = j;
        break;
      }
    }
    if (target !== dragIndex) {
      const next = [...items];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(target, 0, moved!);
      setDragOrder(next);
      setDragIndex(target);
    }
  }

  function endDrag() {
    if (dragOrder && !sameOrder(dragOrder, settings.quickPresets)) {
      commitPresets(dragOrder);
    }
    setDragIndex(null);
    setDragOrder(null);
  }

  const canAdd =
    presets.length < MAX_PRESETS && variableCategories.length > 0;

  return (
    <SettingsScreen
      title="Quick log presets"
      description="One tap in the quick-log sheet logs a preset. Drag the handle to change the order."
    >
      {variableCategories.length === 0 ? (
        <Card padding="none" className="px-4 py-6 text-sm text-(--muted)">
          Add a Variable category before creating presets.
        </Card>
      ) : presets.length === 0 ? (
        <Card
          padding="none"
          className="flex flex-col items-center gap-3 px-4 py-10 text-center"
        >
          <span
            aria-hidden
            className="flex h-10 w-10 items-center justify-center rounded-input bg-(--accent)/30"
          >
            <Zap className="h-4 w-4 text-(--text)" />
          </span>
          <p className="max-w-xs text-sm text-(--muted)">
            No presets yet. Add one — say <em>Coffee · ₹250</em> — and it appears
            at the top of the quick-log sheet.
          </p>
        </Card>
      ) : (
        <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
          {presets.map((p, i) => {
            const cat = categoryById.get(p.categoryId);
            return (
              <li
                key={p.id}
                ref={(el) => {
                  rowRefs.current[i] = el;
                }}
                className={cn(
                  "flex items-center transition-colors",
                  dragIndex === i && "bg-(--surface-2)",
                )}
              >
                <button
                  type="button"
                  aria-label={`Reorder ${p.label || "preset"}`}
                  onPointerDown={(e) => startDrag(e, i)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center text-(--muted) active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-inset"
                >
                  <GripVertical className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(i)}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 text-left transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-inset"
                >
                  {cat ? (
                    <CategoryIcon name={cat.icon} color={cat.color} size="md" />
                  ) : (
                    <span
                      aria-hidden
                      className="h-9 w-9 shrink-0 rounded-input bg-(--surface-2)"
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-(--text)">
                      {p.label || "Untitled preset"}
                    </span>
                    <span className="block truncate text-xs text-(--muted)">
                      {cat?.name ?? "No category"}
                    </span>
                  </span>
                  <span className="shrink-0 pb-num text-sm font-semibold text-(--text)">
                    {formatCurrency(
                      p.amountPaise,
                      settings.defaultCurrency,
                      settings.locale,
                    )}
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-(--muted)"
                    aria-hidden
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={!canAdd}
          onClick={() => setEditing("new")}
        >
          <Plus className="h-4 w-4" aria-hidden />
          Add preset
        </Button>
        <span className="text-xs text-(--muted)">
          {canAdd ? `${presets.length} of ${MAX_PRESETS} used` : `All ${MAX_PRESETS} used. Remove one to add another.`}
        </span>
      </div>

      <QuickPresetEditSheet
        open={editing !== null}
        onOpenChange={(o) => {
          if (!o) setEditing(null);
        }}
        preset={editingPreset}
        variableCategories={variableCategories}
        defaultCurrency={settings.defaultCurrency}
        locale={settings.locale}
        onSave={(next: PresetDraft) => {
          if (editing === "new") {
            commitPresets([...settings.quickPresets, next]);
          } else if (typeof editing === "number") {
            const arr = [...settings.quickPresets];
            arr[editing] = next;
            commitPresets(arr);
          }
        }}
        onDelete={
          typeof editing === "number"
            ? () => {
                commitPresets(
                  settings.quickPresets.filter((_, j) => j !== editing),
                );
              }
            : undefined
        }
      />
    </SettingsScreen>
  );
}
