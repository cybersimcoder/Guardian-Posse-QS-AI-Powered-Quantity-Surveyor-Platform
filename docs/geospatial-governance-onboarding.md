# Geospatial Governance service-client onboarding

Use `artifacts/api-server/scripts/geospatial-governance-client.mjs` with Node 20 or later. It has no package dependencies. Set credentials only in the process environment:

```sh
export GP_GOVERNANCE_BASE_URL
export GP_GOVERNANCE_KEY_ID
export GP_GOVERNANCE_TOKEN
node artifacts/api-server/scripts/geospatial-governance-client.mjs contract
```

The base URL is deployment-specific. Use the preview URL supplied by the preview environment while testing, and the customer-approved production base URL after deployment. This guide intentionally does not invent a production URL. The client discovers the public contract before every signed operation.

Build partner validators from `contract.schemas`, not from copied examples or
unstable implementation details. Pin the returned `schemaVersion` (currently
the Draft 2020-12 identifier) and each schema document `$id`; validate the
event, receipt, event-record, codec input/result, and error-envelope schemas
before accepting a contract revision. The contract also publishes endpoint
paths, byte/time/nonce limits, forbidden metadata fields, and safe examples.

Commands are `contract`, `event-post <json-file>`, `event-get <event-id>`, and `codec-round-trip <json-file>`. JSON files are sent byte-for-byte as read; they must remain under 256 KiB. The client signs `method + newline + path + newline + timestamp + newline + nonce + newline + SHA-256(body)` with HMAC-SHA256 using the environment token. It never accepts a credential as a command argument and never prints a token or signature.

## Administration and credential lifecycle

An administrator creates clients through the authenticated client endpoint. The creation response shows the plaintext token once; store it in an approved secret manager. The server persists only its SHA-256 digest, key ID, tenant, project allowlist, scopes, expiry, revocation state, and last-use information. Normal client listings never include the token or its hash.

Use `governance:write` for event submission, `governance:read` for event detail, and `codecs:request` for codec round trips. Each call must match the credential tenant and one allowed project. Credentials expire; revoked or expired credentials fail closed. Rotate through the admin rotation endpoint: securely record the returned replacement token, update the workload environment, verify a signed request, then retire the old deployment. Rotation revokes the old credential transactionally. Revoke compromised credentials immediately.

Timestamps have a five-minute replay window and every nonce is single-use. Generate a fresh cryptographic nonce for every retry. Event IDs are idempotent per tenant/client: the same request bytes replay its receipt; changed bytes return conflict.

## Data and evidence boundaries

Events are metadata-only. Do not submit raw geometry, coordinates, imagery, binary material, upload contents, or spatial assertions. Receipts prove accepted metadata and hash linkage, not source-data validation, geospatial correctness, compliance, certification, or attestation.

The codec operation is a byte-integrity round trip using the embedded NC2-LZ77 implementation. It is not an unauthenticated Nucleus proxy call and exposes no session keys. Its receipt proves only byte equality for the submitted UTF-8/base64 input; it makes no spatial or compliance claim.

Framework-native sources initially report `CONNECTED_NO_EVIDENCE` with a null score. After operator evidence they report `CONNECTED_WITH_EVIDENCE`; the score remains null unless an operator-managed nonzero catalog denominator exists. This is connectivity/evidence state, not certification.