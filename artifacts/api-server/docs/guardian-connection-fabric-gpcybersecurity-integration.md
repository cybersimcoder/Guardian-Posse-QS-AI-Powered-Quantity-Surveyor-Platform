# Guardian Connection Fabric v1 — gpcybersecurity.com integration

This repository exposes a bounded, reference-only Guardian Connection Fabric
endpoint at `POST /api/guardian-fabric/v1/envelopes` and discovery at
`/.well-known/guardian-posse`.  It does **not** deploy, configure, or otherwise
control the separate HTTPS application at gpcybersecurity.com.

## Required remote-app work

1. Fetch discovery over HTTPS and confirm `trustBootstrap` is
   `out-of-band`. The discovery response is not signed and cannot establish
   trust.
2. Exchange Ed25519 public keys and fingerprints through an authenticated
   human out-of-band process. Enroll only the public PEM and `keyId` using a
   project owner/admin session. Never transmit or configure private keys in
   this application.
3. Construct an envelope containing hashes, byte count, and an approved opaque
   source reference only. Raw content, documents, payloads, and bodies are
   rejected at every nesting level.
4. Canonicalize JSON recursively (lexicographically sorted object keys; compact
   JSON), remove `signature`, and sign those exact UTF-8 bytes with Ed25519.
   The detached helper is `tsx scripts/guardian-fabric-sign.ts
   envelope.json /explicit/operator/key.pem`; run it only on the operator
   system holding the key.
5. POST the signed JSON. A successful persistence response is `202
   ACK_PENDING`, not a semantic receipt. Poll/fetch a separately signed,
   operator-produced acknowledgement. Only `RECEIVED`, `REJECTED`, and
   `ACCEPTED_FOR_REVIEW` are valid acknowledgement dispositions; none asserts
   compliance, certification, approval, or control status.

The remote app must treat all inbound protocol objects as inert metadata. It
must not execute commands, dereference references automatically, share GP
relay JWT/SSO/HMAC credentials, or automatically accept evidence.