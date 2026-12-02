---
name: KojieHub Pi role identity
description: Preserve Pi 1 and Pi 2 identities while treating dedicated SpiderClaw Pi 3 as a separately verified role.
---

Sovereign Pi remains Pi 1. The second physical target is Pi 2 — Pen Testing Pi—and must use the dedicated Pen Testing Pi installer.

Pi 1 enrollment must persist across browser navigation, page closure, restart,
and unplug/reconnect. Recover the existing installation identity rather than
requiring repeat enrollment for an ordinary disconnect.

**Why:** The operator explicitly does not want to reenroll Pi 1 whenever leaving
the page or restarting.

**How to apply:** Keep on-device credentials and the original Hub registration
durable. Distinguish enrolled-but-offline, stale receipts, transport failure and
unverified browser access from a genuinely missing or revoked enrollment. Never
replace keys or silently enroll to the cloud to repair local-Hub visibility.

Both existing Pis need a simple on-device telemetry/governance GUI that remains
useful when the Hub is unavailable, reusing existing agent/SpiderClaw capabilities.

**Why:** The operator explicitly requested Pi-side visibility rather than relying
only on a Hub GUI that currently shows no telemetry.

**How to apply:** Keep local observation, reported Hub acceptance and active-action
authority distinct. Preserve each Pi's role and credentials; a Mac reinstall
alone cannot install or verify a newer Pi GUI.

**Why:** The operator explicitly separated the existing Sovereign Pi from the new Pen Testing Pi to prevent installer, node identity, and operational-role confusion.

**How to apply:** Keep Pi 1 state and installation paths unchanged. Browser issuance for Pi 2 must use a verified super-admin session and a short-lived signed installer URL bound to the `pentest-pi` target.

The operator states that Sovereign Pi 1 was originally enrolled on the Mac Hub,
not the cloud dashboard. This is operator-reported provenance, not independent
verification of a retained enrollment record.

**Why:** Recovery must preserve the original local device identity and custody;
substituting a cloud enrollment or issuing new keys would not recover that state.

**How to apply:** Locate the original local store and verify its owner binding
before proposing re-enrollment or treating a newly initialized database as recovered.

Generic telemetry mesh roles such as "field" and "relay" must not be assigned
to the numbered physical Pis by diagram position. In particular, Pi 2 is not
an assumed relay between Pi 1 and the Hub.

**Why:** The operator found the existing configured-architecture diagram's
Pi 1/Pi 2 labels incorrect and interpreted its green styling as possible live
recognition while the actual node read was still pending.

**How to apply:** Keep configured role illustrations distinct from enrolled
node records, signed receipt freshness and observed transport paths. Diagram
colors and a successful Hub health check never establish Pi recognition.

The customer-facing theme for the two-node program is “Offense + Defense”: Pi 1 is defensive observation and governance; Pi 2 is separate, authorized assessment. This is a positioning framework, not a claim that both Pis are online, that every defensive control is active, or that offensive execution is approved.

**Why:** The operator chose offense/defense as the overall go-to-market theme for the two physical Pis; a product-navigation “LIVE” badge can otherwise be confused with verified device presence or an active test.

**How to apply:** Use consistent role names across product marketing and operator views, but derive operational states from signed owner-bound evidence and separate campaign authorization. Never infer authority from marketing labels or heartbeat status.

The operator's intended expanded topology assigns SpiderClaw to Pi 3, separate
from Sovereign Pi 1 and HaK5 Pen Testing Pi 2.

**Why:** The operator explicitly introduced a dedicated third defensive node.
That designation must not renumber existing hardware or imply a verified
enrollment, trusted coordinator, or working containment adapter.

**How to apply:** Preserve the two existing identities and custody stores.
Verify Pi 3's independent owner-bound enrollment and exact enforcement adapter
before coordinating actions. Pi 2 results are review inputs, never automatic
permission for Pi 3 to close ports, isolate hosts, or execute captured content.

Pi 1 must include local VeriGate verification and a checked GP_RTOS harness;
a dedicated fourth verifier node is optional, not an approved dependency.

**Why:** On 2026-10-25 the operator chose to proceed with VeriGate on Pi 1
and repair the harness rather than wait for another dedicated Pi.

**How to apply:** Preserve existing Pi identities and working installations.
Require verified delivery and target observations before claiming the runtime
is installed. Hosted POSIX checks remain separate from native GP_RTOS appliance
acceptance, and local verifier availability does not itself grant action authority.

Pi installers must create desktop icons for launching the GUI during scripted
installation, not require a separate post-install step.

**Why:** The user explicitly requested automatic desktop shortcut installation.

**How to apply:** Preserve the intended Pi role and desktop account. Do not
invent a GUI or fabricate a desktop on agent-only/headless targets; use an
approved address supplied during installation and report skipped cases honestly.