# Guardian Posse cloud reporting migration

## Status: source prepared; live cutover NOT READY

The intended primary cloud address is **https://guardianposse.com**.
This document is the reporting-domain work instruction linked from the existing
operations manual, not a replacement installation guide.

The production inspection on 2026-11-24 found:

| Layer | Observation | What it does not establish |
|---|---|---|
| Deployment metadata | Primary URL remained `https://kojieai.com`; `guardianposse.com` and `kojie.works` were attached | Primary-domain setting changed |
| TLS/routing | All three domains returned HTTPS 200 at `/api/healthz`, with certificate verification and no redirect | Serving source revision, enrolled device admission |
| Protected reads | All three returned 401 at `/api/telemetry/node-identities/mine` and `/api/pi/v1/commands/pull`, without redirects | A valid device or owner session succeeds |
| Legacy path | All three returned HTTPS 200 at `/api-server/api/healthz`, without redirects | Permission to retire that compatibility path |
| Physical targets | No installed Pi or Mac configuration changed during this work | Completed device rollout, restart or outage acceptance |

Read-only repeatable public checks:

```sh
node scripts/pi-telemetry/check-cloud-reporting-routing.mjs --check-public-routing
```

Its exit code measures public routing only. `migrationStatus: NOT_READY` remains
explicit even when every check passes. No credentials are sent or requested.

## Reporting inventory and ownership

| Path/configuration | Scope and disposition |
|---|---|
| Grid Pi Fleet / Add a Pi generated API base | New commands viewed through known cloud aliases prefer guardianposse.com. Explicit customer, preview-path and local API bases remain unchanged. |
| Pi fleet agent protected `apiBaseUrl` | Installed per-device destination. The normal installer rejects a destination mismatch; do not reinstall to force migration. |
| Pi 2 isolated owner-staging helper | New stages pin guardianposse.com. Retained stages pin their stored/legacy origin for enrollment retry and exact-byte receipt retry. Staging is not migration of Pi 2's installed identity. |
| QS hosted Edge companion preparation | New preparation uses guardianposse.com at the direct root API mount. Existing companion configuration is not changed. |
| Hub-generated cloud Pi scripts | Known root cloud aliases prefer guardianposse.com. Explicit native/customer/request origins remain distinct. Legacy `/api-server/api` support remains. |
| Orchestrator `HUB_URL` | Separate protected configuration for `/api/pi/v1` polling and acknowledgements. Do not infer its destination from telemetry or edit it with the fleet-agent command. |
| Pi Cubed field/relay `HUB_URL` / `UPSTREAM_URL` | Explicit topology from arguments or local hub-info. Preserve LAN field → relay → Mac routes; no cloud fallback was added. |
| Composer fleet view | Reads its existing workspace-selected cloud/local sources; browser hostname alone is not ownership or device destination evidence. |
| Mac telemetry mirror preparation and retained destination hashes | Older Kojie destinations are a separate protected opt-in mirror. Left unchanged; do not rewrite the hashes or local journals as a domain fix. |
| GP relay, recruiting, billing, vendor integrations and email identities | Unrelated service contracts/identities; unchanged. |
| Previously signed receipts, exact-byte retry spool and private keys | Immutable/retained. Host changes do not rewrite receipt payloads or adopt ownerless records. |

**Installed device inventory is incomplete until authorized target readback.**
Prior recovery findings reported Pi 1's retained key and signed receipts but
missing legacy owner/deployment bindings. Reconfirm through the existing custody
recovery work; a new domain does not assign an owner or authorize adoption.
Pi 2 enrollment shown in the fleet is not evidence that its current sender is
online or configured for the new address.

## Ordered cutover gates

1. **Keep existing reporting running.** Preserve all legacy domains, API paths,
   DNS verification records, credentials, spools and source history. No blanket
   redirects and no identity-store changes.
2. **Check publishing/domain settings.** Recheck current deployment metadata and
   use Publishing → Domains to inspect the attached guardianposse.com entry.
   Consult the current Replit domain documentation for the settings actually
   offered; do not disconnect an attached working domain to reorder it.
   No DNS record replacement is justified merely because metadata lists Kojie.
   The agent cannot publish on the operator's behalf or claim it changed an
   unsupported primary-domain setting. Re-read deployment metadata after any
   operator change; an unchanged primary URL remains an open gate.
3. **Publish the reviewed source candidate.** Verify exact release/source bytes
   through the normal release process before changing devices. The repository
   candidate and unsigned helpers are not automatically qualified releases.
   Preserve a known working build and obtain operator publishing approval.
4. **Authorize one target.** Record Pi role, expected public node/key fingerprint,
   actual protected destination, service/agent build, pending spool and original
   owner/workspace evidence. No private key, token, complete config or raw packet
   content belongs in chat. Prefer Pi 2 only if explicitly selected and authorized.
5. **Verify admission before the destination change.** Using the existing identity
   through an approved target-side test, confirm a real signed receipt is accepted
   directly at guardianposse.com and independently visible under the intended
   owner. Do not enroll a disposable identity in the real fleet, spoof telemetry
   or use an admin/shared transport key as owner evidence. If no such approved
   path is available, stop and arrange that test; public routing is insufficient.
6. **Inspect the migration plan on the target.** Only after the qualified agent
   containing the commands below is installed through an approved update, use
   `identity-status` and `plan-reporting-origin`. Neither reads credentials into
   output nor enrolls, contacts a server or changes services.
7. **Switch only the fleet destination.** With target-specific approval and
   exclusive configuration maintenance, call `migrate-reporting-origin` using
   the exact source origin, public identity and configuration digest from the
   plan. It shares the live sender lock, checks the config again, retains a
   private byte-for-byte config backup, and atomically changes only the reporting
   destination plus local migration metadata. Keys, queued receipt bytes and
   chain history are not rewritten. No orchestrator, relay or companion is
   implicitly changed.
8. **Witness continuity.** Confirm a new target-destination acknowledgement and
   independent owner-scoped readback, then controlled service restart, authorized
   reboot/outage/retry recovery and applicable command polling. A cached old-host
   acknowledgement must not count as new-host acceptance. Active pentest
   commands remain prohibited without their separate scoped authorization.
9. **Repeat one device at a time.** Do not retire legacy reporting during this
   task. Inaccessible devices remain not migrated, never silently counted done.

The source agent's CLI argument order is:

```text
pi-fleet-agent plan-reporting-origin FROM TO EXPECTED_NODE_ID EXPECTED_PUBLIC_FINGERPRINT
pi-fleet-agent migrate-reporting-origin FROM TO EXPECTED_NODE_ID EXPECTED_PUBLIC_FINGERPRINT EXPECTED_CONFIG_SHA256 --confirm-destination-change
```

The uppercase arguments are mandatory values from authorized target readback,
not runnable example identities or a new enrollment request. Only HTTPS root
origins for guardianposse.com, kojie.works and kojieai.com are supported. Explicit
LAN/customer origins and path-mounted installations require separate review.
An actual change must involve guardianposse.com. Planning is read-only; applying
reports `DESTINATION_CHANGED_AWAITING_LIVE_ACCEPTANCE`, never READY.

## Rollback

If fresh reporting fails after the switch, preserve all receipts and diagnostics.
Use a new read-only plan with FROM/TO reversed and the current configuration
digest, then explicitly apply that reverse destination change under the same
authorization and sender-lock gates. Do not restore an old whole configuration
over unrelated newer options, reset chain sequence, delete spooled packets,
rotate keys or rerun enrollment. The private backup is retained for controlled
review, not uploaded into chat. Verify fresh acceptance at the restored legacy
address and confirm the other devices were not affected.

If an orchestrator or companion is also selected for migration, handle its
configuration and pending acknowledgements independently; this fleet-agent
rollback does not reverse those systems.

## Acceptance register

### Source verification on 2026-11-24

| Check | Result |
|---|---|
| Focused API reporting/CORS, Hub authentication, enrollment, owner binding, signed-fleet and receipt reconciliation tests | 51 passed; 5 legacy-key-guard cases skipped because the explicit ephemeral-database test gate was not enabled |
| Grid enrollment and QS hosted-helper/Hub component tests | 36 passed |
| Pi 2 retained staging and one-shot receipt tests | 42 passed |
| New guarded destination-change, rollback, sender-lock and public-routing tests | 11 passed |
| Assembled operator manual tests | 38 passed |
| Existing fleet identity installer, persistence, Home ID, local evidence and command-approval regressions | Passed in isolated fixtures; no target services operated |
| API, Guardian QS and Grid TypeScript checks | Passed |
| API build and production-mode QS/Grid frontend compilation | Passed; existing bundle-size/sourcemap warnings do not establish release qualification |
| Managed API/QS/Grid development services after restart | Running |
| Browser smoke check | Grid sign-in entry rendered. Signed-in setup screens were checked with component tests, not an authenticated browser session. |

These are bounded development/source results, not production device records.
The production-mode frontend compilations did not regenerate every public
download/export or produce independently signed native media.

### Live rollout gates

- Public HTTPS routing/denial checks: observed; repeat before live cutover.
- Operator publishing / primary-domain setting: **NOT PERFORMED**.
- Actual installed target inventory: **NOT VERIFIED IN THIS TASK**.
- Authenticated guardianposse.com device admission: **NOT VERIFIED**.
- Independent same-owner readback: **NOT VERIFIED**.
- Installed per-device destination change: **NOT PERFORMED**.
- Hardware restart, reboot, outage and rollback: **NOT WITNESSED**.

**Do not mark the migration complete until the required live gates above have
evidence.** Software tests establish candidate behavior, not physical acceptance.

References: https://docs.replit.com/features/publishing/custom-domains
