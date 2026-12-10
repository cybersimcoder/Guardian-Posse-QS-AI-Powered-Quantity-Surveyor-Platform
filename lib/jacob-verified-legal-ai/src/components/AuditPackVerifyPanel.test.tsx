// ─── AuditPackVerifyPanel — the in-app audit-pack re-verifier UI ─────────────
//
// A signed-in user can re-open a downloaded multi-run AUDIT PACK ({ scheme,
// runs }) inside the product and get the SAME verdict the standalone offline
// verifier (public/verify-bundle.html) reaches. The shared functions
// (packEnvelopeContractError / verifyAuditPack) are unit-tested elsewhere; this
// test pins the PANEL WIRING so a regression — e.g. a refusal silently turning
// into a vacuous "verified", or the wrong reason being shown — goes red.
//
// It mounts the real component and feeds it three classes of file:
//   (a) structurally damaged packs (non-object, missing `runs`, empty `runs`,
//       missing/incomplete `scheme`) → asserts the refusal reason BYTE-MATCHES
//       packEnvelopeContractError() (same wording as the static verifier) and
//       NO verdict renders;
//   (b) a clean multi-run pack → asserts the per-run + chain-walk verdict shows;
//   (c) a tampered (non-contiguous) pack → asserts a FAILED verdict.

import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import AuditPackVerifyPanel from "@/components/AuditPackVerifyPanel";
import {
  leafHashOf,
  merkleRootOf,
  chainHeadOf,
  packEnvelopeContractError,
  singleEnvelopeContractError,
  CHAIN_PREFIX,
  CHAIN_GENESIS,
  type AuditPack,
} from "@/lib/bundleVerify";
import type { BundleLeaf, VerifiableBundle } from "@/lib/api";

// Arbitrary (but self-consistent) commitment prefixes. They travel inside the
// bundle, so any value works as long as we hash with the SAME ones we store.
const LEAF_PREFIX = "VCB-LEAF-test\u0000";
const NODE_PREFIX = "VCB-NODE-test\u0000";

// Build a genuinely valid bundle: every leaf hash recomputes, the Merkle root
// rebuilds, and the chained head re-derives — so verifyBundle() passes on it.
function buildBundle(prevRoot: string | null, seed: string): VerifiableBundle {
  const leaves: BundleLeaf[] = (
    [
      { label: "input", value: `in-${seed}`, disclosable: true },
      { label: "output", value: `out-${seed}`, disclosable: false },
    ] as const
  ).map((l) => ({
    label: l.label,
    value: l.value,
    disclosable: l.disclosable,
    leafHash: leafHashOf(LEAF_PREFIX, l.label, l.value),
  }));
  const root = merkleRootOf(
    NODE_PREFIX,
    leaves.map((l) => l.leafHash),
  );
  const chainedHead = chainHeadOf(CHAIN_PREFIX, CHAIN_GENESIS, prevRoot, root);
  return {
    version: "1",
    leafPrefix: LEAF_PREFIX,
    nodePrefix: NODE_PREFIX,
    root,
    leaves,
    prevRoot,
    chainedHead,
    disclosure: [],
  };
}

const SCHEME = { chainPrefix: CHAIN_PREFIX, genesis: CHAIN_GENESIS };

// A clean, contiguous two-run pack: run[1].prevRoot === run[0].root.
function cleanPack(): AuditPack {
  const b0 = buildBundle(null, "alpha");
  const b1 = buildBundle(b0.root, "bravo");
  return {
    scheme: SCHEME,
    runs: [
      { runId: "run0aaaaaaaa", source: "demo", bundle: b0 },
      { runId: "run1bbbbbbbb", source: "demo", bundle: b1 },
    ],
  };
}

// Feed a payload to the panel exactly the way a real file drop would: a JSON
// File handed to the hidden <input>, read back through FileReader.
function uploadJson(payload: unknown): void {
  const json = typeof payload === "string" ? payload : JSON.stringify(payload);
  const file = new File([json], "pack.json", { type: "application/json" });
  const input = screen.getByTestId("input-audit-pack-file") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

afterEach(() => {
  cleanup();
});

describe("AuditPackVerifyPanel — damaged packs are refused with the contract wording", () => {
  it("retains the exact refusal when file reading takes longer than one second", async () => {
    const original = FileReader.prototype.readAsText;
    const read = vi.spyOn(FileReader.prototype, "readAsText").mockImplementation(function (
      this: FileReader, blob: Blob, encoding?: string,
    ) {
      setTimeout(() => original.call(this, blob, encoding), 1100);
    });
    try {
      render(<AuditPackVerifyPanel />);
      uploadJson([]);
      const reason = await screen.findByTestId("audit-pack-refusal-reason");
      expect(reason.textContent).toBe(packEnvelopeContractError([]));
      expect(screen.queryByTestId("audit-pack-verdict")).toBeNull();
    } finally {
      read.mockRestore();
    }
  });

  // Each case is a structurally broken pack. The displayed refusal reason must
  // byte-match packEnvelopeContractError() — the exact same string the static
  // verifier shows — and no verification verdict may render.
  const cases: { name: string; payload: unknown }[] = [
    { name: "non-object payload (array)", payload: [] },
    { name: "non-object payload (number)", payload: 42 },
    { name: "missing `runs` array", payload: { scheme: SCHEME } },
    { name: "empty `runs` list (would pass vacuously)", payload: { scheme: SCHEME, runs: [] } },
    {
      name: "missing `scheme` block",
      payload: { runs: [{ bundle: buildBundle(null, "x") }] },
    },
    {
      name: "incomplete `scheme` (no genesis)",
      payload: { scheme: { chainPrefix: CHAIN_PREFIX }, runs: [{ bundle: buildBundle(null, "x") }] },
    },
  ];

  for (const { name, payload } of cases) {
    it(`refuses ${name} with the exact contract reason and no verdict`, async () => {
      // Sanity: this payload really is one the contract gate rejects.
      const expected = packEnvelopeContractError(payload);
      expect(expected).not.toBeNull();

      render(<AuditPackVerifyPanel />);
      uploadJson(payload);

      const reason = await screen.findByTestId("audit-pack-refusal-reason");
      // Byte-for-byte match with the shared contract gate (and the static verifier).
      expect(reason.textContent).toBe(expected);

      // A refused pack shows NO verdict and NO report — never a vacuous "verified".
      expect(screen.queryByTestId("audit-pack-verify-report")).toBeNull();
      expect(screen.queryByTestId("audit-pack-verdict")).toBeNull();
    });
  }

  it("refuses a file that is not JSON without attempting verification", async () => {
    render(<AuditPackVerifyPanel />);
    uploadJson("this is not json {");

    const reason = await screen.findByTestId("audit-pack-refusal-reason");
    expect(reason.textContent).toMatch(/Could not read this file as JSON/i);
    expect(screen.queryByTestId("audit-pack-verify-report")).toBeNull();
    expect(screen.queryByTestId("audit-pack-verdict")).toBeNull();
  });
});

describe("AuditPackVerifyPanel — a single-bundle file is verified in place", () => {
  // A single-bundle export ({ format, scheme, bundle }) is a VALID file, just
  // the wrong shape for the multi-run pack path. Instead of bouncing the user
  // out to the standalone verifier, the panel re-verifies it in place via the
  // shared verifyBundle() — leaves recompute, Merkle root rebuilds, disclosure
  // proofs fold, chained head re-derives — and renders a single-bundle verdict.
  it("renders a verified single-bundle verdict (not a pack report)", async () => {
    const singleBundle = {
      format: "verifiable-compliance-bundle",
      scheme: SCHEME,
      bundle: buildBundle(null, "solo"),
    };

    render(<AuditPackVerifyPanel />);
    uploadJson(singleBundle);

    // The single-bundle verdict renders and passes.
    const verdict = await screen.findByTestId("single-bundle-verdict");
    expect(verdict).toHaveTextContent(/Bundle verified offline/i);

    // The same verifyBundle() checks render, including the genesis chained head.
    expect(screen.getByTestId("single-bundle-check-leaves")).toHaveTextContent(
      /Leaf hashes recompute/i,
    );
    expect(screen.getByTestId("single-bundle-check-root")).toHaveTextContent(
      /Merkle root rebuilds/i,
    );
    expect(screen.getByTestId("single-bundle-check-chain")).toHaveTextContent(
      /Chained head re-derives/i,
    );

    // It must NOT be treated as a pack — no pack report, no pack refusal.
    expect(screen.queryByTestId("audit-pack-verify-report")).toBeNull();
    expect(screen.queryByTestId("audit-pack-verify-refused")).toBeNull();
    expect(screen.queryByTestId("single-bundle-verify-refused")).toBeNull();
  });

  it("verifies a BARE bundle (no { scheme, bundle } wrapper) in place using the chain-scheme defaults", async () => {
    // A bundle dropped in WITHOUT the export wrapper — exactly what the
    // standalone verifier accepts via verify()'s `payload.bundle ?? payload`.
    // It carries no `scheme` block, so the panel must apply the published
    // CHAIN_PREFIX/CHAIN_GENESIS defaults (the bundle was built with those, so
    // its genesis chained head re-derives) and render a verified single-bundle
    // verdict instead of misrouting to the pack gate.
    const bare = buildBundle(null, "bare");

    render(<AuditPackVerifyPanel />);
    uploadJson(bare);

    const verdict = await screen.findByTestId("single-bundle-verdict");
    expect(verdict).toHaveTextContent(/Bundle verified offline/i);

    // The same verifyBundle() checks render, including the genesis chained head
    // (which only re-derives because the default chain scheme was applied).
    expect(screen.getByTestId("single-bundle-check-leaves")).toHaveTextContent(
      /Leaf hashes recompute/i,
    );
    expect(screen.getByTestId("single-bundle-check-root")).toHaveTextContent(
      /Merkle root rebuilds/i,
    );
    expect(screen.getByTestId("single-bundle-check-chain")).toHaveTextContent(
      /Chained head re-derives/i,
    );

    // It must NOT be treated as a pack, nor refused with the misleading
    // "missing the `runs` array" pack-gate message.
    expect(screen.queryByTestId("audit-pack-verify-report")).toBeNull();
    expect(screen.queryByTestId("audit-pack-verify-refused")).toBeNull();
    expect(screen.queryByTestId("single-bundle-verify-refused")).toBeNull();
  });

  it("refuses a structurally broken single bundle with the exact contract reason and no verdict", async () => {
    // A recognizable single-bundle envelope (carries `bundle`, no `runs`) but
    // with a missing/incomplete commitment scheme. The single-bundle contract
    // gate must refuse it FIRST — byte-matching singleEnvelopeContractError —
    // and no verification verdict may render.
    const broken = { bundle: buildBundle(null, "solo") }; // no `scheme`
    const expected = singleEnvelopeContractError(broken);
    expect(expected).not.toBeNull();

    render(<AuditPackVerifyPanel />);
    uploadJson(broken);

    const reason = await screen.findByTestId("single-bundle-refusal-reason");
    expect(reason.textContent).toBe(expected);

    // No verdict — never a vacuous "verified" on a damaged file.
    expect(screen.queryByTestId("single-bundle-verify-report")).toBeNull();
    expect(screen.queryByTestId("single-bundle-verdict")).toBeNull();
    // And not mistaken for a pack refusal.
    expect(screen.queryByTestId("audit-pack-verify-refused")).toBeNull();
  });

  it("renders a FAILED single-bundle verdict when a leaf value is tampered", async () => {
    // Recompute breaks: a disclosed leaf value is altered after its leafHash was
    // committed, so the leaf no longer recomputes and the verdict must fail.
    const bundle = buildBundle(null, "solo");
    bundle.leaves[0].value = "TAMPERED";

    render(<AuditPackVerifyPanel />);
    uploadJson({ scheme: SCHEME, bundle });

    const verdict = await screen.findByTestId("single-bundle-verdict");
    expect(verdict).toHaveTextContent(/Bundle verification failed/i);
    expect(screen.getByTestId("single-bundle-check-leaves")).toHaveTextContent(/Mismatch on/i);
  });

  it("falls through to the generic refusal for a file that is neither a pack nor a single bundle", async () => {
    // No `runs` array and no `bundle` object → genuinely unrecognizable. This
    // should still hit the pack contract gate (the generic missing-`runs`
    // refusal), not be mistaken for a single bundle.
    const payload = { scheme: SCHEME, somethingElse: true };
    const expected = packEnvelopeContractError(payload);
    expect(expected).not.toBeNull();

    render(<AuditPackVerifyPanel />);
    uploadJson(payload);

    const reason = await screen.findByTestId("audit-pack-refusal-reason");
    expect(reason.textContent).toBe(expected);
    expect(screen.queryByTestId("audit-pack-wrong-shape")).toBeNull();
  });
});

describe("AuditPackVerifyPanel — a clean multi-run pack verifies", () => {
  it("renders the per-run bundles and a contiguous chain-walk verdict", async () => {
    render(<AuditPackVerifyPanel />);
    uploadJson(cleanPack());

    // Overall verdict.
    const verdict = await screen.findByTestId("audit-pack-verdict");
    expect(verdict).toHaveTextContent(/Audit pack verified offline/i);

    // Per-run rows render — one per run.
    expect(screen.getByTestId("audit-pack-run-0")).toBeInTheDocument();
    expect(screen.getByTestId("audit-pack-run-1")).toBeInTheDocument();

    // Chain-walk contiguity rows render — genesis + the link to run 0's root.
    expect(screen.getByTestId("audit-pack-link-0")).toHaveTextContent(
      /Genesis run has no previous root/i,
    );
    expect(screen.getByTestId("audit-pack-link-1")).toHaveTextContent(
      /prevRoot matches the previous run's root/i,
    );

    // It is a verdict, not a refusal.
    expect(screen.queryByTestId("audit-pack-verify-refused")).toBeNull();
  });
});

describe("AuditPackVerifyPanel — a non-contiguous pack fails verification", () => {
  it("renders a FAILED verdict and surfaces the broken chain link", async () => {
    // Clean per-run bundles, but run[1].prevRoot is rewritten so the chain walk
    // is no longer contiguous. The chainedHead is recomputed from the (wrong)
    // prevRoot so each bundle still verifies on its own — isolating the failure
    // to the cross-run contiguity check.
    const pack = cleanPack();
    const tamperedPrev = "deadbeef".repeat(8);
    const b1 = pack.runs[1].bundle;
    b1.prevRoot = tamperedPrev;
    b1.chainedHead = chainHeadOf(CHAIN_PREFIX, CHAIN_GENESIS, tamperedPrev, b1.root);

    render(<AuditPackVerifyPanel />);
    uploadJson(pack);

    const verdict = await screen.findByTestId("audit-pack-verdict");
    expect(verdict).toHaveTextContent(/Audit pack verification failed/i);

    // The broken link is surfaced per-step, not hidden.
    expect(screen.getByTestId("audit-pack-link-1")).toHaveTextContent(
      /sequence is not contiguous/i,
    );
  });
});
