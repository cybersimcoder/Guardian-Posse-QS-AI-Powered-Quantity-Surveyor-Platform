# `@workspace/cyber-overwatch`

Dependency-free CommonJS knowledge package for shared Cyber Overwatch catalog,
bounded read-only observations, port-conflict planning, and conservative response
readiness. Desktop and SpiderClaw use the same catalog and skill IDs.

## Exports

```js
const {
  CATALOG,
  checksumCatalog,
  verifyCatalogIntegrity,
  executeReadOnlySkill,
  evaluateListenerConflicts,
  getResponseReadiness,
} = require('@workspace/cyber-overwatch');
```

- `CATALOG` is deeply immutable and has schema version
  `gp-overwatch-catalog/v1`, version `1`, and a full 64-character SHA-256
  checksum over canonical JSON excluding the checksum field itself.
- `checksumCatalog(catalog)` and `verifyCatalogIntegrity(catalog?)` support
  integrity/parity checks. This checksum is **not a signature** and does not
  establish signed node identity, freshness, policy, coordination, or host
  acceptance.
- `executeReadOnlySkill(id, { platform, runner, timeoutMs, maxStdoutBytes })`
  accepts only `host.processes`, `host.listeners`, and `host.security-posture`.
  The optional runner receives a fixed `{ file, args }` command and bounded
  limits; it does not receive a shell string. macOS uses fixed `ps`, `lsof`,
  `socketfilterfw`, and `fdesetup` argv. Linux process/listener observations use
  fixed `ps` and `ss` argv; Linux security posture is explicitly unsupported.
  Unsupported platforms are reported, not simulated. Permission denials,
  partial command failures, timeouts, and truncated output remain unknown or
  partial observations. Firewall/disk signals are not collapsed into a
  “protected” conclusion.
- `defense.stop-process` and `defense.isolate-host` are catalogued with
  `executionStatus: "unavailable"`; there is no executor. Calling either ID
  returns `unavailable` without spawning a child. Unknown IDs throw before any
  runner/child process can be called.
- `evaluateListenerConflicts(observed, selectedServices)` compares observed TCP
  listeners with explicitly configured selected services (`id`, `role`, `host`,
  and `port` are required), and selected service pairs. It reports wildcard,
  loopback, and address overlaps; DNS/unknown bind hosts and cross-family
  wildcard behavior are marked uncertain. TLS does not avoid a TCP bind
  collision. A clear result never means that an unspecified host was safe.
- `getResponseReadiness(context)` always returns `status: "NOT_READY"`.
  Evidence dimensions separately track parity checksum, signed node identity,
  freshness, policy, coordination, and host acceptance. Boolean caller claims
  are not evidence, containment remains unsupported, and no input can promote
  this package to READY.

## Configured Hub health check

The separate configured Hub health check runs on demand only. Jacob uses its
saved Hub API base when Hub access is enabled. SpiderClaw uses the operator-set
`SPIDERCLAW_HUB_API_BASE` through the authenticated, local-admin
`POST /api/spiderclaw/overwatch/hub-health` route (existing local activation
required). The route accepts an empty request, not a URL. Both use the same
fixed `GET /healthz` suffix on the configured API base. Requests send no Hub
credentials, follow no redirects, use normal HTTPS certificate validation
(HTTP is loopback only), time out after four seconds, and read at most 4 KiB
of JSON. The result separates DNS, connection, TLS, and the expected health
response; it is not a receipt, enrollment, service acceptance, or remediation.

Jacob can separately read SpiderClaw’s latest configured Hub observation when
both run through the same-device Hub. This needs existing local SpiderClaw
activation, explicit Hub opt-in in Jacob, a numeric loopback Hub API address,
and the same dedicated `SPIDERCLAW_OBSERVATION_READ_TOKEN` (43 base64url
characters from 32 random bytes) provisioned privately on the Hub and in
Jacob’s local configuration. Do not reuse a node, receipt-relay, or admin
credential or expose this reader through a reverse proxy. Reading requires
native consent, sends no renderer data, and never runs the diagnostic. The
latest observation is process-local, expires after 60 seconds, and excludes
addresses, payloads, actor identities, and signed receipts. This is not a
historical feed or remote-node pairing mechanism.

## Tests

Run `npm test` (or `node --test`) from this directory. Tests use injected
fixtures, runners, and ephemeral loopback HTTP servers; they never invoke real host commands.