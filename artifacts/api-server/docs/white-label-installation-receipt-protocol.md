# White-label installation receipt connection

This adapter receives and reads signed installation metadata for an enrolled
customer target. It does not ship or run an installer, establish hardware
attestation, or change release readiness.

## Authorization and target mapping

All paths below are beneath `/api`. Requests use the normal Clerk bearer
session. `GET /white-label-customers/me` is the workspace directory; callers
may request a feed only for a workspace with an active Clerk membership.
Pending invitations, preview slugs, local setup selections, platform/HCC
workspace ids, and Pi Fleet presence do not grant customer workspace access.

Before a receipt can be ingested, an active workspace superuser records a
server-owned mapping:

```http
POST /api/white-label-workspaces/{slug}/installation-targets
Authorization: Bearer <Clerk session token>
Content-Type: application/json
```

```json
{
  "nodeId": "the-enrolled-public-node-id",
  "keyId": "the-enrolled-public-key-id",
  "platform": "linux",
  "architecture": "aarch64",
  "cataloguePackageId": "nucleus-sdk",
  "componentId": "spiderclaw",
  "componentVersion": "1.0.0",
  "releaseId": "the-server-issued-dogfood-release-id"
}
```

The server derives role and product from the existing fleet capability
configuration and obtains the public key from active Pi enrollment. Mapping
fails unless the node is also listed in the white-label partner registry, the
key and node share the exact `clerk:<user-id>` owner scope of the superuser,
the capability configuration is active and has one unambiguous product, the
catalogue package and canonical component/version exist, and the release id
resolves to that exact component/version and current canonical digests. The
request cannot supply an owner id, public key, role, product id, digest, or
signature trust key.

Superusers can query server-derived target options before mapping. A release
whose stored package/component/version and artifact/manifest digests resolve to
the current canonical binding remains available even when the release
qualification gate is blocked or unavailable, or when that canonical target is
unsupported by the selected catalogue package. The options expose those
qualification/support reasons explicitly. Such a mapping can retain a
genuinely signed historical receipt as unqualified or unsupported evidence;
neither mapping nor receipt ingestion changes native installation readiness.
Drifted or non-canonical release bindings cannot be mapped.

The catalogue package digest is SHA-256 of UTF-8 `JSON.stringify()` of the
server-loaded `component-package-catalogue.json`. A mapping may use a
canonical manifest-supported platform/architecture pair that is not listed as
a target in that catalogue package; the server records and exposes
`catalogueTargetSupport: "unsupported"` for this case. This permits retaining
a valid, exactly bound claim without implying the catalogue supports that
target. Architecture is a workspace-superuser mapping assertion, not hardware
attestation. Catalogue id, digest, version, and current target-support
classification are checked again at ingestion; drift fails closed.

## Receipt wire format

Send one JSON envelope to:

```http
POST /api/white-label-workspaces/{slug}/installation-receipts
Authorization: Bearer <Clerk session token>
Content-Type: application/json
```

The exact supported fields are:

```json
{
  "format": "gp.white-label-installation-receipt/v1",
  "receiptId": "installer-owned-stable-unique-id",
  "sequence": 1,
  "algorithm": "Ed25519",
  "keyId": "the-enrolled-public-key-id",
  "issuedAt": "2025-03-01T12:00:00.000Z",
  "installedAt": "2025-03-01T11:55:00.000Z",
  "target": {
    "workspaceSlug": "the-authorized-customer-slug",
    "nodeId": "the-enrolled-public-node-id",
    "role": "Field Node",
    "platform": "linux",
    "architecture": "aarch64",
    "productId": "server-derived-product-id",
    "catalogueId": "gp.component-package-catalogue.v1",
    "cataloguePackageId": "nucleus-sdk",
    "catalogueVersion": "1.0.0",
    "catalogueDigest": "<64 lowercase hex characters>",
    "releaseId": "the-server-issued-dogfood-release-id",
    "componentId": "spiderclaw",
    "componentVersion": "1.0.0",
    "artifactDigest": "<current canonical release artifact digest>",
    "manifestDigest": "<current canonical manifest digest>"
  },
  "installedArtifactDigests": ["<digest from this canonical component's source descriptor>"],
  "sourceReferences": ["urn:installer:job:12345"],
  "signature": "<base64 Ed25519 signature>"
}
```

The JSON object must contain exactly these fields, including exactly the
listed target fields. `target.workspaceSlug` binds the signature to one
customer workspace so an installation claim cannot be replayed into another
workspace that happens to map the same node. The enrolled key signs the UTF-8 bytes of:

```text
GP-WL-INSTALLATION-RECEIPT-v1\0
```

followed by the UTF-8 canonical JSON of the complete receipt object with only
`signature` removed. Canonical JSON sorts object keys recursively, uses
compact JSON separators, and preserves array order. The stored receipt hash is
SHA-256 over the same domain prefix and canonical JSON bytes. Signatures are
not accepted from a key embedded in the request: the server re-reads the
active enrolled key and checks its pinned fingerprint. Ingestion also
revalidates the current registry assignment, mapper's active superuser
membership, owner-scoped node/key, fleet role/product, catalogue binding, and
canonical release digests. Revocation or drift fails closed.

`sequence` is a positive, strictly increasing integer per mapped target.
`receiptId` is stable across retries. Repeating the exact signed envelope is
idempotent; reusing its id with different bytes or submitting an older
sequence is a conflict. `installedArtifactDigests` must be a non-empty set
drawn from the server-resolved canonical component release. Source references
are bounded identifiers (`urn:` references or `sha256:<hex>`); no installer
archive or secret is uploaded.

Issued/installed times must be canonical UTC ISO timestamps. Future skew over
five minutes is rejected, and issuance must be contemporaneous with the
claimed installation time within that same skew. A correctly signed claim is
retained with `freshness.status: "stale"` after either the receipt issuance or
installation time is more than 24 hours old; staleness is not silently erased
or converted into a current readiness signal. Explicit simulated claims and
unknown fields are rejected.

## Reading and status interpretation

`GET /api/white-label-workspaces/{slug}/installation-receipts` returns only
that active member's persisted workspace mappings and verified receipt
claims. It uses `Cache-Control: private, no-store`. It may return
`feedStatus: "mapping-required"` with an empty target/receipt list; that is a
real empty feed, not sample data. Feed reads re-evaluate the existing
Sovereign release qualification gate and include its current status/reasons.

Signature status, freshness, catalogue support, release qualification, and
native readiness are independent fields. A valid signature establishes only
that the pinned enrolled key signed the exact mapped metadata. It does not
independently establish that physical installation occurred, identify the
physical hardware, prove a currently running state, or attest an architecture.
Every target and receipt therefore retains native readiness
`NOT_RELEASE_READY`: native code signing, platform notarization, and physical
qualification remain separate release gates. Even a READY response from the
existing software release-qualification verifier cannot clear these native
gates. Signed fleet telemetry remains evidence of presence only.

The API stores metadata and digest references; it never downloads or executes
an installer. Do not use setup checkboxes, preview workspace slugs, catalogue
selections, or a client-computed signature/hash as evidence or authorization.