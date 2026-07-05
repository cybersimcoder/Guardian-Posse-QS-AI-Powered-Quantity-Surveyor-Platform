/**
 * Playwright accessibility test — reconnecting.html
 *
 * Opens reconnecting.html in a real Chromium browser (via system Chromium or
 * Playwright's own Chromium) and verifies the ARIA live-region / alert
 * attributes in both the default (reconnecting) state and the failure state
 * triggered by ?attempt=30.
 *
 * Checks:
 *  1. .spinner has aria-hidden="true"
 *  2. .reconnecting-msg has role="status" and aria-live="polite"
 *  3. In default state, .reconnecting-msg is visible, .fatal is hidden
 *  4. <p class="fatal"> carries role="alert" in the DOM (static attribute)
 *  5. In failure state (?attempt=30), body gains class "failed"
 *  6. In failure state, .fatal paragraph (role="alert") is visible
 *  7. In failure state, .reconnecting-msg is hidden (display:none)
 *
 * Run:
 *   node scripts/offline/macos-app/reconnecting-a11y.test.mjs
 *   pnpm --filter @workspace/scripts run test:a11y-reconnecting
 */

import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const htmlPath = resolve(join(__dirname, "reconnecting.html"));
const fileUrl = `file://${htmlPath}`;

/** Try to locate the system Chromium installed via Nix. */
function findSystemChromium() {
  try {
    const path = execSync("which chromium", { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
    if (path && existsSync(path)) return path;
  } catch {}
  const candidates = [
    "/nix/store",
  ];
  // Walk /nix/store looking for a chromium binary (expensive, skip)
  return null;
}

const systemChromium = findSystemChromium();

async function runTests() {
  const launchOptions = {
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  };
  if (systemChromium) {
    launchOptions.executablePath = systemChromium;
  }

  const browser = await chromium.launch(launchOptions);
  let passed = 0;
  let failed = 0;

  function pass(msg) {
    console.log(`PASS  ${msg}`);
    passed++;
  }
  function fail(msg, err) {
    console.error(`FAIL  ${msg}`);
    if (err) console.error(`      ${err.message || err}`);
    failed++;
  }

  try {
    // -----------------------------------------------------------------------
    // State A — default (reconnecting) state: no query params
    // -----------------------------------------------------------------------
    {
      const page = await browser.newPage();
      await page.goto(fileUrl, { waitUntil: "domcontentloaded" });

      // 1. Spinner is aria-hidden
      try {
        const spinnerAriaHidden = await page.$eval(
          ".spinner",
          (el) => el.getAttribute("aria-hidden")
        );
        assert.equal(spinnerAriaHidden, "true");
        pass('[default state] .spinner has aria-hidden="true"');
      } catch (e) { fail('[default state] .spinner aria-hidden check', e); }

      // 2. .reconnecting-msg has role="status"
      try {
        const role = await page.$eval(".reconnecting-msg", (el) => el.getAttribute("role"));
        assert.equal(role, "status");
        pass('[default state] .reconnecting-msg has role="status"');
      } catch (e) { fail('[default state] .reconnecting-msg role check', e); }

      // 3. .reconnecting-msg has aria-live="polite"
      try {
        const ariaLive = await page.$eval(".reconnecting-msg", (el) => el.getAttribute("aria-live"));
        assert.equal(ariaLive, "polite");
        pass('[default state] .reconnecting-msg has aria-live="polite"');
      } catch (e) { fail('[default state] .reconnecting-msg aria-live check', e); }

      // 4. .reconnecting-msg is visible (display != none)
      try {
        const display = await page.$eval(
          ".reconnecting-msg",
          (el) => getComputedStyle(el).display
        );
        assert.notEqual(display, "none", ".reconnecting-msg should be visible in default state");
        pass("[default state] .reconnecting-msg is visible");
      } catch (e) { fail("[default state] .reconnecting-msg visibility check", e); }

      // 5. body does NOT have class "failed"
      try {
        const hasFailed = await page.$eval("body", (el) => el.classList.contains("failed"));
        assert.equal(hasFailed, false);
        pass("[default state] body does NOT have class 'failed'");
      } catch (e) { fail("[default state] body.failed absence check", e); }

      // 6. <p class="fatal"> has role="alert" in DOM (static attribute)
      try {
        const fatalRole = await page.$eval("p.fatal", (el) => el.getAttribute("role"));
        assert.equal(fatalRole, "alert");
        pass('[default state] <p class="fatal"> has role="alert" in DOM');
      } catch (e) { fail('[default state] p.fatal role="alert" check', e); }

      // 7. .fatal paragraph is hidden in default state
      try {
        const fatalDisplay = await page.$eval(
          "p.fatal",
          (el) => getComputedStyle(el).display
        );
        assert.equal(fatalDisplay, "none", "Fatal paragraph should be hidden in default state");
        pass("[default state] p.fatal is hidden (display:none)");
      } catch (e) { fail("[default state] p.fatal hidden check", e); }

      await page.close();
    }

    // -----------------------------------------------------------------------
    // State B — failure state: ?attempt=30 (attempt >= max → body.failed)
    // -----------------------------------------------------------------------
    {
      const page = await browser.newPage();
      await page.goto(`${fileUrl}?attempt=30&max=30`, { waitUntil: "domcontentloaded" });

      // 8. body has class "failed"
      try {
        const hasFailed = await page.$eval("body", (el) => el.classList.contains("failed"));
        assert.equal(hasFailed, true, "body must have class 'failed' when attempt >= max");
        pass('[failure state] body has class "failed"');
      } catch (e) { fail('[failure state] body.failed class check', e); }

      // 9. <p class="fatal"> is visible
      try {
        const fatalDisplay = await page.$eval(
          "p.fatal",
          (el) => getComputedStyle(el).display
        );
        assert.notEqual(fatalDisplay, "none", "Fatal paragraph should be visible in failure state");
        pass('[failure state] p.fatal (role="alert") is visible');
      } catch (e) { fail('[failure state] p.fatal visible check', e); }

      // 10. <p class="fatal"> still has role="alert"
      try {
        const fatalRole = await page.$eval("p.fatal", (el) => el.getAttribute("role"));
        assert.equal(fatalRole, "alert");
        pass('[failure state] p.fatal has role="alert" in failure state');
      } catch (e) { fail('[failure state] p.fatal role="alert" in failure state', e); }

      // 11. .reconnecting-msg is hidden in failure state
      try {
        const reconnDisplay = await page.$eval(
          ".reconnecting-msg",
          (el) => getComputedStyle(el).display
        );
        assert.equal(reconnDisplay, "none", "reconnecting-msg should be hidden in failure state");
        pass("[failure state] .reconnecting-msg is hidden (display:none)");
      } catch (e) { fail("[failure state] .reconnecting-msg hidden check", e); }

      // 12. Spinner still has aria-hidden="true" in failure state
      try {
        const spinnerAriaHidden = await page.$eval(
          ".spinner",
          (el) => el.getAttribute("aria-hidden")
        );
        assert.equal(spinnerAriaHidden, "true");
        pass('[failure state] .spinner still has aria-hidden="true"');
      } catch (e) { fail('[failure state] .spinner aria-hidden in failure state', e); }

      await page.close();
    }
  } finally {
    await browser.close();
  }

  // Summary
  console.log(`\n${passed + failed} checks: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  } else {
    console.log("All accessibility checks passed for reconnecting.html");
  }
}

runTests().catch((err) => {
  console.error("Test runner error:", err);
  process.exit(1);
});
