# Unactivated repeated-extglob containment prototype

This is an experiment, not an installed dependency fix or a signed-release gate.
It investigates repeated-extglob behavior described in the historical
GHSA-fc5q-39xc-vjpf / CVE-2026-112366 report.

## Current status

GitHub withdrew GHSA-fc5q-39xc-vjpf on 2026-11-18 at 15:38:56Z.
That provider withdrawal is not a patched package version and does not make
arbitrary untrusted patterns safe. The earlier advisory-gate failures are
historical evidence, not the current advisory status. The prior audit/key-policy
and related integration have since been admitted to canonical master.

The owner authorized qualification and source-only merging of this experiment.
This does not authorize activating its patch in application dependencies,
changing security thresholds or waivers, or installing it on a Mac/Pi.
The source workflow continues to exercise only disposable copies.

Advisory: https://github.com/advisories/GHSA-fc5q-39xc-vjpf

## Mechanism and deliberate compatibility cost

The patch adds an explicit `SyntaxError` with code
`GP_PICOMATCH_REPEATED_EXTGLOB` when picomatch's parser opens a repeated
`+(...)` or `*(...)` extglob. It refuses even legitimate repeated patterns such
as `+(abc|def)`. Ordinary wildcards, globstars, braces, brackets, negation and
non-repeated extglobs are exercised separately.
The unified diff is retained as `reject-repeated-extglobs.patch.txt` so the
existing text-only source-export policy includes it without a policy exemption.

This refuses an affected operation instead of silently returning a non-match,
literalizing an access-control pattern, disabling all extglobs globally, or
pretending a timer on the blocked event loop can interrupt a regex.
Callers must still surface the error without weakening include/exclude policy.
No production caller has been qualified for this changed error contract.

## Isolated qualification

With the existing frozen development dependencies installed, run from the
repository root:

```sh
node --test scripts/qualification/picomatch-prototype/prototype.test.mjs
```

The test resolves the real AI Governance Evidence Vite consumer. It requires
the exact ten-file picomatch 4.0.5 package digest and parser preimage, copies
picomatch/Vite/tinyglobby/fdir into a fresh private temporary fixture, and applies
the patch only there. Other Vite dependencies are read-only references to the
existing dependency tree. It is not an independently installed/frozen release.
Each probe runs with an empty child environment and an external kill deadline.
Only disposable fixture files are created; the installed package is rehashed
and the fixture is removed afterwards.
This is not an OS/network sandbox or an independent package-provenance
attestation. Package identity and version remain unchanged; picomatch is MIT
licensed and its existing license is preserved in the disposable copy.

Unmodified controls deliberately reproduce the bounded timeouts. Those passing
reproduction checks do **not** mean that the unmodified library is safe.
The patched tests cover parser/factory entry points, arrays, ignore patterns,
source drift, repeated application, matching controls and actual Vite filter,
tinyglobby and fdir calls. No application server or network is used.

## Activation and security boundaries

- No `patchedDependencies`, install hook, override, package/version rename,
  baseline renewal, threshold change or deployment activation is added.
- The package remains named picomatch 4.0.5. Audit results depend on current
  provider data; the withdrawn advisory must not be represented as a current
  finding or as remediated by this experiment. Neither this prototype nor its
  tests authorize an exception.
- Raw regular expressions, caller-constructed parser states, arbitrary regex
  complexity and every possible glob dialect are outside this experiment.
- Full Vitest/lint/build suites under an activated patch, unsupported consumer
  error handling, exact customer payloads, independent security review and
  physical-target qualification remain unproven.
- No live keys, application data, installed Hub or historical signed archive
  is modified. Source checksums are not publisher signatures.

The preferred release path is a reviewed, published upstream fix with compatible
parent resolutions and the unchanged security gate passing. A separately
approved maintained patch would require a wider consumer/operational review;
this experiment supplies neither that approval nor a ready-to-sign claim.
The source CI step exercises only this disposable experiment. An upstream
dependency update must retire or explicitly requalify its pinned input rather
than silently accept different package bytes.
