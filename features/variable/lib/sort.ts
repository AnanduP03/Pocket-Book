/** List orders for /variable (isomorphic: the client and the repo share it). */
export const VARIABLE_SORTS = [
  "date-desc",
  "date-asc",
  "amount-desc",
  "amount-asc",
] as const;
export type VariableSort = (typeof VARIABLE_SORTS)[number];
