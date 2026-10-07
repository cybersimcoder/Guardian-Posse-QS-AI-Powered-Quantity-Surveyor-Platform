# Create and publish the Mac Hub codebook

**Current state:** creation/publication tools are built; no real Mac codebook has
been created, signed, remotely published or activated by the cloud workspace.
The operator clarified that there is not yet a published codebook to reuse.

Use a separately verified source staging copy and its matching built Nucleus SDK,
not an unreviewed rebuild over the working Mac installation. Preserve the existing
Clerk fix, signing identities, active codec files, service units and receipt stores.
The tools require Node 20+; use the Mac Hub's already qualified toolchain.
These commands do not need environment secrets.

## 1. Prepare on the MacBook Pro Hub

Confirm the preparation file and its matching SDK dependencies are actually
present on the Mac before using a relative command. Running from `~` does not
make workspace-only scripts available. For isolated source review when those
files have not been transferred, the self-contained
`docs/offline-edition/generated/MAC_HUB_CODEBOOK_SOURCE_HANDOFF.html` contains an
embedded exact-source ZIP, checksum verification and a fresh private-stage
command. This is unsigned operator-review source, not approved release media;
review before executing the tools. It needs no Git checkout or npm installation.
Use the absolute preparation path printed by that handoff, not a guessed path
inside the working Hub. The handoff's checksum is not a production signature.

Have the operator record approval to use and eventually disclose a codebook
derived from privacy-limited native OS telemetry. Use that real record's ID,
not a fabricated approval identifier. The CLI verifies the format of the ID,
not the approval authority. Review derived centroids/provenance before public
distribution: a codebook is not encryption or a guarantee of source confidentiality.

From the verified source stage, choose a **new**, private candidate directory
whose parent exists. Enter the approval ID interactively:

```sh
printf 'Recorded training approval ID: '
IFS= read -r approval_id
printf 'New candidate directory (absolute path): '
IFS= read -r candidate_dir
node scripts/offline/mac-hub-codebook.mjs \
  --approval-id "$approval_id" --out "$candidate_dir"
```

This takes approximately 31 seconds with default settings. It samples actual
Apple Silicon macOS uptime, load and memory statistics. It includes no hostname,
process list, documents, prompts, keys or arbitrary collector fields.

The first 24 of 32 samples train a deterministic strict-v2 GCQ candidate. The last
eight are held out for actual Full codec encode/decode and byte-for-byte restoration.
Output contains only `codebook-v2.json` and `preparation-report.json`, with private
permissions. Raw samples are used in memory, not retained in files or uploaded.
Every case reports actual input/packed sizes and payload savings, including
negative savings if encoding expands the sample. Full transport savings remains
unmeasured.

This is a **host-telemetry evaluation candidate**, not the complete all-products
workload codebook. SpiderClaw and LSOA receipts need separate authorized,
representative inputs and acceptance runs. Do not substitute OS snapshots for
evidence that those applications are already connected.

## 2. Sign with the existing offline authority

Transfer the candidate to the separate approved authority machine. Use the
existing verified PCM4 ceremony kit's `sign-codebook` command. It signs:

```text
nucleus-codebook-v2:<exact artifactDigest>
```

Refer to `scripts/pcm4-ceremony-kit/README.md` for that ceremony. Do not create
production keys on the Hub/cloud, upload a private key, or borrow a release-signing
key. Return only the detached base64 signature and public key. Obtain the public
key's SHA-256 **SPKI fingerprint independently**, not from a bundled untrusted key.

## 3. Publish the exact signed artifact locally

First review the artifact and approve disclosure of its derived entries and
provenance. Choose an existing distribution root. The publisher creates an
immutable digest-named version directory; it never overwrites an existing version.
All five options are required:

```text
node scripts/offline/publish-nucleus-codebook.mjs
  --artifact <candidate directory>/codebook-v2.json
  --signature <returned detached base64 signature file>
  --public-key <independently trusted public PEM file>
  --expected-signer-fingerprint <independently pinned SPKI SHA-256>
  --publication-root <existing distribution directory>
```

Run that as one shell command with your actual paths. These placeholders are
parameters, not download links, credentials, codebook identities or authority IDs.

The publisher checks the strict artifact, approved-corpus provenance, pinned signer
and detached signature. It publishes normalized artifact bytes, signature, public
key and a file-hash manifest together through a staged rename with a per-version
exclusive lock. Invalid, synthetic, unsigned, symlinked or mismatched inputs fail.

This is **local signed-artifact publication**, not a public website deployment,
signed software-release manifest, independent acceptance or production activation.
Serve/distribute the complete version directory only after publication. Consumers
must verify it against their independent key pin; the included key is not trust.
No public URL exists until an approved distribution host is selected and published.

## 4. Connect after qualification

Register and explicitly approve the exact signed candidate in the existing PCM4
registry, then run representative workload acceptance and independent review.
Keep Full mode evaluation-only while the shared transactional custody gate remains
unqualified. Use separate named actions for activation and production promotion.

Only then bind encoder and decoder to the same approved artifact digest and
witness actual SpiderClaw/LSOA/Hub events through compression, restoration,
VeriGate checks and retained PCM disposition. Neither local preparation nor signed
publication grants application execution authority or meets the separate sub-1 ms
AI Governor packet-verification requirement.

## Source verification

```sh
pnpm --filter @guardian-posse/nucleus-sdk run build
node --test scripts/offline/test-mac-hub-codebook.mjs
```

Tests use disposable synthetic fixtures and ephemeral test keys only. They prove
source behavior, not live Mac operation or a production signing ceremony.
