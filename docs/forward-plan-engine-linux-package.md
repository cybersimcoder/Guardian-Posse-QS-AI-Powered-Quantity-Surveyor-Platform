# Forward Plan Engine Linux package

`forward-plan-engine-1.0.0-linux.tar.gz` is a loopback-only, dependency-light
static runtime for the built FPE shell at `/forward-plan-engine/`. It supports
only Linux `x86_64` and `aarch64`; macOS and Windows are explicitly unsupported.

The package depends on `calculator-runtime`; it does **not** install or activate
Kojie Tools. Calculator Runtime serves the calculator SPA and proves its
project-controls subset through `/__gp/health`: exactly 18 items:

`baseline-comparison`, `change-control`, `config-management`, `eac-calculator`,
`evm-calculator`, `evm-dashboard`, `float-burn-rate`, `labor-rate-calculator`,
`project-status-report`, `project-workspace`, `report-builder`, `risk-register`,
`s-curve-generator`, `schedule-compression`, `tcpi-calculator`,
`three-point-estimate`, `timeline-estimator`, and `unit-rate-calculator`.

`/__gp/health` proves the shell and Calculator Runtime contract. `/__gp/smoke`
proves the shell assets/base route. `/__gp/readiness` is deliberately `503
STAGED` until `FPE_API_URL` is configured and responds successfully; static
serving alone never claims full operational readiness. The installer verifies
hashes, path/hash/size/mode manifest and SPDX 2.3 SBOM before immutable release
activation, uses atomic `current`/`previous` links, rejects changed bytes, and
supports verification, rollback, and deactivation.