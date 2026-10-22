# Pi 2 → Hub API security check

## Operator scope

The operator identified Hub `192.168.1.102` as the test target. Subsequent
operator-run diagnostics reported the intended Pi's current DHCP address as
`192.168.1.228`; the initially supplied `.224` was not its current address.
The request is to test API security
and repair confirmed issues. This is not authorization to test other LAN hosts,
change network infrastructure, deploy arbitrary HaK5 payloads, or disrupt service.

## Current evidence boundary

Workspace connection attempts timed out, but operator-run native checks
subsequently reported HTTP 200 from Hub loopback gateway 8080, loopback API
18080, and LAN gateway 8080. A Pi-side health request also returned HTTP 200
using the default route over wlan0 with source `192.168.1.228`, with a reachable
Hub neighbor. These are operator-reported connectivity observations, not
authenticated device identity, response-body verification, or an API security
verdict. Source tests and dependency patches do not update the installed Hub.

### Native recovery readback

After the approved source overlay and restart, API startup failed with a fatal
PostgreSQL `23505` on `pg_class_relname_nsp_index`. This identifies a catalog-name
conflict, not a duplicate customer record. Concurrent startup DDL is a hypothesis;
the exact conflicting object and permanent repair remain unverified.

Following one separately approved guarded recovery restart, two operator-run
read-only samples reported HTTP 200 with healthy JSON from both direct API
18080 and gateway 8080. The API listener was an operator-owned descendant of the
stable Hub job, no processes were visible in the previous Hub group, and nginx's
listener PIDs were unchanged and outside the Hub tree.

The recovery guard had stopped before its post-restart health checks; its stored
HTTP failures were baseline observations, not evidence of a failed recovery.
The subsequent fresh samples establish availability recovery only. Anonymous,
invalid-credential and authenticated Pi-side retests remain pending; full
installation readiness and a permanent catalog-initialization fix are not proven.

## Local connectivity diagnostic

Run this on Pi 2, not in the hosted workspace. Port 8080 responded in the native
checks. This sends one unauthenticated health request, uses the current route
instead of binding a stale DHCP source address, ignores proxy configuration, does not follow
redirects, and prints only status, not response data or credentials:

```sh
/usr/bin/curl --noproxy '*' \
  --connect-timeout 3 --max-time 5 --max-redirs 0 \
  --silent --show-error --output /dev/null \
  --write-out 'Hub health HTTP status: %{http_code}\n' \
  http://192.168.1.102:8080/api/health
```

`000` means no HTTP response; an HTML page or a status alone does not identify
the API. Verify the native gateway configuration and health response locally.
Do not expose the Hub publicly or send credentials over this HTTP diagnostic.

## Live assessment prerequisites

The operator-run initial anonymous check reported `401` for `/api/platform/me`
and `/api/platform/users`, then `500` for `/api/pentest-pi/campaigns`; the loop
stopped without checking nodes or the queue. A subsequent local fixed-category
diagnostic reported `CLOUD_AUTH_ERROR`. This is a middleware diagnostic signal,
not a raw exception review, unauthorized-data-access finding, or proof that
the installed Hub has received the source repair.

The source repair exempts only the enabled GET campaign-list, node-list and
queue-list routes from browser decoration in both passes. Their pentest-key
guards remain mandatory. Native installation and the same Pi-side retest are
still required; do not mark the unresolved native result passed.

Before a scan, register an active campaign using the existing governance path.
Bind the exact Pi identity and target, individually approved techniques, actual
API port, a current operator-approved window, exclusions and stop conditions.
Do not revive readiness-only agents or treat a task receipt as execution.

First test only authentication and input handling without writing records:

| Surface | Expected unauthenticated behavior |
| --- | --- |
| `/api/platform/me` | 401 or 403; never user details |
| `/api/platform/users` | 401 or 403; never account inventory |
| `/api/pentest-pi/campaigns` | 401 or 403; never campaign inventory |
| `/api/pentest-pi/nodes` | 401 or 403; never node inventory |
| `/api/pentest-pi/c2/queue` | 401 or 403; never queued commands |

Repeat with a deliberately invalid bearer and untrusted identity headers.
Record method, path, status, response content type, timing and a body checksum;
do not export raw private API responses. A 404, redirect, HTML fallback or 5xx
is inconclusive, not a passing authorization test. Stop on unexpected access,
service degradation, campaign expiry or operator stop.

Never use `/c2/poll` as a read-only diagnostic: it claims pending work.
Do not call check-in, local-operator login, dispatch, remediation or payload
routes during the initial no-write assessment.

Object-ownership checks need two dedicated test principals and disposable
records; do not use actual recruiting, CRM or evidence records. Rate-limit and
resource-exhaustion tests require a separate bounded approval, not a traffic
flood. Confirm rollback/recovery before any state-changing validation.

## Repair and retest

For each confirmed defect: preserve a sanitized reproduction, patch the source,
add a regression test, qualify the release, transfer verified bytes through the
existing native installation process, and repeat the same test from Pi 2.
Only the final native readback establishes that a source repair reached the Hub.
