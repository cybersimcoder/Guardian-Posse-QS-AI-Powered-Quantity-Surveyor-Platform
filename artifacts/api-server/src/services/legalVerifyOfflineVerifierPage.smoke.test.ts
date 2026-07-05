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

import {
  buildBundle,
  buildAuditPack,
  LEAF_PREFIX,
  NODE_PREFIX,
  CHAIN_PREFIX,
  AUDIT_PACK_GENESIS,
  type BundleSource,
  type AuditPackRow,
  type VerifiableBundle,
} from "./legalVerifyBundle.js";

// The auditor-facing single-run download envelope is assembled by the SAME
// emitter the browser "Download bundle" button uses. Importing it means this
// test exercises the EXACT shape the app ships — format tag, scheme block, and
// the bundle wrapper all come from product code, so any prefix rename, scheme
// field change, or chain-rule drift on EITHER side flips this test red.
import {
  buildBundleExport,
  type BundleExport,
} from "../../../verified-legal-ai/src/lib/bundleExport.ts";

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

// Drive an arbitrary downloaded-file payload through the FULLY LOADED page exactly
// as a real user picking a file would: write JSON to a File, put it on #file, fire
// 'change', and wait for the page to render a verdict. Returns the rendered verdict
// element, the #result container and any boot/runtime script errors so each test
// can assert on what the page actually showed.
//
// FileReader root-cause note: jsdom's real FileReader.readAsText fires its onload
// as an async macrotask (via setImmediate/setTimeout internally). Under the full CI
// suite, the Node.js event loop is heavily contended — those macrotasks can be
// delayed by many seconds, causing the verdict to never appear within vitest's 5s
// default test timeout. The page assigns reader.onload BEFORE calling
// reader.readAsText, so a synchronous stub that fires onload inline is correct and
// exercises exactly the same inline-script verification logic. The verdict is
// rendered synchronously inside dispatchEvent, so waitFor trivially passes on its
// first poll regardless of CI load.
async function drivePayload(payload: unknown): Promise<{
  verdict: Element;
  result: HTMLElement;
  scriptErrors: string[];
}> {
  const { document, window, scriptErrors } = bootPage();
  // The embedded SHA-256 reaches for window.TextEncoder, which jsdom does not
  // expose by default. Provide the platform encoder so the page hashes exactly
  // as a real browser would when the user picks a file.
  (window as unknown as { TextEncoder: typeof TextEncoder }).TextEncoder = TextEncoder;

  const payloadJson = JSON.stringify(payload);

  // Replace jsdom's async FileReader with a synchronous stub. The page's
  // handleFile() sets reader.onload before calling reader.readAsText(), so
  // calling onload synchronously inside readAsText() is correct. This removes
  // the async scheduling delay that causes timeouts under CI load.
  (window as unknown as { FileReader: unknown }).FileReader = class SyncFileReader {
    result: string | null = null;
    onload: ((e: { target: SyncFileReader }) => void) | null = null;
    onerror: (() => void) | null = null;
    readAsText(_file: unknown): void {
      this.result = payloadJson;
      if (this.onload) this.onload({ target: this });
    }
  };

  const fileInput = document.getElementById("file") as HTMLInputElement;
  const result = document.getElementById("result")!;
  expect(result.innerHTML.trim()).toBe("");

  const fileObj = new window.File([payloadJson], "bundle.json", {
    type: "application/json",
  });

  // Put the file on the input and fire the same 'change' event a real pick does.
  Object.defineProperty(fileInput, "files", {
    configurable: true,
    value: [fileObj],
  });
  fileInput.dispatchEvent(new window.Event("change"));

  // The verdict is rendered synchronously (SyncFileReader fires onload inline),
  // so this poll completes on its first check. It is kept as a clear assertion
  // boundary: a page that never renders a verdict still fails here loudly.
  await waitFor(() => result.querySelector(".verdict") !== null);

  return { verdict: result.querySelector(".verdict")!, result, scriptErrors };
}

// Wrap a (possibly tampered) bundle in the EXACT single-run download envelope the
// "Download bundle" button emits via the shared emitter (buildBundleExport): the
// `{ format, scheme, bundle, … }` body — NOT a bare `{ bundle }`. The browser now
// applies the same single-bundle contract gate as the CLI, which rejects a
// scheme-absent download outright, so every clean/tampered verdict test must drive
// the complete envelope to reach verify() at all.
function exportOf(bundle: ReturnType<typeof buildBundle>): BundleExport {
  return buildBundleExport(bundle as unknown as VerifiableBundle, "1".repeat(32));
}

describe("offline verifier page — drives a real file selection end to end", () => {
  it("renders a 'verified offline' verdict for a clean downloaded bundle", async () => {
    // A real, server-built export envelope — the exact shape "Download bundle" emits.
    const bundle = buildBundle(source(), null);
    const { verdict, scriptErrors } = await drivePayload(exportOf(bundle));

    expect(scriptErrors).toEqual([]);
    expect(verdict.classList.contains("ok")).toBe(true);
    expect(verdict.classList.contains("bad")).toBe(false);
    expect(verdict.textContent).toContain("Bundle verified offline");
  });
});

describe("offline verifier page — visibly REJECTS a tampered bundle", () => {
  // A tampered bundle must never render the green "verified" verdict. These tests
  // fail loudly if the page ever accepts altered evidence or silently swallows the
  // mismatch into an error/empty state instead of a visible failure verdict.
  function expectRejected(verdict: Element): void {
    // The verdict must be the RED failure state, never the green OK state.
    expect(verdict.classList.contains("bad")).toBe(true);
    expect(verdict.classList.contains("ok")).toBe(false);
    expect(verdict.textContent).toContain("Verification failed");
    // And it must NEVER claim the bundle verified.
    expect(verdict.textContent).not.toContain("Bundle verified offline");
  }

  it("rejects a bundle whose output leaf hash no longer matches its value", async () => {
    const bundle = buildBundle(source(), null);
    // Corrupt the OUTPUT leaf's value after the fact. Its stored leafHash now no
    // longer recomputes from (label, value) → the "Leaf hashes recompute" check
    // must fail and the whole verdict must flip to rejected.
    const outputLeaf = bundle.leaves.find((l) => l.label === "output")!;
    outputLeaf.value = "f".repeat(64);

    const { verdict, result, scriptErrors } = await drivePayload(exportOf(bundle));

    expect(scriptErrors).toEqual([]);
    expectRejected(verdict);
    // The specific failing check is surfaced with a red mark, not hidden.
    const leafCheck = Array.from(result.querySelectorAll(".check")).find((c) =>
      c.textContent?.includes("Leaf hashes recompute"),
    )!;
    expect(leafCheck).toBeTruthy();
    expect(leafCheck.querySelector(".mark.bad")).not.toBeNull();
  });

  it("rejects a bundle whose grounding leaf hash was swapped", async () => {
    const bundle = buildBundle(source(), null);
    // Tamper the leafHash itself (not the value): the recomputed leaf no longer
    // equals the stored hash, AND the Merkle root no longer rebuilds from the
    // altered leaf hash. Both checks must go red.
    const groundingLeaf = bundle.leaves.find((l) => l.label === "grounding")!;
    groundingLeaf.leafHash = "0".repeat(64);

    const { verdict, scriptErrors } = await drivePayload(exportOf(bundle));

    expect(scriptErrors).toEqual([]);
    expectRejected(verdict);
  });

  it("rejects a bundle whose chained head no longer re-derives", async () => {
    const bundle = buildBundle(source(), null);
    // Break the cross-run chain tag. The "Chained head re-derives" check folds
    // prevRoot + root and compares to chainedHead; a corrupted head must reject.
    bundle.chainedHead = "9".repeat(64);

    const { verdict, result, scriptErrors } = await drivePayload(exportOf(bundle));

    expect(scriptErrors).toEqual([]);
    expectRejected(verdict);
    const chainCheck = Array.from(result.querySelectorAll(".check")).find((c) =>
      c.textContent?.includes("Chained head re-derives"),
    )!;
    expect(chainCheck).toBeTruthy();
    expect(chainCheck.querySelector(".mark.bad")).not.toBeNull();
  });

  it("rejects a bundle whose published Merkle root was altered", async () => {
    const bundle = buildBundle(source(), null);
    // Swap the published root. Leaf hashes still recompute, but the rebuilt root
    // no longer equals the published one → "Merkle root rebuilds" must fail.
    bundle.root = "1".repeat(64);

    const { verdict, result, scriptErrors } = await drivePayload(exportOf(bundle));

    expect(scriptErrors).toEqual([]);
    expectRejected(verdict);
    const rootCheck = Array.from(result.querySelectorAll(".check")).find((c) =>
      c.textContent?.includes("Merkle root rebuilds"),
    )!;
    expect(rootCheck).toBeTruthy();
    expect(rootCheck.querySelector(".mark.bad")).not.toBeNull();
  });
});

// Build the EXACT single-run download envelope a user gets from "Download
// bundle": a server-built genesis bundle wrapped by the SHARED emitter
// (buildBundleExport). This is the `{ format, scheme, bundle, … }` shape the app
// writes to disk — NOT a bare bundle — so a green result genuinely exercises the
// emitter↔verifier scheme contract the auditor relies on offline.
function serverEmittedBundleExport(): BundleExport {
  const bundle = buildBundle(source(), null);
  return buildBundleExport(bundle as unknown as VerifiableBundle, "1".repeat(32));
}

describe("offline verifier page — round-trips a REAL single-bundle download export", () => {
  // Every verdict test above now drives the SINGLE-RUN export envelope
  // (buildBundleExport: the `{ format, scheme, bundle, … }` body the "Download
  // bundle" button writes), because the browser applies the same single-bundle
  // contract gate as the CLI and rejects a scheme-absent `{ bundle }` outright.
  // This test additionally asserts the envelope's scheme contract end-to-end: the
  // emitter and the page share the format tag, leaf/node/chain prefixes and genesis
  // sentinel only by convention; if either side drifts this test goes red.
  it("renders 'Bundle verified offline' for the exact single-run download envelope", async () => {
    const env = serverEmittedBundleExport();

    // Sanity: this is the real single-bundle export envelope, not a bare bundle
    // and not an audit pack — so a green result below genuinely exercises the
    // wrapped single-bundle path + scheme contract, not the pack path.
    expect(env.format).toBe("verified-legal-ai/compliance-bundle");
    expect(env.scheme.leafPrefix).toBe("VCB-LEAF-v1\u0000");
    expect(env.scheme.nodePrefix).toBe("VCB-NODE-v1\u0000");
    expect(env.scheme.chainPrefix).toBe("VCB-CHAIN-v1\u0000");
    expect(env.scheme.genesis).toBe("GENESIS");
    expect((env as { runs?: unknown }).runs).toBeUndefined();

    const { verdict, scriptErrors } = await drivePayload(env);

    expect(scriptErrors).toEqual([]);
    expect(verdict.classList.contains("ok")).toBe(true);
    expect(verdict.classList.contains("bad")).toBe(false);
    expect(verdict.textContent).toContain("Bundle verified offline");
  });

  it("rejects the single-bundle envelope the moment a leaf value is tampered", async () => {
    // Guards the PASS above against being vacuously green: take the SAME export
    // envelope and corrupt one leaf value. Its stored leafHash no longer
    // recomputes → the "Leaf hashes recompute" check fails and the verdict flips.
    const env = serverEmittedBundleExport();
    const outputLeaf = env.bundle.leaves.find((l) => l.label === "output")!;
    outputLeaf.value = "f".repeat(64);

    const { verdict, result, scriptErrors } = await drivePayload(env);

    expect(scriptErrors).toEqual([]);
    expect(verdict.classList.contains("bad")).toBe(true);
    expect(verdict.classList.contains("ok")).toBe(false);
    expect(verdict.textContent).toContain("Verification failed");
    expect(verdict.textContent).not.toContain("Bundle verified offline");
    const leafCheck = Array.from(result.querySelectorAll(".check")).find((c) =>
      c.textContent?.includes("Leaf hashes recompute"),
    )!;
    expect(leafCheck).toBeTruthy();
    expect(leafCheck.querySelector(".mark.bad")).not.toBeNull();
  });

  it("rejects the single-bundle envelope when the published Merkle root is altered", async () => {
    // A different angle on vacuous-green: leaf values are untouched (their hashes
    // still recompute), but the published root is swapped. The Merkle rebuild no
    // longer equals the published root → "Merkle root rebuilds" must fail.
    const env = serverEmittedBundleExport();
    env.bundle.root = "1".repeat(64);

    const { verdict, result, scriptErrors } = await drivePayload(env);

    expect(scriptErrors).toEqual([]);
    expect(verdict.classList.contains("bad")).toBe(true);
    expect(verdict.classList.contains("ok")).toBe(false);
    expect(verdict.textContent).toContain("Verification failed");
    expect(verdict.textContent).not.toContain("Bundle verified offline");
    const rootCheck = Array.from(result.querySelectorAll(".check")).find((c) =>
      c.textContent?.includes("Merkle root rebuilds"),
    )!;
    expect(rootCheck).toBeTruthy();
    expect(rootCheck.querySelector(".mark.bad")).not.toBeNull();
  });
});

// Build a contiguous multi-run audit pack exactly as the "Download audit pack"
// path emits it: an array of runs, each carrying a server-built bundle, where
// run[i].prevRoot === run[i-1].root and the first run is a genesis (prevRoot null).
function auditPack(): {
  scheme: { leafPrefix: string; nodePrefix: string; chainPrefix: string; genesis: string };
  runs: { runId: string; source: string; bundle: ReturnType<typeof buildBundle> }[];
} {
  const b0 = buildBundle(source(), null);
  const b1 = buildBundle(source({ inputHash: "1".repeat(64) }), b0.root);
  const b2 = buildBundle(source({ inputHash: "2".repeat(64) }), b1.root);
  return {
    // The page's pack contract gate refuses any pack missing its commitment
    // `scheme` block (so it can never lean on hardcoded prefix/genesis defaults
    // and mask scheme drift). The real "Download audit pack" envelope always
    // carries it, so the hand-rolled pack must too — sourced from the SAME
    // emitter constants so a prefix/genesis rename fails this test loudly.
    scheme: {
      leafPrefix: LEAF_PREFIX,
      nodePrefix: NODE_PREFIX,
      chainPrefix: CHAIN_PREFIX,
      genesis: AUDIT_PACK_GENESIS,
    },
    runs: [
      { runId: "1".repeat(32), source: "run-0", bundle: b0 },
      { runId: "2".repeat(32), source: "run-1", bundle: b1 },
      { runId: "3".repeat(32), source: "run-2", bundle: b2 },
    ],
  };
}

describe("offline verifier page — verifies a clean multi-run audit pack", () => {
  it("renders 'Audit pack verified offline' for a contiguous, untampered pack", async () => {
    const pack = auditPack();
    const { verdict, result, scriptErrors } = await drivePayload(pack);

    expect(scriptErrors).toEqual([]);
    expect(verdict.classList.contains("ok")).toBe(true);
    expect(verdict.classList.contains("bad")).toBe(false);
    expect(verdict.textContent).toContain("Audit pack verified offline");
    // Every per-run and chain-walk mark is green — no red marks anywhere.
    expect(result.querySelector(".mark.bad")).toBeNull();
    expect(result.textContent).toContain("chain walk contiguous");
  });
});

// Build a multi-run audit pack through the EXACT server emitter the download
// route uses — buildAuditPack over rows shaped like listRunsWithBundles returns
// — instead of hand-rolling a { runs: [...] } object. This is the real download
// envelope: format tag, scheme block (leaf/node/chain prefixes + genesis), and
// per-run wrapper all come from server code, so a prefix rename, a changed run
// wrapper key, or a different chain-walk shape on EITHER side fails this test.
function serverEmittedPack(): ReturnType<typeof buildAuditPack> {
  const b0 = buildBundle(source(), null);
  const b1 = buildBundle(source({ inputHash: "1".repeat(64) }), b0.root);
  const b2 = buildBundle(source({ inputHash: "2".repeat(64) }), b1.root);
  const rows: AuditPackRow[] = [
    {
      runId: "1".repeat(32),
      source: "ai",
      question: "Is a nationwide employee non-compete enforceable?",
      jurisdiction: "United States (federal + state)",
      verdict: "verified",
      createdAt: new Date("2026-06-23T00:00:00.000Z"),
      bundle: b0,
    },
    {
      runId: "2".repeat(32),
      source: "curated",
      question: "Is training an AI model on copyrighted works fair use?",
      jurisdiction: "United States (federal)",
      verdict: "verified",
      createdAt: new Date("2026-06-23T00:01:00.000Z"),
      bundle: b1,
    },
    {
      runId: "3".repeat(32),
      source: "ai",
      question: "Can an at-will employee challenge their termination?",
      jurisdiction: "United States (federal + state)",
      verdict: "verified",
      createdAt: new Date("2026-06-23T00:02:00.000Z"),
      bundle: b2,
    },
  ];
  return buildAuditPack(rows, { engineVersion: "test-engine" });
}

describe("offline verifier page — round-trips a REAL server-emitted audit pack", () => {
  // This is the round trip the unit/fragment tests never cover: the audit pack
  // the SERVER actually emits (buildAuditPack, format verified-legal-ai/
  // compliance-audit-pack — the exact body the /legal-verify/audit-pack download
  // route returns) must be cryptographically ACCEPTED by the in-browser
  // verifier. The emitter and the verifier share leaf/node/chain prefixes, the
  // genesis sentinel, the per-run wrapper key, and the chain-walk shape only by
  // convention; if either side drifts this test goes red while the hand-built
  // pack tests stay green.
  it("renders 'Audit pack verified offline' for the exact downloaded envelope", async () => {
    const pack = serverEmittedPack();

    // Sanity: this is the real server envelope, not a bare { runs: [...] }.
    expect(pack.format).toBe("verified-legal-ai/compliance-audit-pack");
    expect(pack.scheme.leafPrefix).toBe("VCB-LEAF-v1\u0000");
    expect(pack.scheme.nodePrefix).toBe("VCB-NODE-v1\u0000");
    expect(pack.scheme.chainPrefix).toBe("VCB-CHAIN-v1\u0000");
    expect(pack.scheme.genesis).toBe("GENESIS");
    expect(pack.runCount).toBe(3);

    const { verdict, result, scriptErrors } = await drivePayload(pack);

    expect(scriptErrors).toEqual([]);
    expect(verdict.classList.contains("ok")).toBe(true);
    expect(verdict.classList.contains("bad")).toBe(false);
    expect(verdict.textContent).toContain("Audit pack verified offline");
    // Every per-run and chain-walk mark is green — no red marks anywhere.
    expect(result.querySelector(".mark.bad")).toBeNull();
    expect(result.textContent).toContain("chain walk contiguous");
  });

  it("rejects the server-emitted pack the moment a nested bundle is tampered", async () => {
    // Guards the assertion above against being vacuously green: take the SAME
    // server-emitted envelope and corrupt one nested leaf value. The page must
    // flip to the red failure verdict — proving the round-trip really verifies.
    const pack = serverEmittedPack();
    const outputLeaf = pack.runs[1].bundle.leaves.find((l) => l.label === "output")!;
    outputLeaf.value = "f".repeat(64);

    const { verdict, scriptErrors } = await drivePayload(pack);

    expect(scriptErrors).toEqual([]);
    expect(verdict.classList.contains("bad")).toBe(true);
    expect(verdict.classList.contains("ok")).toBe(false);
    expect(verdict.textContent).toContain("Audit pack verification failed");
  });
});

describe("offline verifier page — visibly REJECTS a broken multi-run audit pack", () => {
  // A broken audit pack must NEVER render the green "verified" verdict. These
  // tests fail loudly if a regression ever accepts a non-contiguous sequence or
  // a tampered bundle nested inside one run.
  function expectPackRejected(verdict: Element): void {
    expect(verdict.classList.contains("bad")).toBe(true);
    expect(verdict.classList.contains("ok")).toBe(false);
    expect(verdict.textContent).toContain("Audit pack verification failed");
    // And it must NEVER claim the pack verified.
    expect(verdict.textContent).not.toContain("Audit pack verified offline");
  }

  it("rejects a pack whose chain link is broken (run[i].prevRoot ≠ run[i-1].root)", async () => {
    const pack = auditPack();
    // Re-chain run 2 onto a bogus previous root. The bundle ITSELF stays valid
    // (its chainedHead re-derives from this prevRoot), so only the cross-run
    // chain-walk contiguity check can catch the gap.
    const b0 = pack.runs[0].bundle;
    const bogusPrev = "0".repeat(64);
    pack.runs[2].bundle = buildBundle(source({ inputHash: "2".repeat(64) }), bogusPrev);
    // sanity: run 1 still chains cleanly off run 0, isolating the break to run 2.
    expect(pack.runs[1].bundle.prevRoot).toBe(b0.root);

    const { verdict, result, scriptErrors } = await drivePayload(pack);

    expect(scriptErrors).toEqual([]);
    expectPackRejected(verdict);
    // The header reports the chain walk is NOT contiguous.
    expect(result.textContent).toContain("chain walk NOT contiguous");
    // The failing chain-walk row (Run 2) is surfaced with a red mark.
    const linkRow = Array.from(result.querySelectorAll(".check")).find(
      (c) =>
        c.textContent?.includes("Run 2") &&
        c.textContent?.includes("not contiguous"),
    )!;
    expect(linkRow, "the non-contiguous chain-walk row must be shown").toBeTruthy();
    expect(linkRow.querySelector(".mark.bad")).not.toBeNull();
  });

  it("rejects a pack with a tampered bundle nested inside one run", async () => {
    const pack = auditPack();
    // Corrupt the OUTPUT leaf value of the middle run's bundle after the fact.
    // Its stored leafHash no longer recomputes → that run's bundle fails to
    // verify, which must sink the whole pack verdict.
    const tampered = pack.runs[1].bundle;
    const outputLeaf = tampered.leaves.find((l) => l.label === "output")!;
    outputLeaf.value = "f".repeat(64);

    const { verdict, result, scriptErrors } = await drivePayload(pack);

    expect(scriptErrors).toEqual([]);
    expectPackRejected(verdict);
    // The middle run's per-run row carries the red mark and names the failing check.
    const runRow = Array.from(result.querySelectorAll(".check")).find(
      (c) =>
        c.textContent?.includes("run-1") &&
        c.textContent?.includes("Leaf hashes recompute"),
    )!;
    expect(runRow, "the tampered run's failing row must be shown").toBeTruthy();
    expect(runRow.querySelector(".mark.bad")).not.toBeNull();
  });

  it("rejects a pack whose first run is not a genesis run (prevRoot is set)", async () => {
    const pack = auditPack();
    // Replace the genesis run with one chained to a non-null prevRoot. Every
    // bundle still verifies internally, but the sequence no longer starts at a
    // genesis — the chain-walk must flag run 0.
    pack.runs[0].bundle = buildBundle(source(), "7".repeat(64));
    // Re-chain the rest so ONLY the genesis violation remains.
    pack.runs[1].bundle = buildBundle(source({ inputHash: "1".repeat(64) }), pack.runs[0].bundle.root);
    pack.runs[2].bundle = buildBundle(source({ inputHash: "2".repeat(64) }), pack.runs[1].bundle.root);

    const { verdict, result, scriptErrors } = await drivePayload(pack);

    expect(scriptErrors).toEqual([]);
    expectPackRejected(verdict);
    const genesisRow = Array.from(result.querySelectorAll(".check")).find(
      (c) =>
        c.textContent?.includes("Run 0") &&
        c.textContent?.includes("not a genesis run"),
    )!;
    expect(genesisRow, "the genesis-violation row must be shown").toBeTruthy();
    expect(genesisRow.querySelector(".mark.bad")).not.toBeNull();
  });
});

// The page renders its verdict only after FileReader.readAsText resolves and the
// inline script hashes the bundle (SHA-256 in pure JS). Under the full CI suite the
// box is heavily contended (the parallel transform/collect phase alone can run for
// minutes), so a slow render is NOT a verdict — it's a loaded box. A 3s ceiling
// flaked exactly one heavy jsdom render under that load. Wait generously: a truly
// broken page never renders a verdict and still fails here, just later.
async function waitFor(predicate: () => boolean, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for the page to render a verdict.");
    }
    await new Promise((r) => setTimeout(r, 10));
  }
}
