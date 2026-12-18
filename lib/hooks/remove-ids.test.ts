import { describe, expect, it } from "vitest";
import { removeIdsFromData } from "./remove-ids";

const ids = new Set(["b"]);

describe("removeIdsFromData", () => {
  it("filters plain arrays", () => {
    expect(removeIdsFromData([{ id: "a" }, { id: "b" }], ids)).toEqual([{ id: "a" }]);
  });
  it("keeps the same reference when nothing matches", () => {
    const data = [{ id: "a" }];
    expect(removeIdsFromData(data, ids)).toBe(data);
    const page = { items: [{ id: "a" }], total: 1 };
    expect(removeIdsFromData(page, ids)).toBe(page);
  });
  it("updates paged results and their total", () => {
    expect(
      removeIdsFromData({ items: [{ id: "a" }, { id: "b" }], total: 9, page: 1 }, ids),
    ).toEqual({ items: [{ id: "a" }], total: 8, page: 1 });
  });
  it("walks infinite-query pages", () => {
    const res = removeIdsFromData(
      { pages: [{ items: [{ id: "b" }], total: 1 }], pageParams: [null] },
      ids,
    );
    expect(res).toEqual({ pages: [{ items: [], total: 0 }], pageParams: [null] });
  });
  it("ignores non-list values", () => {
    expect(removeIdsFromData(5, ids)).toBe(5);
    expect(removeIdsFromData(undefined, ids)).toBe(undefined);
  });
});
