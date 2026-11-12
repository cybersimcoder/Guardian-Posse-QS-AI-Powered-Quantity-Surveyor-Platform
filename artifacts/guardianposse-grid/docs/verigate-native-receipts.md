# VeriGate native receipt readback

This platform adapter consumes existing enrolled Pi telemetry and Nucleus Field
receipts. It does not introduce another signer, enroll a device, change an
installed host, or modify the signed 0.1.0 evaluation kit.

## API and operator view

`GET /api/verigate/native-evidence` uses the existing stable Pi-fleet owner
authentication gate. It accepts the existing verified Clerk/API-exchange and
Platform Login identities, including an explicitly configured single-tenant
offline deployment. Email-only hosted sessions cannot supply ownership.
Requests cannot select another owner's ID through query parameters or headers.

The Grid VeriGate product page and existing receipt-evidence panels display this
source separately from the administrator-only legacy evaluation ledger.
The Grid panel uses its existing Clerk-to-API session exchange; offline operators
can read the API with their existing authenticated Platform Login client.

Each source returns at most five receipts. A missing source or table is reported
as unavailable, not as empty, and cannot conceal the other source. If both
sources are unavailable, the endpoint returns 503. No payloads, public PEMs,
signatures, bearer credentials or Hub chain keys are returned.

## What is checked

* Pi receipts: stored owner/internal node/key binding; reconstruction of the
  original public wire identity; Ed25519 signature and recomputed receipt hash;
  genesis or the immediate predecessor's owner-bound signature/hash.
* Nucleus Field receipts: owner-scoped historical credential and fingerprint,
  canonical signed receipt, immediate predecessor Hub tag, and Hub HMAC tag.
  The existing independently configured Hub chain key remains required. Its
  absence yields unknown, never a signature-verification claim.
* Historical signature validity is separate from current credential admission.
  Inactive/rotated credentials can retain valid historical evidence.
* Both signed issue time and server retention time must be within 150 seconds,
  with neither in the future, to label an observation recent.
* Responses expire within 60 seconds. The browser clears them on expiry,
  session changes and failed refreshes; a recent observation also expires when
  either source timestamp passes its 150-second window.

The native ingesters already provide their own durable sequence and exact-retry
controls. This read-only adapter does not weaken or replace them. It does not
claim full-chain recursive verification, hardware attestation, a decoder payload
verdict, fitted calibration, production release acceptance, WCET qualification,
certification, or automatic compliance. `productionAccepted` remains false.
Signing the distributable software archive is a separate control.

## Target qualification still required

1. Use each target's existing enrolled identity; do not rotate working keys.
2. Confirm the Hub and intended Pis report to the intended owner-bound receiver.
3. Produce actual native signed observations through the existing agents.
4. Re-read retained receipts through the authenticated native-evidence endpoint.
5. Check valid signatures, immediate predecessor bindings, active credentials
   and recent issue/retention times. Test outage recovery and exact retries
   through the existing ingestion endpoints.
6. Separately establish physical target identity, exact installed release bytes,
   actual decoder/VeriGate execution, calibration and operator acceptance before
   calling the selected workflow production accepted.

No live Mac/Pi, hosted database or release-signing qualification is established
by disposable test fixtures.

## Compatibility with installed native publishers

The API supports exact legacy `POST /api/neurpac/field/heartbeat` and
`POST /api/neurpac/field/receipt` aliases, including the `/api-server/api` preview
prefix. They dispatch directly to the same signed Nucleus event handlers as
the canonical `/api/nucleus/field/...` paths; no HTTP redirect is involved.

Both Clerk decoration passes exclude only these exact machine event POSTs
and their canonical counterparts. The event schema, active enrollment, Ed25519
verification, durable sequence checks and exact-retry reconciliation remain
mandatory. A shared API key or browser login cannot replace a node signature.
There are no legacy aliases for enrollment, key lifecycle or private reads.

An installed publisher can keep its current origin, keys, counters and pending
event bytes. Successful compatibility testing is not proof that a particular
installed publisher is enrolled, correctly signing, or delivering to production.
After publishing, qualify it with a fresh signed event and retained readback;
401 after correct dispatch still requires an enrollment/signature investigation.
