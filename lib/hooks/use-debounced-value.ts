"use client";

import { useEffect, useState } from "react";

/** `value`, but only after it has stopped changing for `delayMs`. Lets an
 *  input stay instant while the query it drives waits for a pause. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
