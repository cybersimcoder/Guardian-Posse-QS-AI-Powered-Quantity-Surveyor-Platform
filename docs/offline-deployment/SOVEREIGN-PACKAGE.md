# Sovereign Package Installation Runbook

This runbook is for the offline Sovereign Package installer. It does not alter
routers, switches, firewalls, access points, or any other network device. Those
changes require a separately approved change procedure.

The package definition is
`artifacts/api-server/src/data/sovereign-package-manifest.json`. Do not edit a
local list of components into an installation command; use only component and
regulation-pack identifiers declared in that manifest.

## Guardian QS execution console

The **Package Installer** page is the normal authenticated hub control surface:

1. Select the target, regulation packs, core runtime, and optional components.
2. Choose **Review Execution Scope**. This is validation only and is explicitly
   shown as not installed. The API recomputes dependency closure from the
   current manifest and returns the exact selected-plus-required scope.
3. Review every component. Components with no safe activation executor are
   labelled `staged-required` before execution; they are never represented as
   installed.
4. Supply only the required vault/KMS/environment references. The API rejects
   raw values and the run log and receipt do not persist secret values.
5. Choose **Execute Selected Package**. The API revalidates the plan digest,
   selection, dependencies, platform, architecture, regulation packs, and
   references before spawning the existing governed offline installer.
6. Monitor the durable owner-scoped run. It reports queued, running, installed,
   staged, skipped, failed, unsupported, cancelled, and completed states,
   bounded redacted output, live readiness probes, and a terminal receipt.

Only one run per authenticated owner may be queued or running at a time.
Cancellation sends a bounded process termination request and preserves a
terminal receipt. Reloading the page retrieves recent durable runs.

Online mode remains plan-only because this hub has no safe managed online
executor. It never silently falls back to the offline installer.

This is distinct from the standalone **Calculator Runtime** connected mode.
`install-calculator-runtime.sh --mode online --online-upstream https://…`
configures that local runtime to proxy its `/api` requests to an explicit HTTPS
upstream. It does not ask Sovereign Hub to execute an online plan. Offline
Calculator Runtime rejects `/api` requests and makes no outbound request.

The server passes only the reviewed component IDs and their dependencies to the
orchestrator. A deselected optional component is neither installed nor staged.
The execution receipt wraps the installer receipt with the plan digest, exact
requested and included component IDs, per-component results, target identity,
exit result, and the invariant that no network-device changes or secret-value
storage occurred.

## Operator inputs (obtain before installation)

Record these values in the deployment change record:

1. Target OS and architecture, free disk capacity, and Node/pnpm versions.
2. Package release media and its approved integrity record.
3. Optional component IDs and regulation-pack IDs, exactly as named in the
   manifest.
4. For every `requiredSecretRefs` entry in the selected manifest components,
   the **reference name and vault/KMS/environment reference**. Examples:
   `DATABASE_URL=vault://customer/prod/database-url` and
   `OTCOMPLY_NODE_KEY=${OTCOMPLY_NODE_KEY_REF}`. Do not paste a secret value
   into the command, terminal history, template, receipt, ticket, or log.
5. Training choice: `context` (default) or `lora`. For LoRA also obtain the
   approved local corpus directory, corpus approval metadata, evaluation
   metadata showing a pass, and an approved Apple Silicon MLX training host.

## Online-connected staging procedure

Use this only on an approved connected staging host to acquire and verify
release media. The installer itself still uses `--mode offline`; it does not
enable network installation or network-device configuration.

1. Verify release-media provenance according to the customer change record.
2. Inspect the deterministic, non-mutating plan:

   ```bash
   bash scripts/offline/install-sovereign-package.sh --mode offline \
     --component <manifest-component-id> --regulation-pack <manifest-pack-id> \
     --secret-ref <REQUIRED_REF>=<vault-or-kms-reference> \
     --non-interactive --plan-only
   ```

3. Transfer only the verified release bundle and required approved local
   dependencies to the target media. Do not transfer a populated secret file.
4. Continue with the air-gapped procedure below.

### Delivered-artifact integrity scope

Before any local installer stage runs, the orchestrator hashes every entry in
each included component's `deliveryIntegrity.artifacts[]` and compares the
exact path with its declared `sha256`. A missing artifact declaration, missing
file, path outside the repository, or mismatch fails closed and writes a
`NOT_READY` receipt; no stage is started. This verifies the declared delivered
files, not the behavior of a running deployment.

The receipt records kind, path, expected hash, actual hash, and result for every
artifact of every included component. It is explicitly `signed: false` unless
a real receipt signature is supplied and verified. An unsigned receipt is
integrity evidence, not a signed attestation.

Shared-runtime payload hashes live in the external integrity record named by
the manifest. The manifest anchors that record by SHA-256. Installation fails
closed if the record is missing, its digest differs, or any payload differs.
Keeping payload hashes outside the API bundle avoids a self-referential hash.

### Local start and readiness probes

Without `--skip-start`, the sovereign installer invokes the blue/green runtime
supervisor. The supervisor starts the candidate on dedicated API, Nucleus, and
web ports; it never asks the running control API to bind its own port again.
The candidate must return the exact API-generated run ID and release ID from
`/health/runtime-identity`, which is unavailable until the complete application
graph has loaded. Both Nucleus processes and the web surface must also respond
before the active-runtime record changes.

Only after that evidence passes does the supervisor retire a previous runtime,
and only when that process proves the identity in the prior active record. A
failed candidate is terminated while the previous runtime and active record are
preserved. The activation and rollback outcome are embedded in the receipt.
The customer-facing control API port remains stable: package-control and health
routes stay local, while normal API traffic follows the atomically selected
active lane. Stable loopback endpoints also expose the active API, Nucleus, and
web services to local consumers.

The installer then evaluates each selected component's unique manifest probe
against the active lane. Relative HTTP paths use the active API port. Explicit
URLs are accepted only for `localhost`, `127.0.0.1`, or `::1`, including
component-specific local ports. The returned status must equal `expectedStatus`;
arbitrary hosts are rejected without a request.

An `authRequired` probe needs an approved token supplied through
`SOVEREIGN_PROBE_AUTH_TOKEN` or a local token file named by
`SOVEREIGN_PROBE_AUTH_TOKEN_FILE`. The token is not written to logs or receipts.
Without it the probe remains pending. With `--skip-start`, the runtime-start
stage and every runtime probe are pending, and the receipt is always
`NOT_READY`.

### Component activation evidence

Completion of the shared API installer is not fanned out as proof that every
capability is active. Each selected bundled capability receives its own stage:

- Calculator Runtime requires its verified compiled runtime to contain the
  `recommend-calculators` route marker.
- VeriGate requires the compiled `relay-status` marker.
- AI Governance requires the compiled `governance-feed` marker and a verified
  delivered web artifact.
- Evidence Tracking requires its separately declared and verified
  `evidenceHubEngine` artifact plus the compiled readiness-registration marker.
- Regulatory Intelligence requires the compiled `reg-tracker/status` marker.
- Audit & SIEM Export requires both compiled `log-agg/install-readiness` and
  `log-agg/export/oscal` markers, then its live local logging-table readiness
  probe.
- Quadradisic Governor is a dedicated Linux x86_64/aarch64 native service
  package. Its installer verifies the archive sidecar, exact immutable file
  manifest, file modes, and SPDX 2.3 SBOM before activation. `--skip-start`
  remains `STAGED/NOT_READY`. `READY` requires a loopback-only process, verified
  operator-token authentication, the configured current audit signing key,
  database-backed chain verification, and a complete non-truncated governance
  chain. A non-authorizing four-vote self-test proves deterministic policy
  execution without creating a receipt or authorization. This does not prove
  target-hardware execution, safety, compliance, or independent certification.
  The default release media are
  `releases/sovereign-components/quadradisic-governor-1.0.0-linux.tar.gz`
  and its `.sha256` sidecar. Direct installation uses:

  ```bash
  sudo bash scripts/offline/install-quadradisic-governor.sh \
    --env-file /secure/operator/quadradisic.env
  ```

  The protected environment file must provide `DATABASE_URL`,
  `AUDIT_SIGNING_KEY`, and `QGX_OPERATOR_TOKEN`; it may also provide
  `AUDIT_SIGNING_KEY_ID` and `QGX_OPERATOR_EMAIL`. Secret values are not
  accepted as dedicated command-line arguments. Sovereign orchestration passes
  this file only through the operator-controlled `QGX_ENV_FILE` path.

- Kojie Tools Calculator Library is a dedicated Linux x86_64/aarch64 static
  service package under `/kojie-tools/`. The release includes an exact immutable
  file manifest and SPDX 2.3 SBOM and supports verify, rollback, and deactivation
  while retaining versioned releases. `READY` proves the loopback service loaded
  the bundled inventory with exactly 299 unique routes and can serve the SPA and
  inventory; it does not prove that every route is offline-only or that any
  backend/external-data dependency is available. `/api/*` deliberately returns
  503 in this standalone boundary. Direct installation uses:

  ```bash
  sudo bash scripts/offline/install-kojie-tools-calculator-library.sh
  ```

  `--skip-start` remains `STAGED/NOT_READY`.
- Nucleus Codebooks runs its codebook build and governed local runtime
  provisioning as its own stage.
- MINT-Pi Network Telemetry is a separate Linux aarch64 native service. Its
  verifier requires an active systemd service and a fresh local status receipt
  asserting that outbound access and network-device changes are disabled.
- GP-RTOS + PCM^RTOS Premium AI Governance Proof is a Linux x86_64/aarch64
  native package. Its installer verifies the local archive, safely extracts to
  an immutable release, verifies the exact internal per-file release manifest
  and SPDX 2.3 SBOM, builds and runs the FreeRTOS GCC/POSIX harness, requires
  exactly five passing round trips, verifies the bundled AI Governance static
  artifact, and only then switches the active release symlink. Readiness is
  `POSIX_PROOF_READY`; target RTOS readiness and certification remain false.

Evidence Collection — SpiderClaw is different: Evidence Tracking preserves
evidence and receipts after collection; SpiderClaw runs approved collection jobs
and records governed collection results. Start with [WI-SC-01 in the Operations Manual](../offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md#wi-sc-01--check-install-through-the-approved-path-then-verify).
On a dedicated Linux collector, the kit's `bash install-spiderclaw.sh --verify-media`
checks the media without sudo or a service start. Then use the normal offline
Sovereign Package installer with `--component spiderclaw --plan-only` first.
On Linux, the dedicated
`install-spiderclaw.sh` verifies the standalone archive and sidecar, safely
extracts one immutable release, verifies its exact file manifest and SPDX 2.3
SBOM, performs static candidate checks, and atomically activates `current`.
The archive carries the self-contained API build and service controller, but it
does not carry PostgreSQL data, Ollama, a model, or operator configuration.
`--skip-start` therefore remains `STAGED/NOT_READY`; normal activation is
`READY` only when the live API, Ollama, and configured model probes all pass.
Staging never runs network discovery or network-device configuration. LSOA
likewise remains pending unless its target-native installer
actually runs. Linux x86_64 and aarch64 install the matching Electron archive,
a user launcher, and a desktop entry. macOS arm64 installs the application under
the user's Applications directory plus a command launcher. Windows x86_64 uses
PowerShell to install the native ZIP and create Start Menu and desktop
shortcuts. Each path verifies the installed executable architecture and exact
launcher target. This proves package readiness, not that a GUI session, Ollama
endpoint, or model is currently running. Every selected component stage must
pass before the receipt can be `READY`.

### Linux and Windows support boundaries

Linux supports the standalone Calculator Runtime and LSOA desktop package on
x86_64 and aarch64. Calculator Runtime is not part of the shared runtime.
Each LSOA archive contains and is checked for a native executable of
the selected architecture. Evidence Collection — SpiderClaw uses the verified
native service package for the selected architecture and remains pending until
its separate privileged service activation is approved and completed.
The premium GP-RTOS + PCM^RTOS proof package is installable only on these two
Linux architectures. Windows and macOS remain unsupported for activation.
Context/Modelfile customization is available on Linux, but MLX LoRA training is
not.

Windows support is x86_64 only. The PowerShell 5.1-native package installer and
supervisor preserve the same host lock, candidate lanes, collision checks,
exact run/release identity, stable proxy ingress, bounded readiness receipt,
rollback, and process-tree termination contract as the Bash path:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File scripts\offline\install-sovereign-package.ps1 `
  -Mode offline `
  -Component verigate,nucleus-codebooks,ai-governance-govrnd,evidence-tracking
```

Windows LSOA is a separate native x86_64 ZIP installed by
`install-lsoa-windows.ps1`; it is never passed to the shared runtime supervisor.
Windows ARM64 is not a declared target. Windows x86_64 Evidence Collection —
SpiderClaw uses the verified PowerShell service controller and native service
host. The Windows path never silently falls back to Bash or a network installer.
Preview this scope with `-Mode offline -Component spiderclaw -PlanOnly`.
Activation needs the approved Windows x86_64 native runtime supplied as
`-SpiderClawExecutable`; do not substitute the desktop executable or the
Linux archive. Setup and supervisor status do not establish receipt acceptance.

### Individually selectable package offers

The manifest exposes bounded capabilities rather than one all-or-nothing
appliance. Dependency closure may add shared trust services, but each selected
capability receives its own activation state and readiness evidence:

- **Evidence Collection — SpiderClaw** runs operator-approved collection jobs
  and records metadata, hashes, provenance, and evidence references. It does not
  perform autonomous network discovery, ingest unrestricted source content, or
  determine compliance.
- **Evidence Tracking** preserves collected evidence, provenance, and receipts.
  It does not run collectors. Collection and tracking are intentionally separate
  so customers can deploy the custody layer without enabling a worker.
- **Regulatory Intelligence** maintains configured baselines and change alerts.
  Its output is a review signal with source and supersession context—not legal
  advice, certification, or proof that a requirement applies.
- **Audit & SIEM Export** aggregates local audit records and creates
  operator-requested OSCAL or NDJSON exports for approved SIEM ingestion. It
  does not transmit an export, configure a destination, or establish
  compliance.
- **MINT-Pi Network Telemetry** is available only on Linux aarch64. It records
  interface names, address families, and hashed MAC values in a local hash
  chain. It does not collect IP addresses or packets, discover peer devices,
  change routes/firewalls/DNS, enforce segmentation, or transmit telemetry.
  The local hash chain is not a signature, enrollment proof, or certification.
- **Quadradisic Governor** is an optional authenticated shared-runtime control.
  It binds digest-only requests to four deterministic server-policy votes,
  bounded authorization decisions, and keyed chain receipts. The votes are not
  autonomous agents, and readiness is not hardware execution or independent
  certification.
- **Kojie Tools Calculator Library** is a separately selectable verified web
  archive. Its machine-readable inventory contains all 299 unique routes and
  all 325 category placements, including duplicate-route provenance. It remains
  staged until a target web-service activation contract is approved. Individual
  route backend and external-data dependencies remain `unverified`; catalog
  presence alone is not an offline-readiness claim.
- **Calculator Runtime** is a Linux x86_64/aarch64 native package, not a
  container or shared runtime. Selecting it includes the complete calculator
  library archive dependency and installs a self-contained static SPA server.
  The package verifies local archive SHA-256, an exact internal payload
  manifest, and an SPDX 2.3 SBOM before executing package code. Its health
  endpoint is `/__gp/health`; `/__gp/smoke` deterministically reports
  `2 + 3 = 5`. It currently has no macOS or Windows support. The catalog's
  backend-dependency classification remains unverified, so backend-dependent
  features are unavailable offline.
- **MINT Home Networking Appliance** is separate from industrial networking.
  The Raspberry Pi 5 home archive contains dashboard, VPN, VLAN, DDNS,
  diagnostic, licensing, and update scripts. It is staging-only until remote
  bootstrap execution, credential publication, dashboard authentication and
  transport, exposure defaults, and rollback behavior are hardened.
- **MINT Industrial Network Gateway** is a distinct Linux industrial/OT
  prototype archive. It is staging-only while unauthenticated/plaintext relay,
  broad forwarding, weak switch credentials, unsafe command handling, packet
  isolation, and rollback evidence remain unresolved. It must not be described
  as authenticated SNMPv3, signed switch governance, proven segmentation, or
  certified OT enforcement.
- **GP-RTOS POSIX Proof Runtime** is a separately staged Linux proof archive. Its
  five-payload harness receipt demonstrates host POSIX-simulator round-trip and
  receipt checks only—not target MCU execution, WCET, SafeRTOS/VxWorks
  equivalence, hardware qualification, or certification.
- **GP-RTOS + PCM^RTOS Premium AI Governance Proof** is the activatable
  higher-assurance Linux package. It adds a deterministic archive, immutable
  release/rollback boundary, exact payload manifest, SPDX 2.3 SBOM, GP-owned PCM
  runtime source, a brand-neutral vendored MIT FreeRTOS dependency, AI
  Governance Evidence static assets, and status-preserving formal/evidence
  material. “Premium” describes package and
  verification scope; it is not a commercial entitlement and does not imply
  target execution, WCET, publisher signing, or certification.
- **GP-MEZA Critical Demonstrations** provides deterministic, hash-bound
  demonstrations as an optional proof package. Demonstration success is not
  target readiness or independent certification.
- **LSOA** remains the optional local sovereign desktop agent. Installer
  readiness proves the delivered application and launch integration, not a
  running GUI, local model, or active user session.

Recommended deployment sequence for evidence operations is: install Evidence
Tracking first, activate Evidence Collection only after collector scope and
source authorization are approved, then enable Regulatory Intelligence when an
owner is assigned to review baseline and supersession alerts. Add Audit & SIEM
Export only after the receiving system, approved fields, retention, and transfer
procedure are documented. Install MINT-Pi Network Telemetry only on the intended
aarch64 edge host; the current package does not activate the separate MINT
Network Gateway.

### MINT package boundaries: telemetry, home, and industrial

The selectable `mint-pi-network-telemetry` component is intentionally narrower
than the MINT Network Gateway. The telemetry service is local-only and starts
with `RestrictAddressFamilies=AF_UNIX`; it cannot open IPv4 or IPv6 sockets. It
records only bounded interface metadata and makes no host or network-device
configuration changes.

Do not represent telemetry readiness as proof of routing, firewall enforcement,
segmentation, peer inventory, switch polling, remote enrollment, or gateway
activation. The Home Networking Appliance and Industrial Network Gateway are
different package IDs, archives, target environments, and threat boundaries.
Neither staged archive is activated by the Sovereign Package installer.

Home networking targets a Raspberry Pi 5 household/small-office appliance and
includes VPN-oriented functions. Industrial networking targets managed
plant/OT boundaries and must not inherit home VPN defaults. The industrial
gateway has removed remote-script execution and unsafe `eval` interpolation,
validates operator inputs, closes fleet SSH by default, disables SNMP by
default, and validates nftables rules before fail-closed loading. It remains
NOT_READY until it uses approved authenticated encrypted relay transport and
credential custody, constrains forwarding to approved peers, and produces
independent clean-host packet-isolation and transactional rollback evidence.

### macOS support boundary

The first shared-runtime macOS target is Apple Silicon only
(`macos/aarch64`). VeriGate, Nucleus Codebooks, AI Governance / Gov^rnd, and
Evidence Tracking use the verified built Node/API assets and supervisor-owned
runtime lanes. Calculator Runtime is Linux-only and is not a macOS target.
Intel macOS is not a declared target.

LSOA is separate from the shared runtime. Its Apple Silicon desktop archive is
installed by `install-lsoa-macos.sh` under the user's Applications directory
with an architecture-checked command launcher. Evidence Collection — SpiderClaw
uses the verified launchd adapter and local native-service runtime on Apple
Silicon; readiness remains pending until approved service activation and its
manifest probe pass.

Native release acceptance remains:

```bash
bash desktop/lsoa-agent/scripts/smoke-macos-release.sh
bash scripts/offline/build-macos-app.sh
node scripts/offline/macos-app/release-gate.mjs
```

The build and release-gate commands must run on an approved macOS arm64 release
host with signing/notarization configured. This Linux host cannot produce or
claim a new notarized macOS release.

## Air-gapped installation procedure

1. Mount the verified media and unpack it on the target. Ensure Node.js,
   pnpm, all package dependencies, local model assets, and any requested MLX
   runtime are already present; the installer will fail rather than download.
2. Run the plan command above. Confirm the printed modules and regulation packs
   match the change record. `--plan-only` creates no configuration or receipt.
3. Run the installation. Supply each required reference, never its value:

   ```bash
   bash scripts/offline/install-sovereign-package.sh --mode offline \
     --component <manifest-component-id> --regulation-pack <manifest-pack-id> \
     --secret-ref <REQUIRED_REF>=<vault-or-kms-reference> \
     --non-interactive --skip-start
   ```

4. The installer writes only
   `.guardian-posse/sovereign-package.env.template`, which contains blank
   `*_REF` placeholders, and a mode-0600 installation receipt. Populate
   runtime secret resolution through the approved vault/KMS agent, not this
   template.
5. With the approved runtime secret resolver active, start the stack using the
   normal approved start procedure. Re-run the sovereign installer without
   `--skip-start` only when live health probing is authorized.
6. Review `.guardian-posse/sovereign-installation-receipt.json`. Its state is
   `NOT_READY` whenever start/probes were skipped or required live probes fail;
   it is `READY` only after the probes pass. A receipt is not authorization to
   go live until the customer acceptance checks pass.

## Training control

`context` creates the governance Modelfile/context path and is the normal
offline choice. It is not a trained adapter. True LoRA is never inferred from
a regulation pack. Invoke it explicitly only after the data gate:

```bash
bash scripts/offline/finetune-regulations.sh --lora \
  --lora-data <approved-local-data-dir> \
  --approved-corpus-metadata <approved-corpus.json> \
  --evaluation-metadata <passing-evaluation.json>
```

The command fails closed if metadata, `train.jsonl`/`valid.jsonl`, Apple
Silicon, or the pre-provisioned `mlx_lm` runtime is absent. A successful run
writes `adapter-identity.json` with corpus/evaluation hashes and rollback
instructions. It does not silently substitute prompt injection for LoRA.

## Discipline-grounded model preparation

Guardian QS now records model preparation separately from the component
installation plan. Open **Package Installer → Discipline-grounded local model**
and complete these steps:

1. Select one manifest discipline. Review every included guidance source,
   version, provenance label, supersession warning, and exclusion. These are
   bounded curated references, not complete or authoritative regulatory texts.
2. Select an approved base model. Arbitrary URLs and unlisted model references
   are rejected.
3. Choose the preparation truth:
   - **Context / Modelfile** creates `gp-governer`; it does not train weights.
   - **MLX LoRA** trains adapter weights and requires Apple Silicon, approved
     corpus metadata, a corpus SHA-256, and a passing evaluation record.
4. Select an administrator-enrolled execution target. Target enrollment is a
   separate authenticated operation that also requires `x-admin-key`; a model
   preparation request cannot submit or replace its own signing key. The
   Ed25519 private key remains on the target.
5. Record and pass hardware, storage, runtime, and network-mode preflight gates.
   A plan remains `NOT_READY` until target-side evidence is imported.
6. Run the generated command from the repository root.

For an online, allowlisted Ollama pull:

```bash
bash scripts/offline/prepare-discipline-model.sh \
  --preparation-id <id-from-guardian-qs> \
  --discipline nuclear-project-controls \
  --model-id llama3.1-8b --model llama3.1:8b \
  --plan-ticket <server-issued-plan-ticket> \
  --receipt-signing-key /secure/target/receipt-signing-key.pem \
  --mode online --training-mode context \
  --regulation-pack doe-evms --regulation-pack nrc-nuclear \
  --guidance-id doe-std-7101 --guidance-id nrc-ip-88100 \
  --output ./preparation-receipt.json
```

The script accepts no model URL. After `ollama pull`, it records a digest of
Ollama's local runtime manifest. This digest proves the runtime metadata that
was observed; it is not represented as a byte-for-byte hash of one portable
model file.

For an air-gapped import:

```bash
bash scripts/offline/prepare-discipline-model.sh \
  --preparation-id <id-from-guardian-qs> \
  --discipline nuclear-project-controls \
  --model-id llama3.1-8b --model llama3.1:8b \
  --plan-ticket <server-issued-plan-ticket> \
  --receipt-signing-key /secure/target/receipt-signing-key.pem \
  --mode offline --training-mode context \
  --model-path /verified-media/models/model.gguf \
  --model-sha256 <expected-64-character-sha256> \
  --regulation-pack doe-evms --regulation-pack nrc-nuclear \
  --guidance-id doe-std-7101 --guidance-id nrc-ip-88100 \
  --output ./preparation-receipt.json
```

Offline mode performs no external model or package download. It hashes the
exact supplied model file before creating the local model and fails closed on
any mismatch. Paste the completed receipt into Guardian QS. The API verifies
preparation identity, source scope, expected state, integrity scope, and model
digest, then verifies the completed receipt against the public key of the
administrator-enrolled target before activation can be recorded.

### Activation, retries, and rollback

- Preparation records are tenant-scoped and durable. Reloading the page or
  retrying a failed execution does not create an implied success.
- `RUNNING`, `FAILED`, `CUSTOMIZED`, and `TRAINED` are distinct states.
  Context mode can only complete as `CUSTOMIZED`; LoRA can only complete as
  `TRAINED`.
- Guardian QS activation records select the verified preparation in the
  control plane. The target still must use the receipt's local model/adapter
  identity in its approved runtime configuration.
- Rollback is accepted only from `ACTIVE`. The receipt retains the target-side
  rollback command and records the control-plane rollback event.