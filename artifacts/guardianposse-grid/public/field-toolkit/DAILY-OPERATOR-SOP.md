# Production Governance System
## Daily Operator SOP — Cold Start, Checks and Fault Recovery

This maintained SOP is **Part II** of the
[single Guardian Posse operator manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
Use Part I for installation and Part III for separately authorized targeted
tool actions. Do not treat daily startup as another installation.

For missing telemetry schema, Pi 1 early network observations, signed evidence,
offline replay and reboot acceptance, use the numbered
[Pi 1 telemetry validation SOP](FULL_HUB_INSTALL.md#pi-1-telemetry-and-earliest-passive-governance--validation-sop).
Do not recreate identities or treat a network connection as verified governance.

**Document:** OPS-DAILY-001 · **Revision:** 1.1 · **Owner:** Customer System Administrator

**Applies to:** Installed, commissioned white-label governance system; MacBook Pro Hub or Mac mini / Mac Studio Hub, with the site's assigned Pi 1 and Pi 2.  
**Operating scenario:** Equipment has been shut down under an approved plan. Software, models, database, identities and service configuration are already installed.

This is an operating procedure, not an installation or commissioning procedure.
The administrator completes and approves the site card below before issuing this
SOP. This template does not certify any particular deployment.

## 1. Site card — administrator completes once

Keep a printed copy with the equipment and an approved offline copy on the Hub.
Do not put passwords, tokens, private keys or database connection strings here.

| Required entry | Commissioned site value |
|---|---|
| Customer name, system name, site and approved SOP revision | ____________________ |
| Hub asset ID, hardware and authorized operating account | ____________________ |
| Established installed runtime folder — absolute path | ____________________ |
| White-label local browser URL; required application bookmarks | ____________________ |
| Startup method: A — automatic service, or B — approved manual launcher; never both | ____________________ |
| Exact registered service label / approved launcher location | ____________________ |
| Approved terminal launcher and selected Node executable, if terminal checks are used | ____________________ |
| Approved software release, model and Nucleus/codebook identities | ____________________ |
| Pi 1 and Pi 2 asset IDs, roles, dashboard names and approved public node IDs; mark uninstalled roles N/A | ____________________ |
| Online/offline mode, required local functions and permitted external dependencies | ____________________ |
| Maximum startup time, Pi heartbeat freshness window, storage threshold and backup RPO | ____________________ |
| Approved daily canary/test area and reviewer, or read-only check only | ____________________ |
| Backup status location, last accepted restore-test record and evidence folder | ____________________ |
| Operator recovery permissions, administrator/on-call contact and incident channel | ____________________ |
| Approved shutdown method and whether continuous operation is required | ____________________ |

**Missing or conflicting entry:** ask the administrator to complete the card.
Do not guess a folder, port, service, identity or recovery command.
Mac hardware choices use the same commissioned Mac operating procedure.
Windows/Linux replacements require their own approved site startup/recovery
card; do not apply Mac service commands to them.

## 2. Operator rules and daily disposition

- Use the installed system and the assigned account. Do not install, update,
  download models, migrate databases, enroll devices or reconfigure the network.
- Do not run `install.sh`, `install-mac-hub.sh`, dependency preparation,
  `git pull`, package-manager upgrades, schema pushes or provisioning scripts.
- Do not change ports, firewall rules, DHCP, DNS, gateway ownership, keys,
  codebooks, tenant settings or service files to make a warning disappear.
- **OPERATING:** all required daily checks pass against the approved site card.
- **DEGRADED:** an administrator explicitly accepts a documented, bounded loss
  of an optional function; record the allowed work and expiry of that decision.
- **HOLD:** a required check fails, identity/integrity is uncertain, or approval
  is absent. Do not use the affected workflow. Preserve unaffected visibility
  and tools unless the incident plan requires wider isolation.
- An operator cannot self-authorize degraded production, approve their own
  privileged action or turn an error into a passed check.

## 3. Start-of-shift — equipment off

### Step 1 — Accept the handover

1. Read the previous shift's log, open incidents, maintenance restrictions and
   current site card.
2. Confirm shutdown was planned. If the system is unexpectedly off, record an
   availability incident and contact the on-call administrator before recovery.
   Use the site's emergency procedure if safety or essential services are affected.
3. Confirm you are authorized to start this equipment today. If a maintenance,
   incident-containment or stop-work hold is active, do not start it.
4. Record date/time, operator identifier, site, approved release and ticket or
   shift reference. Use the site's time zone; do not change the clock.

### Step 2 — Inspect power and physical connections

1. Check for water, heat, damage, tampering, loose storage and UPS/battery alarms.
   Do not energize damaged or unsafe equipment; contact the responsible person.
2. Confirm the assigned power supplies and labeled network cables are connected
   to their recorded ports. Check that approved external storage is present.
3. Confirm the site's network and UPS are available. Do not reboot a shared
   router, switch or gateway, move Pi interfaces, or substitute a Wi-Fi network.
4. For a MacBook Pro, connect power and use its commissioned awake/docking
   arrangement. Do not close the lid unless approved clamshell operation was
   commissioned. For a desktop Mac, check power and its assigned display/access.

### Step 3 — Power on the Hub first

1. Power on the Hub using its normal power button.
2. Unlock disk encryption if required and sign in to the exact operating
   account on the site card. A user LaunchAgent may require that user to log in;
   reaching the Mac login screen alone does not start that session's services.
3. Wait for the commissioned startup window. Do not repeatedly click launchers.
4. Do not start a new installation, another checkout, a desktop monitoring
   client or a second terminal stack in place of the commissioned Hub.

### Step 4 — Use exactly one startup method

**Method A — automatic service**

1. Allow the already-registered Hub service to start after login.
2. Open the recorded local white-label URL from its saved bookmark.
3. If the page opens, continue to Step 5. Do not also launch `start.command`
   or `start.sh`.
4. If it does not open within the approved window, use fault F1 below.

**Method B — administrator-approved manual start**

1. Confirm the administrator commissioned manual startup and that no automatic
   Hub service or existing Hub listener is running.
2. Open the exact installed runtime folder recorded on the site card.
3. Run the approved daily launcher once. Where the commissioned source-based
   package uses the maintained foreground supervisor, its command is:

```sh
bash scripts/offline/start.sh
```

4. Run it only from that established runtime, in the administrator-prepared
   terminal with the selected toolchain. An approved Finder launcher may be
   `scripts/offline/start.command`; do not substitute it if it was not qualified.
5. Leave the supervisor terminal open. Closing it or pressing Control-C stops
   its child services. Do not open a second copy if startup appears slow.
6. If startup asks to install missing software, download a model, migrate state,
   replace credentials, or reports an occupied listener, stop and contact the
   administrator. These are not ordinary daily-start fixes.

### Step 5 — Open the installed white-label system

1. Open the exact local URL on the site card, on the Hub itself.
2. Confirm the customer identity, system name and approved application bookmarks.
   A different customer, tenant or unexpected branding is a HOLD.
3. Use the commissioned local operator session or assigned sign-in. Local
   installation access is not administrator authority or proof of a person's
   identity. Do not substitute another person's session or a cloud account.
4. If offline operation is scheduled, confirm the local system works without
   requiring cloud sign-in. Cloud-only features remain unavailable; do not
   reconnect the installation to the Internet to clear those warnings.
5. Record the displayed software version and compare it with the site card.
   An unexpected version is a change-control issue, not permission to update.

### Step 6 — Power on assigned Pi nodes

1. Once the Hub is reachable, power on the recorded Pi 1, then Pi 2 if assigned.
   Follow a different ordering only if the approved site card specifies it.
2. Allow their installed services to start automatically. Do not rerun a Pi
   installer, regenerate keys, issue enrollment tokens or change its role.
3. On the Hub, open the recorded fleet/node view. Match asset, role, approved
   public node ID and owner/workspace for each installed Pi.
4. Confirm a newly received, accepted signed heartbeat inside the commissioned
   freshness window. A power LED, IP address, old green badge or shared-bearer
   heartbeat alone does not establish the intended node's verified presence.
5. Pi 2 may prepare its installed tools and permitted passive observations.
   Do not start an assessment, scan, exploit, containment or replay a prior
   campaign without the separate current scoped authorization.
6. If a node is missing or stale, follow F6. Do not start a replacement identity.

## 4. Daily system checks — complete before production work

Use the same sequence every shift. Write PASS, FAIL, HOLD or approved N/A;
record actual times and evidence references, not just check marks.

| Check | Exact operator action | Passing result / action on failure |
|---|---|---|
| Customer and access | Confirm displayed customer/tenant and assigned operator context. | Matches the site card; wrong identity → HOLD, F8. |
| Hub and required applications | Open each required local bookmark; load one permitted existing record. | Correct local application and record load without errors. A home page alone is insufficient; failure → F1/F2. |
| Database-backed read | Open a known, non-sensitive daily-check record through the application. | Expected retained record appears. Do not use a real customer record as a write test; failure → F3. |
| Storage | Check available space on every commissioned data/backup volume against the site card. | Above its threshold; missing volume or low capacity → F7. |
| Local model | Check the selected model/provider in the local model panel; use only the approved harmless canary if authorized. | Correct local model; required canary completes locally. A runtime process alone is insufficient; failure → F4. |
| Nucleus / decoder | Check commissioned codec/codebook identities and current encoder/decoder status. If authorized, run the approved synthetic exact-byte roundtrip. | Required endpoints available; authorized roundtrip restores exact input and retains its actual result. Health alone is not transport savings or production-path qualification; failure → F5. |
| Governance evidence | Open the latest expected accepted event and its configured verifier result. Check actor/installation attribution, tenant, policy, time, terminal outcome and verification state. | Required bindings and verification succeed. Labels/checksums alone are not signature or chain verification; failure → F8. |
| Pi 1 | Match its recorded role/identity and inspect fresh accepted signed presence. | Correct owner-bound node, fresh within the site window; failure → F6. |
| Pi 2 | Check the same identity/freshness evidence and the campaign/authorization view. | Correct node; no unauthorized active or replayed assessment; failure → F6/F8. |
| Backup | Open the approved backup status and latest accepted restore-test record. | Last completed backup meets the site's RPO; restore-test evidence is within its review interval. A scheduled job is not completed backup evidence; failure → F9. |
| Incidents and blocked work | Review open alerts, denied/failed/interrupted jobs and any queued relay work. | No unreviewed blocker to today's work. An offline queued relay stays queued, not falsely reported delivered. |
| Overall disposition | Complete the shift log and record applicable restrictions. | OPERATING only when all required daily checks pass; otherwise administrator decides HOLD/degraded scope. |

**Writes and active tests:** only use the administrator-designated test area and
approved canary. If the site requires separate approval, obtain it from the
authorized reviewer before execution. Never use live containment, a real scan,
raw customer documents or production configuration as a daily test.

**Optional recorded read-only checks:** use only if included in the site card
and available in the installed package. From the established runtime folder:

```sh
node scripts/offline/check-full-hub-links.mjs
node scripts/offline/hub-workflow.mjs verify --root "$PWD" --profile mac-hub --json
```

Use the commissioned Node executable/terminal, not a newly selected global
toolchain. The link checker must use the site's saved/approved listener options;
its default ports are not authority to guess or move the production ports.
The workflow verifier reads literal configuration; it does not repair the system.
Exit 0 covers only its stated checks. Exit 2 means checks/gates are blocked,
failed or not run; exit 1 means an invalid request/unavailable prerequisite.
An unsupported commissioning gate needs administrator review against the accepted
baseline, not an operator override or an invented pass. Retain scoped reports
privately; they do not replace the daily application checks or acceptance record.

## 5. Fault recovery — one controlled attempt, then escalate

Before any recovery, record the time, symptom, affected component, current work
and error text. Check for an active incident hold. Preserve other healthy tools
and monitoring. Never remove evidence or expand your authority to clear an error.

### F1 — Browser says “cannot connect” or the page is blank

1. Confirm the exact bookmarked local URL, operating account and Hub power.
   A UI address and an API address are not interchangeable.
2. Wait the commissioned startup window, then reload once or open one new tab.
   Do not open a second application stack.
3. If permitted, check whether the exact registered Hub service is running.
   If stopped, use only the approved single-service start in Section 6.
4. If the service is running, its identity is unknown, or one approved start
   fails, HOLD the affected work and contact the administrator. Do not kill a
   process, change ports, boot another checkout or reset the gateway.

### F2 — Hub opens but one product does not

1. Verify its commissioned local bookmark, entitlement and operator role.
2. Reload that product once; confirm other required applications still work.
3. Record the product-specific error and affected work. Do not restart the
   entire Hub for one application or bypass authorization. Ask the administrator
   to diagnose only the affected component.

### F3 — Database or retained-record error

1. Stop submitting writes in the affected application. Do not repeatedly Save.
2. Check whether other read-only records load; record the last acknowledged
   save and whether the current operation's outcome is unknown.
3. Contact the administrator. Do not create a new database, delete lock/data
   files, run schema commands, restore a backup or start another database major.
4. Reconcile any uncertain transaction before retrying it.

### F4 — Local AI/model unavailable or unexpected cloud dependency

1. Confirm the commissioned model name, local provider and online/offline mode.
2. Check local model status. Retry the approved harmless canary once only if
   no earlier job is still running.
3. If unavailable, HOLD AI-dependent work and call the administrator. Do not
   download/re-pull a model, select a different model, send data to a cloud
   service or restart unrelated services.

### F5 — Nucleus/decoder or exact-byte check fails

1. Suspend the affected compressed-transfer workflow and preserve its result.
2. Confirm the recorded encoder/decoder and codebook identities; do not edit them.
3. Notify the administrator. Do not retrain, replace codebooks, change modes,
   discard receipts or automatically route raw/uncompressed data as a fallback.
4. Other approved functions may continue only if their authority and dependencies
   remain intact. Do not call local codec health proof of a verified Pi-to-Hub path.

### F6 — Pi absent, stale or wrong role

1. Check the labeled power cable and the assigned network link without moving
   it to another interface or changing addressing.
2. Wait one site freshness window and refresh the node view once.
3. If identity is correct but the node remains absent, ask the administrator for
   a role-specific service diagnosis. Reboot only with recorded authorization,
   after confirming no active job/capture and using its approved shutdown method.
4. Do not reenroll, copy another Pi's keys, accept unsigned presence as a
   substitute, enable discovery or launch an active scan as a connectivity test.

### F7 — Low disk, missing volume, heat or power warning

1. Stop new large captures, uploads or test runs using the affected resource.
2. Confirm the commissioned volume is attached and inspect the recorded
   capacity/UPS/temperature indicator. Do not disconnect active storage.
3. Notify the administrator. Never delete receipts, audit history, databases,
   backups, models or unknown logs to make space. Use approved housekeeping
   only when expressly authorized for named disposable data.
4. For imminent hardware/safety risk, follow the site's emergency response and
   safe isolation procedure rather than continuing this checklist.

### F8 — Wrong tenant, authentication problem, integrity alert or unauthorized action

1. Stop the affected action immediately; keep the error and evidence intact.
2. For an expired session only, use the normal assigned sign-in once. Do not
   clear browser storage, rotate keys or use another person's account.
3. Wrong tenant, invalid chain/signature, unknown device, clock anomaly,
   unexpected egress or an unauthorized Pi 2 action is an incident: notify the
   security administrator and follow the containment plan.
4. Use the existing approved job-stop control if authorized. Do not improvise
   firewall changes, unplug the whole network or replay the action.

### F9 — Backup missing, failed or outside its RPO

1. Record the last confirmed completed backup, failure and affected volumes.
2. Notify the administrator before continuing data-changing work.
3. Run a backup retry only if it is explicitly delegated, targets the recorded
   repository and cannot overwrite the last valid recovery copy.
4. Never perform a production restore or delete an older backup as a daily fix.

### F10 — Startup reports NOT_READY, migration, missing prerequisites or port conflict

1. Preserve the exact message. Do not remove a NOT_READY marker, skip a required
   component, use `--keep-running-not-ready`, or change ports to force startup.
2. Do not rerun installation, auto-update dependencies or recreate credentials.
3. HOLD affected production work and contact the administrator. Existing healthy
   services stay available for approved diagnosis; a process being alive does
   not make the blocked production function acceptable.

## 6. Bounded service start — only if delegated on the site card

This section is not permission to grant administrator access or restart a
running service. Confirm no active work and the exact owned service first.
One failed attempt ends operator recovery; report it rather than repeating it.

**Mac automatic-service profile:** for the maintained service label
`com.guardianposse.hub`, and only if that exact label appears on the site card,
the following is a read-only summary in Terminal:

```sh
/bin/launchctl list | /usr/bin/awk '$3 == "com.guardianposse.hub" {print "PID=" $1, "LastExit=" $2, "Label=" $3}'
```

A numeric PID means a process exists, not that the application is healthy.
No matching row is not authority to register a new service. If an administrator
confirms this registered service is stopped and delegates a start:

```sh
/bin/launchctl kickstart "gui/$(/usr/bin/id -u)/com.guardianposse.hub"
```

Do not add `-k`, use sudo, load a new plist, change startup policy or kill a PID.
If the site's label differs, use the administrator's exact approved start
instead; do not adapt this example by guessing. Wait the site startup window,
open the local UI and repeat all affected daily checks.

**Mac manual profile:** after confirming the old supervisor and its children
have stopped and no other supervisor owns the listeners, restart the commissioned
launcher once using Section 3, Method B. If ownership is uncertain, escalate.

**Windows/Linux profiles:** use only the site's commissioned service/launcher.
Do not choose the first PostgreSQL service or a guessed systemd unit. No generic
Windows/Linux recovery command is authorized by this Mac-centered SOP.

## 7. During the shift

1. Keep power, storage and the commissioned network arrangement unchanged.
   Lock the screen when unattended; do not log out of the service account or
   let a manually supervised Hub sleep.
2. Recheck affected functions after any approved restart, outage, network
   interruption or integrity alert. Use the site's monitoring interval for
   routine checks; do not rely on the morning's green snapshot all day.
3. Track every started job to an actual completed, denied, failed, expired or
   interrupted terminal outcome. Reconcile an unknown outcome before retrying.
4. Preserve cloud-relay queue status during offline work. A completed local
   receipt is not a cloud acknowledgement, and queued work is not lost evidence.
5. For saved air-monitoring originals, use **WI-HUB-03** in the single operations
   manual to preserve a private baseline before an authorized restart and compare
   it afterward. Interrupted-upload maintenance is a project-scoped dry-run by
   default; deletion requires separate operator approval and explicit `--apply`.
   Never delete saved reports or infer Mac restart acceptance from a cloud test.

## 8. End of shift and planned shutdown

**Normal handover:** leave continuous-production monitoring running unless a
planned shutdown is approved. Record open work, restrictions, backup status,
queued relay items and the next responsible operator. Lock the screen.

**Approved shutdown only:**

1. Notify affected users and confirm the authorized downtime window.
2. Stop admitting new jobs. Finish or explicitly stop active work using its
   approved controls; preserve terminal outcomes and reconcile unknown writes.
3. Confirm backup status and the accepted recovery point. Do not shut down
   storage with an active write, capture, backup or model operation.
4. Shut down assigned Pi 2, then Pi 1 using the site-approved OS controls.
   If an assigned dependency order differs, follow the approved site card.
   Never pull a Pi's power cable as its normal shutdown command.
5. Stop the Hub using its commissioned shutdown control. Updated installations
   include `scripts/offline/stop.sh`: preview it first, then use
   `--apply --confirm-no-active-work` only after approval and quiescing jobs.
   It verifies the owned tree and clears owned Mac login registrations from
   the current session to prevent KeepAlive restarting the Hub. It preserves
   login plist files, so automatic-service restart requires approved
   re-registration or the next normal sign-in, not just `kickstart`.
   An authorized foreground supervisor also supports Control-C in its original
   Terminal. Verify termination; separately supervised PostgreSQL and Ollama
   remain running. See `scripts/offline/HUB-STOP-UNINSTALL.md` for precise stop,
   restart and data-preserving uninstall steps. Uninstall is not daily shutdown.
6. Use the Mac's normal **Shut Down** action after dependent work has stopped.
   Do not force power off or disable startup registration to keep it stopped.
7. Leave shared networking/UPS on unless their separate approved plan says
   otherwise. Record final status, time, reason and the next startup owner.

## 9. Shift log and incident handoff

| Record | Operator entry |
|---|---|
| Date/time/time zone, site, operator, shift/change reference | ____________________ |
| Hub release, asset and customer identity matched | ____________________ |
| Startup method and start/available times | ____________________ |
| Each required application / database / model / codec | PASS / FAIL / HOLD / approved N/A + evidence references |
| Pi 1 / Pi 2 identity and fresh accepted heartbeat times | ____________________ |
| Storage and backup/restore-review status | ____________________ |
| Governance verification and approved canary outcome, if applicable | ____________________ |
| Daily disposition, permitted work and administrator decision | OPERATING / authorized DEGRADED / HOLD |
| Fault, exact error, affected scope, one attempted fix and its result | ____________________ |
| Open jobs, unknown outcomes, relay queue and handover recipient | ____________________ |
| Shutdown authorization/time or confirmation left running | ____________________ |

When escalating, provide the site/asset, time zone, affected component,
non-sensitive error code, last known good time, active-job state, safe actions
already attempted and private evidence reference. Keep screenshots/logs inside
the approved evidence store. Do not send raw customer data, full environment
files, connection strings, signed download URLs, session tokens or private keys.

**Return to service:** the administrator records the fault resolution and
authorizes the affected scope. The operator repeats the failed checks and their
dependencies and records actual passing results. Never backdate the incident,
erase failed evidence or mark an unavailable test as passed.

### Approved Pi reporting destinations and independent receiver admission

The Jacob cloud application's production origin is `https://gpjacob.com`.
`https://guardianposse.com` remains an approved company reporting destination;
the retained `https://kojie.works` and `https://kojieai.com` origins are approved
compatibility destinations. Approval is an exact HTTPS-root destination policy,
not a network firewall rule, receiver enrollment, shared identity, CUI
authorization or permission to send one signed sequence to multiple receivers.
Local/customer Hub destinations remain explicit installation settings.

1. In Jill's SpiderClaw channel, refresh **Pi reporting, as observed**. Record
   the current API origin, signed-in scope and snapshot time. Missing records
   here do not establish that a Pi reporting to another receiver is offline.
   Legacy/shared-bearer operational presence is not an Ed25519 device identity.
2. Before changing an installed Pi, retain its current destination, public-key
   fingerprint, configuration checksum, service state and queued evidence.
   Use the existing read-only migration plan; no domain-list change moves
   a device. Keep working reports and local Hub routing unchanged until an
   operator approves a specific destination change.
3. A separately stored receiver needs independently approved owner/enrollment
   admission and fresh receipt readback. Domain approval must not silently
   enroll, reset counters, replace keys, join users by email, discard queues or
   fan out the same chain. Use the existing serialized, identity/configuration
   pinned migration and rollback flow only for its qualified target.
4. After an approved change, obtain a fresh signed receipt **at the selected
   receiver**, verify its retained key and owner scope, and check the working
   report/readback path. A cached acknowledgement from the previous origin
   never proves new-destination acceptance. Record unavailable checks as such;
   preserve the known working destination for recovery.
5. For a newly logged installed-Hub guidance record, select **Verify governance
   link**. A matched receipt checksum is not authenticated governance.
   `AUTHENTICATED` describes the matching keyed governance record only; it does
   not establish full-chain continuity, physical execution, receiver admission
   or CUI qualification. Provision each installation's audit authority through
   its approved secret/keystore process. Never copy cloud authority into a
   desktop just to make statuses match, create fallback keys, or rewrite old
   unsigned history.
