# Guardian Posse — Ubuntu verification enclave pilot

**UNSIGNED SYNTHETIC PILOT. NOT QUALIFIED TO HANDLE CUI.**

## 1. Scope and source

This is a native Linux package of the repository's existing verification enclave,
not a replacement for the working Vercel Ubuntu environment and not a full Hub
installation. Cloud AI, mail, billing and recruiting routes are not mounted.
Existing auth, governance checks, custody handling and the in-process egress guard
remain in place. No database, credentials, uploads or Vercel state are exported.
No Azure resources are provisioned.

### Proposed Microsoft ecosystem extension

The requested Microsoft 365 GCC / Microsoft 365 Copilot evaluation, with
FedRAMP Moderate acceptable and GCC High a contract-dependent alternative, is
described in [the Microsoft ecosystem design and buying scope](microsoft-ecosystem-enclave.md).
It adds a separate connected collaboration environment, **not cloud access inside
this isolated verification process**. This package's payload, deny-egress policy,
mTLS, credentials and routes are unchanged. No Microsoft integration is installed
or enabled by this runbook. Any future approved transfer or connected-application
SSO requires separate implementation and acceptance; do not add Microsoft egress
exceptions to make Copilot work.

This internal evaluation package does not grant or change a Guardian Posse
product license, payment obligation, privacy policy or customer terms. Customer
distribution requires the separately approved legal disclosures and release
acceptance; third-party notices are not a license grant for Guardian Posse code.

The user identified this same repository as the existing Ubuntu deployment's
source. Its deployed commit and live state still need independent verification.
The canonical integration source is
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`, `master`.
This package is built from the **current local workspace**, not an independently
verified remote branch tip. `release.json` records the local commit, tracked-change
flag and exact build input hashes. A commit identifier does not describe dirty or
untracked workspace changes; retain the reviewed workspace with those exact
inputs. Do not claim this candidate is a signed canonical release.

## 2. Contents and repeatable build

From the repository root, with the existing locked dependencies installed:

```sh
node scripts/ubuntu-pilot/build.mjs
node --test scripts/ubuntu-pilot/test-pilot.mjs
```

Use the repository's pinned pnpm toolchain and frozen, hook-disabled dependency
installation in a clean, approved build environment if dependencies are missing;
review the repository's package policy before installation. The builder uses
installed dependencies, performs no installation and reads no environment values
or credential files. It refuses to overwrite existing candidates.
Move previous generated candidates into a separate retained review directory
before rebuilding. Never clean an installed host's state to retry a build.

Generated output: `generated-artifacts/ubuntu-pilot/`.

- `server.mjs`: bundled production enclave, pure JavaScript, no Node executable.
- `runtime.mjs`: checksum/config/OS gate and production launcher.
- `release.json`: input and payload SHA-256 evidence; **not a signature**.
- `dependencies.json` and notices: bundled dependency inventory and license text;
  not an OS/runtime SBOM, license clearance or vulnerability scan.
- `pilot.env.example`: blank operator configuration, deliberately cannot start.
- systemd service template and this runbook.
- Compressed archive and detached SHA-256 file.

Two builds from identical inputs/toolchains should produce identical payloads.
The archive normalizes order, ownership, modes and timestamps. It does not supply
an immutable VM image or an Azure-importable Vercel snapshot.

The synthetic test command builds fresh disposable copies; it never mutates the
retained release. For target testing, keep the archive, detached hash, runbook and
review evidence together outside the source repository.

## 3. Target prerequisites — before installation

Use a **separate disposable Ubuntu 24.04 LTS pilot host**, Node 22 or 24 with
current security patches, and systemd with working IP-address filtering support.
Confirm x86-64 or ARM64 host behavior independently; JavaScript portability is
not hardware qualification. The build workspace is not evidence of Ubuntu boot,
systemd, reboot behavior or installed host firewall enforcement.

Before any start, the operator must:

1. Verify the archive hash against the independently retained review value.
   A matching hash beside an untrusted archive does not authenticate it.
2. Review `release.json`, dependency inventory, license notices and local changes.
   Require release signing and a current dependency/OS scan before promotion.
3. Confirm the dedicated service name, port **18099**, paths, user and database are
   unoccupied. Stop on collision; do not reuse existing production state.
4. Provision a separate unprivileged `gp-ubuntu-pilot` service account and a
   dedicated **synthetic-only** PostgreSQL database on loopback.
   Apply a separately reviewed schema for this exact source in that database.
   This package deliberately does not run schema pushes, create users/databases
   or migrate any existing database. No end-to-end ledger acceptance is possible
   until schema, keys and ownership are correctly provisioned.
5. Obtain operator-controlled server/client certificates and separate random
   session/audit keys through the approved host secret process. Never paste them
   into chat, commit them, or reuse cloud, Mac, Pi or production identities.
6. Prepare `/var/lib/guardian-posse-ubuntu-pilot` owned by the dedicated account,
   mode **0700**. This holds local custody state; preserve its complete key
   history with backups. Back up this directory and PostgreSQL consistently.
7. Put certificates in `/etc/guardian-posse-ubuntu-pilot/tls/`; make the private
   key readable only to the dedicated identity (not world-readable). The service
   needs read access. Keep the parent directory protected.
8. Configure host firewall and network controls before start. Loopback is not an
   identity boundary: other local processes may connect or proxy traffic.
   Test effective systemd IP filtering; unsupported BPF may leave that layer
   ineffective. The application guard does not prove host-level containment.

## 4. Stage and check — operator actions, not run by the builder

After verifying the archive, extract it **as an unprivileged staging user** into
a new empty version directory. Inspect entries before using elevated privileges.
Retain the previous release separately; never extract over it.

Install reviewed code root-owned and not writable by the service identity.
Use `/opt/guardian-posse-ubuntu-pilot/releases/<reviewed-input-digest>` and point
`/opt/guardian-posse-ubuntu-pilot/current` to the selected release. The digest must
come from the real manifest; it is not a supplied fake release name.

Copy the example to `/etc/guardian-posse-ubuntu-pilot/pilot.env` outside the release
tree. Fill in values on that host only. Protect it with root-only mode **0600**;
systemd reads it before dropping service privileges. Use a named loopback
PostgreSQL URL, separate session and audit keys (at least 32 characters each),
and the actual TLS file paths. Do not add egress exceptions, Node preloads,
inline PEM secrets or test bypass switches. The launcher rejects these.

```sh
cd /opt/guardian-posse-ubuntu-pilot/current
/usr/bin/node runtime.mjs --verify
```

Confirm `/usr/bin/node` is the approved Node executable; adjust the reviewed
service template if the actual path differs. Install the reviewed template
under `/etc/systemd/system/guardian-posse-ubuntu-pilot.service` only after collision
checks and approval. Check it with `systemd-analyze verify` on the target.
Run `systemctl daemon-reload`, then **start without enabling at boot** for the
first acceptance. These are explicit host changes; this package never runs them.
`ExecStartPre` verifies package bytes and local configuration as the service user.
Invalid config, missing TLS, missing keys, wrong OS/Node or checksum drift refuses
startup. These checks do not establish database readiness or certificate validity.

The service binds IPv4 **127.0.0.1:18099** and terminates mTLS directly.
No external browser ingress or reverse proxy is configured.
Do not weaken TLS or publish a public listener to make a test pass.

## 5. Synthetic acceptance checklist

Retain target identity, release/input hashes, runtime/OS details, operator and
timestamp with each result. Mark unavailable checks **NOT TESTED**, never pass.

- Confirm service identity, listener address and effective sandbox properties.
- With an operator-issued authorized synthetic client certificate, GET
  `https://127.0.0.1:18099/health` and `/api/enclave/status` using a server
  certificate whose SAN includes that address. Trust only the approved CA.
- Confirm TLS rejects a client without a certificate and one with an untrusted
  certificate. Do not use insecure TLS verification or a trusted header bypass.
- Confirm the status reports offline guard installed, only local allowed hosts,
  and honest crypto state. A stock Node pilot is not FIPS validated.
- Confirm a disallowed Origin is denied; no cloud application route is mounted.
- Confirm existing auth rejects unauthenticated privileged verification/custody
  operations. mTLS alone is not project-owner authorization.
- Against the dedicated synthetic database only, exercise real receipt
  ingest/read/chain verification and authorization denial; no live owners,
  production credentials or existing audit streams may be reused.
- Confirm missing DB/schema produces an unavailable/failure state, not a
  readiness pass. Liveness can succeed while DB/audit persistence fails.
- Review `/api/enclave/posture`: production mode treats missing evidence as
  failures. This candidate does not stage the existing monitor's airgap SBOM or
  PQC keys/anchors; those checks are expected to remain failed/unqualified.
  The package inventory must not be misrepresented as those missing proofs.
- Measure actual outbound denial at both application and OS/network layers.
- Test stop/restart, consistent state backup/restore, and rollback. Test reboot
  only after accepting initial startup; then decide whether to enable the unit.

Workspace synthetic tests intentionally use ephemeral test certificates and a
closed loopback DB port. They verify actual packaged startup, mutual TLS, local
binding and honest degraded state without reading a live database. They do not
establish receipt persistence, valid schema, production identity or host isolation.

## 6. Rollback and promotion boundary

If acceptance fails, stop **only this pilot service** and restore the previous
reviewed release pointer. Do not downgrade a changed schema or overwrite custody
state. If state formats changed, restore the matching separately backed-up
synthetic database and key/state set on the disposable pilot; never mix releases
and incompatible state. Retain failure evidence. Existing Vercel remains intact.

Do not upload or connect CUI. Before any defense-CUI cutover, independently verify
the actual source deployment, contract clauses, CUI/export categories, approved
Azure tenant/services/region, identity/MFA, crypto-module requirements, direct
mTLS, custody/key backups, log retention/anchors, vulnerability remediation,
monitoring, recovery and responsible human approval. Azure Government is an
evaluation path, not an authorization, ATO or CMMC certification.
