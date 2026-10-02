# Guardian Posse read-only relay contracts

The Kojie API server exposes fixed-path, admin-only GET relays to
`https://gpcybersecurity.com`. Callers cannot supply a URL, remote path, query,
identity, or outbound header. All ten catalog services have local
`/relay/gp/<service>` paths, but remote protocol selection is controlled only by
`GP_RELAY_READ_PROTOCOL`:

- The default is `legacy-hmac`. The five known-live legacy services
  (`manifest`, `governance`, `ot-intelligence`, `pcm-telemetry`, and `portfolio`)
  are fetched using their deployed protocol. Newer catalog services return 503
  with `gp_relay_receiver_upgrade_required` and make no outbound request.
- Set `GP_RELAY_READ_PROTOCOL=gp-readonly-v2` to add v2 reads for the five new
  services only. The original five always remain on their legacy HMAC paths,
  even when expansion is enabled. V2 uses only the distinct
  `/api/relay/read-v2/<new-service>` paths; it never falls back to legacy.

Both modes use `GP_RELAY_READ_SIGNING_KEY` when that variable is explicitly
present; otherwise they fall back to `KOJIE_API_KEY`. An explicitly configured
empty read-signing key is a configuration error and does not fall back.
This leaves `KOJIE_API_KEY` unchanged for other Kojie services. V2 also
requires a nonempty `GP_RELAY_ID`. Legacy mode preserves the previous behavior
where an empty relay ID is sent as an empty `X-Relay-ID` header and is not a
configuration failure.
`GP_RELAY_READ_KEY_ID` defaults to `kojie-relay-read` and
`GP_RELAY_READ_TENANT_ID` defaults to `kojie.works`.

## Common egress limits

Both modes use GET only, `redirect: manual`, a 10-second total timeout
(including response-body reading), and a 1 MiB response-body limit. The
upstream body is never returned on errors. Upstream 401, 403, 404, and 501
statuses are preserved with sanitized error JSON; network errors map to 502,
timeouts to 504, and protocol failures to 502. Responses use `Cache-Control:
no-store`.

## Legacy HMAC mode

The five existing paths remain exactly:

`/api/relay/{manifest,governance,ot-intelligence,pcm-telemetry,portfolio}`

The relay uses the original lowercase hexadecimal HMAC-SHA256 signature using
the selected GP read key over the UTF-8 three-line canonical text, with literal
newlines:

```text
GET
<exact-path>
<unix-seconds>
```

It sends the existing headers `X-GP-Timestamp`, `X-GP-Signature`,
`X-Relay-ID`, and `Content-Type: application/json`. It does not claim nonce or
replay protection, tenant binding, response authentication, or v2 schema
validation for this legacy connection. A successful response must be bounded
JSON and is relayed as JSON.

## Opt-in v2 mode

The fixed v2 paths for the five expansion services are:

`/api/relay/read-v2/{security-overview,security-alerts,security-capabilities,compliance-posture,threat-intelligence}`

V2 request headers are `Accept: application/json`,
`X-GP-Protocol: gp-readonly-v2`, `X-GP-Timestamp`, `X-GP-Nonce` (UUID),
`X-GP-Key-Id`, `X-GP-Tenant-Id`, `X-Relay-ID`, and `X-GP-Signature`.
There is no bearer-token forwarding or v1 fallback. The request signature is
HMAC-SHA256 over this UTF-8 canonical text with literal newline separators and
no trailing newline:

```text
GP-READ-V2
GET
<exact-v2-path>
<lowercase-hex-sha256-of-empty-body>
<unix-seconds>
<nonce>
<key-id>
<tenant-id>
<relay-id>
```

The successful response must be HTTP 200, JSON content type, and carry
`X-GP-Response-Signature`. That signature is HMAC-SHA256 using the shared key
over:

```text
GP-READ-RESPONSE-V2
<status-decimal>
<exact-v2-path>
<lowercase-hex-sha256-of-exact-raw-response-bytes>
<request-timestamp>
<request-nonce>
<key-id>
<tenant-id>
<relay-id>
```

Signatures are compared in constant time and verified before JSON is trusted.
The response JSON object must have `contractVersion: "gp-readonly-v2"`, a
service matching the fixed endpoint, the configured tenant ID, a parseable
`generatedAt`, `readOnly: true`, and object-valued `data`.

Shared-key authentication provides authenticated observations only; it is not
an asymmetric receipt, a compliance attestation, or evidence of a compliance
decision. The local `/relay/gp/services` route returns metadata only. Its
global `protocol` reflects whether expansion is opted in. The original five
are labeled with service protocol `legacy-hmac` and capability
`legacy_read_configured` or `key_missing`; the five expansion services are
labeled with protocol `gp-readonly-v2`. Their capability is
`receiver_deployment_required` before opt-in, `configuration_required` when
opted in without the required key/relay ID, and `gp_readonly_v2_configured`
when local settings are present. The latter is a local configuration state,
not a live connectivity or receiver-deployment claim. Compliance posture
remains an unqualified candidate until its receiver is deployed and qualified.
Catalog metadata does not imply remote connectivity or deployment.