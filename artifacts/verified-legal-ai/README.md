# Verified Legal AI

Web artifact for the Verified Legal AI demo. See the in-app **Demo** for a live
verification run and its per-run **Verifiable Compliance Bundle** (Invention #11).

## Re-verify a compliance bundle offline

Every verification run produces a Verifiable Compliance Bundle: a Merkle
commitment over six per-run compliance leaves, two of which ship with
selective-disclosure inclusion proofs, plus a cross-run transparency chain link.
You don't have to trust this app's UI for the verdict — you can export the
bundle and recompute every hash yourself, with **no server calls**.

### 1. Download the bundle

In the **Demo**, run a verification, expand **Compliance bundle**, and click
**Download bundle**. You get a self-describing JSON file:

```jsonc
{
  "format": "verified-legal-ai/compliance-bundle",
  "formatVersion": "1",
  "exportedAt": "2026-06-23T…",
  "scheme": {
    "leafPrefix": "VCB-LEAF-v1\u0000",
    "nodePrefix": "VCB-NODE-v1\u0000",
    "chainPrefix": "VCB-CHAIN-v1\u0000",
    "genesis": "GENESIS"
  },
  "bundle": { "root": "…", "leaves": [ … ], "prevRoot": "…", "chainedHead": "…", "disclosure": [ … ] }
}
```

The `scheme` block carries the full domain-separated commitment scheme, so an
offline verifier reads everything it needs from the file itself and can never
drift from how the bundle was built.

### 2. Verify it

Both verifiers below are standalone, dependency-free, and make **zero network
requests**. They recompute leaf/node/chain hashes and confirm inclusion against
the published root.

**Option A — standalone web page (no install):**

Open [`public/verify-bundle.html`](public/verify-bundle.html) in any browser
(it is also served at `…/verified-legal-ai/verify-bundle.html`). Save the page
locally and it works fully offline. Drop in the downloaded `.json` file and it
prints a pass/fail for each check. The SHA-256 implementation is embedded in the
page.

**Option B — Node CLI (good for CI / auditors):**

```bash
node scripts/verify-bundle.mjs <downloaded-bundle.json>
```

Uses only Node's built-in `crypto`. Exit code `0` = verified, `1` = failed,
`2` = usage/parse error. Example output:

```
  ✓ Leaf hashes recompute — all 6 leaf hashes match (label, value)
  ✓ Merkle root rebuilds — rebuilt root equals published root
  ✓ Disclosure proofs fold to root — all 2 disclosed leaves fold to the root
  ✓ Chained head re-derives — binds this root to the previous run's root

✓ Bundle verified offline (no server calls).
```

### What is (and isn't) proven

- **Leaf hashes recompute** — each leaf's hash is re-derived from its
  `(label, value)`; a tampered value is caught here.
- **Merkle root rebuilds** — folding all six leaf hashes (promote-odd, no
  duplication) reproduces the published root.
- **Disclosure proofs fold to root** — the two non-privileged leaves
  (confidence certificate + regulatory map) verify against the root using only
  sibling hashes; privileged leaves stay hidden.
- **Chained head re-derives** — `sha256(chainPrefix ‖ prevRoot ‖ root)` matches
  the published `chainedHead`, so reordered/deleted runs are detectable.

**Honesty:** Merkle trees and hash chains are classical primitives — the novelty
is the *combination*. The chain is **single-writer** (the engine process) and
**tamper-EVIDENT, not tamper-proof**: it detects alteration but does not prevent
a store owner with write access from rewriting history. Binding rests on SHA-256
collision-resistance.

## Re-verify a whole window of runs: the audit pack

A single bundle proves one run. An **audit pack** lets an auditor re-verify many
runs at once and confirm the transparency chain between them is unbroken.

### 1. Download the pack

On the **Replay** page (admin), click **Download audit pack**. You get one
self-describing JSON document containing every persisted run's full bundle, in
chain order (genesis → head):

```jsonc
{
  "format": "verified-legal-ai/compliance-audit-pack",
  "formatVersion": "1",
  "exportedAt": "2026-06-23T…",
  "engineVersion": "…",
  "runCount": 12,
  "scheme": { "leafPrefix": "…", "nodePrefix": "…", "chainPrefix": "…", "genesis": "GENESIS" },
  "howToVerify": "…",
  "runs": [
    { "runId": "…", "source": "live", "verdict": "verified", "bundle": { … } },
    …
  ]
}
```

### 2. Verify it — same tools, no new install

Both offline verifiers auto-detect a pack (it carries a `runs` array) and switch
modes. **Drop the pack into the same `verify-bundle.html`**, or:

```bash
node scripts/verify-bundle.mjs <downloaded-audit-pack.json>
```

For a pack each verifier does two things:

- **Per-run verification** — every run's bundle is verified exactly as a single
  bundle (leaf hashes, Merkle root, disclosure proofs, chained head).
- **Chain walk** — the run sequence is walked end to end, asserting
  `run[i].prevRoot === run[i-1].root` and that the first run is a genesis run
  (null `prevRoot`). A deleted, inserted, or reordered run breaks contiguity and
  is reported at the exact step.

The pack passes only when **every** bundle verifies **and** the sequence is
contiguous.

**What the pack adds (and what it doesn't):** it proves the *internal
consistency* of the runs it contains — they form one unbroken, untampered chain.
It does **not** prove *completeness*: the same single-writer, tamper-EVIDENT
caveat applies, so a store owner could in principle export a chain that omits
runs. The pack detects tampering and reordering within the window; it is not a
proof that the window is the entire history.
