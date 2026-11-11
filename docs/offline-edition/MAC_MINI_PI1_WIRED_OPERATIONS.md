# Mac mini Hub + Pi1–SovereignPI: wired operations and recovery

## 1. Selected policy and scope

The Mac mini runs the full Hub, Nucleus, local PostgreSQL, the selected local
model and integrated SpiderClaw. Pi1 retains its independent Sovereign Pi
identity. The Hub starts automatically **after the operator unlocks and signs
in**; the desktop interface is optional and must not own the background Hub.
Pi2 and a separate SpiderClaw collector are outside this setup.

This is an operator runbook and source-tested observation tool, not evidence
that either physical device has been installed, enrolled or reboot-qualified.
Keep existing Mac mini Edge services and custody intact until a reviewed Hub
cutover establishes their ports, supervisors and recovery plan.

## 2. Physical wiring

```text
Router LAN port ─────────── Mac mini Ethernet
Router second LAN port ──── Small Ethernet switch ─── Pi1 Ethernet
```

Use LAN ports, not the router WAN/Internet port. A small powered gigabit switch
is sufficient for this connectivity test. Do not create a second switch-to-router
cable or a loop. Put the router, switch, Mac and Pi power supplies on a suitable
UPS if available. Pi1 needs its normal power supply unless a qualified PoE
arrangement is already installed; an ordinary switch does not power it.

The retained management LAN information is **192.168.68.x**. Historical leases
are not verified current addresses, and a prefix alone does not prove a /24
mask. Read the actual router subnet and wired leases before making reservations.
Reserve the Mac Ethernet interface and Pi Ethernet interface separately using
the router's DHCP reservation feature. Do not copy Wi-Fi MAC addresses, blindly
assign old leases, or change the separate static 10.0.0.x demo/MINT links.

Avoid guest-network/client isolation on the two selected LAN ports. Preserve
the existing router/firewall configuration; do not enable port forwarding,
UPnP, Internet administration or a DHCP server on the Pi.

An unmanaged switch does not expose all LAN packets. Full traffic visibility
requires supported router metrics or a separately reviewed managed-switch
mirror/TAP setup. Host telemetry is not router-wide traffic measurement.

## 3. Source and installation boundary

Use the approved, exact-source installation and native Node toolchain already
selected for the target. Follow `MAC_HUB_PRODUCTION_BASELINE_PROCESS.md` and
`MAC_HUB_ALL_IN_ONE.md` before a full Hub installation or update.

Do not rerun an installer merely to fix an autostart flag. Do not clone the
MacBook's identity onto the mini, replace Pi enrollment keys, reset databases,
or run the old Edge boot helper as a full-Hub installer.

Commands below run **on the named physical host**, not in the cloud workspace.
Run repository commands from the reviewed source directory. If a named tool is
absent from the target, stop and arrange an approved source transfer rather
than pulling an unreviewed latest branch. The new status tool uses only Node
built-ins and can be transferred independently with verified exact bytes.

## 4. Mac mini: first read-only checks

Run these as the installed Hub user, **without sudo**:

```bash
node scripts/offline/configure-mac-hub-startup.cjs --status
node scripts/offline/collect-mac-hub-security.mjs
node scripts/offline/collect-hub-pi1-operations.mjs --role hub
```

The status tool defaults to the Hub API's conventional local port 8080. If the
reviewed installation uses another port, pass its literal value with
`--hub-port`. Do not infer that an open 8080 listener is the API: it may be nginx.
The tool rejects stale, login-page and non-Mac health responses.

Exit 20 is an observation/not-acceptance result, not production readiness.
Exit 1 is unsupported host, invalid input or collection failure. Read UNKNOWN
fields as gaps; do not turn them green by suppressing errors.

If the installed job is already correct, leave it alone. If the read-only
startup review succeeds and a startup-policy change is needed, the operator
may approve and run:

```bash
node scripts/offline/configure-mac-hub-startup.cjs --apply
```

This changes the next-login policy, preserves the background Hub and records
recovery information. It does not restart the current Hub or prove reboot
acceptance. It disables automatic tray/Electron startup, not manual use.
Preserve its reported recovery location.

The all-in-one installer already uses native launchd RunAtLoad/KeepAlive and
a Hub-owned caffeinate wrapper. Verify the actual installed job and its sleep
assertions. A missing assertion requires the reviewed power-policy procedure;
do not run a loose caffeinate process as proof or weaken screen locks/FileVault.

## 5. Pi1: first read-only checks

On an existing ARM64 Raspberry Pi OS/Linux installation:

```bash
systemctl is-enabled pi-fleet-agent.service
systemctl is-active pi-fleet-agent.service
systemctl show pi-fleet-agent.service \
  --property=LoadState,ActiveState,SubState,Restart,RestartUSec,NRestarts,ExecMainStatus
sudo /usr/local/sbin/pi-fleet-agent identity-status
node scripts/offline/collect-hub-pi1-operations.mjs --role pi1
```

Use sudo for the identity-status command only if its protected local state
requires it. The unprivileged aggregate collector can then report identity
UNKNOWN; that is a permissions gap, not failed enrollment. Inspect the direct
identity report locally; do not share configuration files, private keys or tokens.

The maintained Linux fleet unit starts at multi-user boot, wants network-online,
and uses Restart=always with a 10-second restart delay. Confirm the actual
installed unit rather than assuming it matches the current source.

If the reviewed unit exists, its identity is preserved, and startup is disabled,
an operator may approve:

```bash
sudo systemctl enable --now pi-fleet-agent.service
```

This changes boot policy and starts the existing service. It is not permission
to enroll a different node or replay a previously approved action.
If the unit is missing, use the existing reviewed Pi installer/enrollment path;
do not invent a replacement service.

The Linux service procedure does **not** qualify a native GP_RTOS appliance.
If Pi1 boots native GP_RTOS rather than Linux, stop at this boundary and use its
separate appliance acceptance procedure.

## 6. Live visibility

Keep the local Hub's existing KojieHub fleet, Pi telemetry, Nucleus/PCM,
SpiderClaw and VeriGate evidence views open as appropriate. Use the installed
navigation and its authenticated operator session, not a cloud page as proof
of the local Mac. Device presence, runtime health, signed enrollment and
verified action receipts are different evidence levels.

For repeated local terminal observations, run on each respective host:

```bash
# MAC MINI — Ctrl+C stops only this observer, not Hub services.
node scripts/offline/collect-hub-pi1-operations.mjs --role hub --watch-seconds 30

# PI1 — Ctrl+C stops only this observer, not the fleet service.
node scripts/offline/collect-hub-pi1-operations.mjs --role pi1 --watch-seconds 30
```

The observer reports timestamps, default-route interface/address, Mac wired
interface link/address, uptime, load/memory,
root-volume space, native supervisor state, startup flags and fixed local Hub
service health or Pi enrollment/cached-heartbeat information. It performs no
LAN scanning or remote peer probes, and never grants readiness or authority.
Its memory-free figure is OS free memory, not measured model capacity.

Pi's existing read-only local evidence browser is at
`http://127.0.0.1:8765/` when its installed fleet service provides it. For
remote viewing, use your approved SSH account/address and local forwarding of
port 8765; keep that browser loopback-only. It is not the separate port-80 UI.

Record for each device: latest observation time, Ethernet lease/interface,
service restart count, identity fingerprint, heartbeat age, last actual
completed/failed/denied execution receipt and unresolved gaps. Verify Pi1
assignment and fresh signed acceptance in the Hub; a Pi-cached acknowledgement
does not authenticate the Hub or prove its current retained record.

## 7. Keep-running policy

| Condition | Required response |
| --- | --- |
| Screen locks | Hub should continue under the signed-in user; test without weakening the lock. |
| Operator logs out | After-sign-in services may stop; sign back into the installed Hub account. |
| Mac reboots | Unlock/sign in, then confirm the one existing Hub supervisor and fresh health. |
| Pi reboots | Existing enabled systemd service should start; confirm fresh signed Hub acceptance. |
| Router/switch link fails | Mark peer evidence stale; preserve local journals and enrollment; no automatic network changes. |
| Service crashes | Existing supervisor may restart it; inspect increasing restarts and resulting health. |
| Process hangs but stays alive | KeepAlive/Restart alone is insufficient; mark degraded and diagnose before an approved restart. |
| Repeated crashes | Escalate to operator; preserve logs and stop new governed work, not unlimited reinstall/retry. |
| Low disk, thermal or power concern | Stop new work and investigate; do not delete audit evidence to regain space. |
| Update needed | Scheduled maintenance, verified backup/source, controlled cutover and recovery check. |

Suggested **operator review triggers**, not newly installed alarms: any service
failure; no fresh Pi signed heartbeat beyond the installed fleet freshness limit
(commonly 150 seconds); repeated restarts within five minutes; root disk over
85% used; and absent Hub-owned AC sleep assertions. Adjust disk limits for the
actual data volume. The source's restart settings do not implement this entire
escalation policy or a new email/SMS notification service.

Avoid manual sleep, logging out and surprise updates during a test. Caffeinate
cannot prevent thermal shutdown, power loss, explicit sleep or shutdown.
Verify actual “start after power failure” support/settings on the mini without
changing them blindly; after power returns, this selected policy still needs
unlock/sign-in. An appropriate UPS reduces interruption risk but is not proof
of unattended recovery.

## 8. Get-running / fault isolation

1. Check router/switch power, cable seating and link lights.
2. Check current wired leases/subnet and clock synchronization. Default-route
   output may select Wi-Fi; it does not prove that Ethernet is active.
3. Check the Hub supervisor and fixed health response before judging Pi offline.
4. Check Pi service, preserved identity and its local heartbeat history.
5. Read logs **locally**; do not upload raw logs or complete environment/plist dumps:

```bash
# MAC MINI
tail -n 80 "$HOME/Library/Logs/Guardian Posse/launchd-hub.log"

# PI1
sudo journalctl -u pi-fleet-agent.service --since "10 minutes ago" --no-pager
```

If a confirmed Pi fleet failure requires restart, first preserve its state,
ensure no approved action is in flight, and obtain operator approval:

```bash
sudo systemctl restart pi-fleet-agent.service
```

Do not use kill-all, delete journals or recreate identities. For Hub restart,
use the reviewed installed-supervisor maintenance procedure after verifying
job/process ownership and exclusive maintenance. Do not launch another
`start.sh` alongside the installed job; do not quit an older Electron instance
that still owns services until the managed handoff is confirmed.

After any restart, verify fresh service health and signed Pi acceptance, then
inspect the actual terminal execution outcome. A listening port alone does
not authorize resumed work. Delayed cloud relay remains queued, not accepted,
until a receiver-bound acknowledgement is verified.

## 9. Acceptance tests on the actual equipment

Run one disruption at a time, after a verified backup and with no work in flight.
Keep a local console/keyboard and known recovery procedure available.

| Test | Pass evidence |
| --- | --- |
| Normal power-up | Unlock/sign in; one Hub supervisor, healthy local core, enabled Pi service, fresh signed Pi receipt. |
| Screen lock | Lock for five minutes; local Hub core and Pi reporting continue; fresh observations after unlock. |
| Mac restart | Safe reboot; unlock/sign in; independent fresh startup observations and new signed Pi acceptance. |
| Pi restart | Safe reboot; service auto-starts, same identity fingerprint, no duplicate action, fresh Hub acceptance. |
| Disconnect Pi Ethernet | UI correctly becomes stale/unknown; local evidence retained; reconnect restores fresh signed presence. |
| Disconnect switch uplink | Hub remains reachable locally; peer unavailable; reconnect has no re-enrollment or action replay. |
| Hub unavailable | Pi retains identity/journal; unavailable Hub does not become synthetic success; recovery reconciles terminal outcomes. |
| Service failure recovery | During approved idle maintenance, witness controlled failure/recovery and restart-count increase; source settings alone do not pass. |
| Power restoration | Use controlled graceful shutdown/UPS testing first, not an unsafe live power pull; unlock/sign in and verify preserved state. |
| Recovery rehearsal | Restore approved backup to an isolated recovery target and verify database, keys and receipt continuity without overwriting the working installation. |

Record expected/actual results and elapsed recovery time. Keep failures visible.
Do not describe the gear as accepted until these target-side checks pass.

## 10. Daily and weekly procedures

**Daily / before a demonstration:** verify both devices' current observations,
core service health, fresh signed Pi presence, clock, adequate disk, local
model availability, and actual last execution receipts. Confirm the required
backup is current. Do not start approved work while its required component is
unknown or degraded.

**Weekly / before an update:** review restart trends and gaps, confirm
reservations still match wired interfaces, make a database-consistent backup
plus protected configuration/keys/journals, and rehearse recovery periodically.
Keep at least one protected backup separate from the running devices.
Use application-aware PostgreSQL backup or a properly stopped snapshot, not a
live copy of database files. Backups contain sensitive data: restrict access and
encrypt appropriately. Never publish credentials in a status report.
