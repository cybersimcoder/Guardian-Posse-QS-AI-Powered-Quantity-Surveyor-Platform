/**
 * Playwright accessibility test — setup.html
 *
 * Opens setup.html in a real Chromium browser and verifies the ARIA
 * attributes across three installer states:
 *
 *   State A (running)  — default page load, install running
 *   State B (error)    — installer emits { type: "error", text: … }
 *   State C (done)     — installer emits { type: "done",  text: … }
 *
 * window.gpSetup is mocked via page.addInitScript() before navigation so
 * the page's own script can register its onInstaller callback normally; test
 * code then fires events by calling window.gpSetup._fire({…}).
 *
 * Checks (13 total):
 *  [running] 1.  #spinner has aria-hidden="true"
 *  [running] 2.  #log-box has role="log"
 *  [running] 3.  #log-box has aria-live="polite"
 *  [running] 4.  #log-box has aria-label
 *  [running] 5.  #status-text has role="status"
 *  [running] 6.  #status-text has aria-live="polite"
 *  [running] 7.  #cancel-btn is enabled
 *  [error]   8.  #status-text updates to failure message
 *  [error]   9.  #spinner is hidden (display:none)
 *  [error]   10. error line appears in #log-box
 *  [done]    11. #status-text updates to launch message
 *  [done]    12. #cancel-btn becomes disabled
 *  [done]    13. done line appears in #log-box
 *
 * Run:
 *   node scripts/offline/macos-app/setup-a11y.test.mjs
 *   pnpm --filter @workspace/scripts run test:a11y-setup
 */

import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const htmlPath  = resolve(join(__dirname, "setup.html"));
const fileUrl   = `file://${htmlPath}`;

function findSystemChromium() {
  try {
    const path = execSync("which chromium", { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
    if (path && existsSync(path)) return path;
  } catch {}
  return null;
}

const systemChromium = findSystemChromium();

/** Inject a mock window.gpSetup before the page script runs. */
const mockScript = () => {
  let _handler = null;
  window.gpSetup = {
    onInstaller(fn) { _handler = fn; },
    cancel() {},
    _fire(event) { if (_handler) _handler(event); },
  };
};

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
    // -------------------------------------------------------------------------
    // State A — running (default page load)
    // -------------------------------------------------------------------------
    {
      const page = await browser.newPage();
      await page.addInitScript(mockScript);
      await page.goto(fileUrl, { waitUntil: "domcontentloaded" });

      // 1. Spinner is aria-hidden (decorative)
      try {
        const hidden = await page.$eval("#spinner", (el) => el.getAttribute("aria-hidden"));
        assert.equal(hidden, "true");
        pass('[running] #spinner has aria-hidden="true"');
      } catch (e) { fail('[running] #spinner aria-hidden check', e); }

      // 2. Log box has role="log"
      try {
        const role = await page.$eval("#log-box", (el) => el.getAttribute("role"));
        assert.equal(role, "log");
        pass('[running] #log-box has role="log"');
      } catch (e) { fail('[running] #log-box role check', e); }

      // 3. Log box has aria-live="polite"
      try {
        const live = await page.$eval("#log-box", (el) => el.getAttribute("aria-live"));
        assert.equal(live, "polite");
        pass('[running] #log-box has aria-live="polite"');
      } catch (e) { fail('[running] #log-box aria-live check', e); }

      // 4. Log box has an aria-label
      try {
        const label = await page.$eval("#log-box", (el) => el.getAttribute("aria-label"));
        assert.ok(label && label.length > 0, "aria-label must be non-empty");
        pass('[running] #log-box has aria-label');
      } catch (e) { fail('[running] #log-box aria-label check', e); }

      // 5. Status text has role="status"
      try {
        const role = await page.$eval("#status-text", (el) => el.getAttribute("role"));
        assert.equal(role, "status");
        pass('[running] #status-text has role="status"');
      } catch (e) { fail('[running] #status-text role check', e); }

      // 6. Status text has aria-live="polite"
      try {
        const live = await page.$eval("#status-text", (el) => el.getAttribute("aria-live"));
        assert.equal(live, "polite");
        pass('[running] #status-text has aria-live="polite"');
      } catch (e) { fail('[running] #status-text aria-live check', e); }

      // 7. Cancel button is enabled in default state
      try {
        const disabled = await page.$eval("#cancel-btn", (el) => el.disabled);
        assert.equal(disabled, false, "#cancel-btn must be enabled while running");
        pass('[running] #cancel-btn is enabled');
      } catch (e) { fail('[running] #cancel-btn enabled check', e); }

      await page.close();
    }

    // -------------------------------------------------------------------------
    // State B — error state (installer emits { type: "error", text: … })
    // -------------------------------------------------------------------------
    {
      const page = await browser.newPage();
      await page.addInitScript(mockScript);
      await page.goto(fileUrl, { waitUntil: "domcontentloaded" });

      await page.evaluate(() => {
        window.gpSetup._fire({ type: "error", text: "disk full" });
      });

      // 8. Status text updated to failure message
      try {
        const text = await page.$eval("#status-text", (el) => el.textContent);
        assert.equal(text, "Setup failed. See output above.");
        pass('[error] #status-text shows failure message');
      } catch (e) { fail('[error] #status-text failure message check', e); }

      // 9. Spinner is hidden after error
      try {
        const display = await page.$eval("#spinner", (el) => el.style.display);
        assert.equal(display, "none", "#spinner must be hidden after error");
        pass('[error] #spinner is hidden (display:none)');
      } catch (e) { fail('[error] #spinner hidden check', e); }

      // 10. Error line appears in log-box
      try {
        const hasErrorLine = await page.$eval("#log-box", (el) => {
          return Array.from(el.querySelectorAll(".line.error")).length > 0;
        });
        assert.equal(hasErrorLine, true, "An .line.error element must be in #log-box");
        pass('[error] error line (.line.error) present in #log-box');
      } catch (e) { fail('[error] error line in #log-box check', e); }

      await page.close();
    }

    // -------------------------------------------------------------------------
    // State C — done state (installer emits { type: "done", text: … })
    // -------------------------------------------------------------------------
    {
      const page = await browser.newPage();
      await page.addInitScript(mockScript);
      await page.goto(fileUrl, { waitUntil: "domcontentloaded" });

      await page.evaluate(() => {
        window.gpSetup._fire({ type: "done", text: "Installation complete." });
      });

      // 11. Status text updated to launch message
      try {
        const text = await page.$eval("#status-text", (el) => el.textContent);
        assert.equal(text, "Setup complete — launching app…");
        pass('[done] #status-text shows launch message');
      } catch (e) { fail('[done] #status-text launch message check', e); }

      // 12. Cancel button disabled after done
      try {
        const disabled = await page.$eval("#cancel-btn", (el) => el.disabled);
        assert.equal(disabled, true, "#cancel-btn must be disabled after done");
        pass('[done] #cancel-btn is disabled');
      } catch (e) { fail('[done] #cancel-btn disabled check', e); }

      // 13. Done line appears in log-box
      try {
        const hasDoneLine = await page.$eval("#log-box", (el) => {
          return Array.from(el.querySelectorAll(".line.done")).length > 0;
        });
        assert.equal(hasDoneLine, true, "A .line.done element must be in #log-box");
        pass('[done] done line (.line.done) present in #log-box');
      } catch (e) { fail('[done] done line in #log-box check', e); }

      await page.close();
    }
  } finally {
    await browser.close();
  }

  console.log(`\n${passed + failed} checks: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  } else {
    console.log("All accessibility checks passed for setup.html");
  }
}

runTests().catch((err) => {
  console.error("Test runner error:", err);
  process.exit(1);
});
