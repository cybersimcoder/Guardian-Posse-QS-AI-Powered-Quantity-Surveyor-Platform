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
  "--jsx=automatic", "--loader:.ttf=file", '--define:import.meta.env={"BASE_URL":"/","DEV":false}',
  `--alias:@clerk/react/internal=${ui}/src/documents/fixtures/clerk.test-support.ts`,
  `--alias:@clerk/react=${ui}/src/documents/fixtures/clerk.test-support.ts`, `--outfile=${assets}/fixture.js`],
{ cwd: api, stdio: "pipe" });
const server = spawn("pnpm", ["exec", "tsx", "src/white-label-pilot/documents/browser-fixture.test-support.ts", assets],
  { cwd: api, stdio: ["ignore", "pipe", "pipe"], detached: true });
let stderr = "";
server.stderr.on("data", data => { stderr += data; });
let browser;
let activePage;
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
    activePage = page;
    const room = `${origin}/documents.html`;
    await page.goto(room);
    if (viewport.width === 1440) {
      await page.getByTestId("input-invite-email").fill("reader@example.test");
      await page.getByTestId("button-invite").click();
      await page.getByTestId("text-invite-recorded").waitFor();
      await page.locator('[data-testid^="button-notify-invite-"]').click();
      await page.getByTestId("panel-notifications").getByText("Provider accepted", { exact: false }).waitFor();
      await page.locator('[data-testid^="button-notify-invite-"]').click();
      assert.equal(await page.locator('[data-testid^="notification-"]').count(), 1, "Duplicate requests must not create duplicate notices");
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
    await page.locator(`[data-testid^="button-notify-${id}-"]`).click();
    await page.getByTestId("panel-notifications").getByText("Document notice", { exact: true }).last().waitFor();
    if (viewport.width === 1440) {
      await page.getByTestId("input-invite-email").fill("contributor@example.test");
      await page.getByTestId("select-invite-role").selectOption("contributor");
      await page.getByTestId("button-invite").click();
      await page.getByTestId("text-invite-recorded").filter({ hasText: "contributor@example.test" }).waitFor();
      const returning = await context("contributor");
      await returning.p.goto(room);
      await returning.p.getByTestId("panel-upload").waitFor();
      await page.reload();
      await page.getByTestId(`button-details-${id}`).click();
      await page.getByTestId(`checkbox-noncui-grant-${id}`).check();
      await page.getByTestId(`select-grant-${id}`).selectOption({ label: "contributor@example.test (contributor)" });
      await page.getByTestId(`button-grant-${id}`).click();
      await page.locator(`[data-testid^="chip-grant-${id}-"]`).filter({ hasText: "contributor@example.test" }).waitFor();
      await returning.p.reload();
      await returning.p.getByTestId("select-return-document").selectOption(id);
      const returnedBytes = Buffer.from("Synthetic returned original\n");
      await returning.p.getByTestId("input-file").setInputFiles({ name: "returned-original.txt", mimeType: "text/plain", buffer: returnedBytes });
      await returning.p.getByTestId("checkbox-noncui-upload").check();
      await returning.p.getByTestId("button-upload").click();
      await returning.p.getByTestId("text-upload-message").filter({ hasText: "verified and available" }).waitFor();
      await page.reload();
      await page.getByTestId("filter-received").click();
      const returnedRow = page.locator('[data-testid^="row-document-"]').filter({ hasText: "returned-original.txt" });
      await returnedRow.waitFor();
      assert.match(await returnedRow.innerText(), /Returned for:?\s*browser-1440.txt/i);
      const returnedEvent = page.waitForEvent("download");
      await returnedRow.getByRole("button", { name: "Download", exact: true }).click();
      assert(readFileSync(await (await returnedEvent).path()).equals(returnedBytes), "Return original bytes must remain exact");
      await page.getByTestId("filter-all").click();
      await page.getByTestId(`button-details-${id}`).click();
      await page.getByRole("button", { name: "Revoke access for contributor@example.test", exact: true }).click();
      await page.locator(`[data-testid^="chip-grant-${id}-"]`).filter({ hasText: "contributor@example.test" }).waitFor({ state: "detached" });
      await returning.c.close();
    }
    await recipient.p.reload();
    await recipient.p.getByTestId("filter-received").click();
    const downloadEvent = recipient.p.waitForEvent("download");
    await recipient.p.getByTestId(`button-download-${id}`).click();
    const downloaded = await downloadEvent;
    assert(readFileSync(await downloaded.path()).equals(original), "Recipient download must be exact original bytes");
    assert.equal(await recipient.p.getByTestId("panel-upload").count(), 0, "Reader must not get upload controls");
    await page.getByRole("button", { name: "Revoke access for reader@example.test", exact: true }).click();
    await page.locator(`[data-testid^="chip-grant-${id}-"]`).filter({ hasText: "reader@example.test" }).waitFor({ state: "detached" });
    const denied = await recipient.c.request.get(`${origin}/api/white-label-documents/${id}/download`);
    assert.equal(denied.status(), 404, "Previously usable download route must deny after revocation");
    await recipient.p.reload();
    assert.equal(await recipient.p.getByTestId(`button-download-${id}`).count(), 0);
    // Exercise the real IdentityScope with synthetic identity events: no old
    // workspace should remain while an account is denied or the session ends.
    await recipient.p.evaluate(() => { document.cookie = "fixtureIdentity=outsider; path=/"; window.dispatchEvent(new Event("fixture-identity")); });
    await recipient.p.getByTestId("status-error").waitFor();
    assert.equal(await recipient.p.getByTestId("panel-documents").count(), 0);
    await recipient.p.evaluate(() => { document.cookie = "fixtureIdentity=; Max-Age=0; path=/"; window.dispatchEvent(new Event("fixture-identity")); });
    await recipient.p.getByTestId("view-signed-out").waitFor();
    assert.equal(await recipient.p.getByTestId("panel-documents").count(), 0);
    await recipient.p.goto(`${room}?next=https://attacker.example.test&redirect_url=https://attacker.example.test`);
    assert.equal(await recipient.p.getByTestId("fixture-sign-in").getAttribute("href"), room);
    await recipient.p.getByTestId("fixture-sign-in").click();
    await recipient.p.getByTestId("panel-documents").waitFor();
    assert.equal(recipient.p.url(), room);
    await recipient.p.getByTestId("button-sign-out").click();
    await recipient.p.getByTestId("view-signed-out").waitFor();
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
      "reader-role", "rename", "reload", "pending-delete", "retry-delete", "notice-deduplication", "received-filter",
      "synthetic-account-switch", "synthetic-session-expiry", "fixed-post-signin-entry", "synthetic-signout",
      ...(viewport.width === 1440 ? ["contributor-return-upload", "returned-original-download"] : []),
      "no-overflow", "no-browser-errors"] });
    await own.c.close(); await recipient.c.close();
  }
  writeFileSync(path.join(assets, "results.json"), JSON.stringify({ identity: "explicit disposable fixture, not real Clerk",
    storage: "disposable object adapter, not GCS", results }, null, 2));
  process.stdout.write(JSON.stringify(results, null, 2) + "\n");
} catch (error) {
  if (activePage) {
    // Synthetic fixture only: no real account, document or provider data exists here.
    await activePage.screenshot({ path: path.join(assets, "fixture-failure.png"), fullPage: true });
    process.stderr.write((await activePage.locator("body").innerText()).slice(-5000) + "\n");
  }
  throw error;
} finally {
  await browser?.close();
  try { process.kill(-server.pid, "SIGTERM"); } catch {}
}
