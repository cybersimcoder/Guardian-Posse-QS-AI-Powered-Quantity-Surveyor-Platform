# How to Run Guardian Posse Software
## Full local Hub installation and operating SOP

Issued: October 14, 2026. Audience: authorized installation operators.
Scope: Apple Silicon Mac Hub, its complete local application suite, integrated SpiderClaw, GP_RTOS, AI Governor, Nucleus, PCM Governance, and the existing Sovereign Pi 1 / Pentesting Pi 2.

This is an installation and acceptance procedure, not a certificate that a machine is ready. A completed installer, an application link, a green health endpoint, or a source test does not establish live device connectivity, effective containment, native real-time behavior, or complete governance coverage.

RELEASE STATUS: The installation steps below were checked against maintained workspace source. Private GitHub main could not be independently re-verified during this document's preparation. New workspace fixes are not automatically in that repository, published cloud build, or installed Mac. An approved source pin and qualified, signed native release are prerequisites where specified. Do not mark the full Hub READY while any mandatory gate below is unresolved.

## 1. Required outcome and access policy

The installed Hub must provide these locally, not merely link to hosted websites:

- The local PostgreSQL database, API, application assets, and approved local models.
- Every application in the full-Hub inventory in section 5, including Talent Scout and Resume Vault.
- Integrated SpiderClaw monitoring and Agent Hub functions, with their actual governance adapter.
- The specifically qualified GP_RTOS runtime and its retained execution evidence.
- AI Governor decisions and the approved action adapters, with actor, policy, approval, and outcome receipts.
- Nucleus encode/decode, lossless roundtrip checks, the approved codebook/codeword workflow, and separate PCM governance evidence.
- Independent signed enrollment and fresh receipts for the existing Pi 1 and Pi 2 roles.

Local availability must not depend on a hosted Clerk session, cloud subscription, cloud customer membership, or a relay connection. A loopback installation-operator session may support ordinary local platform access. It is not a verified human identity or permission to execute privileged actions.

For privileged operations, use an explicitly authorized local account and the role needed for that operation. Keep signed node enrollment, key access, approval gates, and customer/owner isolation intact. Never solve an access problem with chmod 777, disabled authentication, a hard-coded administrator, copied cloud tokens, or automatic reassignment of historical telemetry.

If an application still requires cloud-only authentication or entitlement in local mode, record an unresolved LOCAL ACCESS ADAPTER gap. That application is not accepted as an operational local platform. A clone alone does not remove licensing or authority requirements.

---
# 2. Before changing the target

Supported first-release topology: a native Apple Silicon Mac Hub and independently identified ARM64 Pi agents. A hosted POSIX GP_RTOS harness is not a native real-time kernel. Windows/Linux source installers are not evidence that this Apple Silicon release is qualified on those systems.

Inventory the current Mac before installation: actual runtime directory, launchd service ownership, API listener, nginx gateway if present, database custody, native Node/pnpm paths, model storage, codebook, Nucleus identities, and both Pi identities. Keep existing working services and historical stores.

Back up the local database through its approved backup procedure; protect configuration and keys separately. Keep a recoverable copy of the current runtime and configuration, and record the recovery procedure. Do not put secrets in tickets, PDFs, terminal recordings, or the source repository.

Do not overwrite a dirty checkout, reset the database, initialize replacement accounts because an account table appears empty, overwrite a listener, or rotate/re-enroll a device during routine installation. Existing-host cutover, schema changes, and activation need operator review and a rollback path.

Prerequisites:

- The actual qualified native Node version: maintained Mac installer requires Node 22 or later and pnpm 10.26.1. Verify the release's supported pair rather than installing an arbitrary latest version.
- macOS developer tools / SDK as required by the native build. Use the actual qualified SDK and toolchain, not an assumed include path.
- Authorized GitHub access to the private source repository; separate release signing trust obtained independently.
- PostgreSQL and Ollama compatible with the selected installer profile; protected approved model and corpus locations.
- Enough free disk space for dependencies, all application builds, models, database, logs, and rollback copies. Size actual artifacts and workload; no fixed capacity is claimed here.

Read-only preflight commands:

```sh
/usr/bin/uname -m
/usr/bin/sw_vers
/usr/bin/xcode-select -p
node --version
pnpm --version
```

STOP if the architecture, toolchain, source, custody, or recovery target is ambiguous.

---
# 3. Obtain the complete repository at an absolute local path

Intended production source:

https://github.com/cybersimcoder/guardian-posse-hub-nucleus-production.git

The unchanged predecessor is guardian-posse-sovereign-production. Do not substitute it silently. The intended repository must contain the admitted full source, not only a bootstrap README.

The path below is a new staging checkout, NOT an instruction to replace a working Hub:

```sh
export GP_ROOT="/Users/Shared/GuardianPosse/guardian-posse-hub-nucleus-production"
test ! -e "$GP_ROOT" || {
  echo "STOP: destination already exists; preserve and inspect it."
  exit 1
}
if test ! -e "/Users/Shared/GuardianPosse"; then
  sudo /usr/bin/install -d -m 700 \
    -o "$(/usr/bin/id -un)" -g "$(/usr/bin/id -gn)" \
    "/Users/Shared/GuardianPosse"
fi
git clone --branch main --single-branch \
  "https://github.com/cybersimcoder/guardian-posse-hub-nucleus-production.git" \
  "$GP_ROOT"
git -C "$GP_ROOT" rev-parse HEAD
git -C "$GP_ROOT" status --porcelain
```

Use the organization's approved GitHub authentication on the target. Do not embed a personal access token in the clone URL. Authenticate interactively through an approved credential manager if required.

Record the full fetched commit. Compare it with the independently approved source commit before executing installers. A moving main branch is not an immutable release. Refuse an inaccessible repository, unexpected owner, missing source, dirty installation checkout, or unapproved commit. This SOP deliberately supplies no invented commit or signing key.

Enter the independently approved commit, not simply whichever commit was fetched:

```sh
printf "Independently approved full source commit: "
read -r GP_APPROVED_COMMIT
export GP_APPROVED_COMMIT
bash "$GP_ROOT/scripts/offline/verify-mac-hub-source-pin.sh" \
  "$GP_ROOT" "$GP_APPROVED_COMMIT" || exit 1
```

Confirm the complete source exists:

```sh
test -f "$GP_ROOT/package.json"
test -f "$GP_ROOT/pnpm-lock.yaml"
test -f "$GP_ROOT/scripts/offline/install-mac-hub.sh"
test -f "$GP_ROOT/scripts/offline/start.sh"
test -f "$GP_ROOT/scripts/offline/check-full-hub-links.mjs"
test -f "$GP_ROOT/lib/nucleus-sdk/package.json"
```

All following source paths resolve from this absolute GP_ROOT. Open a new terminal only after setting it again.

---
# 4. Install the local Hub without a cloud login dependency

For a NEW, approved Mac installation:

```sh
export GP_ROOT="/Users/Shared/GuardianPosse/guardian-posse-hub-nucleus-production"
bash "$GP_ROOT/scripts/offline/install-mac-hub.sh" \
  --full-platforms --production-baseline \
  --expected-source-commit "$GP_APPROVED_COMMIT"
```

This is a host-changing installer, not a dry run. It may install/configure dependencies, prepare PostgreSQL/environment state, build the release, provision local authentication and Nucleus identities, apply the local schema, and prepare native supervision. Review its prompts and exact target before proceeding. Never run this Mac installer in the cloud workspace.

The --full-platforms option is mandatory for this SOP: it overrides a CORE_ONLY=1 profile. The exact-pin production-baseline option validates source before host changes. Neither option proves operational acceptance.

The maintained local profile uses:

```text
GP_AUTH_MODE=local
GP_LOCAL_OPERATOR_ACCESS=loopback
VITE_GP_AUTH_MODE=local
VITE_GP_LOCAL_OPERATOR_ACCESS=loopback
```

These are configuration values, not a command to overwrite an existing environment file. Preserve that file and any custom listener/gateway configuration. Local mode must be used both when building browser assets and when starting the API; a hosted-mode browser build can still show cloud sign-in.

For a qualified source build, dependency installation must be frozen and dependency hooks disabled. The maintained installer requires pnpm 10.26.1 and applies its controlled policy. Do not blanket-approve build scripts to get past a missing native binary. Stop and retain the failed attempt.

Use the Hub computer's loopback address for installation-operator access. Do not extend login-free access to LAN users. A local super-admin account, where required, is a separate authorized setup operation. Preserve existing Clerk/SSO accounts rather than treating local access as an auth migration.

If permission is denied, identify which layer failed: filesystem ownership, native Keychain identity, local platform role, browser build mode, selected database, customer membership, or device enrollment. Correct the actual local configuration with operator approval; do not weaken all gates.

---
# 5. Install ALL local application platforms

The full-Hub inventory is maintained in scripts/offline/check-full-hub-links.mjs:

Application | Required local route
Guardian Posse QS / command center | /
Forward Plan Engine | /forward-plan-engine/
PCM / GP governance grid | /guardianposse-grid/
Guardian CRM | /guardian-crm/
Verified Legal AI | /verified-legal-ai/
AI Governance Evidence | /ai-governance-evidence/
Kojie nuclear tools / calculators | /kojie-tools/
Talent Scout and Resume Vault | /talent-scout/
Sovereign WL Composer | /sovereign-wl-composer/
Sovereign Desktop Agent product view | /lsoa-desktop-agent/
AutoSpec | /autospec/

These are application routes, not assertions that a native agent, licensed module, or workflow is activated. Desktop-agent UI availability does not install its signed native executable.

The core sovereign build alone is not an all-application acceptance test. Ensure every listed application has a local build and local access adapter. On the approved staging checkout, after installer dependencies are present:

```sh
cd "/Users/Shared/GuardianPosse/guardian-posse-hub-nucleus-production"
export VITE_GP_AUTH_MODE=local
export VITE_GP_LOCAL_OPERATOR_ACCESS=loopback
export NPM_CONFIG_IGNORE_PNPMFILE=true
export npm_config_ignore_pnpmfile=true
export COREPACK_ENABLE_NETWORK=0
PORT=5173 BASE_PATH=/ pnpm run build:sovereign-source || exit 1
while read -r app port base; do
  PORT="$port" BASE_PATH="$base" \
    pnpm --filter "@workspace/$app" run build || exit 1
done <<'LOCAL_APPS'
guardian-qs 5173 /
forward-plan-engine 5174 /forward-plan-engine/
guardianposse-grid 5176 /guardianposse-grid/
guardian-crm 5177 /guardian-crm/
verified-legal-ai 5178 /verified-legal-ai/
ai-governance-evidence 5179 /ai-governance-evidence/
kojie-tools 5180 /kojie-tools/
kojie-talent-scout 5181 /talent-scout/
sovereign-wl-composer 5182 /sovereign-wl-composer/
lsoa-desktop-agent 5183 /lsoa-desktop-agent/
autospec 5184 /autospec/
LOCAL_APPS
pnpm run sovereign:integrity
pnpm run sovereign:integrity:check
```

The guardianposse-grid package directory is a legacy technical name; the product is Guardian Posse's governance grid. Integrity inventory must be regenerated AFTER the complete delivered build. These hashes are not release signatures.

PORT and BASE_PATH are required build inputs in several maintained Vite configurations. The per-application values above supply the complete local route map; they do not change the installed API/gateway port. If the admitted release includes additional linked platforms, build and verify those too.

In a source/development Hub profile, every application may need its own maintained Vite service. In the installed production profile, verify that the actual API/gateway serves each built application at its maintained base path. Do not assume that starting Guardian QS also starts all other Vite services.

Use the maintained full-Hub link checker on the actual service layout:

```sh
node "$GP_ROOT/scripts/offline/check-full-hub-links.mjs"
```

Its default development ports are not proof of the installed gateway's port map. Check each route at the installed origin as well. Any missing frontend, incorrect base path, login loop, cloud-only entitlement dependency, or broken local API call is a FULL HUB NOT_READY result.

---
# 6. Start and supervise the installed Hub

Use the start entrypoint selected by the approved installation profile:

```sh
bash "$GP_ROOT/scripts/offline/start.sh"
```

For the maintained Mac full-suite source startup profile, first inspect status without starting services:

```sh
bash "$GP_ROOT/scripts/offline/start-hub-full.sh" --status-only
```

Only if that profile owns the target listeners and does not compete with an existing launchd/gateway stack:

```sh
bash "$GP_ROOT/scripts/offline/start-hub-full.sh" --no-open
```

Do not run both startup stacks against the same ports. A working nginx gateway, for example on port 8080, is not a failed API and must not be killed to make room.

Inspect maintained native supervision:

```sh
node "$GP_ROOT/scripts/offline/configure-mac-hub-startup.cjs" --status
```

Use its --apply operation only as a separately approved host change. Supervision must use the real native Node/pnpm executable paths and the correct environment. Do not rely on an interactive terminal PATH.

Open the local origin reported by the actual installer/start profile. Keep API and gateway addresses distinct. Inspect only port/address configuration when recording support notes; never paste the whole environment file.

Verify PostgreSQL, API readiness, model service, required field encoder/decoder services, all UI routes, and retained log locations. Source-profile logs are under:

/Users/Shared/GuardianPosse/guardian-posse-hub-nucleus-production/.nucleus/logs/

Restart and reboot tests are REQUIRED on the target before claiming supervised readiness. A KeepAlive setting alone does not prove healthy operation.

---
# 7. Component-specific activation and evidence

SPIDERCLAW

Use the integrated Mac Hub Agent Hub/runtime path supported by the admitted release. Confirm its actual local model configuration, supervised process, governance adapter, execution/tool-result evidence, and terminal outcomes. Missing Ollama may produce labeled deterministic output; that is not local-model AI.

Do not apply the standalone systemd SpiderClaw installer to macOS. Do not add a third Pi or overwrite Pi 1 / Pi 2 roles without an explicit topology decision. Passive monitoring does not authorize scanning, remediation, containment, or shell execution.

GP_RTOS

Obtain the qualified macOS archive, detached signature, independent publisher public key, expected key ID, and expected Apple Team ID from the approved release process. Select their actual absolute paths; do not use a network pipe or a self-selected trust root.

The maintained Mac service installer supports verified dry run/staging:

```sh
bash "$GP_ROOT/scripts/offline/install-gp-rtos-mac-service.sh" --help
```

Its --dry-run requires --archive, --signature, --trust-key, --expected-key-id, and --expected-team-id. Supply approved values interactively; do not fabricate them. Stage only into its dedicated new candidate directory. That script's verified stage does not by itself activate a native service or prove native scheduling/dispatch.

Verify the actual launchd/runtime integration and retained native receipt roundtrips. Public /api/gp-rtos/status and bounded proof computations are API-host observations, not hardware/kernel acceptance.

AI GOVERNOR

Keep the project's policy, stable actor/node identity, action scope, approval, expiry, one-time execution lease, revocation, and receipt outcome bound together. Demonstrate one authorized approved action and one denied action through the actual installed adapter. Verify the retained outcome independently.

Do not claim control of every platform because the Governor menu is visible. Bounded/no-external-effect adapters and arithmetic proofs must remain labeled as such. Missing role-local governance adapters block the corresponding workflow's acceptance.

---
# 8. Nucleus, codebooks, codewords, and PCM Governance

Verify independently retained Nucleus identity/Keychain custody and the actual local encoder/decoder addresses. Never replace a working identity or copy credentials into the PDF. Native field service endpoints must be bound to the actual qualified local runtime.

NC2 is the supported lossless path. The Nucleus panel's manual Encode Payload / Verify Integrity checks restoration of submitted bytes. That is not the same as captured Mac telemetry or a retained PCM acceptance receipt.

To qualify the real installed path:

1. Sign in with the authorized LOCAL operator identity for privileged codec operations.
2. In the Nucleus panel, run the explicit Encode live Mac host telemetry one-shot action.
3. Verify server-captured input, exact byte restoration, selected encoder/decoder runtime, and the retained governed disposition.
4. Review the separately retained PCM/governance evidence for the same action, source, actor, policy, and content binding.
5. Record both success and deliberate denial paths. A missing receipt or mismatched byte hash is NOT_READY.

CODEBOOKS

For an operator-specific Mac Hub codebook, use the verified preparation and
publication tools, not the legacy field-centroid builder. Record approval to
derive and eventually disclose the privacy-limited telemetry artifact. Review
the approved ceremony in the absolute source location:

/Users/Shared/GuardianPosse/guardian-posse-hub-nucleus-production/scripts/offline/MAC-HUB-CODEBOOK-PUBLICATION.md

On the qualified Mac, choose a NEW private candidate directory with an existing
parent and enter the real approval record ID:

```sh
printf "Recorded telemetry/codebook approval ID: "
IFS= read -r approval_id
printf "NEW candidate directory (absolute path): "
IFS= read -r candidate_dir
node "$GP_ROOT/scripts/offline/mac-hub-codebook.mjs" \
  --approval-id "$approval_id" --out "$candidate_dir"
```

Default preparation takes about 31 seconds: 24 native OS telemetry samples train
the candidate and eight held-out samples check exact restoration. It retains
codebook-v2.json and preparation-report.json, not raw samples. Preparation is
unsigned and does not replace the running codebook.

Have the approved OFFLINE codebook authority sign the exact artifact using the
protocol in $GP_ROOT/scripts/pcm4-ceremony-kit/README.md. Never generate production
signing keys on the Hub/cloud or borrow software-release signing keys. Receive
only the detached signature and public key; independently obtain the public
key's SHA-256 SPKI fingerprint.

After reviewing derived entries/provenance and approving disclosure, publish
the exact signed artifact into an existing approved local distribution root:

```sh
printf "Detached signature file (absolute path): "
IFS= read -r cb_signature
printf "Trusted public PEM file (absolute path): "
IFS= read -r cb_public_key
printf "Independently pinned SPKI SHA-256 fingerprint: "
IFS= read -r cb_fingerprint
printf "Existing approved publication root (absolute path): "
IFS= read -r cb_publication_root
node "$GP_ROOT/scripts/offline/publish-nucleus-codebook.mjs" \
  --artifact "$candidate_dir/codebook-v2.json" \
  --signature "$cb_signature" --public-key "$cb_public_key" \
  --expected-signer-fingerprint "$cb_fingerprint" \
  --publication-root "$cb_publication_root"
```

Publication creates an immutable digest-named version; it does not activate it,
publish a website, or grant execution authority. Register the exact artifact in
PCM4, obtain explicit approval and independent representative workload review,
then use separate named activation/promotion actions. Bind both encoder and
decoder to the same approved digest and witness actual Hub/SpiderClaw/LSOA events.
Keep Full mode evaluation-only while its custody gate is unqualified.

SEPARATE LEGACY FIELD-CODEC CODEBOOK

The repository's separate field-codec builder can generate .nucleus/codebook.json:

```sh
bash "$GP_ROOT/scripts/offline/build-codebook.sh"
```

Run this only on a clean approved staging profile. It creates or overwrites that codebook. Back up an existing approved codebook and obtain change approval before replacement.

The builder's 16-entry centroid codebook is a distinct field-codec artifact; it is not automatic qualification of NC2, signed Codebook Full mode, or all lossless codeword workflows. Use the builder's documented approved-corpus path and approval-ID fields when selecting a custom corpus. Do not train on retained candidate resumes or arbitrary customer documents without separate authorized corpus custody.

Keep the exact codebook bytes, provenance, version, digest, approval, applicable publisher trust, codec mode, and roundtrip measurement together. Codewords are meaningful only with their matching codebook/version. Record original bytes, encoded codeword bytes, full application payload, and transport overhead separately; do not claim savings from codeword width alone.

Codebook Full mode remains evaluation-only until the exact artifact and native target are independently qualified. Keep production NC2 and evaluation codebook results visibly separate. A generated checksum is not a publisher signature.

PCM GOVERNANCE

Retain scope-bound execution receipts and chain continuity. Verify identity, signature authority, hash preimages, source version, approval, freshness, and terminal outcome. Local proof completion and queued cloud relay delivery are distinct states; relay failure does not erase a valid retained local proof.

No automatic compliance, blockchain, hard-real-time, or network-enforcement claim follows from a receipt, label, or calculation.

---
# 9. Pi enrollment, fleet visibility, and local permissions

Preserve Sovereign Pi 1 and Pentesting Pi 2 independently. Discover the existing installed runtime before assuming it contains a Git checkout or reinstalling it.

Use the operator-reviewed signed enrollment workflow for the selected release. Keep each device's private key on that device. Verify bootstrap ticket redemption, pinned public key, owner/deployment scope, sequence continuity, receipt signatures, server arrival time, signed issue time, offline spool/retry, restart, and reboot behavior.

An unsigned shared-bearer heartbeat is reported operational presence only; it does not establish signed device identity. Production unsigned /telemetry/ingest refusal is not a reason to disable the guard.

Owner-scoped "my fleet" excludes records without that owner assignment. Global fleet is a distinct, explicitly super-admin operator inventory. Historical legacy-unscoped signed nodes may be visible there without being reassigned to the current account.

The new Global fleet panel is source work; it needs publication for cloud availability and an approved software update for installed availability. It does not repair Pi transport. It displays issued/received/verified times, receipt hash, sequence, and freshness, and treats failed reads or clock inconsistencies as unknown.

Do not use global view access to grant device commands or customer membership. Loopback installation-operator access also does not imply global super-admin authority. Local permissions should enable ordinary platform availability, while privileged authority remains explicit.

Nucleus field events use the canonical /api/nucleus/field/heartbeat contract and actual Ed25519 enrollment. Historical /neurpac/field/heartbeat callers must be reviewed and updated; API keys alone are not signed node enrollment.

For stale delivery, inspect the actual sender service, target URL, role/key binding, clock, sequence, durable queue, and receiver error. A stale receipt does not prove that a Pi is powered off.

---
# 10. Daily operation, acceptance, and recovery

START OF DAY

- Confirm the selected runtime/source pin, database custody, gateway, local session, and supervised service health.
- Open every local application route. Verify an actual local read/write/reload workflow where appropriate; a static page is insufficient.
- Verify local model availability and label deterministic fallback honestly.
- Check Pi issue/receive freshness and retained signed receipt continuity.
- Review denied/failed/expired/interrupted governance outcomes, unsent queues, and disk/log capacity.

FULL-HUB ACCEPTANCE CHECKLIST

[ ] Approved full source pin, complete built application inventory, release integrity, and applicable independent signatures.
[ ] Local ordinary platform access works without cloud sign-in or subscription calls.
[ ] Local privileged account/role works without impersonating cloud users.
[ ] All eleven required local application routes and their workflow APIs pass.
[ ] Local PostgreSQL custody and backup/restore procedure are accepted.
[ ] SpiderClaw integrated runtime/model/adapter is operational and supervised.
[ ] GP_RTOS selected native runtime and retained execution evidence are accepted.
[ ] AI Governor approval, denial, revocation/expiry, and actual adapter outcomes pass.
[ ] Nucleus native live-telemetry roundtrip and exact restoration pass.
[ ] Approved codebook/codeword mode and bytes are bound to measured results.
[ ] PCM receipts and independent continuity/readback verification pass.
[ ] Both independent Pi roles have fresh accepted signed receipts and spool/reboot qualification.
[ ] Target restart/reboot tests and recovery are witnessed.

ANY unchecked mandatory item means FULL HUB NOT_READY. Record which services work independently; do not hide a partial installation.

RECOVERY

Preserve failed-stage evidence. Identify whether the fault is local access configuration, native process/supervision, wrong API/gateway port, unavailable database/model, source/UI mismatch, stale codebook, invalid enrollment/signature, receipt discontinuity, or relay transport.

Use the approved recovery copy and database procedure; do not restore mismatched source/state/keys casually. No blanket reinstall, permission relaxation, database reset, key rotation, history reassignment, or forced Git reset is part of routine recovery. Escalate a missing local adapter as an implementation gap.

---
# Appendix: Talent Scout Resume Vault operations

A Vault display name is an alias, not a change to candidate identity, the original file, or historical submissions. Edit the Vault display name, Save, verify the list and detail title, close/reopen, and reload to confirm persistence. Private notes remain separate from shared CRM submissions.

For authorized Indeed resume files:

1. Download the resume documents through the employer account's permitted tools.
2. Keep the original files and source/application reference in an approved staging folder; avoid editing candidate claims.
3. Open Talent Scout > Resume Vault > resume intake. Select at most 20 files per batch, each no larger than 20 MB. Supported formats: PDF, DOCX, TXT, MD. ZIP and CSV are not resume-file inputs.
4. Review content-risk flags and file-level failures; do not treat a failed upload as stored.
5. Resolve duplicate candidate-email conflicts by explicitly selecting the intended existing candidate, then retry. Do not auto-merge by name.
6. Verify every saved file in the Vault and its candidate history. Import does not contact candidates or submit applications.

Indeed candidate CSV export is account-restricted, not bulk resume-file download, and is not enabled for Smart Sourcing in the current published Help Center guidance. Do not scrape Indeed or bypass account restrictions. Older or Smart Sourcing resumes may require permitted individual downloads or an Indeed-approved employer/ATS workflow.

Source: https://www.indeed.com/help/employers/articles/how-to-export-candidates
Guidance reviewed October 14, 2026; availability and export limits may change.

Maintained installation references: scripts/offline/mac-nucleus-production-installation.md, install-mac-hub.sh, start.sh, start-hub-full.sh, check-full-hub-links.mjs, install-gp-rtos-mac-service.sh, build-codebook.sh.
