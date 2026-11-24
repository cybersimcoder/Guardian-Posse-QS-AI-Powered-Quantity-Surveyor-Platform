# Nucleus Codebook → VeriGate receiver verification

## Status and boundaries

This is an **evaluation-only, versioned Path C extension** for approved byte
transfers. It executes the actual Nucleus Full v2 codec and is opt-in on the
maintained native field server. It does not change NC2 Path C v1, train a codebook,
capture a network, enroll a device, promote a codebook, publish a cloud service,
or establish installed Mac/Pi acceptance.

The input must be operator-approved **before** encoding: the signed admission
names its exact SHA-256 and byte count. No cloud inference or fallback codec is
used. A lossless match proves faithful restoration, not the accuracy of the
original data, engineering suitability, CMMC certification, or encryption.

## Trust and configuration

Use four independently pinned Ed25519 authorities:

1. Operator: signs an exact workload/transfer admission.
2. Source: signs actual encoded-byte metadata and the terminal bundle.
3. Receiver: decodes and signs actual restored-byte metadata.
4. Codebook authority: signs `nucleus-codebook-v2:<artifactDigest>`, using the
   existing codebook registry signature contract.

Never take trust roots or artifact paths from a transfer request. Configure them
in the operator-owned Path C configuration loaded with the existing
`--path-c-config` option. Retain existing keys; this extension generates none.
Keep authority private keys outside the application. The source and receiver
keep only their own existing field identity private keys.

In addition to the existing `PathCConfig` identity pins, owner, workspace,
`activeAdmissionHashes`, and private `stateDirectory`, configure:

```typescript
codebookPublicKey: string; // Independently pinned authority public PEM
codebookReceiverUrl: string; // HTTPS, exact /path-c/codebook/receive path
codebooks: [{
  artifactPath: string;       // Absolute path to a strict v2 codebook JSON
  signaturePath: string;      // Absolute path to detached hex/base64 signature
  artifactDigest: string;     // Exact entries/provenance digest
  workloadId: string;         // Explicitly allowed workload
  enabled: boolean;
}];
```

Artifacts/signatures must be regular files owned by the field process user,
not symlinks or group/world-writable files. The configured state directory is
owner-only. Use independent source and receiver directories and processes.

This local evaluation allowlist **does not promote** a registry artifact or
replace the registry's independently reviewed workload acceptance. Only copy
artifacts explicitly approved for evaluation. `enabled: false`, removal of the
workload entry, removal of an active admission hash, or expiry prevents current
acceptance. Use an atomic config-file replacement when changing authority.
Authority is reloaded before and after codec execution and after transport.
There is no background synchronization with the cloud registry in this version;
revocation must be applied to the independently configured local trust policies.

## Signed transfer admission

The `CodebookAdmission` contract in `src/codebookPathProtocol.ts` binds:

- `schema: gp.path-c.codebook.admission.v2`, unique transfer ID, owner and workspace;
- source and receiver node IDs, workload and exact codebook artifact digest;
- original SHA-256 and byte count, maximum encoded bytes;
- `profile: nucleus-full-lossless-v2`, `use: evaluation-only`;
- exact source/receiver runtime hashes, start and expiry (maximum five minutes).

Obtain `codebookRuntimeDigest()` separately on each installed source/receiver
build; TypeScript and compiled JavaScript have different hashes. Do not use
development hashes to attest a retained installed build. Sign the admission
with the operator key outside the field app using the existing canonical
`seal` contract; place its `digest(signedAdmission)` in both independently
maintained active-admission allowlists.

Limits: input ≤1 MiB, encoded output ≤2 MiB, no empty input. Larger streams
need explicitly scoped chunk manifests in a future version, not relaxed limits.

## Operations

All operations use the existing field API bearer authentication. They are absent
without Path C opt-in and cannot succeed without codebook-specific authority.

1. `POST /path-c/codebook/transfer` on the encoder:
   `{ admission: Signed<CodebookAdmission>, input: "<base64 approved bytes>" }`.
   The field server validates exact input, encodes using the pinned artifact,
   and sends to the configured authenticated HTTPS receiver with redirects denied.
2. `POST /path-c/codebook/receive` on the decoder:
   `{ admission, source: Signed<CodebookSource>, compressed: "<base64>" }`.
   Normally called only by the encoder. It verifies the source signature and
   encoded hash, reloads the exact codebook, executes Full v2 decoding, checks
   restored SHA-256 and length, revalidates authority and retains a signed receipt.
3. `GET /path-c/codebook/evidence/:id` on the encoder returns the retained
   bundle and fresh verification, including the three separate results:
   `codebookVerified`, `dataRestoredExactly`, `receiverReceiptVerified`.
   On the receiver it exposes the retained source and acknowledgement as
   `INCOMPLETE`, never as a complete source-terminal bundle.

Successful source responses contain `{ bundle, verification }`. Denied transfers
return 409; they never return a verified receipt. Authentication failures remain
401. Keep raw input approved for both nodes; TLS and network isolation still
need deployment-specific qualification.

## VeriGate verification and restart

The server-only `@workspace/verigate-edge/server` export `verifyCodebookPath`
and the portable CLI consume the same retained bundle:

```sh
pnpm --filter @workspace/verigate-edge exec tsx src/cli.ts \
  codebook-path /absolute/path/evidence.json /absolute/path/trust.json
```

Trust must come from an independent current configuration, never from the bundle.
The CLI emits the three named checks and exits 0 only on PASS; failures exit 2.
Artifact files must be available locally to recheck their signature and digest.
Missing files, expired or revoked authority are HARD_FAIL even for an earlier
successful transfer. Original records are retained unchanged; this is current
eligibility revalidation, not erasure of a historical success.

Restart verification authenticates the receiver's signed evidence of its actual
decode. It **does not re-decode raw data**, which is not retained on disk by this
flow. The result explicitly states `rawDataReverifiedHere: false` and
`nativeHardwareQualified: false`.

Source and receiver claims are persistent, atomic and one-use. Replay, including
an identical retry, fails closed. A crash can leave an interrupted claim or
source lock: do not delete it automatically or reuse its transfer ID. Inspect
retained evidence, then explicitly authorize a new transfer with a new ID.
An HTTP 200, source-only record, or receiver acknowledgement alone is not a
complete verified exchange.

## Qualification

`src/codebookPath.test.ts` runs actual Full-codec source/receiver HTTP exchanges
on separate loopback listeners with synthetic approved bytes and disposable
keys. It invokes VeriGate in a new process, tests retained readback after
restart, and rejects tampering, artifact substitution, bad signatures, expiry,
revocation, conflicting/repeated IDs, unapproved inputs and missing auth.

These fixtures establish source behavior, not a physical Pi/Mac deployment.
The existing out-of-date Mac is not changed or re-qualified by these tests.

Run the compiled integration qualification with:

```sh
pnpm --filter @guardian-posse/nucleus-sdk run test:codebook-path
```

This builds the SDK and runs the separate HTTP source/receiver exchanges against
the compiled JavaScript runtime, including a separate-process VeriGate check.
No physical device or live credentials are required or used by that test.
