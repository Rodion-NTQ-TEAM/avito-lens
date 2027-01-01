export type Listing = {
  id: string;
  url: string;
  title: string;
  price: number | null;
  specs: string[];
};
export type Point = { at: number; price: number };
export type Visit = Listing & {
  prices?: Point[];
  views: number;
  last: number;
  first: number;
};
export type Stats = Pick<Visit, "views" | "last"> & { change: string };
export type HistoryPage = { count: number; rows: Visit[] };

export function publicPage(url: URL) {
  return (
    ["https://www.avito.ru", "https://avito.ru"].includes(url.origin) &&
    !url.username &&
    !url.password &&
    !/^\/(profile|messenger|account|auth|login|favorites|orders|delivery)(\/|$)/i.test(
      url.pathname,
    )
  );
}

export function listing(raw: string) {
  try {
    const url = new URL(raw, "https://www.avito.ru");
    const id = url.pathname.match(/\/[^/]+_(\d{6,16})\/?$/)?.[1];
    if (id && publicPage(url)) return { id, url: url.origin + url.pathname };
  } catch {
    /* malformed link */
  }
}

export function parsePrice(text: string) {
  const value = text
    .trim()
    .match(/^(\d{1,3}(?:\s\d{3})+|\d+)\s*(?:₽|руб\.?)?$/i);
  const price = value ? Number(value[1].replace(/\s/g, "")) : NaN;
  return Number.isSafeInteger(price) ? price : null;
}

export function rub(price: number | null) {
  return price === null
    ? "Цена не указана"
    : price.toLocaleString("ru-RU") + " ₽";
}

export function request<T>(message: object): Promise<T> {
  return chrome.runtime.sendMessage(message).then((result) => {
    if (!result?.ok) throw Error("Хранилище недоступно");
    return result.data as T;
  });
}

export function points(
  row?: Pick<Visit, "prices" | "price" | "last">,
): Point[] {
  // Version 0.1 stored only the most recent observed price.
  return (
    row?.prices ??
    (row?.price != null ? [{ at: row.last, price: row.price }] : [])
  );
}

export function record(history: Point[], price: number | null, at: number) {
  if (price === null || history.at(-1)?.price === price) return history;
  return [...history.slice(-99), { price, at }];
}

export function change(history: Point[], price: number | null) {
  const before = history.at(-2)?.price;
  if (price === null || before === undefined || before === price) return "";
  const diff = Math.abs(price - before);
  const ratio = (100 * diff) / before;
  const percent =
    before === 0
      ? ""
      : " (" +
        (ratio < 0.05
          ? "<0,1"
          : ratio.toLocaleString("ru-RU", { maximumFractionDigits: 1 })) +
        "%)";
  return (price < before ? "↓ " : "↑ ") + rub(diff) + percent;
}
