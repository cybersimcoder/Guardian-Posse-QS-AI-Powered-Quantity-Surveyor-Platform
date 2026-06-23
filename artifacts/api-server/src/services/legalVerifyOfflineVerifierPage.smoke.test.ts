// ─── Smoke guard: the offline verifier PAGE actually boots in a browser ───────
//
// The sibling drift suite (legalVerifyOfflineVerifier.drift.test.ts) proves the
// LOGIC inside public/verify-bundle.html is correct by *slicing the script out*
// and running fragments under a Function()/jsdom. That is powerful, but it never
// loads the page as a whole — so a broken markup change would sail through:
//   • a missing/renamed #drop, #file or #result element,
//   • a malformed <script> tag that throws on boot,
//   • CSS that hides the drop zone (display:none),
//   • DOM wiring that references an element that no longer exists.
// Every fragment test would stay green while the real saved page is dead.
//
// This suite loads the ENTIRE verify-bundle.html in jsdom with scripts enabled,
// asserts it boots without a single script error, asserts the key structural
// elements exist and are wired + visible, and drives a real file selection end
// to end against the fully-loaded page to confirm a verdict renders.

import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { JSDOM, VirtualConsole } from "jsdom";

import { buildBundle, type BundleSource } from "./legalVerifyBundle.js";

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACT = resolve(here, "../../../verified-legal-ai");
const HTML_PATH = resolve(ARTIFACT, "public/verify-bundle.html");

function source(overrides: Partial<BundleSource> = {}): BundleSource {
  return {
    inputHash: "a".repeat(64),
    outputHash: "b".repeat(64),
    groundingHash: "c".repeat(64),
    lcraChain: [{ tag: "d".repeat(64) }, { tag: "e".repeat(64) }],
    rawConfidence: 81,
    confidence: 74,
    calibrationApplied: "platt",
    verdict: "verified",
    regulatoryEvidence: [{ framework: "ABA", ruleId: "1.1" }],
    ...overrides,
  };
}

// Load the whole page exactly as a saved-and-opened file would run it. We capture
// every script-level error (jsdomError) and every uncaught window error so a
// boot-time throw fails the test loudly instead of silently leaving a dead page.
function bootPage(): {
  dom: JSDOM;
  document: Document;
  window: Window & typeof globalThis;
  scriptErrors: string[];
} {
  const html = readFileSync(HTML_PATH, "utf8");
  const scriptErrors: string[] = [];

  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (err: Error) => {
    scriptErrors.push(err.message);
  });

  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    virtualConsole,
    url: "https://example.test/verify-bundle.html",
  });

  const window = dom.window as unknown as Window & typeof globalThis;
  window.addEventListener("error", (e: ErrorEvent) => {
    scriptErrors.push(e.message || String(e.error));
  });

  return { dom, document: window.document, window, scriptErrors };
}

describe("offline verifier page — boots without script errors", () => {
  it("loads the full HTML and runs its inline script clean", () => {
    const { scriptErrors } = bootPage();
    expect(scriptErrors).toEqual([]);
  });
});

describe("offline verifier page — key structural elements are present and wired", () => {
  let document: Document;
  let window: Window & typeof globalThis;

  beforeAll(() => {
    ({ document, window } = bootPage());
  });

  it("exposes #drop, #file and #result after load", () => {
    const drop = document.getElementById("drop");
    const file = document.getElementById("file");
    const result = document.getElementById("result");

    expect(drop, "#drop drop zone must exist").not.toBeNull();
    expect(file, "#file input must exist").not.toBeNull();
    expect(result, "#result output container must exist").not.toBeNull();
  });

  it("#file is a JSON file input nested inside the #drop zone", () => {
    const drop = document.getElementById("drop")!;
    const file = document.getElementById("file") as HTMLInputElement;

    expect(file.tagName).toBe("INPUT");
    expect(file.getAttribute("type")).toBe("file");
    // the input must actually live inside the drop zone the user clicks
    expect(drop.contains(file)).toBe(true);
  });

  it("the #drop zone is visible (not display:none / visibility:hidden)", () => {
    const drop = document.getElementById("drop")!;
    const style = window.getComputedStyle(drop);
    expect(style.display).not.toBe("none");
    expect(style.visibility).not.toBe("hidden");
  });
});

describe("offline verifier page — drives a real file selection end to end", () => {
  it("renders a 'verified offline' verdict for a clean downloaded bundle", async () => {
    const { document, window, scriptErrors } = bootPage();
    // The embedded SHA-256 reaches for window.TextEncoder, which jsdom does not
    // expose by default. Provide the platform encoder so the page hashes exactly
    // as a real browser would when the user picks a file.
    (window as unknown as { TextEncoder: typeof TextEncoder }).TextEncoder = TextEncoder;

    const fileInput = document.getElementById("file") as HTMLInputElement;
    const result = document.getElementById("result")!;
    expect(result.innerHTML.trim()).toBe("");

    // A real, server-built export envelope — the exact shape "Download bundle" emits.
    const bundle = buildBundle(source(), null);
    const payload = JSON.stringify({ bundle });
    const fileObj = new window.File([payload], "bundle.json", { type: "application/json" });

    // Put the file on the input and fire the same 'change' event a real pick does.
    Object.defineProperty(fileInput, "files", {
      configurable: true,
      value: [fileObj],
    });
    fileInput.dispatchEvent(new window.Event("change"));

    // FileReader.readAsText resolves on a microtask/macrotask; poll until rendered.
    await waitFor(() => result.querySelector(".verdict") !== null);

    expect(scriptErrors).toEqual([]);
    const verdict = result.querySelector(".verdict")!;
    expect(verdict.classList.contains("ok")).toBe(true);
    expect(verdict.classList.contains("bad")).toBe(false);
    expect(verdict.textContent).toContain("Bundle verified offline");
  });
});

async function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for the page to render a verdict.");
    }
    await new Promise((r) => setTimeout(r, 10));
  }
}
