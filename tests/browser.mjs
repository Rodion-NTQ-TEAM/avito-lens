import { chromium } from "playwright-core";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const dir = resolve("dist");
const ctx = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
try {
  ctx.setDefaultTimeout(7500);
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const home = "https://www.avito.ru/moskva/";
  const detail = home + "noutbuki/air_123456";
  const card = (i) =>
    '<article data-marker="item"><a data-marker="item-title" href="' +
    detail.replace("123456", i) +
    '">MacBook Air</a></article>';
  const errors = [];
  ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("chrome-extension:")) return route.continue();
    if (
      !url.startsWith(home) &&
      !url.startsWith("https://www.avito.ru/profile/")
    )
      return route.abort();
    const html = url.includes("_")
      ? '<div><h1 data-marker="item-view/title-info">MacBook Air M2</h1></div><div data-marker="item-view/item-price-value">62 500 ₽</div><ul data-marker="item-view/item-params"><li>Память: 16 ГБ</li></ul>'
      : card(123456);
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: "<!doctype html>" + html,
    });
  });
  const p = await ctx.newPage();
  const popup = await ctx.newPage();
  const popupUrl = new URL("index.html", worker.url()).href;
  await popup.goto(popupUrl);
  await popup.getByText("Перейти на Авито", { exact: false }).waitFor();
  await p.goto("https://www.avito.ru/profile/test_123456");
  await p.waitForTimeout(300);
  assert.equal(await p.locator("[data-lens]").count(), 0);
  await p.goto(home);
  await p.waitForTimeout(300);
  const mark = p.locator("[data-lens=card]");
  assert.equal(await mark.count(), 0);
  const other = await ctx.newPage();
  for (let n = 1; n <= 2; n++) {
    await other.goto(detail + "?tracking=" + n);
    await other.getByText("Открытий у вас — " + n, { exact: false }).waitFor();
    await other.evaluate(() => document.body.append("test"));
    await other.waitForTimeout(300);
    assert.equal(await other.locator("[data-lens]").count(), 1);
  }
  await other.close();
  await p.getByText(/Вы смотрели.*×2/).waitFor();
  await p.evaluate(() => (document.querySelector("a").href = "/other_654321"));
  await mark.waitFor({ state: "detached" });
  const start = Date.now();
  await p.evaluate(
    (html) => document.body.insertAdjacentHTML("beforeend", html),
    Array.from({ length: 600 }, (_, i) => card(123456 + i)).join(""),
  );
  await mark.waitFor();
  assert.equal(await mark.count(), 1);
  console.log("601 cards, ms:", Date.now() - start);
  await popup.reload();
  await popup.getByText("Открытий — 2", { exact: false }).waitFor();
  assert.equal(await popup.locator(".list a").getAttribute("href"), detail);
  assert.match(await popup.locator("em").innerText(), /62\s500 ₽/);
  await popup.getByText("Память: 16 ГБ").waitFor();
  if (process.env.SCREENSHOT)
    await popup.locator("main").screenshot({ path: "docs/history.png" });
  await popup.locator("input").fill("нет такого");
  await popup.getByText("Совпадений нет").waitFor();
  await popup.getByText("Очистить историю").click();
  await popup.getByText("Отмена").click();
  await popup.getByText("Очистить историю").click();
  await popup.getByRole("button", { name: "Удалить", exact: true }).click();
  await popup.locator(".cta").waitFor();
  await mark.waitFor({ state: "detached" });
  await p.waitForTimeout(350);
  assert.equal(await mark.count(), 0);
  assert.deepEqual(errors, []);
  console.log("Browser passed");
} finally {
  await ctx.close();
}
