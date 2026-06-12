# VeriGate Bridge Demo

One command drives the **whole VeriGate chain** end-to-end, against the *real*
edge library and the *real* core API in this repo — no mocks:

```
EDGE  →  UPLINK (ledger)  →  CORE (independent re-derivation)  →  BRIDGE (Guardian Posse)
```

## Launch it

The api-server must be running (it is, as a workflow in this repo). Then:

```bash
# from the repo root — runs every scenario
pnpm demo:verigate

# or target the package directly / pick one scenario
pnpm --filter @workspace/verigate-bridge-demo demo
pnpm --filter @workspace/verigate-bridge-demo demo clean
```

## What each stage does

1. **EDGE** — `makeTrack()` generates synthetic telemetry, then
   `verifyPayload()` (from `lib/verigate-edge`) runs the deterministic 7-check
   gate on the build host and produces a digest-stamped **attestation receipt**.
2. **UPLINK** — POSTs the receipt to `POST /verigate/receipts` on the core
   (`artifacts/api-server`), which validates the digest, persists it to the
   `verigate_receipts` ledger, and hands it to the Guardian Posse relay.
3. **CORE** — POSTs the receipt **and the payload** to `POST /verigate/deep-check`.
   The core **re-derives the verdict from the payload** with a multi-agent
   consensus pass — it does *not* trust the edge's digest.
4. **BRIDGE** — reads `GET /verigate/relay-status` to report whether the external
   bridge (`gpcybersecurity.com`) is **LIVE** or **DORMANT (local-only)**.

## Configuration

| Variable                    | Where          | Effect                                                                                 |
| --------------------------- | -------------- | -------------------------------------------------------------------------------------- |
| `VERIGATE_CORE_URL`         | this demo      | Override the core API base. Defaults to the in-container proxy / `$REPLIT_DEV_DOMAIN`. |
| `CROSS_PLATFORM_SSO_SECRET` | **api-server** | Lights up the external bridge. Without it the relay stays `local-only` (a no-op).      |

> The bridge is **server-side**: the secret lives on the api-server, not in this
> demo. After setting it, restart the api-server so the relay re-registers.

## Honesty notes (these are printed in the output too)

- The receipt **`digest` is a non-keyed SHA-256** — it detects *corruption* in
  transit, **not forgery**. Anyone can recompute it. Real integrity comes from
  the core re-deriving the verdict from the payload.
- Telemetry is **synthetic** and generated locally.
- The Guardian Posse bridge is **dormant** until `CROSS_PLATFORM_SSO_SECRET` is
  set **and** the remote Fleet API accepts the relay session. Setting the key
  enables the *attempt*; going fully live also depends on the remote platform.
