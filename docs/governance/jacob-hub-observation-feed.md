# Jacob's same-device Hub observation feed

`GET /api/spiderclaw/overwatch/latest-hub-check` reads a volatile projection of
the existing **full** `/api/hub/health` service probes. It never invokes a
collector, command, enrollment, relay or new probe. Existing approved health
workflows remain responsible for producing observations. No saved result,
an API-host-only check, a restart, or a result aged 60 seconds or more means
no recent observation. There is no background polling or persistent raw report.

## Separate operator approval required

This source change does not install the native app, change a service, enable
local operations, provision a credential or qualify physical hardware.
An operator must separately approve and perform any such work.

On an already approved native Apple Silicon Hub, the operator must provision:

- A new independent 32-random-byte base64url reader credential (43 characters)
  as `SPIDERCLAW_OBSERVATION_READ_TOKEN` in the Hub and Jacob's protected local
  configuration. Never use a node, relay, enrollment or administrator credential.
- An explicit ISO timestamp `SPIDERCLAW_OBSERVATION_READ_EXPIRES_AT` on the Hub.
  Expiry or removing/replacing the token revokes the read immediately.
- `SPIDERCLAW_OBSERVATION_HUB_ID` equal to the already configured
  `GP_LOCAL_HUB_ID` on that device. This is scope configuration, not signed
  hardware identity. Existing `SPIDERCLAW_LOCAL_COMMANDS=1` activation is
  required; this feed does not enable it.

Do not put credentials in chat, renderer fields, URLs or logs. No provisioning
endpoint is provided. Jacob must use an IP-loopback HTTP `/api` base. The server
requires a direct loopback socket and loopback Host, rejects proxy headers,
cookies, browser Origin, query selectors and request bodies. The shared hosted
API intentionally remains unavailable as a native observation source.

## Interpretation

Only checked time, fixed status and four enum signals leave the feed. Source,
same-device scope, unsigned status and a 60-second maximum age are explicit.
An `ok` full service result maps to passed health; `error` to failed health;
`degraded` to unknown health. DNS, HTTP connection and TLS remain **not checked**:
service probes are not those tests. No hostnames, IP inventories, process
lists, customer files, model responses, service details or credentials are
returned. An unsigned health snapshot establishes neither a signed receipt,
trusted device identity, compliance, remediation authority nor field acceptance.

## Disposable verification

Build the native main modules, then run the focused server integration test:

```sh
pnpm --filter @workspace/lsoa-agent run build:main
pnpm --filter @workspace/api-server exec vitest run src/routes/spiderclaw-hub-observation.test.ts
```

The test compiles the maintained native reader into temporary storage itself,
so it also runs on clean CI checkouts without a prebuilt native app.
It starts temporary loopback Hubs, runs that compiled native reader against
the real route and existing health handler with synthetic service probes, checks
missing/denied/expired/cross-scope results, and confirms feed reads run no probes.
It does not install, provision or access a real customer Hub.
