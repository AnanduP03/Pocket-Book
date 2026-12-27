/** Global search result shapes (isomorphic: the route returns these). */
export type SearchKind =
  | "spend"
  | "bill"
  | "category"
  | "budget"
  | "owed"
  | "goal"
  | "group";

export type SearchItem = {
  id: string;
  kind: SearchKind;
  title: string;
  /** Context: date, category, amount, status. */
  subtitle: string;
  /** Formatted amount, shown on the right. */
  amount?: string | undefined;
  href: string;
};

export type SearchGroup = { kind: SearchKind; label: string; items: SearchItem[] };

export type SearchResults = { query: string; groups: SearchGroup[] };
