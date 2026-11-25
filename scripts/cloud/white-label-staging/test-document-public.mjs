import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const out = "generated-artifacts/white-label-documents/public";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/repl/tools/bin/chromium",
  args: ["--no-sandbox"] });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } });
    for (const base of ["", "/kojie-tools"]) {
      await page.goto(`http://127.0.0.1:80${base}/white-label`);
      await page.getByTestId("page-white-label").waitFor();
      const color = await page.locator(".gpwl h1").evaluate(h => getComputedStyle(h).color);
      const channels = color.match(/\d+/g).slice(0, 3).map(Number);
      assert(channels.every(c => c < 100), "Public headline must remain legible on the light background");
      await page.getByTestId("menu-products").click();
      const menu = page.locator(".gp-company-products[open]");
      assert.equal(await menu.locator("a").count(), 1);
      assert.equal(await menu.locator("a").innerText(), "White Label");
      assert.equal(await menu.locator("a").getAttribute("href"), `${base}/white-label`);
      await menu.locator("a").click();
      await page.getByTestId("page-white-label").waitFor();
      assert.equal(await page.getByTestId("link-open-documents").getAttribute("href"), "/sovereign-wl-composer/documents.html");
      await page.screenshot({ path: `${out}/${base ? "kojie-tools" : "company"}-${width}.png`, fullPage: true });
    }
    await page.close();
  }
  process.stdout.write("Public Products menu, routes, protected-entry links and headline contrast passed at 1440px and 390px.\n");
} finally { await browser.close(); }
