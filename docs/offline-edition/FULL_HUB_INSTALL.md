# Full native Mac Hub — KojieHub-linked applications and existing Pis

## Delivery boundary

Use the maintained `scripts/offline/install-mac-hub.sh` from an independently
reviewed, complete source checkout. A script download is **not** the source
checkout, a signed native release, or permission to overwrite a working Hub.
The older generated `mac-hub` bootstrap and the desktop monitoring-agent script
are not the full-platform installation path.

Before installing, stage the approved exact source separately from the working
runtime. Preserve its database, local accounts, session key, Nucleus credentials,
Pi enrollment keys, receipts, models and existing gateway ownership. Do not
reclone into an occupied directory or stop the working Hub to inspect a candidate.
Database migration/cutover requires the existing reviewed backup/recovery gates.

## Mac preparation and installation

The maintained installer requires macOS, existing Node.js 22+ and pnpm 10.26.1.
PostgreSQL and Ollama use the existing native Homebrew path. For strict offline
installation, prerequisites, the pnpm store, qualified native dependency binaries
and the selected model must already be staged; `--strict-offline` must fail rather
than fetch them. Do not blanket-enable dependency installation hooks.

In the approved source root, first compare the installer's SHA-256 with the
download metadata:

```sh
shasum -a 256 scripts/offline/install-mac-hub.sh
```

That comparison checks installer bytes only. It does not verify the whole source
tree, independently anchored signing authority or native architecture acceptance.
Complete the existing exact-source production-baseline review before host changes.

Once source and target changes are approved:

```sh
bash scripts/offline/install-mac-hub.sh --full-platforms
```

Use the installer's existing `--port`, network-interface/subnet/advertise-host and
model options when the approved target configuration differs. Never assume port
8080 is free; an existing nginx gateway may own it. Do not replace that gateway.
Strict offline mode adds `--strict-offline --skip-model` after verifying the model.
Existing-installation migration requires the explicit migration, exact-source and
backup/recovery arguments documented by the maintained installer.

The launcher forces local identity. No Clerk key, Clerk cookie or cloud login is
required for local supported workflows. Cloud authentication remains unchanged.
Local accounts never acquire ownership of cloud records.

## Full-platform link check

After the approved install and launch, run:

```sh
node scripts/offline/check-full-hub-links.mjs
```

If the target uses non-default ports, supply its literal approved values using
`--api-port` and `--guardian-port`. The check reads only loopback HTTP endpoints,
does not send credentials, does not follow redirects and retains no response bodies.
It covers Guardian QS, Forward Plan Engine, PCM, CRM, Verified Legal AI, AI
Governance Evidence, Kojie Tools, Talent Scout, WL Composer, LSOA and AutoSpec.
AUTH_REQUIRED, redirects, missing listeners and wrong content types remain visible.

A transport PASS means pages/API respond, **not** that protected workflows work.
The report remains NOT_READY until independent target acceptance is complete.
Talent Scout cloud-owned recruiting records, external vendor integrations and other
cloud-only workflows remain separately unavailable; use the supported local
recruiting path without joining local and cloud ownership.

## Existing Pis

Preserve Sovereign Pi 1 and pentesting/HAK5 Pi 2 as independent installations.
Do not add a standalone SpiderClaw Pi or rotate device keys to clear a UI warning.
Use each existing role's authenticated, architecture-qualified installer and
pairing path. An x64 archive cannot be accepted as ARM64 Pi release media.

Check the actual LAN address, Hub URL, role, enrollment ticket, credential and fresh
owner-bound signed heartbeat. Treat 401/403 as authentication/authorization evidence
to diagnose, not permission to disable the gate. Fleet presence, command authority,
GP_RTOS native acceptance and complete action-chain evidence are separate facts.

## Required acceptance before “everything working”

- Local login, protected success and anonymous/invalid/viewer denial.
- Each linked application's supported local create/save/reload workflow, including
  ownership checks; page loads alone do not qualify it.
- Nucleus encode/decode equality and preserved governance/receipt continuity.
- Integrated SpiderClaw supervised startup, health and actual scoped evidence;
  monitoring does not authorize scanning, remediation or network changes.
- Fresh separately verified Pi 1 and Pi 2 receipts and truthful offline/stale states.
- Model availability and explicitly identified deterministic/degraded output.
- Existing-state recovery, restart/reboot and source-to-running-byte binding.
- Independently anchored release signatures and native Mac/ARM64 package acceptance.

Missing evidence is a blocker. No physical installation, mission, active scan,
database restore, default-branch update or publication is performed by these notes.
