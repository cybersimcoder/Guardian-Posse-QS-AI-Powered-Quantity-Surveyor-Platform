# Isolated local VeriGate fixture harness

This trusted-code test runner is **not** a new VeriGate attestation engine.
It never installs software, launches proofs, enrolls devices, starts services,
imports customer evidence, or changes a database. It uses no dependencies or
SDK `dist` output. Requires Node 22.15+ with synchronous module hooks/type
stripping; the tested runtime is recorded in the PR.

From the repository root:

```sh
sh scripts/qualification/verigate-fixtures/run.sh --self-test
sh scripts/qualification/verigate-fixtures/run.sh > /tmp/verigate-fixture-results.json
```

The shell starts one Node process via a clean environment (PATH only). That
process is forbidden to start children, workers, addons or WASI. Node preload,
debug, coverage and credential variables are not inherited at startup; the guard
removes PATH too before running component code. Additional Node flags are refused.
Only the harness directory, three reviewed SDK source files and two package
manifests are readable. No filesystem write access is granted. An operator may
redirect stdout; the harness itself never writes a report or artifact to disk.
Inherited stdout/stderr descriptors are the only write outlets (including
Node's synchronous stdio implementation); other descriptors and all path-based
writes are denied. The operator is responsible for where those streams point.

## Exit codes and honest results

| Exit | Meaning |
|---|---|
| 0 | `--self-test` controls passed; **not** integration acceptance. |
| 1 | Safety violation, failed control/component assertion or unsafe startup. |
| 2 | Unsupported/missing integration requirements; acceptance is BLOCKED. |
| 64 | Unsupported CLI arguments. |

Default execution verifies the safety controls and runs a small observation of
the **actual hash-pinned SDK lossless codec** using hand-authored synthetic
centroids and a known byte vector. It checks exact restored bytes and rejects
a damaged stream. This component observation is not an approved codebook build,
CRTA acceptance, authenticated receiver result, hardware result or kernel proof.
It never supplies missing integration behavior with a passing mock.

All **VG-01 through VG-21 remain BLOCKED**: the versioned integration validator,
independently approved golden artifact, real decoder-consumption witness,
trust/replay/atomic-store adapters, governance integration and review surfaces
are not wired. Their expected results and specific blockers are retained in the
JSON report, with null actual results and empty acceptance evidence references.
The component observation is separate and cannot increase acceptancePass.
There is deliberately no plugin, arbitrary-module, user-path, accept-all,
force-pass, network-enable or permissive permission option.

## Safety regression probe

```sh
sh scripts/qualification/verigate-fixtures/run.sh --probe-unexpected
```

Expected exit: **1**. A blocked fetch attempt is caught internally, but the sticky
boundary violation still fails the report and prevents SDK execution. No network
request is sent. Expected denial probes in `--self-test` invoke blocked API
wrappers; they do not actually launch processes, resolve DNS, bind ports or
connect sockets. A sentinel executable/library name is used rather than a real
command. Node permissions independently deny child/worker/addon/WASI operations.

## Threat model and limitations

This is an accidental-I/O tripwire for trusted, reviewed, bundled code, **not an
OS/container network sandbox for hostile JavaScript**. Node 22 permissions do
not restrict networking; network APIs are blocked before adapter import and
ESM builtin exports are synchronized. Low-level undocumented runtime bypasses
are not claimed secure. Do not load untrusted JavaScript, patch the guard,
alter Node startup, or use it as malware containment. For hostile adapters,
an independently configured OS-level sandbox is required; none is activated here.

SDK TypeScript is stripped in-process using Node builtins. An exact, hash-pinned
type-only import receives its explicit `type` annotation before stripping,
matching tsc's import erasure without changing executable statements. This
transform is identified in the report; no runtime SDK source is edited.
The fixed three-file
allowlist is digest-checked before loading and again when transformed. A changed
SDK pin blocks the observation; it is never silently refreshed. The corpus hash
was calculated independently with Python hashlib; no independently approved
generated-codebook golden artifact is claimed.

Reports record Node/platform/architecture, hashes of runner files, the fixture
manifest and SDK source pins, and a report content digest. These are integrity
references, not signatures. `sourceRevision` is null: record the checkout commit
externally (CI artifacts are associated with their workflow revision). The runner
cannot read `.git` or launch Git. Filesystem reads also reject descriptors,
out-of-scope paths and symlink resolutions outside the read allowlist.

The `verigate-fixture-controls` CI job checks expected exit codes 0/2/1, separates
the codec observation from blocked acceptance, and retains the reports. CI
checkout/setup/artifact-upload actions execute outside the guarded fixture
process; they are not an OS-level networking restriction on GitHub Actions.

Reports include only fixed result codes, public source/fixture digests and
synthetic component measurements. Guard records include API names, not call
arguments, environment, credentials or exception stacks. Do not add customer
data or key material to fixtures. PASS/FAIL here refers to software controls and
component assertions only; it cannot certify a physical Pi, PCM or Isabelle run.
