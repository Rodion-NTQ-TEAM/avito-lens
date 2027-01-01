import {
  listing,
  parsePrice,
  publicPage,
  request,
  rub,
  type Stats,
} from "./model";

function start() {
  const marks = new Map<string, Stats | null>();
  const hosts = new Map<Element, HTMLElement>();
  let savedPrice: number | null = null;
  let current = "",
    saved: Stats | undefined,
    timer = 0,
    busy = false,
    again = false,
    generation = 0;
  function badge(parent: Element, text: string, detail = false) {
    let host = hosts.get(parent);
    if (!host?.isConnected || !host.shadowRoot?.querySelector("span")) {
      host?.remove();
      host = document.createElement("span");
      host.setAttribute("data-lens", detail ? "detail" : "card");
      const root = host.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent =
        ":host{all:initial;display:block;margin:6px 0;pointer-events:none}span{display:inline-block;font:600 12px/18px Arial,sans-serif;padding:4px 10px;border-radius:10px;background:#e2fac4;color:#244728} .detail{background:#162449;color:#cbff83;padding:9px 14px;font-size:14px}";
      const body = document.createElement("span");
      if (detail) body.className = "detail";
      root.append(style, body);
      hosts.set(parent, host);
      parent.append(host);
    }
    host.shadowRoot!.querySelector("span")!.textContent = text;
  }

  async function scan() {
    const active = new Set<Element>();
    const url = new URL(location.href);
    const link = listing(url.href);
    if (current !== (link?.id ?? "")) {
      current = link?.id ?? "";
      saved = undefined;
    }
    if (publicPage(url)) {
      const heading = document.querySelector(
        'h1[data-marker="item-view/title-info"],[data-marker="item-view/title-info"] h1,h1[itemprop=name]',
      );
      const title = heading?.textContent?.trim().slice(0, 240);
      if (
        link &&
        heading &&
        title &&
        !(document as Document & { prerendering?: boolean }).prerendering
      ) {
        const priceNode =
          document.querySelector(
            '[data-marker="item-view/item-price-value"],[data-marker="item-view/item-price"]',
          ) ??
          document.querySelector(
            "head meta[itemprop=price],main > [itemprop=price]",
          );
        const price = parsePrice(
          priceNode?.getAttribute("content") ?? priceNode?.textContent ?? "",
        );
        const specs = Array.from(
          document.querySelectorAll(
            '[data-marker="item-view/item-params"] li,[data-marker="item-view/item-params"] dl',
          ),
        )
          .slice(0, 8)
          .map((n) => n.textContent!.trim().slice(0, 120));
        if (!saved) savedPrice = price;
        saved ??= await request<Stats>({
          type: "mark",
          id: link.id,
          title,
          price,
          specs,
        });
        if (location.href !== url.href) return schedule();

        const parent = heading.parentElement!;
        active.add(parent);
        badge(
          parent,
          "✓  Avito Lens   ·   " +
            rub(savedPrice) +
            (saved.change ? " · " + saved.change : "") +
            "   ·   Открытий у вас — " +
            saved.views,
          true,
        );
      }
      const cards = new Map<Element, string>();
      for (const card of document.querySelectorAll(
        '[data-marker="item"],[data-item-id],[itemprop="itemListElement"]',
      )) {
        const anchor =
          card.querySelector<HTMLAnchorElement>(
            'a[data-marker="item-title"],a[itemprop="url"],[data-marker="item-title"] a',
          ) ?? card.querySelector<HTMLAnchorElement>('a[href*="_"]');
        const id = anchor && listing(anchor.href)?.id;
        if (
          id &&
          anchor.closest(
            '[data-marker="item"],[data-item-id],[itemprop="itemListElement"]',
          ) === card
        )
          cards.set(card, id);
      }
      const visible = new Set(cards.values());
      for (const id of marks.keys()) if (!visible.has(id)) marks.delete(id);
      const missing = [...visible].filter((id) => !marks.has(id));
      const epoch = generation;
      for (let i = 0; i < missing.length; i += 250) {
        const ids = missing.slice(i, i + 250);
        const rows = await request<(Stats & { id: string })[]>({
          type: "lookup",
          ids,
        });
        if (epoch !== generation) return schedule();
        ids.forEach((id) => marks.set(id, null));
        rows.forEach((row) => marks.set(row.id, row));
      }
      cards.forEach((id, card) => {
        const stats = marks.get(id);
        if (!stats) return;
        active.add(card);
        badge(
          card,
          "✓ Вы смотрели · " +
            new Date(stats.last).toLocaleDateString("ru-RU", {
              day: "numeric",
              month: "short",
            }) +
            " · ×" +
            stats.views +
            (stats.change ? " · При открытии " + stats.change : ""),
        );
      });
    }
    for (const [parent, host] of hosts)
      if (!active.has(parent)) {
        host.remove();
        hosts.delete(parent);
      }
  }

  function schedule() {
    if (busy) {
      again = true;
      return;
    }
    if (timer) return;
    timer = window.setTimeout(async () => {
      timer = 0;
      busy = true;
      try {
        await scan();
      } catch {
        if (!chrome.runtime?.id) observer.disconnect();
      } finally {
        busy = false;
        if (again) {
          again = false;
          schedule();
        }
      }
    }, 120);
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["href", "data-marker", "data-item-id", "content"],
  });
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "refresh") {
      generation++;
      marks.clear();
      schedule();
    }
  });
  for (const event of ["focus", "pageshow", "popstate"])
    window.addEventListener(event, () => {
      generation++;
      marks.clear();
      schedule();
    });
  document.addEventListener("prerenderingchange", schedule);
  schedule();
}
if (!chrome.extension.inIncognitoContext) start();
