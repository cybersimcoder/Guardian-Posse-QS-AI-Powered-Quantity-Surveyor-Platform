# GP engineering-evidence receiver: implementation and qualification handoff

## Status and boundaries

This is a receiver-side implementation handoff, not a deployed qualification
certificate. The sender now performs an owner/project-authorized, read-only
qualification check and retains its result in the governance audit stream.
The critical collection UI shows failed, passed and not-run checks separately.

The configured security-capability read initially returned
`gp_relay_receiver_upgrade_required`. An explicit, signed read-only v2
qualification probe then received HTTP 404 from the upstream receiver. That
response requires receiver-side route/authentication verification; it is not
proof of either support or protected custody. The existing legacy manifest read
returned HTTP 200; that does not establish v2 response authentication, an
engineering evidence grant, receipt custody or decision authority. No
credentials or configured read protocols were changed, no replacement relay
was provisioned and no evidence was transmitted.

## Instructions for the agent working in the GP receiver project

1. Inspect the actual deployed receiver implementation and ownership/binding
   store before modifying it. Preserve the existing relay identity and all
   working legacy read, Fleet/check-in and VeriGate contracts. Do not rename
   another event kind to make engineering receipts appear supported.
2. Implement or qualify the existing `gp-readonly-v2` read protocol at the
   fixed `/api/relay/read-v2/security-capabilities` path. Authenticate requests
   and sign exact response bytes using the dedicated read credential. The
   sender's normative v2 signature helpers are in
   `artifacts/api-server/src/services/gpRelayReadClient.ts`.
3. Return the existing v2 envelope with `contractVersion`, `service`,
   `tenantId`, `generatedAt`, `readOnly: true`, and `data`.
   Only advertise `data.engineeringEvidenceReceiver` after the implementation
   and backing owner/project authorization actually exist.
4. The exact engineering descriptor consumed by the sender is:

```json
{
  "contractVersion": "gp-engineering-evidence/v1",
  "origin": "https://gpcybersecurity.com",
  "intakePath": "/api/relay/engineering-evidence/v1",
  "authentication": "hmac-sha256-body-v1",
  "replayProtection": "durable-nonce",
  "dataPolicy": "hash-only",
  "custody": "retained-receipt-and-idempotent-readback",
  "relayId": "<existing pinned relay ID>",
  "tenantId": "<existing authorized tenant>",
  "projectIds": [],
  "enabled": true
}
```

The descriptor above is a template, not an operational advertisement. Populate
`projectIds` only from explicit server-side grants. Never use a wildcard, infer
ownership from email/hostname, copy another tenant's IDs, or turn `enabled` on
solely to satisfy this template.

5. Engineering intake must be hash-only, independently owner-approved and
   separately bound to the same relay. Validate bounded exact schema, body
   digest, method/path, timestamp, nonce, key ID, tenant, relay and project
   before accepting a record. Use durable replay/idempotency storage and
   transactional receipt persistence. Do not reuse Fleet or read credentials.
6. Reject raw measurements, full snapshots, documents, CUI, credentials and
   arbitrary advisory text. Do not accept caller-supplied `verified`, `accepted`
   or `authorized` flags as truth. Preserve the distinction between arithmetic
   checks, source authenticity, independent evidence review and action authority.
7. Agree the complete intake signing and acknowledgement preimages with the
   sender implementation before enabling its POST path. The present sender
   qualification performs only an explicit signed v2 capability GET, preserving
   the configured protocol for existing feeds: it intentionally has
   no engineering POST implementation and cannot be enabled by an advertisement.
8. Retain a receipt-bound acknowledgement and expose authorized retained
   readback. Prove that an exact retry returns the same retained acknowledgement
   and that altered digests, cross-project requests, wrong keys, stale/replayed
   requests and interrupted transactions do not produce false acceptance.
9. Test against disposable storage first. Then qualify an explicitly approved,
   real receipt on the live receiver with retained readback and an exact retry.
   Test fixtures, self-reported descriptors and HTTP 200 alone do not prove
   production custody.
10. Only after deployed support is verified should the operator configure the
    sender's v2 read protocol and matching per-binding evidence authorization
    through the secure configuration flow. Never send keys in chat or documents.

## Qualification interpretation

- `BLOCKED`: one or more identity, binding, signed capability, exact contract or
  project-grant checks failed or could not run.
- `CONTRACT_CONFIRMED_AWAITING_CUSTODY`: all read-only contract checks passed;
  retained evidence delivery/readback and exact-retry proof are still absent.
- `qualified: false` and `decisionAdmission: NOT_AUTHORIZED` are deliberate
  invariants of this read-only endpoint. No report from this endpoint activates
  sharing, certifies protection or authorizes an external action.

Receiver ownership, deployment and custody must be verified in the receiver
project. This workspace does not silently modify that separate application.
