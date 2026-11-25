import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const assets = path.join(root, "generated-artifacts/white-label-documents/browser-fixture");
mkdirSync(assets, { recursive: true });
const api = path.join(root, "artifacts/api-server"), ui = path.join(root, "artifacts/sovereign-wl-composer");
execFileSync("pnpm", ["exec", "esbuild", `${ui}/src/documents/fixtures/main.test-support.tsx`, "--bundle", "--format=esm",
  "--jsx=automatic", "--loader:.ttf=file", "--define:import.meta.env.BASE_URL=\"/\"",
  `--alias:@clerk/react=${ui}/src/documents/fixtures/clerk.test-support.ts`, `--outfile=${assets}/fixture.js`],
{ cwd: api, stdio: "pipe" });
const server = spawn("pnpm", ["exec", "tsx", "src/white-label-pilot/documents/browser-fixture.test-support.ts", assets],
  { cwd: api, stdio: ["ignore", "pipe", "pipe"], detached: true });
let stderr = "";
server.stderr.on("data", data => { stderr += data; });
let browser;
const results = [];
try {
  const origin = await new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error(`Fixture readiness timeout: ${stderr.slice(-1000)}`)), 30000);
    server.once("exit", code => { clearTimeout(timer); reject(new Error(`Fixture exited ${code}: ${stderr.slice(-1000)}`)); });
    server.stdout.on("data", data => {
      output += data;
      for (const line of output.split("\n")) {
        try { const parsed = JSON.parse(line); if (parsed.origin) { clearTimeout(timer); resolve(parsed.origin); } } catch {}
      }
    });
  });
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/repl/tools/bin/chromium",
    args: ["--no-sandbox"] });
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const errors = [];
    const context = async identity => {
      const c = await browser.newContext({ viewport, acceptDownloads: true });
      await c.addCookies([{ name: "fixtureIdentity", value: identity, url: origin }]);
      const p = await c.newPage(); p.on("pageerror", error => errors.push(error.message));
      return { c, p };
    };
    const own = await context("owner"), recipient = await context("reader");
    const page = own.p;
    const room = `${origin}/documents.html`;
    await page.goto(room);
    if (viewport.width === 1440) {
      await page.getByTestId("input-invite-email").fill("reader@example.test");
      await page.getByTestId("button-invite").click();
      await page.getByTestId("text-invite-recorded").waitFor();
    }
    await recipient.p.goto(room);
    await recipient.p.getByTestId("panel-documents").waitFor({ timeout: 10000 }).catch(async () => {
      await recipient.p.getByRole("heading", { name: "Document register" }).waitFor();
    });
    await page.reload();
    const original = Buffer.from(`Non-CUI browser acceptance ${viewport.width}\n`);
    await page.getByTestId("input-file").setInputFiles({ name: `browser-${viewport.width}.txt`, mimeType: "text/plain", buffer: original });
    await page.getByTestId("checkbox-noncui-upload").check();
    await page.getByTestId("button-upload").click();
    await page.getByTestId("text-upload-message").filter({ hasText: "verified and available" }).waitFor();
    const row = page.locator('[data-testid^="row-document-"]').filter({ hasText: `browser-${viewport.width}.txt` });
    await row.waitFor();
    const id = (await row.getAttribute("data-testid")).replace("row-document-", "");
    await page.getByTestId(`button-details-${id}`).click();
    await page.getByTestId(`checkbox-noncui-grant-${id}`).check();
    await page.getByTestId(`select-grant-${id}`).selectOption({ label: "reader@example.test (reader)" });
    await page.getByTestId(`button-grant-${id}`).click();
    await page.locator(`[data-testid^="chip-grant-${id}-"]`).waitFor();
    await recipient.p.reload();
    const downloadEvent = recipient.p.waitForEvent("download");
    await recipient.p.getByTestId(`button-download-${id}`).click();
    const downloaded = await downloadEvent;
    assert(readFileSync(await downloaded.path()).equals(original), "Recipient download must be exact original bytes");
    assert.equal(await recipient.p.getByTestId("panel-upload").count(), 0, "Reader must not get upload controls");
    await page.locator(`[data-testid^="button-revoke-grant-${id}-"]`).click();
    await page.locator(`[data-testid^="chip-grant-${id}-"]`).waitFor({ state: "detached" });
    const denied = await recipient.c.request.get(`${origin}/api/white-label-documents/${id}/download`);
    assert.equal(denied.status(), 404, "Previously usable download route must deny after revocation");
    await recipient.p.reload();
    assert.equal(await recipient.p.getByTestId(`button-download-${id}`).count(), 0);
    await page.getByTestId(`input-rename-${id}`).fill(`renamed-${viewport.width}.txt`);
    await page.getByTestId(`button-rename-${id}`).click();
    await page.getByTestId(`text-document-name-${id}`).filter({ hasText: `renamed-${viewport.width}.txt` }).waitFor();
    await page.reload();
    await page.getByTestId(`text-document-name-${id}`).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "No horizontal overflow");
    const signOut = await page.getByTestId("button-sign-out").boundingBox();
    assert(signOut && signOut.x >= 0 && signOut.x + signOut.width <= viewport.width, "Account control must remain fully visible");
    await page.screenshot({ path: path.join(assets, `document-room-${viewport.width}.png`), fullPage: true });
    await page.getByTestId(`button-details-${id}`).click();
    await page.getByTestId(`button-delete-${id}`).click();
    await page.getByTestId("dialog-confirm").getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByTestId(`status-document-${id}`).filter({ hasText: "Deletion pending" }).waitFor();
    assert.equal((await own.c.request.post(`${origin}/test-expire-reservations`, { headers: { origin } })).status(), 200);
    await page.getByTestId(`button-retry-delete-${id}`).click();
    await page.getByTestId("dialog-confirm").getByRole("button", { name: "Retry deletion", exact: true }).click();
    await page.getByTestId(`row-document-${id}`).waitFor({ state: "detached" });
    assert.equal(errors.length, 0, errors.join("\n"));
    results.push({ viewport, outcome: "passed", checks: ["upload", "invite-claim", "grant", "exact-download", "revoke",
      "reader-role", "rename", "reload", "pending-delete", "retry-delete", "no-overflow", "no-browser-errors"] });
    await own.c.close(); await recipient.c.close();
  }
  writeFileSync(path.join(assets, "results.json"), JSON.stringify({ identity: "explicit disposable fixture, not real Clerk",
    storage: "disposable object adapter, not GCS", results }, null, 2));
  process.stdout.write(JSON.stringify(results, null, 2) + "\n");
} finally {
  await browser?.close();
  try { process.kill(-server.pid, "SIGTERM"); } catch {}
}
