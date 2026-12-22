"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { onAppEvent } from "@/lib/events";
import { SHORTCUT_GROUPS } from "@/lib/shortcuts";

/** "?" help: every shortcut, from the same list the handler uses. */
export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  useEffect(() => onAppEvent("pocketbook:open-shortcuts", () => setOpen(true)), []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto">
        <div>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-(--muted)">
            Letters work when you&apos;re not typing in a field. Everything here
            is also reachable without a keyboard.
          </DialogDescription>
        </div>
        {SHORTCUT_GROUPS.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h3 className="eyebrow mb-2 text-(--muted)">{g.title}</h3>
            <dl className="flex flex-col divide-y divide-(--border)">
              {g.items.map((s) => (
                <div key={s.label} className="flex items-center justify-between gap-4 py-2 text-sm">
                  <dt className="text-(--text)">{s.label}</dt>
                  <dd className="flex shrink-0 items-center gap-1">
                    {s.keys.map((k, i) => (
                      <span key={i} className="flex items-center gap-1">
                        {i > 0 && g.title === "Go to" ? (
                          <span className="text-xs text-(--muted)">then</span>
                        ) : null}
                        <kbd className="min-w-6 rounded-xs border border-(--border) bg-(--surface-2) px-1.5 py-0.5 text-center font-sans text-xs text-(--text)">
                          {k}
                        </kbd>
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
