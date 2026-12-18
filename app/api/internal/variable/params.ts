import type { VariableFiltersInput } from "@/features/variable/actions";

/** Query string → the same filter object the server actions accept. */
export function filtersFromSearch(sp: URLSearchParams): VariableFiltersInput {
  const num = (k: string) => {
    const v = sp.get(k);
    return v && /^\d+$/.test(v) ? Number(v) : undefined;
  };
  const cats = sp.get("cat");
  const page = num("page");
  const pageSize = num("pageSize");
  return {
    start: sp.get("start"),
    end: sp.get("end"),
    ...(cats ? { categoryIds: cats.split(",").filter(Boolean) } : {}),
    ...(sp.get("q") ? { text: sp.get("q")! } : {}),
    ...(page ? { page } : {}),
    ...(pageSize ? { pageSize } : {}),
    before: sp.get("before"),
  };
}

export const NO_STORE = { "Cache-Control": "private, no-store" } as const;
