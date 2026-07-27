"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateSettingsAction, type ActionResult } from "../actions";
import type { PlainSettings, PlainQuickPreset } from "@/db/repositories/settings";

/** The settings fields editable through the redesigned screens. */
export type EditableSettings = {
  defaultCurrency: string;
  weekStart: 0 | 1;
  locale: string;
  quickPresets: PlainQuickPreset[];
};

/**
 * Optimistic auto-save for settings screens. Holds local state seeded from the
 * server value, applies patches immediately for a snappy UI, then persists via
 * the existing `updateSettingsAction` (sending the full required field set the
 * schema expects). Rolls back and toasts on failure — no Save button.
 */
export function useSettingsAutosave(initial: PlainSettings) {
  const [settings, setSettings] = useState<EditableSettings>({
    defaultCurrency: initial.defaultCurrency,
    weekStart: initial.weekStart,
    locale: initial.locale,
    quickPresets: initial.quickPresets ?? [],
  });

  const mutation = useMutation<ActionResult<PlainSettings>, Error, EditableSettings>(
    { mutationFn: (values) => updateSettingsAction(values) },
  );

  function save(patch: Partial<EditableSettings>) {
    const prev = settings;
    const next = { ...prev, ...patch };
    setSettings(next);
    mutation.mutate(next, {
      onSuccess: (res) => {
        if (!res.ok) {
          toast.error(res.error.message);
          setSettings(prev);
          return;
        }
        toast.success("Saved");
      },
      onError: (err) => {
        toast.error(err.message);
        setSettings(prev);
      },
    });
  }

  return { settings, save, pending: mutation.isPending };
}
