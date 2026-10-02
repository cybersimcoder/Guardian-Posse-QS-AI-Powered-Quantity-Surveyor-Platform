# GP read-only relay V2 receiver

This module is a draft opt-in Flask extension for signed, metadata-only relay
reads. It does not install or run an agent, scanner, task, containment
operation, or remote command. Compatibility with a live GP deployment has not
been established.

## Legacy compatibility and endpoint contract

The connected GP source snapshot shows legacy `/api/relay/<id>` routes using an
older HMAC protocol, but that snapshot has not been verified against the live
legacy implementation. This module never registers or replaces those routes.
`register_kojie_readonly_relay(app, db)` is a no-op unless
`GP_RELAY_READ_PROTOCOL=gp-readonly-v2`; the default/unset protocol therefore
preserves legacy behavior.

With V2 explicitly enabled, the module registers only these fixed GET paths:

* `/api/relay/read-v2/manifest`
* `/api/relay/read-v2/governance`
* `/api/relay/read-v2/ot-intelligence`
* `/api/relay/read-v2/pcm-telemetry`
* `/api/relay/read-v2/portfolio`
* `/api/relay/read-v2/security-overview`
* `/api/relay/read-v2/security-alerts`
* `/api/relay/read-v2/security-capabilities`
* `/api/relay/read-v2/compliance-posture`
* `/api/relay/read-v2/threat-intelligence`

All successful responses use:

```json
{
  "contractVersion": "gp-readonly-v2",
  "service": "security-overview",
  "tenantId": "kojie.works",
  "generatedAtUTC": "2026-01-01T00:00:00Z",
  "readOnly": true,
  "data": {}
}
```

Every module response is `Cache-Control: no-store`. Responses after valid
request-signature verification, including signed errors, include
`X-GP-Response-Signature`. Authentication failures use fixed, sanitized
messages and contain no key, signature, token, user-email, or request values.
Response data is field-allowlisted and capped at 1 MiB.

### Native source and availability

The GP sources reviewed for this adapter establish these safe read paths:

* `LocalAgentRelay.user_id` is the existing owner field used by the native
  security/fleet routes. The V2 grant lookup filters simultaneously by exact
  configured `relay_id` and `user_id`, and selects only those two columns.
* `RelaySecuritySnapshot`, `RelaySecurityAlert`, and
  `RelaySecurityTelemetry` are defined in `relay_security_telemetry.py`.
  V2 security providers query only the selected snapshot/alert metadata
  columns for the already verified relay; they do not call the dashboard
  aggregate, telemetry processors, scanners, dispatch handlers, or write paths.
* The native command-center routes use `ThreatIntelligence.query.filter_by
  (user_id=user_id, is_active=True)`. V2 reports only owner-scoped record
  counts and latest timestamp via aggregate SELECTs. IOC values are not
  selected or returned.
* Compliance tracker source/model definitions were not present in the supplied
  research snapshot. The compliance route returns explicit
  `501 native_source_unsupported`. In particular, no compliance event writer
  is called from GET.
* Governance, OT intelligence, PCM telemetry, and portfolio return 501 until
  verified read-only native providers are added. No data is fabricated.
* The 30-feature/NIST catalog is static registered metadata only. Catalog
  labels say `registered_catalog_only` and the response says
  `declared_not_operational_proof`; dispatch command names and operational
  claims are not exposed.

Manifest and security-capabilities are static/catalog responses; every route,
including catalog routes, first verifies the configured relay's live explicit
owner grant. No certification or receiver-custody claim is made.

## Configuration

Configure V2 on the GP app host using its normal config/secret mechanism.
Never commit actual keys.

| Setting | Requirement |
| --- | --- |
| `GP_RELAY_READ_PROTOCOL` | Set exactly `gp-readonly-v2` to opt in; unset or `legacy` leaves old routes unchanged. |
| `GP_RELAY_READ_SIGNING_KEY` | Preferred V2 shared key; must be at least 32 UTF-8 bytes. Store it in the host secret store, never in the repository. |
| `KOJIE_API_KEY` | Used only as a compatibility fallback when `GP_RELAY_READ_SIGNING_KEY` is absent; must also be at least 32 UTF-8 bytes if used. The receiver never overwrites or rotates this existing legacy key. |
| `GP_RELAY_ID` | Required fixed relay ID; bounded safe header identifier. |
| `GP_RELAY_READ_OWNER_USER_ID` | Required explicit owner ID matching `LocalAgentRelay.user_id`; wildcard/global values are rejected. |
| `GP_RELAY_READ_KEY_ID` | Optional current key ID; default `kojie-relay-read`. |
| `GP_RELAY_READ_TENANT_ID` | Optional fixed tenant; default `kojie.works`. |
| `GP_RELAY_READ_PREVIOUS_KEY` and `GP_RELAY_READ_PREVIOUS_KEY_ID` | Optional pair for key overlap. Previous key is also at least 32 bytes and uses the same relay/owner grant. |

Configure a dedicated `GP_RELAY_READ_SIGNING_KEY` secret for V2 so the new
protocol does not require changing the existing legacy `KOJIE_API_KEY`. The
legacy key is consulted only when the V2-specific setting is absent; an
explicitly configured but invalid/empty V2 key fails closed rather than falling
back.

All IDs are restricted to bounded ASCII identifier characters safe for headers.
On every valid signed request, the native lookup checks the exact configured
relay against the configured `user_id` before source data queries. There is no
wildcard/global-relay fallback and no caller-email, JWT, or Flask-session
authorization bypass.

## Migration and candidate app registration

### Deployment review gate — acceptance is not claimed

The connected GP repository snapshot does not match the live legacy-HMAC
source. Do not overwrite production files or deploy this receiver based only
on that snapshot. Before integration, an operator must inspect the actual
deployed `LocalAgentRelay`, security, and threat model declarations and the
complete global authentication middleware/blueprint registration order. Verify
that legacy HMAC middleware will not preempt these exact new V2 GET paths, but
do not add a broad `/api/relay/*` authentication bypass: the fixed V2 handlers
must continue to require their own signed-request authentication. Review exact
path matching, owner scoping, projections, and migration against the live
application. Until that review and live acceptance testing are complete,
actual GP deployment compatibility is unverified; no actual GP deployment
acceptance is claimed.

1. Apply `migration.sql` through the normal DB migration process before
   enabling V2. The SQLAlchemy ledger table is never auto-created in a route.
   Startup performs a non-creating check; unavailable/missing ledger results
   in signed 503 on V2 requests. Claims and stale cleanup are DML-only.
2. Copy `kojie_readonly_relay.py` into the GP app's importable Python module
   directory. The tests use the dependencies listed in `requirements.txt`.
3. After the deployment review gate is satisfied, adapt the candidate
   registration point to the actual GP startup flow. In the reviewed source
   snapshot, `models` and `relay_security_telemetry` are imported around
   `db.create_all()`. Keep legacy route/blueprint registration untouched:

```diff
 with app.app_context():
     import models  # noqa: F401
     ...
     from relay_security_telemetry import RelaySecurityTelemetry, RelaySecurityAlert, RelaySecuritySnapshot  # noqa: F401
+    from kojie_readonly_relay import register_kojie_readonly_relay
+    register_kojie_readonly_relay(app, db)
     try:
         db.create_all()
```

The receiver uses its built-in native owner/security/threat adapters. Optional
`KOJIE_RELAY_OWNER_LOOKUP` and `KOJIE_READONLY_PROVIDERS` app config entries
exist for tests or verified host-specific extensions; they are not needed for
native sources. Any provider override must perform SELECT-only owner-scoped
queries and return metadata, never call a scanner, command dispatch, compliance
event writer, or `to_dict()`/raw ORM serialization.

The integration-owned nonce ledger is the only database mutation. It uses
unique `(key_id, tenant_id, nonce_digest)` claims with an atomic conflict-safe
insert and commits before owner/source queries. A bounded cleanup removes at
most 500 records at least 660 seconds old, scoped to the active key ID and
tenant; cleanup failure returns 503 and prevents source reads. The 660-second
retention is twice the 300-second request clock window plus a 60-second margin,
avoiding sub-second integer-time quantization gaps before a nonce can be
cleaned.

## Request and response signing

Use the exact V2 path, no query string, an empty body, and one canonical
newline-delimited UTF-8 message. A request with a declared nonempty body or
transfer encoding is rejected before reading it; otherwise the receiver probes
at most one byte from the request stream and rejects a nonempty result. It
never reads an entire GET body:

```text
GP-READ-V2
GET
/api/relay/read-v2/security-overview
<lowercase hex SHA-256 of empty bytes>
<positive Unix seconds as canonical decimal integer>
<UUID nonce>
<key ID>
<tenant ID>
<relay ID>
```

HMAC-SHA256 the bytes with the selected shared key. Headers are
`X-GP-Protocol: gp-readonly-v2`, `X-GP-Timestamp`, `X-GP-Nonce`,
`X-GP-Key-Id`, `X-GP-Tenant-Id`, `X-Relay-ID`, and `X-GP-Signature`.
Timestamps are positive integers within 300 seconds of server time. Nonces
must be UUIDs and are consumed durably before any owner or source data read.
Invalid/replayed requests never invoke a data provider.

Verify the response header using HMAC-SHA256 over newline-joined UTF-8 fields:
`GP-READ-RESPONSE-V2`, decimal HTTP status, exact path, lowercase SHA-256 of
the exact response bytes, request timestamp, nonce, key ID, tenant ID, relay
ID. Verify with the same current/previous key selected for the request.

## Tests

From this directory, run:

```sh
python -m unittest discover -s tests -v
```

The tests use fixture-only keys and a real SQLite nonce ledger. They exercise
durable replay across a restart, concurrent duplicates, legacy default
compatibility, bad signatures/grants, native model owner scoping, selected
metadata columns, response signing, and explicit unsupported compliance.