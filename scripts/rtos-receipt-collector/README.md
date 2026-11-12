# Temporary workspace receipt-collector client

This is a development-workspace enrollment helper, not a Mac installer,
production collector, SSH client or receipt importer. It never changes the
tailnet policy or runs commands on the Mac.

## Boundaries

- Requires the previously approved, exact collector policy and the expected
  source node/address binding before creating credentials.
- Uses the API server package's existing Replit connectors SDK. No API token
  is read, copied or printed.
- Creates a single-use, one-hour enrollment key for an ephemeral node. It does
  not preauthorize a device or bypass the tailnet's device-approval setting.
- Passes the key through an anonymous pipe to `file:/dev/stdin`; never argv,
  environment variables or disk. Revokes the key after the enrollment attempt;
  a consumed key may already be absent.
- Verifies both local status/preferences and the provider's node/tag record.
  Enrollment failure attempts local logout before returning an error.
- Uses memory-only Tailscale state and a dedicated private local socket.
  Userspace networking is **not** process isolation from other workspace code
  running under the same operating-system account.
- Accepts no DNS changes, subnet routes or exit node; advertises no routes,
  runs no SSH server, and enables shields-up against incoming connections.

## Start and enroll

From the workspace root, create a private directory beneath the already
Git-ignored and publish-excluded `generated-artifacts/rtos-collector/`.
Start the following foreground daemon through a temporary background shell:

```sh
install -d -m 700 generated-artifacts/rtos-collector
timeout --signal=TERM --kill-after=5s 3600 tailscaled \
  --tun=userspace-networking \
  --state=mem: \
  --socket="$PWD/generated-artifacts/rtos-collector/tailscaled.sock" \
  --port=0 \
  --no-logs-no-support
```

Then invoke `temporary-client.mjs` with four non-secret arguments:

1. Absolute path to that socket.
2. A unique hostname beginning `gp-rtos-reader-`.
3. The approved Mac's Tailscale IPv4 address.
4. The independently confirmed Mac node ID.

Do not create a second daemon against an occupied socket. If status is already
`Running` or awaiting machine authorization, inspect the existing identity
rather than generating another credential.

The daemon stops at one hour, or sooner if the workspace stops. The enrollment
key's expiry is **not** the node's lifetime; the timeout and memory-only state
bound this development session. Tailscale's eventual cleanup of an offline
ephemeral device is separate from stopping local access.

## Stop early

Run `tailscale --socket=ABSOLUTE_SOCKET_PATH logout` against this dedicated
client, then stop its background shell. Confirm the process exited. This must
not target another Tailscale socket or the Mac's node. Local state is held only
in process memory; the empty/stale socket directory can be removed afterward.

Removing the provider's stale ephemeral inventory entry, if necessary, requires
checking that its node ID belongs to this temporary collector. Never remove a
device by a loosely matched display name.

## Verification

```sh
node --test scripts/rtos-receipt-collector/temporary-client.test.mjs
```

Policy tests and successful enrollment do not prove packet enforcement, SSH
authentication, permitted receipt paths, signature verification, project
ownership, live RTOS timing or collection. Those are separate acceptance steps.

## SSH preparation only

`prepare-ssh.mjs` takes the absolute Tailscale socket, a dedicated foreground
`ssh-agent` socket and a private output directory. Start the agent separately
with a one-hour process timeout. No shell environment export is needed: the
helper passes its socket only to its local subprocesses.

The helper derives the collector address from its running, tagged identity.
Node's standard crypto library generates an Ed25519 key in process memory and
loads it into standard OpenSSH's native agent through its local socket, with a
one-hour key-lifetime constraint. A local challenge/signature test verifies the
agent actually holds the key. No private-key file is created. The agent must be stopped when the
temporary collection session ends; other code under the same OS user can access
that local agent and it is not a separate security sandbox.

Only the public key and a **deny-all draft** are retained. The draft pins the
collector source address, uses `restrict` and forces `/usr/bin/false`. Do not
install either file yet. A working receipt-only command cannot be approved
before the actual receipt directory and Mac host key are independently checked.
Never replace the deny-all command with a login shell or disable host-key checks.

`mac-preflight.sh` is for the operator to run on the selected Mac. It reports
the local account, SSH **public** host-key fingerprint and metadata for at most
40 specifically named harness receipts in the known package/build locations
and current Hub directory. It does not read receipt contents, modify the Mac,
install keys, recurse through the home directory or prove receipt validity.
It is deliberately not a full installation or source-update command.

## Explicitly approved Mac host-key creation

`create-mac-host-key.sh` is a separate persistent host change, not enrollment
or collector access. Run it locally through sudo only after operator approval.
It checks the standard server configuration, including its includes, with
`sshd -G`; an unsupported or failed inspection stops without creating a key.
Custom host-key paths or agents also stop the operation. It creates only an
absent standard Ed25519 pair, publishes without overwriting existing paths,
and prints only the public fingerprint. It does not change server configuration,
install an authorized key, restart services or collect receipts.

Sandbox-fixture tests cover its guard and rollback behavior, including empty
host-key lists and option-name capitalization. Those tests
substitute filesystem paths and native commands; they do not qualify execution
on the operator's actual Mac.

The macOS OpenSSH 10.5 identity-row fixture uses the operator-reported option
capitalization and additional standard `ssh_host_mldsa44_ed25519_key` path.
Recognizing that path does not generate it or establish post-quantum SSH.
The creation scope remains the single approved Ed25519 pair.

## Separately authorized host-identity probe

`host-key-probe.mjs` takes the dedicated Tailscale socket, approved source IPv4,
independently obtained SHA256 host fingerprint, and a new public known-hosts
output path. Before running it, verify the current provider policy and exact
source-device binding. Permission for this probe is separate from enrollment,
key installation, authentication and receipt access.

It runs OpenSSH's unauthenticated Ed25519 key scanner through a temporary
loopback-only bridge. Only the first local connection can create a tailnet
connection, to the selected host's port 22. A 20-second overall deadline bounds
the bridge and scanner; there are no automatic retries. The tool saves the
public known-hosts line only after the fingerprint matches exactly, and refuses
to replace an existing output file.

A match establishes this observed host identity and successful access to port
22 at that moment. It does not test denied ports, log in, prove future
reachability, read a receipt, verify a receipt signature or authorize collection.

## Operator-reviewed receipt-only authorization

`prepare-receipt-installation.mjs SCOPE_JSON OUTPUT_FILE` performs only local
preparation. It requires the original running collector, its still-present
agent identity and the previously matched host pin. No new enrollment, SSH
login, Mac installation or receipt read occurs. The generated installer uses
the existing Mac Node runtime, runs as the intended non-root account, and is
for manual review/execution on that Mac.

The prepared rule is capped at ten minutes and at one minute before the
original collector's one-hour socket-creation-based operational deadline.
This is an operational bound, not clock attestation. The Mac independently
rejects an expired or implausibly future installation deadline.

The installer verifies the Mac's public host identity and the operator-reported
receipt size/mtime using metadata only. It appends one public key rule through
an owner-checked, non-symlink, non-hard-linked `authorized_keys` descriptor;
it does not replace existing keys or relax existing permissions.

For a renewed grant, carry the operator-confirmed full `expectedStamp`
(device, inode, size, mtimeNs and ctimeNs) into the scope. The installer checks
it before appending, so a replacement with the same size/coarse mtime does not
silently inherit the historical file's authorization. A new collector's exact
source address and the original Mac node ID belong in that scope as `sourceIp`
and `macNodeId`; a read must never reuse a previous collector's hardcoded binding.

The entire forced command occupies one authorized_keys line. OpenSSH `restrict`,
the exact collector source IP and UTC `expiry-time` bound the rule. The inline
Node exporter runs in a clean environment, accepts only
`gp-rtos-receipt-v1`, checks source/destination addresses and expiry again, and
opens only the approved file with `O_NOFOLLOW`. Its inode, device, size, mtime
and ctime must still match installation metadata before and after the bounded
read. Replacement or modification is a denial, not permission to read a new
receipt. Maximum content size is 64 KiB.

Installing this key grants a repeatable single-file export until its deadline;
it is not single-use. Preparing it is not installing it, and installation is
not approval to perform the first collection. Its expired public line remains
in authorized_keys until deliberately cleaned up. An export includes raw file
bytes and an unsigned SHA256 checksum, expressly `NOT_VERIFIED`: neither the
transport nor this checksum verifies receipt signatures, source/project
ownership, freshness or hardware timing.

## One explicitly approved read attempt

`read-receipt-once.mjs SCOPE_JSON EXPIRY_EPOCH_MS CLAIM_FILE` requires separate
permission for that attempt. It rechecks local identity, the prepared agent key,
provider policy/source binding and the verified host pin, then atomically creates
an attempt marker before starting SSH. Existing markers stop reuse, and failure
does not authorize a retry. No re-enrollment, password fallback, permission
change or automatic refresh is performed.

SSH uses only the prepared public-key identity, strict host-key pinning, no
forwarding, no interactive terminal and no connection multiplexing. Child
processes are placed in a dedicated group with a bounded deadline and cleanup.
The response is bounded, its declared byte count/checksum are checked, and
only a sanitized summary is emitted. Raw receipt bytes stay in process memory
and are not saved or imported into a project/database.

The current exporter's generic DENIED response does not identify which
restriction failed. It may occur before opening the file or after a local read
whose result was rejected. Do not claim a successful collection, infer a
particular cause or repeat the attempt from that message. A separately approved
metadata-only diagnostic can precede any new read authorization.

## Local metadata-only diagnostic

`receipt-metadata-diagnostic.mjs` exports a self-contained function for the
operator to run locally on the Mac. It reads the selected public authorized-key
rule and uses filesystem metadata only for the already approved receipt path.
It never executes the parsed exporter, opens the receipt, uses SSH, writes files
or renews the grant. Duplicate, changed-format or ambiguous key rules stop it.

The report compares the public rule's code, addresses and deadline with the
prepared scope, and each pinned file-identity field with current metadata.
Current expiry and the workspace's recorded attempt time are separately
reported: a later observation cannot establish the historical denial cause,
and neither clock is attested. Connection addresses are not retested.

### OpenSSH command quoting correction

OpenSSH's `opt_dequote` removes the backslash before a double quote only; it
does not collapse doubled backslashes. The earlier encoder incorrectly doubled
backslashes, and the earlier JavaScript test/diagnostic decoder incorrectly
collapsed them. In the actual parser this changes the exporter's whitespace
regex and denies even a matching connection. Earlier code-match reports made
with that decoder are not native-parser verification; plain file metadata
comparisons remain separate observations.

The corrected encoder escapes only double quotes. Installer tests compile the
upstream C parsing function in `fixtures/openssh-opt-dequote.c` and run the
decoded command through a real shell against synthetic files. A regression
reproduces the old denial despite matching command, peer and file inputs.
This qualifies parser/shell behavior locally, not a native Mac SSH installation.
The diagnostic now uses native-equivalent decoding and explicitly flags when
only the incorrect old decoder reports a code match.

Previously generated/pasted installers and diagnostics are historical outputs,
not updated by changes to these modules. Do not reuse them. No installed Mac rule,
receipt authorization, collector session or key lifetime is renewed by this fix.

```sh
node --test scripts/rtos-receipt-collector/receipt-metadata-diagnostic.test.mjs
```

## Operator-reviewed collector-key cleanup

`cleanup-collector-keys.mjs` exports a self-contained function for manual local
Mac execution. It identifies only the two separately reviewed Ed25519 public-key
blobs in actual key fields, never by comments or occurrences in command strings.
Unrelated entries retain their exact bytes, including CRLF/non-UTF8 data.
Duplicates and ambiguous target rules stop without replacing the file.

The function checks the Mac/account, file ownership/link/mode safety and uses a
cooperative lock; do not run another key editor concurrently. macOS ACL/extended
attribute inspectors run with a clean bounded environment. Custom ACLs or
unknown xattrs stop the operation. The known `com.apple.provenance` attribute is
allowed only with native macOS `cp -c -p -n` into a private staging directory and
local byte-for-byte attribute comparison before/after editing, before publication,
and after publication. Native copying alone is never assumed to preserve it.
Values remain on the Mac and are never reported. Inspectors/copy behavior are
stubbed in Linux fixtures, not Mac-qualified.

A complete private-mode local backup is fsynced before atomic replacement, and
the replacement preserves owner/group/mode. An observed concurrent change stops
publication. Noncooperating writers cannot be fully serialized by this lock.
Existing/stale locks require review, never automatic deletion. A post-commit
failure explicitly reports `cleanupCommitted`; never restore a backup blindly.
The backup retains original file contents only, not a complete metadata snapshot.
No network, SSH, receipt access, private-key access or service restart occurs.

```sh
node --test scripts/rtos-receipt-collector/cleanup-collector-keys.test.mjs
```

## Read-only historical signing-format inspection

`inspect-receipt-signing.mjs` is a self-contained function for separately
approved local Mac execution, not a collector or remote command. Pin the
previously observed host, account, exact file stamp, length and SHA256; changed
bytes or an unfamiliar schema stop inspection. It opens only the scoped receipt
and the standard public host-identity file, with no directory/key/sidecar search.
Raw receipt contents remain local; only fixed classifications and counts return.

The known harness format has HMAC-SHA-256 tags, not an asymmetric signature.
The inspector tests those tags using only the public all-zero demo constant.
Even all matching tags do not establish a trusted signer, independent execution,
chain continuity, authenticated summary/header fields or WCET. Nonmatching tags
do not prove tampering or use of a production key. No secret-key verification
or detached-signature inspection is performed. Do not use a release-signing
public key to pretend to verify these HMAC tags, and do not sign historical
bytes now as a substitute for contemporaneous execution evidence.

```sh
node --test scripts/rtos-receipt-collector/inspect-receipt-signing.test.mjs
```
