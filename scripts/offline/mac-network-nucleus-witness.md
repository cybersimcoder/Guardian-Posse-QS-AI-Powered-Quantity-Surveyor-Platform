# Mac Hub: witness the Network → Nucleus observation path

## Scope and current acceptance

Run this only on the installed Apple Silicon Mac Hub, as its normal logged-in
installation operator, from a checkout containing this source change.
The cloud workspace cannot witness your Mac. Source tests use synthetic inputs
and are not installed-hardware acceptance.

This one-shot explicitly creates one local network observation, compresses it
with the API-host NC2-LZ77 codec, retains its encrypted artifact and owner-bound
audit manifest, reloads the retained history, downloads the verified NC2 payload,
and independently decodes and hashes the restored bytes. It also reads the exact
local encrypted artifact (not its key) and checks its retained size and hash.

It makes **no router, firewall, Pi, field-service, codebook or scanning changes**.
It does not restart or reinstall the working Hub. It does create local evidence
files and a local audit record. A missing local-operator session or unavailable
path is a failure, never permission to bypass authentication.

## Mac-only command

### First verify that the Mac checkout contains the required source

New workspace files are not automatically installed on the Mac. From the
existing checkout root, this standalone shell check reads source-file metadata
only. It does not use pnpm, Node, application code, credentials or the network:

```sh
if [ ! -d artifacts/api-server ]; then
  printf '%s\n' 'STOP: run this source check from the existing checkout root'
else
  for file in \
    src/services/networkNucleusWitness.ts \
    src/services/networkNucleusEvidence.ts \
    src/services/networkNucleusCustody.ts \
    src/routes/network-nucleus.ts
  do
    if [ -f "artifacts/api-server/$file" ]; then
      printf 'PRESENT %s\n' "$file"
    else
      printf 'MISSING %s\n' "$file"
    fi
  done
fi
```

If any required file is missing, stop before invoking the witness command.
Supply this metadata output for a reviewed source handoff. Do not copy just the
witness helper and assume an older running API implements the new routes or
custody history. Source-file presence itself is not running-service acceptance.

Use the already qualified Node/pnpm toolchain (the native installation procedure
qualifies pnpm 10.26.1). Do not install packages, pull over
a dirty checkout, change keys or replace the running installation for this check.
The installed API must contain the Network → Nucleus routes and use its existing
native local-operator configuration.

Choose the actual Hub API/gateway port already in use. The following command uses
8080; if your existing Hub is on 18080, substitute that port. Never point it at a
cloud URL, LAN peer or another operator's Hub:

```sh
pnpm --filter @workspace/api-server exec tsx src/services/networkNucleusWitness.ts \
  --hub-url http://127.0.0.1:8080 --confirm-read-only \
  > mac-network-nucleus-witness.json
```

Do not run as root or with sudo. The Node runtime must be native Darwin/ARM64 and
at least Node 22 (this is a script minimum, not a replacement qualification).
The configured installation remains the authority for the Node/pnpm pair.

## What to retain and share

Successful output says `LOCAL_MAC_OBSERVATION_PATH_CHECKED`, with the retained
record ID, hashed owner scope, input/compressed/artifact hashes and actual byte
counts. Keep or share this JSON output: it contains no token, raw observation,
LAN IP inventory, owner email or custody key.

The command redirects its result into `mac-network-nucleus-witness.json` in the
folder where you ran it. Terminal warnings are not that result. Inspect or upload
the JSON file before repeating a capture:

```sh
cat mac-network-nucleus-witness.json
```

If pnpm warns that it ignores the `pnpm` field in `package.json`, record
`pnpm --version` and `node --version`. Do not remove dependency overrides, install
packages or upgrade the working toolchain just to silence the warning. A different
pnpm configuration policy may affect installations; the warning alone does not
establish whether this read-only witness command succeeded.

`NOT_WITNESSED`, a nonzero exit, HTML/sign-in response, missing history, mismatched
bytes, stale observation or `SYNTHETIC_OBSERVATION_PATH_CHECK` is **not** a live
Mac witness. Do not upload private `.env`, PEM, key files or raw network reports.

The Network → Nucleus and Evidence Collection Center pages also provide retained
readback under the same installed local operator. Readback and downloaded bytes
must agree after reloading the page; an endpoint health check alone is inadequate.

This witness remains **observation only**. Source signature is `NOT_PROVIDED`;
PCM acceptance is `NOT_ESTABLISHED`; production readiness remains false. It does
not prove LAN bandwidth savings or that native encoder/decoder field services
accepted the observation.

## Custody-key rotation without rewriting retained evidence

New captures retain their owner-derived custody key in the native evidence
directory's private `.custody-keys` history (directory 0700, keys 0600). A key ID
is bound into each new private audit manifest. New writes use the current Hub
session-derived key; historical keys restore older captures.

**Before rotating a pre-upgrade Hub session key**, load and verify existing
Network → Nucleus history while the original key is still available. Only a
fully verified legacy record may archive that original derived key. Legacy
manifests, artifact bytes and their hashes are not rewritten.

If the original key was already lost before historical material was retained,
this change cannot recover it. Restore approved original custody material from
the operator's existing protected backup; do not generate a replacement or
alter a manifest to make verification pass.

Keep encrypted artifacts, their unchanged database audit manifests **and**
private custody-key history together in the operator's protected backup and
restore process. Key history is sensitive decryption material, not public
evidence or a hardware signature. It is owner-only filesystem storage, not
Keychain protection or a confidentiality guarantee against an administrator.

Missing, altered, permissively readable or substituted historical keys fail
closed. Never delete retired keys while their evidence must remain readable.
The bounded ring supports 64 retained key generations per owner; reaching that
limit stops new generations rather than dropping historical material.

No real session key or installation was rotated by the cloud validation.
