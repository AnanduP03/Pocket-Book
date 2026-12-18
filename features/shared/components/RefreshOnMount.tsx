"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Refreshes the route once after mount. Used when a server render changed
 * data that an already-rendered layout (the app shell) depends on — e.g.
 * starter categories seeded on the first Home visit.
 */
export function RefreshOnMount() {
  const router = useRouter();
  useEffect(() => {
    router.refresh();
  }, [router]);
  return null;
}
