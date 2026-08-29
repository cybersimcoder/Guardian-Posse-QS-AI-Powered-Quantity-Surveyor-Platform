#!/usr/bin/env node
/**
 * Live CPWEAEO GUI acceptance test.
 *
 * This deliberately tests two different trust boundaries:
 *   1. The public Brown Federal synthetic demo renders and its local
 *      read-only interactions work.
 *   2. The connected Brown Federal workspace refuses anonymous access.
 *
 * It never supplies credentials and never treats synthetic data as telemetry.
 *
 * Usage:
 *   GUI_BASE_URL=http://127.0.0.1:80 pnpm --filter @workspace/scripts run test:live-gui
 *
 * Optional outputs:
 *   GUI_REPORT=/tmp/cpweaeo-live-gui.json
 *   GUI_SCREENSHOT=/tmp/cpweaeo-brown-federal-demo.png
 */
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const baseUrl = (process.env.GUI_BASE_URL || "http://127.0.0.1:80").replace(/\/+$/, "");
const reportPath = process.env.GUI_REPORT || "/tmp/cpweaeo-live-gui.json";
const screenshotPath = process.env.GUI_SCREENSHOT || "/tmp/cpweaeo-brown-federal-demo.png";
function resolveChromiumPath() {
  if (process.env.CHROMIUM_EXECUTABLE) return process.env.CHROMIUM_EXECUTABLE;
  for (const candidate of ["chromium", "chromium-browser", "google-chrome"]) {
    try {
      return execFileSync("which", [candidate], { encoding: "utf8" }).trim();
    } catch {
      // Try the next system browser before allowing Playwright to use its own.
    }
  }
  return undefined;
}

const chromiumPath = resolveChromiumPath();

const checks = [];
const check = (id, passed, detail) => {
  checks.push({ id, passed, detail });
  console.log(`${passed ? "PASS" : "FAIL"} ${id}: ${detail}`);
};

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(chromiumPath ? { executablePath: chromiumPath } : {}),
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  await page.goto(`${baseUrl}/brown-federal-demo`, { waitUntil: "networkidle" });
  const demoBody = await page.locator("body").innerText();
  check(
    "public-demo-title",
    (await page.title()) === "Brown Federal Services | Federal Program Intelligence Demo",
    await page.title(),
  );
  check("public-demo-brand", demoBody.includes("BROWN FEDERAL"), "Brown Federal identity rendered");
  check(
    "public-demo-boundary",
    demoBody.includes("SYNTHETIC DEMO ENVIRONMENT") &&
      /not connected to production telemetry/i.test(demoBody),
    "synthetic/read-only boundary is visible",
  );
  check(
    "public-demo-panels",
    ["Node Availability", "Receipt Acceptance", "Telemetry Freshness", "Attention Required"]
      .every((label) => demoBody.includes(label)),
    "all four operational panels rendered",
  );
  check(
    "public-demo-brand-isolation",
    !/guardian\s+posse|guardian\s+qs|kojie/i.test(demoBody),
    "partner brands are absent from the white-label surface",
  );

  await page.getByRole("button", { name: /refresh synthetic operational signals/i }).click();
  const refreshStatus = page.getByTestId("signal-refresh-status");
  await refreshStatus.waitFor({ state: "visible" });
  const refreshText = await refreshStatus.innerText();
  check(
    "public-demo-refresh",
    /refreshing synthetic snapshot/i.test(refreshText),
    refreshText,
  );

  await page.getByRole("button", { name: /open synthetic evidence receipt REC-8991/i }).click();
  const receiptClass = await page.locator("#brown-federal-REC-8991").getAttribute("class");
  check(
    "public-demo-evidence-navigation",
    (receiptClass || "").includes("ring-2"),
    "REC-8991 receipt received focus",
  );

  await page.screenshot({ path: screenshotPath, fullPage: true });
  check("public-demo-browser-errors", consoleErrors.length === 0 && pageErrors.length === 0,
    `console errors=${consoleErrors.length}, page errors=${pageErrors.length}`);

  const workspaceResponse = await page.goto(`${baseUrl}/brown-federal-workspace`, {
    waitUntil: "networkidle",
  });
  const workspaceBody = await page.locator("body").innerText();
  const workspaceUrl = new URL(page.url());
  check(
    "connected-workspace-auth-redirect",
    workspaceUrl.pathname === "/sign-in" && workspaceUrl.searchParams.get("next") === "/brown-federal-workspace",
    page.url(),
  );
  check(
    "connected-workspace-branded-gate",
    /Sign in to Brown Federal Services/i.test(workspaceBody) &&
      /connected pilot workspace/i.test(workspaceBody),
    "Brown Federal authentication boundary rendered",
  );

  const telemetryResponse = await page.request.get(
    `${baseUrl}/api/white-label-workspaces/brown-federal-services/telemetry?limit=1`,
  );
  const telemetryBody = await telemetryResponse.text();
  check(
    "connected-workspace-api-denies-anonymous",
    [401, 403].includes(telemetryResponse.status()),
    `HTTP ${telemetryResponse.status()}`,
  );
  check(
    "connected-workspace-no-telemetry-leak",
    !/"events"\s*:|"sources"\s*:/.test(telemetryBody),
    "anonymous response contains no telemetry collections",
  );

  const report = {
    schema: "cpweaeo.live-gui-acceptance.v1",
    baseUrl,
    testedAt: new Date().toISOString(),
    screenshotPath,
    connectedWorkspaceHttpStatus: telemetryResponse.status(),
    checks,
    result: checks.every((item) => item.passed) ? "PASS" : "FAIL",
    scope: {
      publicDemo: "browser-rendered synthetic read-only GUI and local interactions",
      connectedWorkspace: "anonymous denial boundary only; no credentials supplied",
      physicalPi: "not tested by this browser run",
    },
  };
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`Report: ${reportPath}`);
  console.log(`Screenshot: ${screenshotPath}`);
  if (report.result !== "PASS") process.exitCode = 1;
} catch (error) {
  const report = {
    schema: "cpweaeo.live-gui-acceptance.v1",
    baseUrl,
    testedAt: new Date().toISOString(),
    checks,
    result: "ERROR",
    error: error instanceof Error ? error.message : String(error),
  };
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.error(`ERROR live GUI acceptance: ${report.error}`);
  console.error(`Report: ${reportPath}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
}