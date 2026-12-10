# Grid operational entry and route disposition

This inventory records the behavior-based decisions for the Grid landing and navigation cleanup.
It is not a production qualification of every historical page, device or API.
`src/components/grid-nav.ts` is the explicit, shared desktop/mobile/landing catalogue.
Existing routes outside that catalogue are not thereby represented as supported live deployments.

## Confirmed synthetic-only pages retired

| Old route | Observed behavior | Result |
| --- | --- | --- |
| `/visualizer` | Browser-generated random receipt tags, bits and verdicts; not a receipt source | Page module removed; explicit retirement notice |
| `/pcm-humanoid-demo` | Scripted cognitive-state/power-cycle animation, synthetic tags and metrics; no robot/hardware | Page module removed; explicit retirement notice; family/specification pages retained |
| `/doe-demo` | Convention showcase, synthetic environmental/fleet values and demo scenario UI | Page module removed; explicit retirement notice; underlying shared telemetry, convention data, installation and verifier services untouched |

No automatic redirects substitute unrelated evidence for a retired demonstration.
The former public convention URL remains public only as a notice; the other URLs keep their existing sign-in boundary.
Direct launch links in the robot family and ROI reference pages were removed.

## Preserved operational and validation destinations

| Routes / destination | Inspected behavior and boundary |
| --- | --- |
| `/installer-pi` | Mixed package-delivery metadata, illustrative installer simulation and real Pi operations bridge. Catalogue labels explicitly say the walkthrough cannot install or enroll. No new automatic execution |
| `/pi-fleet` | Existing enrollment wizard, Add a Pi, signed presence, role/telemetry entry points and owner checks; fleet data and credentials unchanged |
| `/receipts`, `/chain-evidence` | Read the deployment's actual receipt API; a returned record is not automatically an independently verified signature |
| `/pi-fleet/defense-case` | Mixed page: removed the synthetic replay, retained recorded-check reader, source comparison procedure, operational evidence card and on-demand fleet/alert/relay telemetry dialogs |
| `/bridge` (`BridgeDemo`) | Real browser edge validation and independent server/core checking with receipt/download infrastructure; retained despite filename |
| `/pipeline` (`LivePipeline`) | Actual codec roundtrips and uploaded inputs; explicitly a validator, not observed production traffic |
| `/pcm-testbed`, `/nucleus-testbed` | Runnable property validators; no inference of hardware acceptance or kernel-checked proof |
| `/rtos-sdk`, `/lwqp-checkpoint` | Existing API-backed SDK check and uploaded-checkpoint verification; preserve stated target and trust limits |
| `/nucleus-rtos-sdk`, `/gp-rtos` | Existing SDK/runtime documentation and release entry points; POSIX proof runtime is not native-appliance qualification |
| `/secure-comms`, `/pq-messenger`, `/sovereign-messenger-service`, `/secure-meet`, `/pqc-video-stream`, `/pqc-manifest` | Existing communication/session, meeting and primitive-inventory entry points; no changes to session authority, encryption or admission |
| `/local-hub-evidence` | Existing local-Hub evidence screen; shown on the landing only in local-Hub mode |
| QS `/full-hub-install`, `/sovereign-desktop-agent` | Existing sibling destinations, marked Guardian QS. Cloud uses root-mounted full navigation. Native Grid uses the configured QS origin; absent/invalid addresses go to the existing installer bridge, never a guessed native port |

## Reference and mixed-use pages not promoted as production catalogue entries

- `/pcm-c2` is a historical alias of `/nucleus-c2-deploy`: it executes the shared
  deployment-governance implementation, including actual cryptographic/codec checks.
  Removing its alias by filename would not safely remove a demo-only implementation.
- `/exec-deck` is a presentation/reference, not proof of a deployed capability.
- `/offline-governance-proof` combines explanatory installation material with mock
  chain animation. It is **not** advertised as an operational offline verifier.
- Historical industry/concept/robot-family/reference routes remain outside the new
  operational catalogue. Illustrations, synthetic inputs and claims on those pages
  do not qualify them as production integrations. No global demo-to-production
  wording replacement was made.
- Real security tests, fixture models, offline verification assets, release evidence,
  API routes, installed host configuration and retained signed artifacts are preserved.

## Access and identity

Cloud Clerk, local platform-account and installation-operator gates are unchanged.
The public welcome was restyled rather than making the private workspace public.
Guardianposse.com is the visible public brand; API/reporting destinations, DNS,
database ownership, working device aliases and installed Mac/Pi state were not migrated.
