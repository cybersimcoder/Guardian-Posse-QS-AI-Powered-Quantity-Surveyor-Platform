# PQC posture and observation freshness

These controls distinguish algorithm classification, cryptographic validity,
signer authority, history integrity and observation age. None alone establishes
operational readiness or regulatory compliance.

## Algorithm classification

ML-KEM-768 and ML-DSA-65 remain the existing implemented suites. No key rotation
or suite migration is performed by these corrections. The migration helper
classifies their NIST-standardized status separately from the reviewed CNSA
parameter sets, ML-KEM-1024 and ML-DSA-87. A parameter-set match is not a
FIPS-140 module validation or deployment conformance determination.

Basis: NSA CSfC IPsec VPN Gateway selections, 2026-06-30,
https://www.nsa.gov/Portals/75/documents/CSfC%20Selections%20Updates%202026/CSfC%20Selections%20for%20IPsec%20VPN%20Gateway-2026-06-30.pdf
and https://csrc.nist.gov/pubs/fips/203/final.

## Metadata-only enclave controls

Project enclave metadata seals and C2 intent records use HMAC-SHA384 receipts.
They do not establish encrypted asset bytes, ML-DSA-signed commands or live
command dispatch. Public-key initialization includes a local ML-DSA self-check,
not evidence that later metadata seals are PQC-signed.

New metadata receipts bind an explicit assurance disclosure into their HMAC.
Status responses disclose the implementation's current limits separately from
historical stored receipts. Historical bytes and sealed flags are not rewritten.
Synthetic browser examples are not production observations; their original
fixture dates are deliberately retained. A simulated algorithm match cannot
produce `verificationPassed: true` for an ML-DSA check that never occurred.

## Read-only freshness checks

Administrator-protected endpoints:

- `GET /api/pqc-compliance-bundle/chain/anchor`
- `GET /api/pqc-compliance-bundle/chain`

Both accept optional `maxAnchorAgeSeconds`, an integer between 1 and 31536000.
This selects an observation-age window for that read. It is not a signed policy
adoption, global configuration change or statutory compliance deadline.
Without an explicit window the response reports `policy-unconfigured`, never
implicitly fresh. The authenticated project enclave page includes a separate
global-administrator observation checker; it makes no request until clicked.

The existing integrity `status` remains separate from the new `freshness` object:
`status`, `satisfiesPolicy`, `checkedAt`, `anchoredAt`, `ageMs`, `maxAgeMs`, `reason`.
An intact history can have stale observations. Missing, future/invalid timestamps,
broken or partial histories and invalid policy bounds cannot satisfy freshness.
Changing the checker window clears the previous result until checked again.

This read does not create a receipt, append an anchor, rotate a key or refresh a
historical timestamp. Even a recent intact anchor does not prove approved signer
identity, exact installed build, current revocation status or WORM enforcement.
Those require separately scoped retained evidence. Empty stores remain missing
evidence, not a successful operational qualification.
