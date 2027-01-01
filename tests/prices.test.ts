import { it, expect } from "vitest";
import { points, record, change } from "../src/model";

it("seeds legacy data at last view", () => {
  expect(points({ price: 65000, last: 123 })).toEqual([
    { price: 65000, at: 123 },
  ]);
  expect(points({ price: null, last: 123 })).toEqual([]);
});
it("skips repeated and unknown values", () => {
  const first = record([], 65000, 1);
  expect(record(record(first, null, 2), 65000, 3)).toEqual(first);
});
it("compares consecutive observations including reversals", () => {
  const history = [65000, 58000, 65000].reduce(
    (h, p, i) => record(h, p, i),
    points(),
  );
  expect(change(history.slice(0, 2), 58000)).toMatch(/↓ 7.000 ₽ .10,8%./);
  expect(change(history, 65000)).toMatch(/↑ 7.000 ₽ .12,1%./);
  expect(change(history, null)).toBe("");
});
it("handles zero and tiny changes", () => {
  expect(change(record(record([], 0, 1), 50, 2), 50)).toBe("↑ 50 ₽");
  expect(change(record(record([], 50, 1), 0, 2), 0)).toContain("100%");
  expect(change(record(record([], 50000, 1), 50001, 2), 50001)).toContain(
    "<0,1%",
  );
});
it("bounds storage after 100000 price changes", () => {
  let h = points();
  for (let n = 0; n < 100000; n++) h = record(h, n, n);
  expect(h).toHaveLength(100);
  expect(h[0].price).toBe(99900);
  expect(h.at(-1)?.price).toBe(99999);
});
