---
name: FAM-VG2 VeriGate² Dual Gate
description: GP-#1272–#1279 dual-gate verification engine — Gate A structural (7 layers) + Gate B semantic (6 layers), handshake-bound, any data format, /verigate-squared
---

## Rule
VeriGate² routes must use the SHORT path (`/verigate2/run` not `/api/verigate2/run`).
The main router is already mounted at `app.use("/api", router)` — including the `/api` prefix inside the sub-router doubles the segment and the route never matches, causing fall-through to `protectedRouter` and a 401.

**Why:** `/api` prefix was included in the route definition by mistake; the pi-testbed and all other VeriGate route files use the short form (e.g. `/verigate/testbed/run`). The 401 looked like an auth issue but was actually a routing miss.

**How to apply:** Any new routes added to `verigate-squared.ts` (or any other sub-router registered via `router.use()` inside the main `router`) must NOT start with `/api/`.

## Architecture
- **Gate A — Structural Integrity** (7 layers): schema presence, SHA-256 hash, CRTA tag continuity, codebook/version lock, monotonic sequence (replay detection), sliding 5-frame Merkle window root, Shannon entropy floor (≥3.5 bits/symbol).
- **Gate B — Semantic Coherence** (6 layers): field schema consistency, Z-score drift (rolling 8-frame, soft WARN at z>2.5, hard FAIL at z>6.0), temporal gap coherence (3σ), cross-field correlation stability, range plausibility (P5–P95 envelope), spike/null detection.
- **Binding**: `handshake_hash = SHA-256(A_verdict:B_verdict:payload_hash:epoch:idx)`.
- **Five verdicts**: VERIFIED², VERIFIED/A (Gate B inconclusive — insufficient history), CAVEATED, CONTESTED (Gate A PASS + Gate B FAIL), REJECTED.

## Files
- `artifacts/api-server/src/routes/verigate-squared.ts` — full dual-gate backend
- `artifacts/atombeam-grid/src/pages/VeigateSquared.tsx` — UI (note: filename typo "Veig" not "Verig", low priority)
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1272–PATENT_1279 appended

## Patent family
GP-#1272–#1279 (VG2GS/SE/MR/TC/UI/BC/VD/SD-CR), stage:"preparing", appended to patent.ts.  
**Next free: GP-#1280.**

## Verified behavior (live tests 2026-07-27)
| Scenario | Expected | Actual |
|---|---|---|
| IoT Spike (R9: 487°C) | CONTESTED | R9 CONTESTED (Gate A PASS, Gate B hard-FAIL z>6σ) ✓ |
| Financial Replay (seq#1 repeated) | REJECTED | R5 REJECTED (Gate A monotone FAIL) ✓ |
| OT Contested (1000× spike R6) | CONTESTED | R6 CONTESTED (Gate A PASS, Gate B FAIL) ✓ |
| Clean single record | VERIFIED/A | VERIFIED/A (Gate B inconclusive on 1 record) ✓ |
