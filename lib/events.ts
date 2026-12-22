/**
 * Typed app-wide window events. Use these helpers instead of hand-written
 * `new CustomEvent("pocketbook:…")` so producers and listeners agree on the
 * name and payload. Isomorphic: the helpers no-op outside the browser.
 */
export type AppEvents = {
  /** A list entered/left bulk-select mode (hides FAB / tab-bar Add). */
  "pocketbook:select-mode": boolean;
  /** Open the global quick-log sheet. */
  "pocketbook:open-quick-log": undefined;
  /** Open global search (⌘K / Ctrl+K, the search buttons). */
  "pocketbook:open-search": undefined;
  /** Open the keyboard-shortcuts help ("?"). */
  "pocketbook:open-shortcuts": undefined;
};

export type AppEventName = keyof AppEvents;

export function emitAppEvent<K extends AppEventName>(
  name: K,
  ...detail: AppEvents[K] extends undefined ? [] : [AppEvents[K]]
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(name, { detail: detail[0] }));
}

/** Subscribe; returns the unsubscribe function (handy in useEffect). */
export function onAppEvent<K extends AppEventName>(
  name: K,
  handler: (detail: AppEvents[K]) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (e: Event) =>
    handler((e as CustomEvent<AppEvents[K]>).detail);
  window.addEventListener(name, listener);
  return () => window.removeEventListener(name, listener);
}
