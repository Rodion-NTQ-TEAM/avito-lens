import Dexie, { type Table } from "dexie";
import { z } from "zod";
import {
  points,
  record,
  change,
  listing,
  publicPage,
  type Visit,
} from "./model";

const db = new Dexie("avito-lens");
db.version(1).stores({ visits: "id,last" });
const visits: Table<Visit, string> = db.table("visits");
const id = z.string().regex(/^\d{6,16}$/);
const schema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("mark"),
    id,
    title: z.string().trim().min(1).max(240),
    price: z.number().int().nonnegative().nullable(),
    specs: z.array(z.string().max(120)).max(8),
  }),
  z.object({ type: z.literal("lookup"), ids: z.array(id).max(250) }),
  z.object({
    type: z.literal("history"),
    query: z.string().max(240),
    offset: z.number().int().nonnegative(),
  }),
  z.object({ type: z.literal("clear") }),
]);

async function handle(raw: unknown, sender: chrome.runtime.MessageSender) {
  if (sender.id !== chrome.runtime.id || !sender.url) throw Error();
  const msg = schema.parse(raw);
  if (sender.url === chrome.runtime.getURL("index.html")) {
    if (msg.type === "clear") return visits.clear();
    if (msg.type === "history") {
      const term = msg.query.toLowerCase().trim();
      const rows = visits.orderBy("last").reverse();
      if (term) rows.filter((row) => row.title.toLowerCase().includes(term));
      return {
        count: await visits.count(),
        rows: await rows.offset(msg.offset).limit(31).toArray(),
      };
    }
  }
  if (
    !publicPage(new URL(sender.url)) ||
    sender.frameId !== 0 ||
    sender.tab?.incognito
  )
    throw Error();
  if (msg.type === "lookup") {
    const rows = await visits.bulkGet(msg.ids);
    return rows.flatMap((row) =>
      row
        ? [
            {
              id: row.id,
              last: row.last,
              views: row.views,
              change: change(points(row), row.price),
            },
          ]
        : [],
    );
  }
  const link = listing(sender.url);
  if (msg.type !== "mark" || !link || msg.id !== link.id) throw Error();
  return db.transaction("rw", visits, async () => {
    const old = await visits.get(link.id);
    const last = Date.now();
    const views = (old?.views ?? 0) + 1;
    const prices = record(points(old), msg.price, last);
    await visits.put({
      prices,
      ...link,
      title: msg.title,
      price: msg.price,
      specs: msg.specs,
      first: old?.first ?? last,
      last,
      views,
    });
    return { views, last, change: change(prices, msg.price) };
  });
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message, sender).then(
    async (data) => {
      reply({ ok: true, data });
      if (message.type !== "mark" && message.type !== "clear") return;
      for (const tab of await chrome.tabs.query({})) {
        if (tab.id === undefined || tab.id === sender.tab?.id || tab.incognito)
          continue;
        // Only the extension's own content scripts receive this invalidation.
        void chrome.tabs
          .sendMessage(tab.id, { type: "refresh" })
          .catch(() => {});
      }
    },
    () => reply({ ok: false }),
  );
  return true;
});
