# Customer white-label setup and continuity guide

This guide is an operator runbook, not a product installer. Composer configures a
customer workspace and presents source-derived offerings; it does not turn a
commercial listing or a saved checkbox into a released product. Provision each
customer, delivery target, model, account, network, and support boundary
separately. There is no one-command installer for the portfolio.

## 1. Start with the source catalogue and release gate

Guardian QS owns the literal product records in
[`artifacts/guardian-qs/src/pages/Products.tsx`](../artifacts/guardian-qs/src/pages/Products.tsx).
Its generated public feed is
[`artifacts/guardian-qs/public/product-catalog.json`](../artifacts/guardian-qs/public/product-catalog.json),
served at **`/product-catalog.json`**. Composer reads the `schemaVersion: 1`
feed and preserves its source hash, offering IDs, names, routes, commercial
status, pricing, license notes, and evidence boundaries. If the feed is absent,
malformed, duplicated, or has an unsupported schema, show it as unavailable;
do not substitute Composer's legacy five-module demo data or invent an
offering.

Commercial status, price, and a CTA are catalogue facts, **not** evidence that a
particular artifact can be downloaded, installed on a selected platform, or
accepted for production. Delivery states for Cloud, Mac Hub, Sovereign Pi 1,
Pen Testing Pi 2, and evaluation-only must come from a separate release and
delivery reconciliation bound to the same catalogue `sourceHash`. No such
per-offering reconciliation endpoint is currently established in Composer;
until it is supplied, show availability as **unknown/unavailable**, not
"available." A mismatch or partial inventory also fails closed.

The independent package manifest at
[`artifacts/api-server/src/data/sovereign-package-manifest.json`](../artifacts/api-server/src/data/sovereign-package-manifest.json)
contains 20 runtime components, their dependencies, support-matrix groupings,
and artifact descriptors. These are implementation components, not the
customer-facing product catalogue and not proof that every listed package is
signed or deliverable. Its support matrix distinguishes shared Linux runtime,
native service, native package, staged, desktop, and unsupported components
across Linux x86_64/ARM64, macOS Apple Silicon, and Windows x86_64. Use those
records as compatibility constraints only; an unsigned artifact descriptor or
a component name match does not establish a released customer product.

### Current first-core release status

The narrow first-core gate expects exactly:

* `mac-hub-arm64.pkg` — an Apple Silicon Mac Hub package, **not** the legacy
  Offline Edition DMG.
* `pi-fleet-agent-linux-arm64.tar.gz` — an ARM64 fleet-agent kit accepted for
  the separate Sovereign and Pentesting roles.

The documented gate currently reports **`NOT_RELEASE_READY`**: the actual Mac
Hub package and Pi fleet kit, independent Ed25519 key and pinned public-key
fingerprint, macOS signature/notarization/Gatekeeper checks, and physical ARM64
Pi fleet acceptance evidence are missing. The manifest verifier's hash or
signature checks alone do not override that status. There is no customer
production install until release management changes the gate with independently
reviewed evidence.

**Target — release-coordinator workstation, from an approved repository
checkout:** use this only after media and the independently trusted public key
are staged at the shown local paths. The fingerprint must come from an
independent trust registry, not from the media. The verifier is deliberately
expected to exit nonzero while status is `NOT_RELEASE_READY`. If it does, do
not install or try an older DMG/x64 Pi archive; return the blockers to release
management.

```sh
node scripts/offline/core-release/verify-release.mjs \
  --release-dir /mounted/release-media \
  --public-key /independent/trust/registry/release-ed25519-public.pem \
  --fingerprint 'SHA256:<independently-pinned-lowercase-hex>'
```

Source: [`scripts/offline/core-release/README.md`](../scripts/offline/core-release/README.md).
The verifier inspects but does not install or publish media. Do not use its
signing command on customer hosts.

## 2. Scope and provision one customer

1. Confirm the customer name, contract, ordered product(s), intended users,
   deployment sites, data classifications, support owner, retention, and
   approved change window. Keep product-specific license terms and evidence
   boundaries with the order. Legal, safety, regulatory, and certification
   decisions remain with the customer's qualified reviewers.
2. Sign in to Composer with a verified Clerk email and select or provision the
   customer's workspace. Customer API calls use that verified session and the
   customer slug; do not reuse Pi Fleet/platform tokens as Clerk customer
   credentials. Assign least-privilege named administrators and users, then
   disable or remove accounts when no longer authorized.
3. Apply only branding the customer is licensed to use. Workspace display
   colors and logo text are configuration; uploaded logos must be PNG, JPEG, or
   WebP and no larger than 2 MiB. Upload through the authenticated workspace UI.
   Never include logo bytes or credentials in a command or support ticket.
4. Make a distinct choice for each delivery target: Cloud, Apple Silicon Mac
   Hub, Sovereign Pi 1 local hub, or the separate Pen Testing Pi 2 field node.
   Select an offering only when the catalogue source and license match the
   order. Do not infer a deployment target from its category or price.
5. Record customer-owned accounts and service owners outside the checklist.
   Configure provider credentials only through an approved secret-management
   path and least-privilege provider account. Composer's local checklist stores
   only selected offering IDs, operator attestations, and an update timestamp;
   it must never persist API keys, passwords, tokens, private keys, or evidence
   blobs.

### Workspace and account boundary

Composer's customer API requires a signed-in, verified Clerk identity. The
authenticated workspace UI supports customer provisioning, profiles, named
users, invitations, user status, one-time API-key display/revocation, audit
events, and logo upload. Treat an API key as a credential: copy it only to the
customer's approved secret vault, never into checklist notes, generated shell,
URLs, screenshots, or this guide. If a key was exposed, revoke it in the
authenticated UI and rotate the consuming integration. The separate Pi Fleet
flow and its enrollment/session credentials are not customer workspace
credentials.

## 3. Select models, Hub, and Cloud boundaries

### Model choice

Use only a model/runtime combination confirmed by the target-specific release
record, memory, storage, network plan, and current model license:

* The Mac Hub source installer defaults to Ollama `llama3.1:32b`; `--model
  large` selects `llama3.1:70b` and requires 48 GB or more of unified memory.
  These are installer defaults/options, not a qualified customer release.
* The standalone Sovereign Pi first-boot documentation selects
  `llama3.1:8b` on an 8 GB Pi and `llama3.2:3b` on a 4 GB Pi.
* The package manifest allowlists Ollama `llama3.1:8b` and `deepseek-r1:7b`.
  For DeepSeek R1, operators must review its current model-specific terms.
  The manifest's fine-tuning notes do not mean training is included:
  Modelfile/context configuration is not training; actual LoRA is scoped to
  Apple Silicon + MLX with an approved corpus and evaluation evidence.

Do not upload customer data to a hosted model/provider until the customer has
approved that provider, contract, region, retention, and egress. A local model
does not prove correct answers, compliance, certification, or suitability for
regulated decisions; retain human approval and source review.

### Hub and Cloud selection

Treat a Mac Hub or Sovereign Pi 1 as a local service boundary, not an
all-products server. Keep the LAN hostname/IP, listener ports, DNS, VLAN,
firewall rules, outbound allow-list, update channel, and backup owner explicit.
Pi 2 is a distinct Pen Testing Pi role; it must not be silently enabled by
installing the Sovereign Pi 1 image. Pair it only to the intended Hub after an
approved scope, authorized administrator, and supported enrollment procedure
exist. Cloud subscriptions and provider integrations require separate customer
accounts, data-flow approval, secret custody, availability commitments, and
contract review. Offline/local and cloud choices are not interchangeable.

The Mac Hub source installer supports `--strict-offline`, which requires local
prerequisites and a local pnpm store; it does not turn the current unsigned
source tree into an accepted offline release. Pi installers may need packages,
models, or other dependencies before the device is offline. Prepare and verify
media and dependencies before isolation; do not assume an air-gapped host can
fetch them later.

## 4. Network and target readiness

For each Hub, document which services may bind to the LAN, customer DNS/mDNS
names, client networks, firewall owner, and any egress. The Mac Hub installer
sets `HOST=0.0.0.0`; that is a LAN exposure decision, not a safe universal
default. Run port verification from the approved local source checkout only
after a supported installation. It does not open ports in its default mode.

**Target — approved Mac Hub host, from the approved local repository root:**
the command is read-only. Exit 0 means all ports checked by this script are
reachable; exit 1 means at least one port is not listening/reachable. Recheck
service state, host/interface selection, and the customer's firewall policy.
Do not add `--fix` unless the network owner specifically approves the script's
macOS Application Firewall exceptions; it changes host firewall state.

```sh
bash scripts/offline/verify-hub-ports.sh --quiet
```

Do not use generic Raspberry Pi identity instructions or an x64-built Pi
bundle. The API exposes these authenticated Sovereign Pi standalone
manifest/download routes:

* `GET /api/kojie/sovereignpi-standalone-manifest`
* `GET /api/kojie/sovereignpi-standalone-bundle`

Source: [`artifacts/api-server/src/routes/kojie-hub.ts`](../artifacts/api-server/src/routes/kojie-hub.ts).
They require an `Authorization: Bearer` operator session; direct browser
navigation does not add that header. Composer currently has no customer
download-button integration for these routes. Use only an approved,
authenticated issuance/download interface when one is provided to the
operator; do not turn the route into a token-bearing `curl` command or paste a
session/API token into shell history. If no such interface or approved media
handoff is available, stop. The API serves a bundle only when the process is
ARM64; an x64 host is deliberately rejected. Its manifest SHA-256 and size can
detect transfer corruption, but are not an independent publisher signature or
the separately gated Pi fleet-agent kit.

### Pi 1 bundle walk-through (lab/evaluation only until release acceptance)

The existing API's current bundle is named
`sovereignpi-standalone-bundle.tar.gz`; its extracted root contains
`MANIFEST.sha256`, `SOVEREIGNPI-BUNDLE-METADATA.json`, and
`standalone/scripts/sovereignpi-standalone.sh`. The bundle README's intended Pi
1 role is `--role pi1`. Never use its `--role pi2` example for the Pen Testing
Pi 2 product. Because the archive's checksums are not an independent signature
and the current core release gate is blocked, this walk-through is only for a
separately authorized, isolated evaluation—not customer production or
cryptographic readiness.

**Target — staging workstation:** after the release owner has provided the
archive and its manifest through an approved authenticated interface, compare
the downloaded file to the manifest's SHA-256 before extraction. Replace the
example digest with the exact value from that manifest. `shasum` must report
`OK`; on failure delete the partial download and request it again through the
approved interface. Do not continue based solely on the archive's own manifest.

```sh
cd "$HOME/Downloads" &&
printf '<sha256-from-authenticated-manifest>  sovereignpi-standalone-bundle.tar.gz\n' \
  | shasum -a 256 -c - &&
mkdir -p "$HOME/Downloads/sovereignpi-pi1" &&
tar -xzf "$HOME/Downloads/sovereignpi-standalone-bundle.tar.gz" \
  -C "$HOME/Downloads/sovereignpi-pi1"
```

Expected: the detached comparison says `OK`, extraction completes, and the
metadata file declares an ARM64 runtime. Stop if it does not; obtain an ARM64
build from the release owner. The archive's embedded `MANIFEST.sha256` checks
its listed extracted files for transfer/copy drift only.

**Target — dedicated ARM64 Sovereign Pi 1, from the extracted bundle root:**
run only after verifying the correct intended device, approved evaluation
window, backups, network and data scope. The launcher skips network discovery
by default. It may install packages, create local identity, and configure
services; it is not a reversible production rollout. Expected result: the
Sovereign Pi 1 role is installed. If identity already exists or installation is
interrupted, stop and contact the operator/release owner; do not rerun
first-boot or replace identity material.

```sh
cd "$HOME/Downloads/sovereignpi-pi1" &&
sha256sum -c MANIFEST.sha256 &&
sudo bash standalone/scripts/sovereignpi-standalone.sh \
  --role pi1 --bundle-root "$PWD"
```

After authorized evaluation installation, these existing SpiderClaw checks
show local service state only. `STATUS=READY` and HTTP 200 do not prove a
signed release, independent acceptance, cryptographic identity enrollment,
live inference, reboot acceptance, or production readiness. If a command
fails, preserve logs and identity state for support; do not reset/reinstall.

**Target — installed Pi 1 on its approved LAN:**

```sh
cat /boot/firmware/spiderclaw-status.txt
sudo systemctl status spiderclaw
curl http://spiderclaw.local:8080/api/spiderclaw/field/status
```

Expected: status output is present, the service is active, and the Hub-local
status endpoint responds. If `.local` does not resolve, use the Pi 1's
customer-approved LAN address from the network plan, verify the service and
firewall locally, and do not expose the API to the public Internet.

### Pi 2 is separate and currently blocked for customer install

`Pen Testing Pi — Pi 2` is a separate product, device identity, authorization
boundary, and session flow. Its backend's Pi2 Enclave routes describe key
ceremony, IP-bound sessions, bundle metadata, install steps, rollback, and
session sealing. The generated bootstrap route is not an authenticated
customer issuance UI or a signed first-core Pi release. This workspace has no
approved customer-facing Pi 2 media/issuance flow that can be cited as a
verified local package; therefore this guide intentionally supplies **no
Pi 2 install command**. Obtain a supported, authenticated issuance/download
experience plus accepted ARM64 release media before scheduling installation.
Never paste ceremony values, enrollment tokens, or API keys into copied shell
or a `curl | sudo bash` pipeline.

The existing `scripts/spiderclaw-pi/install-pentest-pi.sh` is a source
installer, not proof of that release. It writes a root-owned API-key setting
and may install system packages; do not run it from an arbitrary source
checkout or treat a prompted/stored API key as a release credential. The Pi 2
PCAP watcher is a passive observer for already closed, manually authorized
files; it does not start capture, automatically scan USB, or collect packet
bytes. Enabling campaign metadata requires explicit, approved configuration.
Follow the approved campaign/scope, customer change, storage-quota, and evidence
handoff procedures before any field activity.

## 5. Installation evidence, restart, update, backup, rollback

Do not display a green "ready" state from operator attestations or local
configuration. Composer checklist completion means only that an operator
marked a step. Its readiness helper requires an accepted release, satisfied
preconditions, and verified `signed-release`/`live-cryptographic` evidence for
each required check. Missing release media/preconditions block readiness;
missing or unsigned evidence remains pending.

The existing
[`installation-readiness.json` receipt contract](../scripts/offline/installation-receipt.mjs)
labels its receipt **unsigned and unauthenticated**. Its SHA-256 hash detects
unrecomputed changes, not issuer identity. A valid local receipt can report
`READY` for its self-assessed local checks; it is not independent certification
or release acceptance.

**Target — operator workstation with an issued local receipt:** verify an
existing receipt without changing the target. Replace the path and
architecture with those recorded for the target. Exit 0 means the file/hash and
receipt contract verify; exit 2 means a valid `NOT_READY` self-assessment;
other nonzero means verification failed. None of those results substitutes for
the separate signed-release gate. Preserve a failed receipt and check details;
do not edit its JSON and recompute a hash to make it pass.

```sh
node scripts/offline/verify-installation-receipt.mjs verify \
  --file /customer/evidence/installation-readiness.json \
  --expected-architecture linux/arm64
```

### Restart and recovery

For a supported Pi service, restart only during the customer's approved change
window. This controls SpiderClaw; it does not restart every product on the Pi.

**Target — installed Pi with an approved maintenance window:**

```sh
sudo systemctl restart spiderclaw
sudo systemctl status spiderclaw
```

Expected: the service returns to active and the local status endpoint responds.
If it does not, capture the service status and existing logs, retain local
identity/configuration, and escalate. Do not rerun first-boot over an
interrupted or existing identity. A restart is not an update or rollback.

For Mac Hub, there is currently no accepted Mac Hub package/release to restart
or upgrade as a customer product. The source tree contains `install-mac-hub.sh`
and `start.sh`, but running those from a source checkout is not the missing
signed/notarized `.pkg`; no customer command is authorized by this guide. Wait
for the release gate and the release-specific restart/update runbook.

### Backup, update, and rollback

Before any change, have the customer identify and approve a backup owner,
retention, encryption/key custody, protected configuration, databases,
evidence, local identities, and restore-test window. Preserve secrets in the
customer secret manager; never attach `.env` files, private keys, DB credentials,
or raw evidence to the checklist or general support ticket. Verify restoration
on an isolated target before claiming recoverability.

No portfolio-wide backup/restore command is provided here. The available
`stage-safe-update.sh` and `apply-update.sh` have specific archive/update
contracts; `apply-update.sh` is an internal helper invoked by
`update-checker.sh`, not a customer rollback CLI. Do not apply it to arbitrary
archives. The first-core release remains blocked and no signed Mac/Pi update
artifact or customer rollback procedure is accepted. If an install/update is
partial, stop before retrying, preserve the exact media/hash, target state,
service logs, and receipt, and have release support choose a tested recovery.
Do not delete an environment sentinel, recreate keys, or restore an
unverified bundle as a generic fix.

## 6. Handover and support record

For each customer, hand over:

* customer/workspace slug, licensed offering IDs and catalogue source hash;
* each selected target, exact architecture, release ID/version, trusted
  fingerprint source, artifact SHA-256, and actual verification outcome;
* model ID/runtime and reviewed license/version, plus any approved provider,
  region, retention, and secret owner (never its credential value);
* network/DNS/firewall owners, permitted flows, deployment and rollback window;
* named customer administrators, support contacts, escalation severity, and
  account/key revocation owner;
* operator checklist status separately from live probe results, release
  acceptance, signed evidence, and receipt limitations.

Use Composer's authenticated audit/workspace surfaces and approved support
channel for the customer-specific record. Redact account tokens, model/provider
keys, ceremony/session values, private keys, personal information, and
unapproved evidence. A support ticket or customer attestation does not make an
unreleased artifact ready, and no UI selection grants a license, authorizes
testing, or certifies compliance.