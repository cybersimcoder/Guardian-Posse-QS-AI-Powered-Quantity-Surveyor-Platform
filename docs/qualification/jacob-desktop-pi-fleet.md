# Jacob Desktop Pi fleet tracking

## What changed

The existing **Pis** tab is now **Pi fleet**, with signed-heartbeat cards,
reported device roles, source and receipt times, bounded historical health
facts, receipt references, manual refresh and the existing five-second polling
schedule while the tab is open. An in-flight read coalesces overlapping polls.

The existing native `getPiRoster` bridge reads two independent owner-scoped
sources from the operator-selected Hub using its isolated sign-in session:

- `/api/telemetry/nodes` supplies ordinary reported presence. These records
  alone are not node-signature verification.
- `/api/telemetry/signed-fleet/mine` supplies the hosted/remote signed fleet.
  Loopback Mac Hubs instead use
  `/api/telemetry/hub-local/signed-fleet/mine`, requiring the existing explicit
  local-Hub evidence classification. No global fleet or alternate-domain
  fallback is attempted.

A source failure does not hide a successful independent source. Authorization
loss or a receiver/session change clears obsolete live statuses. The existing
Pi 2 enrollment flow is preserved; tracking does not issue tickets, replace
keys, reconfigure receivers or add command authority.

## Evidence boundary

Fresh signed status requires the source's online status, receipt/key/sequence
metadata, and fresh issue, receipt-arrival, verification and snapshot times
within its reported freshness policy. Old spooled receipts, future times,
missing evidence and revocations cannot become fresh merely because a response
arrived now. These are the selected receiver's reports, not independent
desktop signature verification or proof of LAN location.

Temperature, memory and disk numbers are displayed only when actually present
and bounded. Numeric `uptime` follows the API's field name and is labeled with
source units rather than inventing seconds; string-valued or missing health
facts remain unavailable. Health belongs to the displayed historical receipt,
not a new live measurement. Private addresses, owner identifiers, payload logs
and credentials do not cross the renderer boundary.

## Checks and delivery

- Desktop build passed.
- Full desktop regression suite: **265 passed, 0 failed, 1 skipped**.
- Targeted fleet checks cover endpoint scope, missing local custody metadata,
  stale/future/partial receipts, revocation, partial source outages, sign-out
  races, privacy, actual renderer navigation, polling and unavailable bridges.
- The existing skipped browser-only test is not counted as passed.

All fleet responses used synthetic fixtures. No live Pi, installed Mac GUI,
firewall behavior or physical connectivity was qualified. A connected and
separately authorized Hub/account session is required. No authentication was
bypassed, and this work did not update the installed desktop application.
Include it in the next approved native installer rebuild for delivery.
