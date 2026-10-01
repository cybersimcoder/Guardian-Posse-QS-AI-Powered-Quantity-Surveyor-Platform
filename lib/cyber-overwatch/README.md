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

## Tests

Run `npm test` (or `node --test`) from this directory. Tests use injected
fixtures/runners and never invoke real host commands.