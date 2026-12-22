"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { onAppEvent } from "@/lib/events";

// The panel (query, results, keyboard handling) loads on first open, so it
// adds nothing to the first page load.
const SearchPanel = dynamic(() => import("./SearchPanel").then((m) => m.SearchPanel), {
  ssr: false,
});

/** Mounted once in the app shell; opens on the `pocketbook:open-search` event. */
export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  // Bumped per open: a fresh panel starts with an empty query.
  const [session, setSession] = useState(0);
  useEffect(
    () =>
      onAppEvent("pocketbook:open-search", () => {
        setSession((n) => n + 1);
        setOpen(true);
      }),
    [],
  );
  return session > 0 ? <SearchPanel key={session} open={open} onOpenChange={setOpen} /> : null;
}
