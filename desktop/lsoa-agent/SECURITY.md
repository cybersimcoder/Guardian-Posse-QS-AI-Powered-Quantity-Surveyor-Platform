# Guardian Posse LSOA security boundary

The first desktop release is local-first:

- The renderer has no Node.js integration and communicates through a narrow
  context-isolated preload API.
- Ollama requests go to the configured local loopback endpoint.
- There is no automatic hosted-model fallback.
- Local receipts are hash-linked and are a tamper-evident record within the
  user's local filesystem trust boundary.
- Guardian Hub registration and evidence synchronization are explicit,
  user-initiated actions.
- Cyber Overwatch exposes only the shared fixed read-only host observations.
  Its passive 30-second watch is opt-in, memory-only, non-overlapping, stopped
  on shutdown, and not persisted across launches. Process/listener deltas are
  observations, not attack classifications; raw observations are not uploaded.
- Process/listener inventories beyond the 160-record bound or containing
  discarded invalid rows are marked partial and excluded from per-check
  baselines/deltas. Manual renderer observations expire after 65 seconds, and
  pending results are invalidated on Hub/watch transitions.
- The native build copies the canonical dependency-free Overwatch CommonJS
  entry into `dist` with SHA-256 metadata; runtime loading is local to that
  staged file, independent of workspace symlinks.
- The configured Hub catalog is fetched only after an explicit click and only
  when the existing Hub opt-in is enabled. The bounded response is checked
  against the shared canonical SHA-256 catalog checksum. A match is not a
  signature, peer identity, freshness, authority, or security proof.
- Response readiness stays `NOT_READY`; there is no privileged adapter or
  containment executor. Failed or stale observations do not imply host health.
- The app does not run terminal commands, access Replit projects, or contain
  production/admin credentials.

An unsigned build may show the macOS unidentified-developer warning. Apple
signing and notarization are enabled only in a controlled release pipeline with
Apple Developer credentials supplied as masked CI secrets. Tagged releases are
blocked when those secrets are incomplete, so an unsigned artifact cannot be
published accidentally as the release build.

The clean-Mac smoke test checks the downloaded artifact with `codesign`,
`spctl`, and `stapler` before launch. It does not need any application,
Guardian Hub, Replit, or admin credential.