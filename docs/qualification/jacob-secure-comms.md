# Jacob downloads and Secure Comms qualification

Scope: the unified Jacob frontend, its retained Secure Comms/Meet routes and
shared API signaling. This is not a signed native release, a CUI authorization,
a PQC media qualification or a production network qualification.

## Implemented flow

- One main-menu **Jacob Desktop Download** points to `/lsoa-desktop-agent/`
  on desktop and mobile. The Air Monitoring Sandbox remains a priority link.
  The desktop destination still discloses bootstrap versus signed full-app status.
- Secure Comms leads with practical meeting and authorized project-communication
  destinations. Research, demonstrations and controlled-document tools remain
  accessible in the closed-by-default Advanced section.
- Start or join → check devices → enter a two-person room → share a link, operate
  supported capture controls → leave or return to device preview.
- Devices start only after an explicit preview action. Preview choices persist
  briefly per browser tab/room, not as identity or authority. Permission denial,
  unsupported devices, room capacity, disconnected signaling and peer timeout
  have visible recovery paths.
- Capture ownership includes pending permissions. Navigation, replacement
  requests and leave stop late-returned streams; screen capture is stopped and
  camera tracks restored when sharing ends.
- Shared WebSocket dispatch sends voice and meeting upgrades to their respective
  handlers. Unknown paths close once. Voice token checks remain before database
  lookup; meeting frames cannot supply another sender's identity or target
  another room.

## Honesty and delivery boundaries

Guest rooms are **non-CUI, link-access, two-person meetings**. Anyone possessing the
link can join an available place. The frontend login does not authenticate a
remote meeting participant or authorize tenant data.

## Separately scoped private-room mode

The meeting start page offers **Private workspace meeting** separately from
guest creation. A server-verified cloud Clerk account selects an existing active
workspace member from the workspace directory and explicitly confirms non-CUI
discussion. Local/operator accounts, platform administrators without membership,
email claims, room codes and invitation links do not confer private admission.
This does not activate other workspace products, grant access to project records,
join cloud/local ownership, or create CUI permission.

The owner and one selected member are the fixed approval list. Both must retain
their exact active workspace membership, Clerk user binding and email. Creation,
inspection, admission and owner revocation use the private-meeting API contract
at `POST /api/white-label-customers/:slug/private-meetings`.
Private links carry only the room locator and workspace slug, never credentials.
Each connection obtains a fresh random, server-issued, 30-second ticket over the
authenticated HTTP endpoint. Only its hash is retained; it is consumed atomically
once, for the exact room, before entry. Browser payloads cannot assign authority
or another sender's signaling identity. A second connection for the same account
cannot fill both approved places.

Rooms have a fixed 30-minute maximum lifetime. The owner can end access for
everyone. Revocation immediately closes connected signaling sockets in this
process and invalidates pending tickets. Membership removal, expiry and directory
failure also terminate access, including idle sockets: checks run every second
with a two-second verification deadline. Private frames recheck membership before
forwarding. The supplied browser closes its peer connection, stops screen sharing
and stops device capture when private signaling is lost or revoked; reconnect
requires new admission. The UI reports identity admission separately from media
connectivity.

Private leases are intentionally bounded, **process-local and ephemeral**.
Restart loses all rooms and tickets and denies old private locators; it never
turns them into guest rooms. This qualification does not establish distributed,
multi-replica signaling: without an atomic shared admission store and tested
cross-worker revocation, requests reaching another worker fail closed. These
leases are not a durable audit ledger or signed governance receipts.

WebRTC is peer-to-peer browser media, not a server-controlled media relay.
Revocation stops access through this application; it cannot recall previously
received media or compel independently modified clients to erase data or close
their own peer transport. Non-CUI, no recording/transcript/email automation, no
PQC claim, and separate cross-network/TURN qualification remain unchanged.

Synthetic tests exercise two separate approved identities, unauthorized and
cross-workspace requests, concurrent replay, wrong-room tickets, expiry, owner
revocation, membership removal, directory outages/deadlines, private-to-guest
downgrade rejection, account switching and browser media teardown. Identity
resolvers and membership rows in these fixtures are synthetic, not evidence of
live provider, native-device, distributed or production-network acceptance.

Browser WebRTC connectivity is not evidence of PQC media, signed governance,
recipient delivery, recording, transcription or CUI admission. Temporary
downloadable browser events are explicitly unsigned observations, not a
server-retained audit chain.

The former meeting transcript and recording-seal behavior simulated results.
Those capabilities now remain visibly unavailable rather than inventing output.
Calendar export and manual link copying remain supported. Meeting-email
notification endpoints (including the old double-API path) fail closed with
`410 MEETING_NOTIFICATIONS_UNAVAILABLE`, zero emails and no fabricated receipt.
Tenant-authorized communications retain their separate existing workflow.

## Verification

Focused automated checks cover:

46 focused tests passed across navigation, meeting helpers/controllers/pages,
signaling, voice coexistence and notification safety.

- Main-menu rendering/deduplication, mobile drawer behavior and base paths.
- Room-code validation, mounted share links, calendar sanitization, room-scoped
  preferences and capture-permission cancellation.
- Ordered offer/answer processing, queued early ICE, signaling loss, real
  connected-state transitions and screen-capture cleanup.
- Two-peer server capacity, sender-bound frames, cross-room rejection, malformed
  paths and inert notification endpoints.
- Actual voice + meeting upgrade coexistence in production startup order,
  including rejection of bad voice tokens before database/provider access.

The module and API TypeScript checks, generated route-catalogue check and
whitespace checks passed.

Eight build-evidence locking tests also passed. Read-only validations retain
shared access; the full API suite holds exclusive access because its deliberate
package-tamper tests temporarily alter and then restore development artifacts.
The lock covers readiness, the test body and the final freshness check. A
parallel reader must never mistake that temporary drift for a damaged release.
No accepted artifact hashes or historical recovery pins were changed to resolve
this concurrency failure.

The consolidated browser journey used a synthetic Clerk test user without a
trial or subscription change, canvas video and oscillator audio. It verified:

- Public desktop navigation, authenticated hub, invalid join input and clipboard.
- No capture before enable; denial/retry; preservation of microphone-off choice.
- Navigation/leave stopping active and late-arriving synthetic device streams.
- Two native browser RTCPeerConnections reaching `connected`.
- Remote frames advancing, decoded audio present and mute affecting audio.
- Camera off producing black remote frames and camera on restoring video.
- Synthetic screen sharing reaching the remote participant, stopping display
  capture and restoring camera video.
- Peer departure, cleared remote media and successful rejoin.

The browser pass found the original voice handler rejecting all meeting upgrades;
the shared dispatcher fix was verified over the served development WSS proxy.
It also found a self-view tile overlapping Leave; the tile is now anchored to
the stage's top instead of the variable-height controls.

A focused correction check at desktop 1280×800 and mobile 390×844 verified all
four call controls unobscured at nine hit-test points each. Mobile video and
controls stack without horizontal content overflow. Center-clicking Leave
returned to Secure Comms and ended all synthetic tracks at both sizes.

## Remaining release gates

- Both browser peers ran on the same host with synthetic media. This does not
  qualify real devices, Safari/Firefox, native desktop webviews or separate
  networks/firewalls.
- The original same-host pass used STUN-only configuration. Current source
  defaults to local-only ICE (no discovery/relay provider) and supports explicitly
  configured self-hosted TURN with relay-only routing. No TURN instance is
  installed or qualified by these source changes. Follow the
  [network qualification procedure](jacob-secure-meet-networks.md) before
  promising reliability across restrictive networks.
- Private/tenant-bound calls need independently verified participant admission
  and revocable invitations. Guest room links do not supply this authority.
- No real emails, recordings, private captures, CUI transfers, native
  installations or signing operations were performed in this work.

## Cross-network preparation (not physical-network acceptance)

The operator approved the **self-hosted TURN approach** and identified **Pi2
and the MacBook Pro Hub** as the initial test equipment. The operator selected
a **separate owned relay host** and reported that **separate Internet
connections are available**, then described **a fresh VM on the Mac** when
asked for the host details. The VM is the proposed isolated relay guest; its
OS was subsequently confirmed as macOS; its version, network mode and access
remain unknown. Neither the actual relay nor the independent
network paths have been inspected or tested. This does not authorize
changing Pi2's role, opening firewall ports, installing services, provisioning
credentials, spending money or capturing real devices/screens.

The signaling `joined` message now carries a server-owned ICE policy. Old or
invalid policies fail closed without creating a peer connection. Local-only and
on-prem profiles have empty ICE-server lists even if stale relay settings exist.
Self-hosted TURN requires explicit URLs, a change approval reference and a
server-only secret; it issues participant-specific 15-minute coturn credentials
and forces relay routing. There is no public STUN or fallback relay.

Browser connection samples are user-requested, bounded, unsigned projections of
selected candidate **types/transports** and media counters. Exports omit room
codes, raw stats, SDP, addresses, ports, provider URLs, ICE credentials, track
identifiers and recordings. A sample proves neither separate networks nor audible
audio/visible screen content. The network procedure records those observations
separately; absent evidence remains unqualified.

The focused source-only network-policy regression run passed **54 tests in
eight files**: 24 API tests and 30 frontend/controller tests. It covered default
provider isolation, invalid/expired policy rejection, short-lived synthetic
coturn credential derivation, signaling/voice coexistence, policy delivery,
relay recovery, timeout behavior, privacy-safe statistics, room disclosures
and removal of room codes/links from exports. Existing synthetic screen-track
cleanup and capture-denial cases remained in this run.
Shared-library declaration compilation and the Grid frontend/API TypeScript
checks also passed, as did the whitespace check.

These were unit/component and local signaling tests, not a new browser test
or a physical Pi2/Mac call. The served preview and API returned HTTP 200 after
restart; the screenshot reached the sign-in boundary, not the signed-in room.
No physical-network matrix row may be marked passed from these results.
