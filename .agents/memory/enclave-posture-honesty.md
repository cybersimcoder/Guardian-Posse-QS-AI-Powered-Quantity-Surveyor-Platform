---
name: Enclave posture honesty boundaries
description: Honesty invariants for the enclave audit chain, head anchor, SBOM, monitor, and posture dashboard. Read before touching any of these.
---

# Enclave posture — what may and may not be claimed

These surfaces are governed by STRICT-HONESTY: report runtime STATE, never an
aspirational guarantee. The non-obvious invariants:

- **Hash chain is single-writer.** The `enclave-security` stream is appended ONLY
  by the enclave server process (via `recordSecurityEvent`, called only from
  `enclaveBootstrap`). The main api-server must NEVER append to it — a second
  writer forks the chain head and silently destroys the sequence guarantee. Any
  new `appendChainedAudit` caller on this stream is a regression.
  **Why:** a chain's deletion/reorder/splice guarantee only holds for one writer.

- **Head anchor is only as sound as its store.** `audit-anchor.ts` detects tail
  truncation (the gap a chain alone cannot catch) by comparing the live head to
  an append-only checkpoint. It is NOT tamper-proof: an attacker who can write
  both the DB and the anchor file rewrites both. Production must point
  `ENCLAVE_AUDIT_ANCHOR_DIR` at WORM/off-box storage. Never describe it as
  tamper-proof — it is tamper-EVIDENT, relative to the last anchor.

- **SBOM is SOURCE/dependency, not image.** `enclave/sbom.ts` (`enclave:sbom`)
  inventories workspace pkgs + installed node_modules versions → SPDX into
  `deploy/airgap/out/sbom.spdx.json` (the path the monitor's freshness check
  reads — build-airgap.sh writes the authoritative IMAGE sbom via syft). The
  generated file's `creationInfo.comment` must keep stating it is NOT the image
  SBOM, or the monitor's "pass" misleads.

- **skip is never pass.** Monitor checks are tri-state pass/fail/skip. A check
  that could not run (empty chain, no anchor, no DB, no SBOM) is `skip`, not a
  confident pass. The posture dashboard banner is tri-state too: green ONLY when
  every check passed; neutral when any skipped; red when any failed. `monitor.ok`
  (= no fails) is NOT sufficient for a green banner — an all-skip run is neutral.

- **Posture page is public-ish + read-only.** `/api/enclave/posture` renders the
  same posture as `/status` plus the monitor summary. Two rules: HTML-escape all
  dynamic values (denied egress hostnames are attacker-influenced → XSS vector),
  and never embed raw exception messages — monitor `errCode()` reduces caught
  errors to `code`/`name` so connection strings/paths cannot leak into the page.
