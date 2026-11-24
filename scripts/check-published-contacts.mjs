#!/usr/bin/env node
// Read-only public browser checks. Does not sign in, send mail or submit contact forms.
// Run: pnpm --filter @workspace/scripts exec node check-published-contacts.mjs
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const base = (process.env.CONTACT_CHECK_BASE_URL || "http://127.0.0.1:80").replace(/\/$/, "");
const output = new URL("../generated-artifacts/published-contacts/", import.meta.url);
await mkdir(output, { recursive: true });
let executablePath;
for (const name of ["chromium", "chromium-browser", "google-chrome"]) {
  try { executablePath = execFileSync("which", [name], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); break; }
  catch { /* Let Playwright use its installed browser if no system browser exists. */ }
}
const browser = await chromium.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
const results = [];
const contact = "kojie@guardianposse.com";
const oldContact = /kojie@kojie\.works/i;
// A browser-only component fixture, not an application route or auth bypass.
// Real Grid workspace access remains gated. Reuse its maintained CSS/component.
const fixtureHtml = (await (await fetch(`${base}/guardianposse-grid/`)).text()).replace(
  /<script type="module" src="[^"]*\/src\/main\.tsx"><\/script>/,
  `<script type="module">
    import React from "/guardianposse-grid/node_modules/.vite/deps/react.js";
    import ReactDOMClient from "/guardianposse-grid/node_modules/.vite/deps/react-dom_client.js";
    import { GridFooter } from "/guardianposse-grid/src/components/GridFooter.tsx";
    import "/guardianposse-grid/src/index.css";
    ReactDOMClient.createRoot(document.getElementById("root")).render(React.createElement(GridFooter));
  </script>`,
);

try {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    for (const [name, route] of [
      ["grid", "/guardianposse-grid/"],
      ["qs-legal", "/legal"],
      ["tools", "/kojie-tools/"],
      ["legal-ai", "/verified-legal-ai/legal"],
    ]) {
      await page.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
      await page.locator("main, h1").first().waitFor({ timeout: 60000 });
      if (name === "grid") {
        if (await page.getByRole("button", { name: "Sign in to access" }).count()) {
          assert.match(await page.locator("body").innerText(), /Sign in/);
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
          await page.screenshot({ path: new URL(`grid-public-signin-${viewport.width}.png`, output).pathname });
          results.push({ page: "grid-public-signin", viewport, passed: true, workspace: "not verified; sign-in required" });
        }
        await page.route("**/guardianposse-grid/__footer-component-check__", route => route.fulfill({
          status: 200, contentType: "text/html", body: fixtureHtml,
        }));
        await page.goto(`${base}/guardianposse-grid/__footer-component-check__`, { waitUntil: "domcontentloaded" });
        const footer = page.getByRole("contentinfo");
        await footer.scrollIntoViewIfNeeded();
        await footer.waitFor();
        const text = await footer.innerText();
        assert(!/Our Domains/i.test(text));
        assert.match(text, /SDVOSB/);
        assert.match(text, /Service-Disabled Veteran-Owned Small Business/);
        assert.match(text, new RegExp(`© ${new Date().getFullYear()} Guardian Posse, LLC`));
        assert.equal(await footer.getByRole("link").count(), 0);
        const box = await footer.boundingBox();
        assert(box && box.width <= viewport.width + 1);
        await page.screenshot({ path: new URL(`grid-footer-${viewport.width}.png`, output).pathname });
      } else {
        await page.getByText(contact, { exact: false }).first().waitFor({ timeout: 60000 });
        if (name === "tools") {
          const mail = page.getByRole("link", { name: contact, exact: true });
          assert.equal(await mail.getAttribute("href"), `mailto:${contact}`);
          await mail.scrollIntoViewIfNeeded();
        }
      }
      assert(!oldContact.test(await page.locator("body").innerText()), `${name}: legacy visible contact`);
      assert.equal(await page.locator('a[href^="mailto:kojie@kojie.works" i]').count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${name}: horizontal overflow`);
      assert.deepEqual(errors, [], `${name}: browser exceptions`);
      results.push({ page: name === "grid" ? "grid-footer-isolated-component" : name, viewport, passed: true });
      console.log(`PASS ${name} ${viewport.width}px`);
    }
    await page.close();
  }
} finally {
  await browser.close();
  await writeFile(new URL("results.json", output), JSON.stringify(results, null, 2) + "\n");
}
