# Mac Hub networking — source capability and delivery boundary

Target reported by the operator: macOS Tahoe on Apple Silicon. The operator
identified admins as the access scope; no regulatory framework or router/MINT
gateway model has been supplied.

## Available in this source revision

- Local-account admin-only capability status, explicitly triggered native network
  service/DNS observation, and exact-state-bound **unsigned** DNS drafts.
- Active database role validation; cached JWT admin roles do not grant access.
- Native observation requires actual Darwin/ARM64 and macOS 26.x, not a client flag.
- Both IPv4 and IPv6 default-route interfaces are protected. Observation gaps
  prevent draft preparation. No network scan, DHCP change, route change, cloud
  upload or physical installation is performed.
- The DNS adapter source uses fixed executable paths and argument arrays, checks
  privilege, rechecks surrounding state before writes, and verifies configuration
  readback. Its trusted caller must independently implement current authority,
  durable accept-before-effect records and a qualified recovery watchdog.
- The adapter is **not reachable through an HTTP execution endpoint**. A successful
  source test does not qualify a privileged helper or physical network.

## Not implemented/accepted yet

Networking-specific cloud/Hub pairing, pinned signing authorities, durable approval
and dispatch lifecycle, privileged helper delivery, independent watchdog/recovery
supervision, live policy applicability approval, signed terminal receipts, and
router/AP/MINT gateway-specific writes are not complete. Existing relay transport
and MINT support evaluation cannot substitute for these capabilities.

The new view does not claim the three agents are verified running merely because
their intended responsibilities are listed. Other existing Hub panels retain their
own evidence and identity boundaries.

## Physical deployment

No commands in this change install or activate anything on the live Mac. Do not
run the Hub API as root to enable this adapter. Do not expose the adapter to a
browser, LLM or relay task by passing permissive callback implementations.

Before activation, deliver independently verified native release bytes, install
one least-privilege reviewed helper with an independent durable recovery
supervisor, bind exact actions to the local approving actor and target identity,
test revocation/replay/crash/reboot/recovery, and obtain explicit operator acceptance
in an approved maintenance window. Preserve the current Hub and static MINT link.

Configuration readback proves only the observed configuration. It does not prove
DNS resolution, packet enforcement, regulatory compliance or certification.
