# Secure Meet browser/network qualification

**Status: NOT QUALIFIED across separate networks.**
Self-hosted TURN is the operator-approved approach, not an installed service.
Initial equipment: Pi2 and MacBook Pro Hub. The operator chose a **separate
owned host** for the relay and confirmed **separate Internet connections are
available** for the test devices, then identified **a fresh VM on the Mac** in
response to the host-details question. This is the proposed isolated relay
guest, not a separate physical host or a verified installed relay.
The operator confirmed the guest runs **macOS**. Its specific identity,
macOS version, approved access and network mode,
device/browser versions and actual separate-network attachment are not yet
verified. Availability is operator-reported, not a witnessed network test.
Do not treat two devices on one LAN as two networks.

Scope: two-person non-CUI browser calls using the existing shared signaling
router. No CUI admission, PQC media guarantee, universal connectivity, native
installer acceptance or participant identity proof follows from these tests.

## 1. Obtain a bounded host/network change approval

Use the existing [operations manual](../offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md)
as the installation starting point; this procedure is a browser/network test
supplement, not a competing Hub/Pi installer.

Before host changes, record operator approval for:

- The chosen relay host, service account, storage, listener ports, bounded media
  port range, quota/bandwidth limits, test period and rollback. The relay may be
  the selected VM guest. Pi2 and the macOS Hub remain test equipment,
  **not direct relay installation targets**. Do not change hypervisor networking
  or add host port-forwarding rules without explicit approval.
- Preserve Pi2's existing pentest identity/services and the working Mac Hub.
  Inventory listeners first; never replace an occupied listener. Do not reassign
  either device's role or reuse Pi enrollment keys as relay credentials.
- DNS and a browser-trusted TLS certificate, reachable from both networks.
  TURN is a separately routed native UDP/TCP/TLS service, not an HTTP/WebSocket
  endpoint behind the app's path proxy. Do not assume that path-based HTTPS
  routing transports TURN.
- Explicit reachability from each network. A private relay reachable only on the
  Hub LAN cannot qualify an external peer. Review NAT/port-forwarding separately;
  do not expose the database, management ports or Hub admin endpoints.
- Temporary, narrowly scoped UDP-block/firewall-denial rules on the test path,
  their exact expiry/removal procedure, and an unaffected management connection.
  Never disable the whole firewall or risk locking out Pi2/Hub access.
- Synthetic-only media as the default. Obtain separate consent **before** using
  real microphone/camera capture or a real screen. Do not record calls.

No host changes, credentials, paid resources or firewall rules have been
provisioned by this work. A safe operator-approved path to the physical devices
is still required; do not put remote-access credentials in chat.

### macOS guest read-only preflight

Run this in the **guest's Terminal**, not the working macOS Hub host, from a
reviewed copy of this source:

```sh
bash scripts/offline/check-secure-meet-relay-macos.sh
```

The script requires only the guest's built-in Bash and macOS inspection tools.
It does not need Node, Homebrew, administrator privileges or network access.
It checks macOS version/architecture, tool presence and visible sockets for
TCP/UDP 3478, 5349 and 443. It never executes Homebrew or coturn, reads relay
configuration/secrets, lists addresses or process IDs, installs packages, writes
files, starts services, changes VM/host networking, or accesses capture devices.
Tool and socket details are reduced to allowlisted status labels.

Retain its text output with the private operator record. A zero exit status
means only that the read-only inventory finished on macOS; the report always
says **NOT_QUALIFIED**. Missing tools stay missing; no socket observed by an
unprivileged user does **not** prove the port is free. The script cannot attest
that it ran inside the intended VM or determine NAT/bridged networking,
certificate trust, DNS or external reachability.

Alongside the output, identify the VM application, confirm this is the guest
console and describe its network mode without posting private addresses.
No live relay installation or credential provisioning is authorized by running
this preflight. The exact reviewed installation/rollback, TLS identity and
network change scope still need approval.

If the fresh guest has no reviewed source checkout yet, this smaller built-in
inventory can identify the next installation prerequisites without copying a
repository, installing a runtime or executing a downloaded script:

```sh
/usr/bin/sw_vers -productVersion
/usr/bin/uname -m
for relay_tool in brew turnserver; do
  if command -v "$relay_tool" >/dev/null 2>&1; then
    printf '%s=found_on_PATH\n' "$relay_tool"
  else
    printf '%s=not_found_on_PATH\n' "$relay_tool"
  fi
done
```

This smaller block does not inspect listeners; a tool not found on `PATH` may
still be installed elsewhere. The full helper's seven synthetic regression
checks passed, including output redaction and unknown/occupied socket states.
That is source-only fixture evidence, not an observed execution inside the VM.

## 2. Configure an approved self-hosted coturn service

This is a reviewed configuration checklist, not an instruction to execute now:

1. Use an approved maintained coturn package; pin and retain its version and
   configuration change record. Use its REST shared-secret authentication
   (`use-auth-secret`), an operator-selected realm and TLS certificate/key.
   Disable anonymous/unauthenticated relay access.
2. Create a dedicated high-entropy shared secret **only after approval**.
   Deliver it privately to coturn and the API service, not Git, Vite build
   variables, frontend code, shell history, logs or the evidence export.
3. Restrict peer destinations and relay allocation/byte quotas according to the
   chosen topology. Block loopback, link-local, multicast, management and internal
   services not explicitly needed by the approved peers. Check coturn's effective
   peer ACL precedence; do not assume an allow list overrides a deny rule.
4. Expose only the approved listeners and media port range. Provide UDP and TCP
   TURN plus TLS-over-TCP. A TLS listener on 5349 may be blocked by an
   HTTPS-only firewall; TCP/TLS 443 needs a separately approved available listener
   or IP. TLS on 443 still does **not** guarantee an HTTP proxy will pass TURN.
5. Keep raw coturn/access/browser diagnostic logs private with bounded retention;
   they can contain addresses, usernames and certificates. Retain only a
   sanitized configuration/version review in the shareable qualification record.
6. Validate credential expiry, authentication, destination restrictions, quotas
   and certificate trust on the chosen host. A successful process/health check
   is not a successful media relay test.

API runtime settings (all unset in the inspected workspace):

| Name | Meaning |
| --- | --- |
| `MEETING_ICE_PROFILE` | Absent/`local-only`: no providers. `on-prem`: no providers. `self-hosted-turn`: explicit approved relay only. |
| `MEETING_TURN_APPROVAL_ID` | Non-secret operator change/approval reference; required to enable TURN. |
| `MEETING_TURN_URLS` | JSON array, at most six explicit `turn:host:port?transport=udp`, `turn:host:port?transport=tcp`, or `turns:host:port?transport=tcp` URLs. TLS/TCP is required. No STUN, embedded credentials or implicit defaults. |
| `MEETING_TURN_SHARED_SECRET` | Server-only secret, at least 32 characters; provision privately through the deployment/host secret mechanism. Never a `VITE_` value. |

Use the **actual approved hostname/ports**, not example URLs. DNS names/IPv4
hosts are supported by this configuration validator; literal IPv6 relay URLs
are not yet supported. The API must have the same shared secret as coturn.
`ENCLAVE_OFFLINE=1` rejects the self-hosted-turn profile; it never silently falls
back to a public service. Local-only/on-prem profiles ignore leftover TURN
settings. On-prem operators who explicitly want a reachable owned relay must
choose `self-hosted-turn`; the on-prem label alone never enables it.

Restart the existing API service after an approved configuration change.
The `joined` frame supplies only short-lived coturn credentials, valid for
15 minutes for new allocations, not the shared secret. Rejoin for fresh
credentials before new negotiation after expiry. Existing long calls and
network migration beyond that interval remain separately unqualified.
Relay-only routing is deliberate: a direct successful pair must not be
mistaken for TURN qualification.

These are currently link-access rooms. Once TURN is enabled, link-access joins
can receive temporary relay credentials. Protect the deployment with approved
access controls and coturn quotas; do not expose an unbounded relay credential
issuer to the Internet. Private-room admission is separate work and must not
be inferred from a relay setting.

## 3. Establish the physical test topology

Record privately: exact source revision/build, sanitized configuration digest
(exclude secrets), browser/OS versions, device roles, approval reference and
network descriptions such as `network-A`/`network-B`. Keep the actual address,
SSID, credentials and rule details in access-controlled operator records,
not application logs or committed evidence.

The Mac and Pi2 must be attached to independent approved networks. A Pi2 with
no graphical browser cannot serve as an audio/video browser peer; a headless
agent, TCP probe, fake peer or SSH session is not a substitute. Confirm Pi2
has a supported Chromium/Firefox runtime and synthetic-media capability.
Do not install one without approved host changes.

Pi2/Mac tests are supplementary Linux-to-Mac evidence. They **cannot** qualify
Windows Chrome/Firefox or substitute for Safari on macOS. A Windows browser
test device/access and the applicable browser versions are still required.

## 4. Run and retain each case

Use synthetic audio/video and a synthetic-only shared surface. Reuse the
existing synthetic browser regression method described in
[jacob-secure-comms.md](jacob-secure-comms.md); it previously ran on one host.
Where a browser lacks that synthetic capture method, record **NOT RUN** and
seek approval for a different synthetic setup or consented real capture.

For every peer pairing and network condition below, run both offer directions:

1. Open the same approved Hub build over browser-trusted HTTPS on both devices.
   Confirm signaling connected; this alone is not a connected call.
2. Enable only the approved synthetic media and join. Record connection time,
   connection/ICE states and errors with address-free wording.
3. Open **Browser session events**, choose **Check connection evidence** twice,
   at least five seconds apart on **each** device, then **Download browser events**.
   The export deliberately excludes room IDs/links and raw ICE/SDP/credentials.
   Store it privately under operator-assigned run/side labels.
4. Require a selected relay candidate on each browser, record candidate
   protocol and local `relayProtocol` where exposed. Missing stats are
   **unavailable**, never assumed TCP/TLS or assumed success. Candidate protocol
   `udp` can describe the relay-to-peer leg while `relayProtocol=tls` describes
   browser-to-TURN; do not conflate them.
5. Compare the two samples: inbound audio/video bytes and decoded frames or
   samples must advance on both devices. Observe the synthetic audio/video
   separately. Counters alone are not proof of audible audio/visible content.
6. Exercise mute/unmute, camera off/on, synthetic screen start/stop, restored
   camera, peer leave/rejoin and device-preview recovery. Confirm all capture
   tracks stop on leave. Record an explicit result for each, not just “connected.”
7. For the blocked-UDP case, retain a sanitized operator-witnessed rule
   verification showing UDP was actually blocked on the test path, and
   browser-to-relay TCP/TLS evidence. `iceTransportPolicy=relay` alone proves
   neither a blocked UDP path nor TLS. Missing transport evidence leaves that
   case unqualified.
8. Deny approved relay reachability while leaving signaling/management intact.
   Expect no connected call, bounded timeout, visible rejoin/operator recovery
   guidance and an available Leave button. Restore only the temporary rule;
   verify fresh rejoin works. Never report the intentional denial as a media pass.
9. Check policy expiry/rejoin, signaling interruption, unsupported browser and
   denied capture paths. Unsupported capture remains visibly unavailable.
   No empty, skipped, synthetic-same-host or “not applicable” case is a pass.

Keep browser `webrtc-internals`, `about:webrtc`, raw packet captures, recordings,
full `getStats()` dumps, SDP and relay logs out of public logs and this repository.
Only the explicit projection is safe for the shared summary; manually review
the final record as well. Exports are unsigned browser observations, not signed
governance or externally witnessed topology proof.

## 5. Qualification matrix (no case has passed yet)

Conditions for **every** supported pairing: independent networks/normal path;
blocked UDP with verified TCP/TLS relay; relay/network denied with actionable
recovery; restored network and rejoin. Retain both directions and both sides.
Pin exact browser/OS versions before defining the release's support claims.

| Pairing | Normal | UDP blocked | Denied/recovery |
| --- | --- | --- | --- |
| Mac Chrome ↔ Mac Chrome | NOT RUN | NOT RUN | NOT RUN |
| Mac Chrome ↔ Mac Firefox | NOT RUN | NOT RUN | NOT RUN |
| Mac Chrome ↔ Mac Safari | NOT RUN | NOT RUN | NOT RUN |
| Mac Firefox ↔ Mac Firefox | NOT RUN | NOT RUN | NOT RUN |
| Mac Firefox ↔ Mac Safari | NOT RUN | NOT RUN | NOT RUN |
| Mac Safari ↔ Mac Safari | NOT RUN | NOT RUN | NOT RUN |
| Mac Chrome ↔ Windows Chrome | NOT RUN | NOT RUN | NOT RUN |
| Mac Chrome ↔ Windows Firefox | NOT RUN | NOT RUN | NOT RUN |
| Mac Firefox ↔ Windows Chrome | NOT RUN | NOT RUN | NOT RUN |
| Mac Firefox ↔ Windows Firefox | NOT RUN | NOT RUN | NOT RUN |
| Mac Safari ↔ Windows Chrome | NOT RUN | NOT RUN | NOT RUN |
| Mac Safari ↔ Windows Firefox | NOT RUN | NOT RUN | NOT RUN |
| Windows Chrome ↔ Windows Chrome | NOT RUN | NOT RUN | NOT RUN |
| Windows Chrome ↔ Windows Firefox | NOT RUN | NOT RUN | NOT RUN |
| Windows Firefox ↔ Windows Firefox | NOT RUN | NOT RUN | NOT RUN |
| Pi2 Chromium/Firefox ↔ Mac Chrome/Firefox/Safari | NOT RUN | NOT RUN | NOT RUN |

Safari on Windows is unsupported, not a missing Windows acceptance pass.
If only one physical Mac/Windows device is available, same-platform rows still
need a second device on a separate network; same-host tabs do not qualify them.
Each Pi/browser combination needs its own record; the last row is a summary,
not one combined pass.

For every run retain: run label, source/config version, consent/change reference,
OS/browser versions, network-A/B independence attestation, condition, initiator,
two sanitized samples per side, media/control observations, denial/recovery
outcome, reviewer and limitations. Any missing item is **UNQUALIFIED**. Do not
check off this task based on source regressions or the operator's policy choice.
