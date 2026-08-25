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