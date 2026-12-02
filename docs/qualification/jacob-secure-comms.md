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

Rooms are **non-CUI, link-access, two-person meetings**. Anyone possessing the
link can join an available place. The frontend login does not authenticate a
remote meeting participant or authorize tenant data.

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
- ICE configuration is STUN-only. A qualified, explicitly approved TURN service
  and a cross-network/browser matrix are needed before promising reliability
  across restrictive networks.
- Private/tenant-bound calls need independently verified participant admission
  and revocable invitations. Guest room links do not supply this authority.
- No real emails, recordings, private captures, CUI transfers, native
  installations or signing operations were performed in this work.
