# Signed cloud candidate — proposed first deployment

## Approved scope; provider checks still required

The operator requested deployment after the publisher signature was verified.
The operator explicitly approved the separate USD 100/month pilot operating
target, including the existing signing key, through the budget confirmation.
The approved scope is the topology below in `us-central1`.
This is an estimate and operating authorization, not a provider hard cap or
permission for unbounded usage. No resources are provisioned by this file.

Use only `creatorvault-467515`. Preserve existing resources, billing and IAM.
Exclude `cpwe-ai-pcaas`. Do not run the legacy Cloud Build deployment: it targets
another project by default, does not package the selected scope, and enables
public access.

### Latest operator-returned provider checks

The operator returned Cloud Shell metadata showing the intended project ACTIVE
and `billingEnabled: true`, followed by successful API activation and Compute
inventory. The returned lists contain no VMs, disks, routers or reserved
addresses. A `default` auto-mode network and 42 default subnets exist, with
internet-wide SSH/RDP rules scoped to that default network. Preserve them rather
than changing unrelated infrastructure. The returned regional quota is UP with
24 E2 CPUs available and 4096 GiB disk quota available. Quota is not zonal
capacity or deployment acceptance.

Use a separate custom network `gp-cloud-pilot`, subnet
`gp-cloud-pilot-central1` (`10.90.0.0/24`), router `gp-cloud-pilot-router`,
NAT `gp-cloud-pilot-nat`, and VM `gp-cloud-pilot-1` in `us-central1-a`.
Recheck names, CIDR overlap, billing and quota immediately before creation.
The proposed foundation has a 30-GiB boot disk and a retained 50-GiB data disk.
The application is not started by the foundation script. Initial HTTP/HTTPS
installation egress is not a domain allowlist or permission to run integrations.

The operator subsequently returned successful foundation creation output:
custom network/subnet, three scoped firewall rules, router and NAT were created;
`gp-cloud-pilot-1` is RUNNING in `us-central1-a` at private address `10.90.0.2`
with no external IP. The resolved image was
`debian-12-bookworm-v20261109`. The script reached `FOUNDATION_CREATED` after
its private-address/service-account/Secure-Boot assertions. This is
operator-returned evidence, not a direct workspace cloud readback.
VM, disk and NAT billing can now accrue. The operator then returned successful
IAP SSH output: Debian 12 x86_64, a 30-GiB mounted root filesystem with 26 GiB
available, a separate 50-GiB disk with no filesystem shown, and 7.8 GiB RAM.
The root filesystem already expanded; do not repartition or resize it.
SSH-key generation and the optional NumPy warning did not block access.
Budget alerts, backup configuration, application installation and database
initialization remain incomplete.

Next guest prerequisite script: `scripts/cloud/prepare-pilot-guest.sh`.
It installs PDF/OCR tools, the PostgreSQL client (not a server/cluster),
and Node 24.22.3 at an absolute, root-owned runtime path, checking the upstream
Linux-x64 archive against its reviewed SHA-256. Node 24 is a target runtime
candidate, not a claim that the Node-20-built API is already qualified on it.
No signed payload bytes are modified. Nginx is masked before package installation;
the script does not format a disk, start the application or initialize a database.
The hash was read from https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt;
the installation URL uses the explicit version, not the floating latest path.

The operator returned `GUEST_TOOLS_PREPARED` with a successful Node archive
checksum, Node 24.22.3, Poppler 22.12.0, Tesseract 5.3.0 with the English check
passed, PostgreSQL client 15.20, and nginx masked/inactive. The nginx package's
preset warning was followed by successful package installation and the explicit
inactive-state check; it does not call for unmasking the gateway.

Next: `scripts/cloud/initialize-pilot-database.sh` formats only the new
50-GiB disk by its stable Google device ID, after refusing any signatures,
partitions, mounts, wrong sizes or existing cluster state. It mounts by UUID,
suppresses the default root-disk PostgreSQL cluster, creates a data-checksummed
`gppilot` cluster on the data volume, and starts it on loopback only with
peer/SCRAM authentication. It creates no application credentials or schema.
The operator returned output showing the blank-disk guard passed, ext4 formatting
completed, and PostgreSQL 15.20 initialized the checksummed `gppilot` cluster on
the data volume. The subsequent systemd start failed with "the service did not
take the steps required by its unit configuration"; the script stopped before
its readiness assertions. At that point database startup was NOT_READY, and logs
were needed to select a fix. Do not rerun initialization, reformat, remove the cluster,
or infer that this is a password or data-corruption problem. Guard tests are
synthetic checks, not evidence of database startup, backup or recovery.

The returned diagnostics identify a configuration parse error near `.0` and
show `listen_addresses = 127.0.0.1` without PostgreSQL string quotes. Directory
permissions and the ext4 mount were reported as expected. Initialization now
supplies literal quotes and parses configuration before service startup.
`scripts/cloud/repair-pilot-postgres-quoting.sh` backs up the existing config,
corrects only the known listener/encryption values, checks parsing, then starts
and verifies the existing cluster. The operator returned successful repair
output: PostgreSQL is accepting connections on `127.0.0.1:5432`, cluster
`15/gppilot` is online, its data directory is on the mounted data volume,
checksums are on and password encryption is `scram-sha-256`. Existing data was
preserved. This is database-cluster readiness, not application-schema,
application-login, backup/restore or production acceptance.

### Signed application transfer

The unchanged candidate was reverified with the external publisher registry.
An outer transfer archive was prepared as
`generated-artifacts/gp-cloud-signed-2f429c2a97f4.tar`:

- Size: 129679360 bytes.
- SHA-256: `7cea12eb1583d3f432b5268f067e6c5cbdd0da68982fbc91b6fb9127286891ac`.
- Sixteen regular files were read back from the archive and verified against the
  signed inventory plus the unchanged manifest and signature envelope.
- The outer tar is a transport wrapper, not a new publisher-signed release.
  Its inner publisher signature remains the application authority.
- The archive is generated output excluded from Git and deployment exports.
  It contains release payloads, not credentials or a customer database.

Download the archive using the workspace Files menu, upload it to the operator's
Cloud Shell home directory, check the outer digest, transfer through IAP to the
VM's operator home directory, and check that digest again. Do not unpack inner
payloads or execute the application until target signature verification, safe
extraction and pre-start admission are in place. Transfer is not activation.

The operator supplied a ZIP of the same candidate instead of the TAR wrapper.
It was inspected without extraction: the pinned publisher signature and all
sixteen regular files matched, with only the expected root and payload-directory
entries. This exact ZIP is also an acceptable transfer wrapper:

- Size: 129343955 bytes.
- SHA-256: `48dd602c01a56a80bba7d365d6d7d4fd42e62791ef85bc7c395bb6735eea44f1`.
- Internal prefix: `gp-cloud-signing-candidate-20261114/`.
- Proposed normalized name on the VM: `gp-cloud-signed-candidate.zip`.

Chat attachment upload is not Cloud Shell upload or VM transfer. Use the same
verified ZIP file, confirm its outer digest in Cloud Shell, transfer through IAP,
and confirm that digest on the VM. Do not require the operator to download the
TAR again merely to change the transport format.

The operator subsequently returned both successful ZIP checksum checks and
`TRANSFER_COMPLETE`: the ZIP reached the VM as `~/gp-cloud-signed-candidate.zip`
through IAP. This confirms transport of the previously inspected wrapper, not
target signature verification or application activation.

### Target signature verification and staging

`scripts/cloud/stage-pilot-release.py` is an operator-admitted first-install
helper, not another publisher authority. It embeds the existing product
signature verifier verbatim, with a drift test, and the independently pinned
public-key registry. It does not load trust from the ZIP.

The helper takes a private snapshot, checks the exact outer size/hash, verifies
the pinned manifest and HSM signature, checks the exact ZIP inventory and file
hashes, and writes only regular release files into a new root-owned directory:
`/srv/guardian-posse/cloud-releases/` followed by the full manifest digest.
The application tarballs remain compressed and unexecuted. Staging is serialized,
existing releases are never replaced, and invalid input is cleaned up.

Eighteen local tests passed, including real P-256 fixture signatures, signature
and payload tampering, wrong pins, revocation, duplicate/traversing/link entries,
missing files, symlink input, unsafe permissions, no-overwrite behavior, and
rejection of inherited Node preload settings. The operator command uses isolated
Python mode; the verifier receives a minimal environment.
A separate local rehearsal with the operator's exact ZIP verified 16 files and
11 components. Neither is target evidence.

The staging helper's SHA-256 is:
`a8b787c42b58df3afc03fc46a183569b6bb9413d76c72e7e145cc0f1a9bb44b3`.
This checksum detects helper corruption; it is not a publisher signature.

The actual chat-delivered compressed block was truncated despite a correct local
generated wrapper. The operator returned `gzip` EOF before the decoded helper
could execute. Do not repeat encoded-code delivery or treat that attempt as
target staging evidence.

Instead, download the readable `scripts/cloud/stage-pilot-release.py` from the
workspace Files tool and upload that small file to Cloud Shell home using the
working Editor upload route. `scripts/cloud/run-pilot-stage-from-cloudshell.sh`
reads the helper once, checks its exact digest, then sends those same bytes
through IAP to isolated root Python on the VM. The existing ZIP stays in place.
The short launcher is tested without cloud access for exact-byte delivery and
refusal of missing/truncated helpers.

The helper only reports `PILOT_RELEASE_STAGED_NOT_ACTIVATED`; it neither installs
a permanent pre-start gate nor creates credentials/schema, starts services,
opens ports, or admits live data. Those deployment gates remain outstanding.

The operator then returned `release signature verified` and
`PILOT_RELEASE_STAGED_NOT_ACTIVATED` from the VM with the expected full-digest
directory, `filesVerified: 16`, `components: 11` and `applicationStarted: false`.
Target staging is now witnessed by operator-returned output. Do not rerun the
stager or overwrite the existing directory.

### Before activating the signed runtime

Inspection of the signed API entrypoint, not only the current workspace source,
found automatic startup of recruiting, mail, regulatory, and relay schedulers.
The governed-training worker has an explicit opt-in; those scheduler calls do
not share that gate.
Absent integration credentials are not a network-enforcement boundary.

`scripts/cloud/check-pilot-egress.sh` prepares a transient, dynamic-user systemd
probe using `IPAddressDeny=any`, loopback allowance, and Unix/IPv4-only address
families. It requires a successful TCP connection to local PostgreSQL, explicit
EPERM/EACCES denial for a zero-payload IPv4 UDP send to an RFC 5737 test address,
and inability to open an IPv6 socket. The send probes address-level enforcement
without relying on TCP retransmission behavior. A timeout or absent route never
counts as a pass. Its runtime is capped at 20 seconds. The unit is collected
afterwards and neither executes the application nor
modifies database contents or persistent service configuration.

The first target probe returned `Finished with result: timeout` after 20.202
seconds with no printed test markers. This is NOT_READY, not evidence of either
successful filtering or a particular failure cause. The application remains
stopped. No result for the individual network checks was observed.

The diagnostic version keeps the same restrictions, logs startup/phase markers
to the journal instead of SSH-attached pipes, uses direct numeric IPv4 sockets,
and adds an eight-second Python traceback watchdog. It limits exec startup to
ten seconds, retains the twenty-second runtime cap, prints the selected unit's
journal even on failure, and preserves the failed exit status.

The operator returned a second timeout: `start operation timed out` with
Type=exec and no `PROBE_PYTHON_STARTED` marker. This points to pre-execution
service setup, not a demonstrated network-policy failure. Stop rerunning the
same network check without narrowing the startup problem.

`scripts/cloud/diagnose-pilot-service-startup.sh` compares bounded `/usr/bin/true`
controls: minimal, dynamic-user-only, full dynamic-user sandbox, and the same
sandbox under local numeric UID/GID 65534 if those are present in the local
account files. It reads only the account-lookup configuration and service
diagnostics, inspects a stalled process's wait channel, and changes no persistent
accounts or service configuration. The minimal controls deliberately vary
sandbox properties but never execute application code or perform networking.
Every service exit is reported independently; overall diagnostic completion is
not a network-enforcement verdict.

The operator returned successful minimal, dynamic-user-only and local-UID full
sandbox controls. Only the dynamic-user full sandbox timed out before execution;
its sampled wait channel was `do_sys_poll`. This narrows the failure to an
interaction, not DynamicUser alone, and does not identify NSS or any particular
restriction as the cause. The script's `split` mode now compares DynamicUser with
only the IP deny/allow policy against DynamicUser with the remaining restrictions.
Both controls still execute only `/usr/bin/true`; neither tests network enforcement
nor changes permanent configuration.

The operator returned a pre-execution timeout for `dynamic-ip-policy` and success
for `dynamic-other-restrictions` (107 ms runtime). This isolates the observed
startup failure to DynamicUser combined with the IP deny/allow settings, not the
other explicitly tested restrictions. It does not establish the underlying
cause or an enforcement verdict. The next diagnostic retains the complete
sandbox and probes networking under the existing local numeric UID/GID 65534,
whose full-sandbox startup already passed. That identity is a transient
diagnostic control only, not the chosen production application account.

The same attachment included output from a separate network helper reporting
`blocked` during read-only preflight because a proposed egress CIDR overlapped an
existing subnet, with `completed_steps: []`. That report does not justify changing
CIDRs or rerunning the helper. Its contents and actual resource state have not
been independently inspected here; preserve the existing pilot network.

A later operator attachment superseded that helper's blocked-only status: it
reported an applied cross-project network, subnet and bidirectional peering
between `cpwe-ai-pcaas` and this pilot, plus a VM target tag and ingress rule
allowing TCP 5432 from `10.91.0.0/26` to `10.90.0.2/32`. Both peerings were reported
ACTIVE; database connectivity and application readiness were explicitly untested.
This conflicts with the approved single-project scope. Do not treat it as approved
expansion, rerun the helper, change PostgreSQL's loopback listener, or automatically
delete the reported resources. First obtain read-only pilot-side peering,
firewall and VM-tag readback and review the discrepancy with the operator.
This attachment repeated the original four startup-control results, not the new
split controls; no new startup or isolation qualification follows from it.

Subsequent operator-supplied pilot-side readback confirmed ACTIVE cross-project
peering, the enabled ingress rule and its attached VM tag, with no external VM IP
shown. The operator explicitly approved disabling only `gp-postgres-from-run`
and returned successful update/readback with `disabled: true`. Peering and tags
remain; rule disablement does not prove complete network isolation. No change
to the last-verified loopback-only PostgreSQL listener was requested.

The operator subsequently returned exit code 0 and all three required markers
from the full-sandbox local-UID probe: PostgreSQL loopback connection allowed,
external IPv4 UDP send explicitly denied by policy, and IPv6 socket unavailable.
The transient unit reported successful completion in 48 ms. This is
operator-witnessed qualification of those tested restrictions under local
UID/GID 65534, not a DynamicUser fix or approval to run the application as that
shared account. The application remains stopped. A dedicated non-login service
account must be qualified separately before permanent service admission.
`scripts/cloud/check-pilot-egress.sh --prepare-dedicated-account` now prepares
`gp-cloud-runtime` as a locked system account with a dedicated group,
`/usr/sbin/nologin`, no created home and no extra local group memberships.
It refuses conflicting configurations instead of modifying them, serializes
preparation, rechecks local identity properties and uses the resulting numeric
UID/GID with an empty supplementary-group setting for the unchanged full sandbox.
The mode creates only the account/group when absent, not a permanent application
service. If a later check fails, the account remains for review; there is no
automatic account deletion. Eight account fixtures and nine network-probe
fixtures passed locally.

The operator returned `DEDICATED_ACCOUNT_CHECKED`, numeric UID 999 / GID 994,
exit code 0, all three network markers and
`DEDICATED_ACCOUNT_TRANSIENT_PROBE_PASSED` from the dedicated-account unit.
Its reported runtime was 51 ms. The dedicated identity's temporary sandbox is
therefore qualified for those specific checks by operator-returned evidence.
The permanent application service has not been installed or started.

Local read-only inventory of the exact pinned manifest and hash-matched payloads
found 40,282 API regular files, 5,475 API directories and 1,550 API symlinks;
the ten web payloads contained no links. The API includes the native Sharp module.
This inventory opened archives without extraction or application execution.
The API's relative dependency links must be preserved by a safe extractor;
rejecting all links would break this signed runtime. Inventory-level lexical
checks are not complete symlink-chain validation or target extraction evidence.
The successful probe does not establish that the eventual API service has
these restrictions installed or that background timers are disabled. Permanent
pre-start verification, credentials/schema, authentication, compatible native
modules, routing, restart/restore, and whole-application acceptance remain open.
The signed runtime contains a native Sharp module; Node 24 target compatibility
is not established by its successful Node 20 build.

### Durable offline signature verifier — installed, service wiring pending

`scripts/cloud/verify-pilot-release.py` embeds the already approved public
publisher key, SPKI fingerprint and exact manifest digest independently of the
release. Its cryptographic verifier matches the existing product verifier
verbatim. It does not contact KMS, read a private key, or re-sign anything.
The static approved key pin is not a live revocation-status check.

The installed CLI takes no path or trust arguments and requires root on
`gp-cloud-pilot-1` with the data volume mounted. It checks root ownership,
non-writable-by-group/other ancestors, no symlinks or hardlinked release files,
the existing P-256 signature, all listed hashes and sizes, exact inventory and
file stability across verification. Temporary verifier metadata is kept under
the trusted `/run` directory, not an inherited `TMPDIR`; Node receives a minimal
environment with no inherited preload options. Only the embedded signature
verifier runs; application archives stay compressed.

`scripts/cloud/run-pilot-signature-install-from-cloudshell.sh` reads one uploaded
helper into memory, verifies its exact SHA-256, and streams those same bytes
through IAP to isolated root Python in `creatorvault-467515`. The helper is
operator-admitted installation tooling, not a new publisher-signed release.
Its checksum is a transport-integrity check, not another signature authority.
Download `scripts/cloud/verify-pilot-release.py` from workspace Files and upload
it to Cloud Shell home through the working Editor route; the existing ZIP and
staged release must not be transferred or staged again.

Installation first verifies the existing release, then installs read-only bytes
at `/usr/local/libexec/guardian-posse-cloud/verify-pilot-release.py` without
overwriting a different existing file. Exact-file retries are idempotent.
It runs the installed file in a fresh isolated Python process before reporting
`PILOT_SIGNATURE_VERIFIER_INSTALLED_NOT_WIRED`. If a later check fails, installed
tooling is preserved for review, not automatically removed.

Twenty-two verifier/installation fixtures and four exact-launcher tests passed
locally. A separate local rehearsal reverified the real publisher signature,
16 files and 11 components; it did not qualify VM ownership or permissions.
The operator subsequently returned a successful helper checksum and
`PILOT_SIGNATURE_VERIFIER_INSTALLED_NOT_WIRED` from the VM. The installed verifier
rechecked the pinned publisher signature, all 16 files and 11 components.
Its reported path is `/usr/local/libexec/guardian-posse-cloud/verify-pilot-release.py`
and its SHA-256 is
`accf2049200ff20175f37000e048ba39343b37aab7cd0f22ac66e1dd9acedd5b`.
The output explicitly retained `applicationStarted: false`,
`extractedRuntimeVerified: false` and `serviceGateWired: false`.
This is operator-returned installation and installed-copy verification evidence;
do not reinstall merely to repeat an already successful check.

This is durable verification of signed **archives**, not extracted executable
bytes. No application service or `ExecStartPre` is installed or enabled here.
The eventual pre-start admission must also bind the safely extracted runtime to
the signed payloads; invoking this archive-only check alone would be incomplete.
Application startup, safe extraction, native-module compatibility and all other
acceptance gates remain outstanding.

### Extracted-runtime binding — verified on target, not activated

`scripts/cloud/bind-pilot-runtime.py` first checks the installed archive verifier
against its independent SHA-256 pin, then uses it to authenticate the original
publisher signature and archive inventory. It never imports application code.
The existing signature verifier and staged release remain unchanged.

The binding helper derives a complete typed file/directory/link plan from each
hash-checked archive. It bounds member counts and sizes; rejects traversal,
duplicates, hardlinks, special devices, sparse entries and special permission
bits; and disallows writing through link or file parents. Relative symlinks are
resolved through the complete planned link graph, with dangling, escaping and
cyclic targets rejected. It creates real directories and regular files first,
then internal links, without calling `tar.extractall`.

New output is staged privately under `/srv/guardian-posse/cloud-runtimes/`, checked
against the derived plans, then published at that directory plus the pinned
manifest digest using Linux no-replace rename. Files become root-owned
read-only (0444, or 0555 where the archive has executable bits); directories
become 0555. This intentionally normalizes write permissions and ownership,
without modifying file contents or relative link targets. Application write
paths must be configured separately outside this tree.

The local `runtime-binding.json` index is derived metadata, not a new signature
authority. Every installed verifier invocation authenticates the signed archives
again and reconstructs expected file hashes, sizes, executable flags, paths and
link targets; it does not trust the saved index to declare itself correct.
Extra files, missing files, writable or incorrectly owned entries, hardlinks,
changed contents and changed links all fail verification.

The helper installs its own read-only verification command outside the runtime,
then checks the published tree using that installed command in a fresh isolated
Python process. Expected target success is `PILOT_RUNTIME_BOUND_NOT_ACTIVATED`
with `extractedRuntimeVerified: true`, `applicationStarted: false` and
`serviceGateWired: false`. It creates no service, database credential/schema,
firewall change or external integration activity.

Existing runtime directories are verified, never overwritten or repaired.
Ordinary failed preparations clean up only their newly created private stage.
A process kill or host crash can leave an orphan stage or a published tree that
fails rechecking; neither is permission to activate or silently repair it.
No crash-durability, recovery or power-loss acceptance is claimed.
An installed-copy verification failure preserves published output for review.

Thirty-one engine, signed-fixture and installation tests plus four exact
launcher tests passed locally. A full local rehearsal authenticated and bound
the real 11-component release: 41,123 regular files and 1,550 internal symlinks.
A deliberate change to the extracted API entrypoint was rejected. That rehearsal
took about 113 seconds before the additional tamper/cleanup steps; its outer
120-second command limit expired during cleanup after success and tamper
rejection had printed. Remaining rehearsal files were subsequently removed.
This is local evidence, not VM ownership, compatibility or startup evidence.

Download `scripts/cloud/bind-pilot-runtime.py` from workspace Files and upload it
to Cloud Shell home using the working Editor route. The checksum-checked
launcher is `scripts/cloud/run-pilot-binding-from-cloudshell.sh`; it targets
only `creatorvault-467515` and allows up to 15 minutes for preparation and the
fresh installed-copy check. Progress phases go to stderr. Verification timings
are reported for later service-timeout planning, not as a worst-case guarantee.
Do not re-upload the ZIP or rerun staging/signature installation.
The initial handoff required operator readback and did not authorize application startup.

The first operator binding attempt verified the helper checksum but stopped
at `unsafe trusted path: /run/lock`, before archive planning, extraction,
lock-file creation or binding-verifier installation. A system-wide lock directory
can intentionally be shared/sticky; requiring that shared directory to satisfy
the private trusted-path rule was an installer assumption error. Do not chmod
or replace `/run/lock`. The corrected helper creates or rechecks its own
root-owned 0700 directory `/run/guardian-posse-cloud` under the already trusted
`/run`, and places `binding.lock` there. Existing conflicting private-directory
settings are rejected, not changed. Regression fixtures cover a shared 1777
lock directory, idempotent private creation, unsafe parents and conflicting
file/symlink/directory entries. Corrected-helper execution was required for acceptance.

The operator's subsequent checksum readback identified the exact original
binding helper still in Cloud Shell home; the corrected launcher safely refused
it without contacting the VM. `scripts/cloud/upgrade-pilot-binding-from-cloudshell.sh`
now offers a readable, checksum-guarded alternative to another upload. It
recognizes only the exact original or corrected helper, applies the narrow
private-lock change when needed, verifies that the result is byte-identical to
the corrected workspace helper, atomically updates the Cloud Shell copy and
streams those verified bytes to the approved VM. Unknown inputs are neither
modified nor sent. Four exact-upgrade tests passed locally. No target upgrade
or successful runtime binding is inferred from those tests.

The operator subsequently returned `Corrected binding helper checksum: OK`,
all three binding phases and `PILOT_RUNTIME_BOUND_NOT_ACTIVATED`.
The fresh installed binding verifier authenticated the publisher signature and
verified 11 components, 41,123 regular files and 1,550 symlinks at
`/srv/guardian-posse/cloud-runtimes/` plus the full pinned manifest digest.
It reported `extractedRuntimeVerified: true`, `applicationStarted: false`
and `serviceGateWired: false`. The installed binding verifier's SHA-256 is
`1580ae556161c1c973eccb072cafc1a8d4d4283d9ad63afc59da7dd0f0cc3be7`.
Verification took 12.465 seconds and installation took 38.931 seconds in this
observation; these are not worst-case bounds or startup acceptance results.
Do not repeat binding merely to reconfirm this successful output.
At that binding-only stage, permanent service-startup enforcement, native
compatibility, authentication, application schema and whole-application
acceptance remained outstanding. Service-control qualification is recorded below.

### Service startup enforcement — operator-reported VM controls passed, API not activated

`scripts/cloud/connect-pilot-startup.py` installs the root-owned, read-only
`gp-cloud-pilot-api.service` definition and its independent pre-start helper.
It authenticates the installed binding verifier against its pinned hash, then
invokes the verifier in a fresh isolated interpreter before touching the unit.
The dedicated local account must still match qualified UID 999 / GID 994, have
a locked password, no login shell and no extra local groups. No accounts are
created or modified.

The real API unit uses the qualified static identity and full IP/family,
filesystem, home, temporary-directory and no-new-privileges restrictions.
Its first `ExecStartPre` runs the pinned binding check as root, using systemd's
`+` command prefix so the root-owned archive/tree can be verified and private
metadata written under `/run`. The application command remains unprivileged.
A second root pre-start command always returns exit status 78 and
`PILOT_ACTIVATION_BLOCKED`: native-runtime, authentication and application
database qualification are not complete. No file, environment variable or
CLI flag bypasses this barrier. Future activation requires a separately
qualified, explicitly admitted promotion, not simply enabling the unit.

The application command is the exact installed Node binary and bound
`api-server/dist/index.mjs`; that command is never executed by the installer.
The service stays disabled/inactive with restart disabled. Its 300-second
start timeout allows margin above the measured binding check but is not a
worst-case execution claim. No database environment file or credential is
created and no application state directory is opened for writing.

The installer uses the existing private root-only lock directory, refuses
unknown existing helper/unit files and does not stop or modify a running
or enabled API unit. Identical disabled/inactive installations are rechecked.
It validates the unit files with the target's `systemd-analyze verify`,
reloads systemd configuration, then checks the loaded source, absence of
drop-ins, both non-ignored pre-start commands, numeric identity, network
deny/allow sets, address families, filesystem restrictions and timeout.

Two uniquely named runtime control units mirror the service's pre-start
commands and restrictions, but execute only `/usr/bin/echo` as oneshot
controls. One must finish binding verification and reach harmless ExecStart.
The second must finish binding verification, hit the activation barrier,
return failure and retain a zero main-start timestamp with no ExecStart
marker. This is service-manager control evidence, not API startup acceptance.
Only those control units are started/stopped or reset; their files are cleaned
up afterwards and systemd configuration reloaded. No enable/start/restart/stop
is issued against the real API service. Permanent files stay for review if
later qualification fails; an interruption can leave inert control units
requiring scoped review.

Expected output is `PILOT_STARTUP_ENFORCEMENT_INSTALLED_NOT_ACTIVATED`,
`serviceGateWired: true`, `serviceEnabled: false`, `activationBlocked: true`
and `applicationStarted: false`, with both harmless controls passed.
Thirty-six policy, raw-readback, bounded-repair and installation fixtures plus
four exact-launcher tests passed locally. The workspace cannot run a real
systemd manager, so these are not VM control-unit results.

The operator's initial attempt installed the permanent helper and unit, passed
the initial independent binding check and target unit syntax check, then failed
during loaded-property readback before either control was started. A read-only
operator check subsequently showed both ordered pre-start commands, each
non-ignored and privileged, with zero PIDs/no execution timestamps. It also
showed the expected unit fragment, no drop-ins and an inactive API. This did
not yet prove the two controls or application startup acceptance.

The failure was in the installer parser: systemd emits one `ExecStartPre=`
row per command, and a dictionary comprehension had silently discarded all
but the last row. The corrected parser preserves repeated command rows in
order, rejects duplicate scalar properties and explicitly requests empty
properties. If the API's `UnitFileState` is absent, it must independently
obtain `disabled` with the expected exit status from `systemctl is-enabled`;
absence is never taken to mean disabled.

The corrected helper permits one tightly bounded predecessor replacement:
only the previously admitted startup helper with SHA-256
`424b4b846407637fa8c2605edb1a52f7309a6d805f635e96aff1efa790691f40`
may be upgraded. Its root-owned bytes are reread and retained in a read-only
`.previous-<old-sha256>` sibling, and the new helper is published through the
existing trusted publisher into a unique sibling before atomic replacement
and directory fsync. The identical unit and disabled/inactive loaded service
are rechecked before replacement. Failed pre-replacement checks retain the
old helper and remove the candidate; unrelated source/backup files are never
overwritten. A failure after replacement can leave the corrected helper
installed, but cannot enable or start the API. The archive verifier, binding
verifier, signed payloads, database and API unit bytes are not changed.

The subsequent operator-supplied VM result reported
`PILOT_STARTUP_ENFORCEMENT_INSTALLED_NOT_ACTIVATED`, with
`knownPreviousHelperRepaired: true`, both `bindingSuccessControlPassed` and
`activationDenialControlPassed` true, and `serviceGateWired: true`.
The reported installed helper SHA-256 was
`10a79c89b3767130094f2820b35e909716070e3139f03e63582ea90b62aa874c`,
matching the independently checked launcher pin.
The final service state was `inactive`, with `serviceEnabled: false`,
`applicationStarted: false` and `activationBlocked: true`.
This completes the scoped service-startup connection and harmless-control
qualification, based on operator output rather than direct workspace access.
At that milestone, native Node/Sharp compatibility, authentication, application
schema and actual application/whole-platform acceptance remained unqualified.
The subsequent scoped native result is recorded below; neither control result
authorizes enabling/starting the API or admitting live data.

Download `scripts/cloud/connect-pilot-startup.py` from workspace Files and
upload that single readable helper to Cloud Shell home. The checksum-checked
launcher is `scripts/cloud/run-pilot-startup-from-cloudshell.sh`. It targets
only `creatorvault-467515`, leaves signed payloads/verifiers unchanged and
allows up to 20 minutes for bounded checks and control cleanup.

### Node/Sharp synthetic native compatibility — operator-reported VM check passed

`scripts/cloud/check-pilot-native-compatibility.py` is a separate readable,
operator-admitted diagnostic, not an API entrypoint or an activation mechanism.
Its launcher is `scripts/cloud/run-pilot-native-from-cloudshell.sh`.
Upload only the Python helper to Cloud Shell home. The launcher accepts only
the exact checksum-matching bytes among up to 32 matching home-directory
filenames, including numbered upload copies. It streams those bytes through
IAP only to `creatorvault-467515` / `us-central1-a` / `gp-cloud-pilot-1`;
it does not install packages, rebuild, re-sign, restage or alter the API unit.

The helper independently pins the already qualified startup-control source,
which pins the binding verifier and archive verifier. It validates the locked
runtime account, takes the existing private startup lock, and requires the
real API unit to remain disabled/inactive with its complete qualified policy.
The observed root-owned Node executable digest is read before and after the
probe; it is reported as an observation, not as a publisher signature or an
independently authorized new runtime identity.

A uniquely named temporary oneshot control is derived from the qualified
harmless binding-control template, changing only its ExecStart from echo to
the installed Node binary and a root-owned read-only diagnostic script.
The control retains UID 999 / GID 994, no extra groups, all prior sandbox/IP
restrictions and the privileged binding-verification pre-start command.
The diagnostic-only control does not carry the API activation-denial command;
the real API unit retains that command unchanged. The loaded temporary unit
must match the qualified restrictions and exact diagnostic command before
it is started. No API enable/start/restart/stop is issued.

The JavaScript asserts the target Node version, Linux/x64 platform, executable,
working directory and runtime identity. It resolves Sharp from the bound API
component without importing `dist/index.mjs`, requires Sharp's resolved code
and loaded native-addon paths to stay within that component, then performs
an in-memory 2x2 RGBA PNG roundtrip with exact pixel equality and a 1x1 resize.
It reports actual Node ABI/N-API, Sharp and libvips versions. No customer
image, network request, database access, credential file or application
scheduler is used. A 30-second JavaScript deadline and existing bounded unit
start/stop limits apply; this is not a worst-case timing qualification.

The helper requires both successful systemd execution and a fresh binding
marker plus exactly one validated native-result record. It stops/removes only
its own temporary unit and script, then rechecks the Node digest, complete
extracted binding and inactive/disabled API. Modified cleanup files are
preserved rather than blindly deleted; interruption can leave scoped
diagnostic artifacts for review.

Expected success is `PILOT_NODE_SHARP_SYNTHETIC_PASSED_NOT_ACTIVATED`,
with `bindingReverifiedAfterProbe: true`, `temporaryControlCleaned: true`,
`serviceEnabled: false`, `applicationStarted: false`, and
`activationBlocked: true`. Twenty-six local tests exercise policy/report rejection,
cleanup, launcher selection and the exact image-operation sequence with the
workspace's Sharp library. They do not establish Node 24 compatibility on the
VM; the workspace uses Node 20. Authentication, application schema, other
application behaviors and live-data admission remain outside this probe.

The operator subsequently supplied a VM report with status
`PILOT_NODE_SHARP_SYNTHETIC_PASSED_NOT_ACTIVATED`. Local validation of the
supplied report confirmed its helper hash, generated script hash, manifest
binding and strict result fields against the prepared control code. This is
validation of operator-supplied evidence, not direct workspace access to the VM.
The result reported Linux/x64, Node `v24.22.3` (module ABI `137`, N-API `10`),
Sharp `0.35.5` and libvips `8.18.7`, executing as UID `999` / GID `994`.
The resolved Sharp entry and loaded native addon were within the signed API
component. The exact-pixel PNG roundtrip and resize both passed.

The reported helper SHA-256 was
`cef3d2b482f08d0546ebc9810426f5b2052f0581195efe2cfbea1db03b27127c`;
the generated diagnostic script SHA-256 was
`b72d46f0e13cb59162c57440dd122f5997e231bbca1035a86f3abd9731f9289e`.
The observed Node executable digest was
`a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01`;
it remains an observed digest, not a new independent signing authority.
Binding re-verification and temporary-control cleanup were reported true.
The service remained disabled, the application had not started, and activation
remained blocked. This completes the scoped Node/Sharp synthetic compatibility
check only; authentication, schema and actual application acceptance still
require separate qualification.

### Authentication/database configuration — target draft validated, nothing applied

The scoped preparation contract and read-only target preflight are documented
in [PILOT_APPLICATION_CONFIGURATION.md](PILOT_APPLICATION_CONFIGURATION.md).
This creates no credentials, users, schema, environment file or service
configuration. Authentication mode is not selected, workspace Clerk keys are
not copied, and outbound policy and API activation remain unchanged.
The operator's target report matched the preparation helper and draft contract:
PostgreSQL 15.20 retained the expected loopback/checksum/SCRAM foundation,
the proposed database and roles were absent, and no scoped metadata-review
flags were raised. This is not schema, sign-in or application acceptance.
The [signed-release readiness review](PILOT_SIGNED_RELEASE_READINESS_REVIEW.md)
statically inventories the authenticated API's identity paths, startup schema
work and schedulers; it does not activate the VM service.

Cloud Build is not needed for archive delivery and remains excluded. These
observations are operator-supplied provider output rather than direct
workspace-authenticated queries.

Foundation implementation: `scripts/cloud/provision-pilot-foundation.sh`.
It requires `--apply`, refuses existing pilot-prefixed resources, stops on
permission failures, pins the resolved Debian image for creation, and never
grants IAM roles or automatically deletes partial resources. The command tests
use a simulated provider; they do not prove actual cloud creation or IAP access.

## Proposed acceptance topology

- Region: `us-central1`, subject to operator approval and capacity checks.
- One Linux x86-64 Compute Engine `e2-standard-2` VM, 2 vCPU / 8 GiB RAM.
- No external VM IP; private subnet and narrowly scoped firewall rules.
- Operator access using IAP and existing authorized identities. No public SSH,
  public application ports, downloaded service-account keys, or broad IAM grants.
  If required access is absent, stop and request a scoped decision.
- Public Cloud NAT for bounded installation/update egress; NAT is not an egress
  allowlist. Define and test actual outbound policy separately.
- Approximately 80 GiB total balanced persistent disk, with a separate data disk
  where practical. Do not attach or modify existing application/data disks.
- Native Node runtime, systemd services, nginx, and required PDF/OCR utilities.
  No dependency on development servers or Replit workspace proxying.
- API and all ten signed frontend payloads, preserving their manifest base paths.
- Fresh, local-only PostgreSQL database on this VM for synthetic acceptance.
  This is not approval to migrate or copy an existing database.
- Controlled backup storage, database dumps and an actual restore exercise.
  Disk snapshots alone are not proof of application-consistent recovery.
- No automatic external AI, recruiting, email, voice, payments or relay traffic.
  Inventory worker defaults and enforce disabled outbound effects before startup.

This single-VM design has a single failure domain. It has no production HA/SLA
claim and is not the final live-data database design. The initial operator-only
access path is not a public customer launch.

## Monthly planning estimate

Assumptions: approximately 730 running hours, one VM, one NAT IP, 80 GiB balanced
disk, small synthetic backups, low traffic, bounded log retention, no paid support
or commitments. USD estimates exclude taxes and currency conversion.

| Item | Planning allowance |
| --- | ---: |
| E2 VM compute | $50 |
| Balanced persistent disk | $8 |
| Public NAT hourly charge and one NAT IP, excluding traffic | $5 |
| Backup and release storage | $5 |
| Logging and network traffic contingency | $15 |
| Existing shared-HSM signing version and bounded operations | $3 |
| Remaining estimate contingency | $14 |
| Proposed monthly operating target | $100 |

Public NAT for one VM is not the flat 32-plus-VM gateway maximum: the current
published gateway rate is $0.0014 per VM-hour plus $0.005 per NAT-IP-hour,
plus $0.045/GiB processing and applicable data transfer charges.
Reconfirm regional VM pricing in the authenticated provider estimate before
creation; the $50 line is a planning allowance, not a locked provider quote.

Budget notifications at 50%, 80% and 100% are proposed, not configured.
Alerts are not spend caps. No destructive auto-shutdown or deletion is authorized.
Stop before provisioning if the reviewed estimate exceeds the approved amount.
No managed Cloud SQL, load balancer, additional active signing versions,
additional VMs, committed-use contract, paid support, organization move or IAM
expansion is included.

## Execution gates

1. Scope, region and budget approval is recorded above. Freshly inspect
   enabled APIs, relevant existing names, networks, VMs/disks, identities,
   triggers and billing without treating denied/disabled inventories as empty.
2. Review exact source/build observations, missing runtime assets, compatible
   Node/native dependencies, production authentication configuration and schema
   bootstrap against an empty database. Do not change signed candidate bytes.
   Fixes requiring changed payloads require a new candidate and signature.
3. Prepare and test a safe installer, independent pre-start signature verifier,
   route configuration and bounded worker settings before running the workload.
   Archive checksums alone do not establish safe extraction.
4. Present exact proposed resource names and changes, then provision only
   approved resources through the operator's stable Cloud Shell session.
   Stop on collisions or missing permissions; never replace existing resources.
5. Verify the external trust pin, signature, listed files and safe extraction
   before execution. Keep publisher trust outside application-controlled storage.
6. Exercise login, tenant boundaries, all selected routes/assets, synthetic
   save/reload, subprocess/PDF utilities and controlled integration failures.
7. Demonstrate restart, tamper rejection, backup restoration and rollback.
   Capture real results rather than prefilled acceptance claims.
8. Separately review final service boundary, managed-data/HA requirements,
   responsibilities, production domain/TLS and explicit live-data admission.

The current signed manifest remains
`2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c`.
Signing succeeded; production qualification and deployment admission remain open.
Do not flip the preparation profile's live-data flags to bypass these gates.

## Compliance boundary

Use of Google services does not authorize the GP application or establish an
approved FedRAMP boundary. The last observed project parent was No organization.
Assess the exact current service scope and organizational prerequisites before
real-data admission; do not move the project or infer a compliant folder exists.
Google currently lists the FedRAMP Moderate Assured Workloads offering in its
free service tier, but service usage still costs money. Higher control packages
can carry premiums and require separate approval.

## Provider references

- https://cloud.google.com/products/compute/pricing/general-purpose
- https://cloud.google.com/compute/disks-image-pricing
- https://cloud.google.com/nat/pricing
- https://cloud.google.com/assured-workloads/pricing
- https://docs.cloud.google.com/assured-workloads/docs/overview
