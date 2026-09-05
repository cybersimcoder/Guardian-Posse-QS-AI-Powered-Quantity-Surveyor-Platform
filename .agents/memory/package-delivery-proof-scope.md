---
name: Package delivery proof scope
description: Integrity and readiness evidence required for multi-component customer installation receipts.
---

Package manifests and receipts must bind integrity evidence to the exact runtime archives, bundles, codebooks, or executables delivered to the customer. Hashing representative source files or metadata does not prove the installed bytes.

When shared runtime payloads are stored in an external integrity record, the manifest’s SHA-256 anchor and that record are the single authoritative trust root; duplicated per-component copies must not override or be independently trusted.

**Why:** A source hash can pass while the shipped runtime has changed, and one shared health endpoint can be healthy while selected capabilities or standalone services were never activated.

**Why:** Content-addressed build chunks and repeated manifest entries drift independently; treating a copied entry as a second trust root can reject valid current delivery media or create ambiguity about which bytes are authorized.

**How to apply:** Verify the anchored shared record first, then every selected delivered artifact, recording expected and actual digests. For multi-component archives, verify archive members and manifest entries at the exact paths consumed by the installer; successful source builds do not prove correct package layout. Run an explicit activation stage for each selected component and execute its distinct local readiness probe. Bind receipt component IDs to the server-authorized execution scope with exact set equality; a receipt may not narrow or substitute that scope. Any unsigned, unmapped, pending, or failed component keeps the receipt `NOT_READY`.

For content-addressed API builds, regenerate in dependency order: build the delivery files, update their paths and digests in the shared integrity record, hash that completed record, then update the manifest trust-root digest and any intentionally duplicated runtime declaration. Rebuilding after anchoring invalidates the anchor.

Evidence Collection and Evidence Tracking are separate customer package boundaries. Collection runs explicitly approved jobs and emits bounded metadata, hashes, provenance, and references; Tracking preserves evidence and receipts after collection.

**Why:** Calling custody storage a collector overstates its behavior, while bundling a collection worker into every install silently expands source access and operational authority.

**How to apply:** Keep the collection worker optional and governed; dependency closure may add trust and custody services but never implies collector authorization. Package copy, training, activation stages, and readiness receipts must preserve the distinction.

MINT-Pi telemetry, MINT home networking, and MINT industrial networking are separate package boundaries. Telemetry may inventory bounded local interface metadata without outbound sockets or device changes. Home networking is a Pi appliance/VPN boundary. Industrial networking is a privileged OT gateway boundary and requires installer hardening plus packet-level evidence.

**Why:** A telemetry receipt cannot prove routing, segmentation, firewall enforcement, peer discovery, switch polling, or rollback. Home VPN defaults and household-appliance assumptions are also unsafe evidence for an industrial OT deployment.

**How to apply:** Keep separate IDs, archives, threat models, and acceptance gates. Telemetry may activate only with fresh no-egress evidence. Home and industrial archives remain staging-only until each has its own hardened installer, activation, rollback, and target-specific readiness evidence.

Large route-based tool suites should ship as one verified product archive with a machine-readable per-route inventory, rather than duplicating a web runtime for every calculator. Route inclusion is not offline-readiness evidence.

**Why:** Hundreds of per-calculator runtime copies would create avoidable build, versioning, and trust-root drift, while some calculator routes depend on backend or external data.

**How to apply:** Give every unique route a stable identity, retain all category placements and duplicate-route provenance, and classify backend dependencies before claiming an individual calculator works offline. Keep the archive staged until a target service activation contract exists.

Premium GP-RTOS packaging is a higher-assurance Linux/POSIX proof tier, not a
commercial entitlement or target-RTOS qualification. It may become ready only
after exact archive verification, safe extraction, a five-payload native harness
run, AI Governance static-artifact verification, and immutable release cutover.

**Why:** A FreeRTOS GCC/POSIX host simulator can prove delivered scheduler,
codec, and receipt behavior without proving MCU execution, WCET, firmware
rollback, safety certification, or publisher identity. Tier language must not
upgrade that evidence.

**How to apply:** Support Linux x86_64/aarch64 only until target evidence exists.
Bundle the MIT FreeRTOS dependency under a neutral third-party path and exclude
partner codec code, terminology, and claims. Emit `POSIX_PROOF_READY` with
target/certification/signing false; dry-run is `NOT_READY`. Preserve immutable
releases and limit rollback/uninstall to file activation because no firmware is
delivered. Seal the exact payload file set and hashes in an internal release
manifest, include an SPDX SBOM, and verify both before package code executes;
SBOM presence is inventory evidence, not readiness or publisher authentication.

Calculator Runtime is an independently selectable native package, not the root
dependency of VeriGate or the shared governance API. Its Linux release carries
the complete static calculator library and uses the same immutable bytes for
offline and connected modes.

**Why:** Treating calculators as the generic shared-runtime root caused every
governance package to inherit a false calculator dependency and made platform
support depend on unrelated delivery media.

**How to apply:** Offline mode serves local calculator assets and rejects backend
requests. Connected mode requires an explicit credential-free HTTPS upstream
and bounded proxy behavior. Neither mode upgrades unclassified backend-dependent
routes into offline-ready claims; online Hub execution remains a separate gate.

SpiderClaw standalone Linux media must carry a dedicated runtime build rather
than the complete shared API distribution.

**Why:** The shared API embeds the Sovereign manifest, which names the
SpiderClaw archive digest. Putting that API build inside the archive creates an
impossible self-referential trust root and violates the standalone boundary.

**How to apply:** Build a narrow SpiderClaw entry from its collection/status
routers, seal it with an exact manifest and SBOM, and keep package verification
separate from live API/Ollama/model readiness.