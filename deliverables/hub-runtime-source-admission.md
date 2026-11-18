# Hub runtime source admission

## Scope

Canonical repository:
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`,
protected branch `master`.

This record concerns source integration only. It does not authorize or attest
installed Hub/Pi execution, customer delivery, signing/notarization, deployment,
operational database or credential changes, native acceptance, or activation of
the dormant picomatch experiment.

## Protected source integration

| Change | Exact qualified candidate | Result |
| --- | --- | --- |
| [Prebuilt startup — PR117](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/pull/117) | `94211bc24b7b91cab6437fbf81516bfb7313cf02` | Normally merged as `82824f3a56e9e6023e59672b27235d7838346785` after all six required checks passed. |
| [Isolated packaging — PR118](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/pull/118) | `e540b7d5af2a376b18826d27a21b7f84249c1986` | Normally merged as `c65b42c8301ca8180a6ede61eb4d5e9f44d72b49` after reconciliation, retargeting to master and all six required checks passing. |

Required checks, without bypass or protection changes:
`qs-source-and-build`, `source-regressions`, `audit`, `lint`,
`api-regressions`, and `ui-regressions`. Required checks are strict and the
protected branch requires zero approving reviews. Normal merge commits preserve
the stacked feature histories; no force-push was used.

Final readback on 18 November 2026 verified both PRs closed, merged, non-draft
and based on master. Final master is
`c65b42c8301ca8180a6ede61eb4d5e9f44d72b49`. Both exact qualified heads and both
original feature heads remain ancestors. The second merge has the first merge
as its first parent and the qualified PR118 head as its second parent.

Hosted source/build qualification:
[PR117](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/actions/runs/44396642540),
[PR118](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/actions/runs/44400209297).
Hosted API/UI qualification:
[PR117](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/actions/runs/44396642307),
[PR118](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/actions/runs/44400209526).
The independent post-merge push runs are not substituted for those already
passed exact-head PR checks.

PR118 advanced during prerequisite qualification to
`8af6d01ccc3fd0a3cf77c9499eaca425a0578c58`. Its two parents and full delta were
inspected before proceeding: it propagated only reviewed PR117 documentation
and the unsigned inventory, without changing the feature implementation.
The reconciled candidate then merged actual admitted master rather than relying
on the former review-branch prerequisite.

## Qualification evidence

- PR117: 348 release/startup HTTP/filesystem/CLI tests passed, zero skips.
- PR118: 366 release/startup tests passed, zero skips, including actual pinned
  pnpm hoisted/isolated positive and negative fixtures, exact inventories,
  package identity, link containment, schema/consent separation, drift and
  content/tooling refusal. These overlapping suite totals are not additive.
- PR117's full local shared declarations, SDK compilation, 13-workspace
  typecheck, API production build and QS production build passed. Existing
  sourcemap/annotation and large-chunk warnings were not suppressed.
- Mandatory Mac-source gate: 213 Node and 32 UI tests passed, zero skips.
  These are software checks, not physical Mac qualification.
- Operations-manual tests passed 38/38 on each reconciled candidate.
  Inventory-refresh contracts passed 3/3; dormant-prototype tests 10/10;
  dependency-policy tests 10/10; Grid Header navigation contracts 5/5.
- Freshly compiled QS HTML and its 18,343,907-byte JavaScript entry were served
  byte-for-byte by the builtin HTTP server. JavaScript SHA-256:
  `bb0b2d689a75aa4a773566182440f40abbbe995f8b82bae8b936abce7ea3bf61`.
  A synthetic unauthenticated API response remained HTTP 401. No application
  payload, real sign-in, operational database or whole-Hub runtime was executed.
- PR117 source inventory: 9,441 files / 117,055,392 bytes;
  `cf443259182d6790ba9d364a07216057aeb71283bc4bd75287c78d13484010e6`.
- PR118 source inventory: 9,442 files / 117,083,539 bytes;
  `b98e65caf897bcf1caadd3fd8eebab5a859a8247deeed7c67e437a1c807543b2`.
  Both remain unsigned with `productionReady: false`.

The first local manual assembly subprocess failed without a specific
diagnostic; its direct renderer check and the complete 38-test rerun passed
without source changes. An initial Header invocation selected a nonexistent
test filename and ran no tests; the actual five-test navigation contract then
passed. Neither unsuccessful invocation was counted as passing.

The workspace preview could not be captured because its HTTP route was
unavailable. No hosted browser, signed-in UI or native GUI verification is
claimed. The source-only changes did not alter frontend layouts; the exact-byte
HTTP test above exercised built static resources without executing product code.

## Advisory and external status

GitHub withdrew [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)
at `2026-11-18T15:38:56Z`. The fresh local dependency audit passed at the unchanged
HIGH threshold with zero current advisories at or above it and no new waiver.
Withdrawal is not a patched package or a guarantee about untrusted patterns.
The admitted dormant experiment remains unactivated and byte-preserved.

Both PRs' additional source checks, including native ARM64 source compilation,
also passed. The separate, non-required Vercel status on both heads reported
“Deployment was blocked.” No deployment qualification is claimed.

## Still blocked or unqualified

1. **Dependency content:** the retained Linux candidate observation found 13
   private-key-header matches across six packages, including one complete
   key-shaped fixture block. All 13 compared files matched public npm archive
   bytes with integrity matching the retained lock. That establishes provenance,
   not credential safety or evidence of a live credential. Strict review/copy
   still refuses; no exception or arbitrary pruning was introduced.
2. **Native link consumers:** the retained observation contains 1,064
   virtual-store links and 14 workspace links. Existing native resource/core
   consumers reject virtual-store links, even with supplied review rows.
   Source-only isolated copying does not change that native refusal.
3. **Runtime closure:** resolution of 1,007 literal imports across 191 compiled
   files did not qualify the computed request, dependency-internal conditional
   imports, data assets or native ABI. These historical candidate observations
   are not a new build or current-target attestation.
4. **Production authority:** prebuilt startup stays opt-in. The isolated planner,
   reviewer and copier remain separate from the default producer and fixed
   native entry. Build/source binding, dependency graph, native compatibility,
   execution authority and release readiness are not inferred from fixture
   success or unsigned inventories.
5. **Target acceptance:** independently approved content disposition, native
   projection, signed media, relocation/startup/recovery, real identity and
   workflow checks, and physical Mac/Pi acceptance remain separate requirements.

No installed Mac/Pi, retained customer candidate, service, working credential,
database, historical receipt or signing identity was modified.
