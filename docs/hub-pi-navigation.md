# Hub and Pi navigation inventory

## Menu ownership and the reported top tabs

The active Kojie entry is `src/main.tsx` → `App.tsx` → `components/Nav.tsx`.
The Regulations Library uses that same navigation; it does not provide a second
top navigation. Desktop and mobile both consume `KOJIE_NAV_CATEGORIES`, excluding
Cybersecurity and Laser & Photonics. Guardian QS `GlobalNav` consumes the complementary
`HUB_TOOL_CATEGORIES`. The Regulations Library's filters, standards and documents
are unchanged.

During this change, canonical `master` still imported the full `CATEGORIES` into
Kojie `Nav`, while the open navigation review and workspace imported the filtered
list. The restarted workspace service's actual transformed `Nav.tsx` imported the
filtered list. This establishes a source/version difference, not proof of which
version is installed on a particular customer computer or public deployment.
The review must be approved and separately released before those installations
can be expected to change. No merge, publishing or installed-device changes
were authorized or performed.

## Canonical destinations

Guardian QS owns these browser routes at the root of its configured base path.
They are registered inside its existing gated router.

| Role / purpose | Canonical Hub path | Implementation |
| --- | --- | --- |
| Sovereign Pi 1 overview | `/sovereign-pi-demo` | Existing `SovereignPiDemo` |
| Pi 1 installation; separate Pi 2 readiness tab | `/pi-enclave` | Existing `PiEnclave`, native-safe adapter |
| HaK5 Pen Testing Pi 2 command center | `/pentest-pi` | Existing `PentestPi` |
| Pen-test node roster and queue | `/pentest-hub` | Existing `PentestHub` |
| Receipt-to-calculator handoff | `/pi-calculator-bridge` | Existing `PiCalculatorBridge`, ownership guard |
| Browser-local packet-file analysis | `/pcap-analyzer` | Existing `PcapAnalyzer` |
| Existing owner-scoped fleet evidence | `/pi-telemetry` | Existing Hub fleet page, not a substitute command center |

The five reused operational modules have a dedicated `@workspace/kojie-tools/pi-pages`
entry point. There are no invented `/calc/pentest-pi` or `/calc/pi-enclave` links.
The calculator bridge deliberately uses `/calc/wrs-calculator` in the Hub and
retains the current-origin browser handoff.

Pi 1 and Pi 2 hardware identities are unchanged. A link grants no enrollment,
campaign approval, operator identity or permission to execute commands.
The local platform identity is not substituted for Clerk fleet ownership.
The native bridge therefore reports that Clerk-owned receipt data is unavailable;
it provides explicit local telemetry/manual-calculator links, not fabricated data.
Pi 1's native controls retain their existing enclave token and backend checks.
Pi 2's hosted readiness tab also stays explicitly unavailable to a local
platform identity, with a local telemetry link; it does not invoke Clerk hooks
outside their provider.

## Active pointers and regeneration

Corrected pointers cover Kojie Hub launchers/search cards, Hub menus, installation
overlook, the governance navigation catalogue, Forward Plan Engine dashboard and
fleet role cards, Grid's Pi 2 product page, and the pen-test roster's links.
The catalogue generator maps maintained source implementations to verified Hub
routes and retains legacy aliases. Its identifiers and evidence source references
do not change. The calculator export generator retains the dedicated Pi exports;
`--check-pi-pages` checks those exports without rewriting unrelated calculators.

The maintained Pi 2 bundle generator already directs users to `/pi-enclave`;
no stale browser destination was found in installer defaults. API paths such as
`/api/pentest-pi` and `/api/pi-enclave` are not browser links and are unchanged.
Historical signed bundles, receipts, documents and saved evidence are not rewritten.

## Hosted, native and legacy behavior

Hosted cross-product links use plain document anchors to root-mounted Hub routes,
not sibling-prefixed Wouter links. In native sibling builds, the common resolver
uses a validated, explicitly selected QS origin or the launcher's actual
`VITE_GP_GUARDIAN_PORT` and base path, retaining overridden QS ports.
It never substitutes the sibling port or API port.

Grid's existing selected QS address remains compatible. Without an explicit
native address or launcher configuration, the tool link is disabled with an
inline address setup control. Selecting an address changes navigation only;
it does not verify a host. Credential-bearing URLs and path-bearing origins are
rejected.

Old Kojie Pi bookmarks are narrowly recognized before the sibling auth shell,
then replaced with their canonical Hub destination, whose own gate still applies.
Queries and fragments are not forwarded across origins. Root Hub paths never
match this legacy rule, so the redirect cannot bounce back. Missing native
configuration shows an explicit continuation/address control. Other Kojie pages,
including Regulations Library, are not redirected.

## Verification

Run:

```sh
node scripts/check-hub-pi-navigation.mjs
node scripts/regen-calc-routes.mjs --check-pi-pages
node scripts/offline/generate-governance-chain-catalogue.mjs --check
node --test scripts/offline/test-governance-chain-catalogue.mjs
```

Focused component tests cover Kojie desktop/mobile tabs on both home and
Regulations Library routes, Hub desktop/mobile menus, Pi 1/Pi 2 destinations,
native origin configuration, legacy single-hop compatibility, the native
ownership guard and existing Pi 2 command-center regressions.

Anonymous screenshots can verify only the sign-in/access shell of protected
routes. They do not verify signed-in rendering or physical Pi operation.
Source/type/component checks and the served transformed modules are separate
evidence from browser sign-in, deployment freshness and native hardware acceptance.

### Recorded results

The reconciled canonical review checkout passed all four affected app type checks,
the shared-library type check, 86 focused UI/link tests (13 Hub, 32 Kojie,
30 Forward Plan Engine, 11 Grid), both catalogue tests, the stale-link scan,
catalogue freshness and operational-export checks. Frozen dependency installation
also passed; source coverage retained every prior catalogue entry.

Affected workspace previews were restarted. The served Kojie navigation module
confirmed the filtered category import. Anonymous screenshots reached the Kojie
Regulations Library access shell and Hub Pi command-center sign-in shell.
Signed-in UI and physical/native hardware operation were not verified.
