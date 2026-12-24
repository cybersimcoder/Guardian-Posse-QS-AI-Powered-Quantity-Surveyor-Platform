# Pi 1: local VeriGate and GP_RTOS check

The standalone Pi 1 installer requires these files from the same sealed bundle:

- `api-server/dist/pi1-governance/verigate.mjs`: bundled VeriGate CLI.
- `api-server/dist/pi1-governance/qualify.mjs`: isolated local check.
- `api-server/dist/pi1-governance/native/`: GP harness and identified MIT FreeRTOS source.

The API build produces this directory. The Pi bundle builder requires it, and
the Pi 1 inventory and per-file manifest cover it. No cloud-built executable,
operator credential, or new node identity is supplied.

## Installation behavior

After base installation, the Pi 1 standalone orchestrator runs the local check
and retains a private JSON report in its configured receipt directory. Missing
files, compiler/build failures, failed roundtrips, or verifier check failures
stop this stage explicitly. Pi 2's launcher does not run this Pi 1 stage.

The receiving host needs Node.js 20+, a C compiler and make. Compilation and
execution happen in a temporary directory, removed afterward. No systemd unit,
firewall rule, enrollment, service port or existing harness build is changed.

## Existing Pi 1 installations

Do not rerun the full installer merely to run this check. First transfer an
approved release through the existing verified delivery procedure and establish
its publisher authenticity separately. `MANIFEST.sha256` alone is not a release
signature. From the installed runtime directory containing `dist/`, run:

```sh
node dist/pi1-governance/qualify.mjs --check
```

The report distinguishes an observed ARM64 Raspberry Pi from other hosts.
Neither observation establishes owner-bound Pi 1 identity.

For retained signed Path C evidence, from that same directory:

```sh
node dist/pi1-governance/verigate.mjs path-c /absolute/path/to/evidence.json /absolute/path/to/trust.json
```

Use separately approved, current operator/source/receiver pins and admission
state in the trust file; never derive trust from the submitted evidence.
Both input files must be regular, non-symlink files owned by the invoking user,
not group/world writable, and at most 64 KiB. Verification exits nonzero on
invalid evidence, missing trust or expired admission.

## Evidence limits

The automatic check uses synthetic verifier input, missing-trust rejection,
five hosted FreeRTOS POSIX demo roundtrips (signed with a throwaway key that is
not retained), and a hosted service codec roundtrip.
It does not execute or admit live project actions. Signed Path C evidence is
separately verified only when explicitly supplied with independent trust.

`NOT_READY` and `targetRtosReady: false` remain intentional. This is not a
bare-metal Pi image, WCET evidence, formal-proof execution, production
acceptance, automatic compliance, or a new containment authorization.
