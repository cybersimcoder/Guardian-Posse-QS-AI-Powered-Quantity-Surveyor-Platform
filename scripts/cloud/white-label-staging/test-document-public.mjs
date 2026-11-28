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
      assert.equal(await menu.locator("a").innerText(), "CMMC White Label");
      assert.equal(await menu.locator("a").getAttribute("href"), `${base}/white-label`);
      await menu.locator("a").click();
      await page.getByTestId("page-white-label").waitFor();
      const entry = page.getByTestId("link-open-documents");
      if (await entry.count()) {
        const url = new URL(await entry.getAttribute("href"));
        assert.equal(url.protocol, "https:");
        assert.equal(url.pathname, "/documents.html");
        assert.equal(url.search + url.hash + url.username + url.password, "");
      } else {
        await page.getByTestId("documents-destination-unavailable").waitFor();
      }
      await page.screenshot({ path: `${out}/${base ? "kojie-tools" : "company"}-${width}.png`, fullPage: true });
      // The company About route is public. The sibling calculator app retains
      // its separate sign-in gate; do not bypass it to test the company shell.
      if (!base) {
        await page.getByTestId("link-about").click();
        await page.waitForURL("**/about");
        const navigation = page.getByRole("navigation", { name: "Guardian Posse company" });
        await navigation.waitFor();
        assert.equal(await navigation.count(), 1, "About must not repeat the company menu");
        assert.equal(await page.getByTestId("menu-products").count(), 1);
        await page.reload();
        await navigation.waitFor();
        assert.equal(await navigation.count(), 1,
          "Direct About entry must also contain one company menu");
      }
    }
    await page.close();
  }
  process.stdout.write("Public Products menu, routes, protected-entry links, headline contrast and single About menu passed at 1440px and 390px.\n");
} finally { await browser.close(); }
