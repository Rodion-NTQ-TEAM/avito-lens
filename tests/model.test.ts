import { it, expect } from "vitest";
import { listing, parsePrice } from "../src/model";
it.each([
  "https://www.avito.ru.evil.org/a_123456",
  "http://avito.ru/a_123456",
  "/profile/test_123456",
  "/search?q=_123456",
  "https://user@avito.ru/a_123456",
  "/foo_123",
  "/a_123456/more",
])("rejects %s", (path) => expect(listing(path)).toBeUndefined());
it("drops query and fragment", () =>
  expect(listing("/moskva/test_123456/?utm=test#phone")).toEqual({
    id: "123456",
    url: "https://www.avito.ru/moskva/test_123456/",
  }));
it.each([
  "Договорная",
  "от 10 ₽",
  "10 ₽ 50 ₽",
  "1 500 $",
  "30 ₽/мес",
  "12 34",
  "-50",
  "",
  "9999999999999999999",
])("unknown %s", (v) => expect(parsePrice(v)).toBeNull());
it.each(["120000", "120 000 ₽", "120\u00a0000 руб."])("reads %s", (v) =>
  expect(parsePrice(v)).toBe(120000),
);
