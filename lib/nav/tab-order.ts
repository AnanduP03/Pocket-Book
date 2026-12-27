// Tab order for directional page transitions on mobile.
// When navigating between tabs, we slide left/right based on relative position.
//
// Tabs visible in the bottom bar (Add sits between 1 and 2):  index
//   /dashboard  (Home)                                         0
//   /fixed      (Bills)                                        1
//   /variable   (Spending) + groups                            2
//   /money + income / savings / receivables / budgets / cards  3
//   categories / settings (reached from the profile menu)      4
//
// Auth & marketing pages are not part of the tab bar — they get no
// directional type so they fall through to the default (no animation).

export const TAB_ORDER: { prefix: string; index: number }[] = [
  { prefix: "/dashboard", index: 0 },
  { prefix: "/reports", index: 0 },
  { prefix: "/fixed", index: 1 },
  { prefix: "/variable", index: 2 },
  { prefix: "/groups", index: 2 },
  { prefix: "/money", index: 3 },
  { prefix: "/income", index: 3 },
  { prefix: "/savings", index: 3 },
  { prefix: "/receivables", index: 3 },
  { prefix: "/budgets", index: 3 },
  { prefix: "/cards", index: 3 },
  { prefix: "/categories", index: 4 },
  { prefix: "/settings", index: 4 },
];

export function tabIndexOf(pathname: string | null | undefined): number | null {
  if (!pathname) return null;
  for (const { prefix, index } of TAB_ORDER) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return index;
    }
  }
  return null;
}

export type NavDirection = "nav-forward" | "nav-back";

export function directionFromTo(
  from: string | null | undefined,
  to: string,
): NavDirection | null {
  const a = tabIndexOf(from);
  const b = tabIndexOf(to);
  if (a == null || b == null) return null;
  if (a === b) return null;
  return a < b ? "nav-forward" : "nav-back";
}
