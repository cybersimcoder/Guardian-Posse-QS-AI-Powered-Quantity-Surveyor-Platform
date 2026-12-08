# Jacob Unified Mac Offline Runtime Qualification (Unsigned Candidate)

- **Date:** 2026-12-07
- **Operations Manual:** QS-08a / WI-SIGN-04
- **Qualification Host:** Approved isolated Apple Silicon macOS host (`Darwin arm64`), non-admin account `kojietest` (`uid=502`), untouched working Hub
- **Runtime Toolchain:** Node `22.23.1` (`arm64`), pnpm `10.26.1` (isolated Corepack), Python `3.14.6`, Homebrew PostgreSQL `15.18` (disposable instance on `127.0.0.1:55432`, stopped and removed after run)
- **Signing / Notarization / Installation / Credential Transfer:** **NONE PERFORMED** (`signingPerformed: false`, `notarizationPerformed: false`, `workingMacModified: false`, `installed: false`, `published: false`)

## 1. Source Commits & Defects Caught on Native Apple Silicon

1. **Workspace base commit:** `b65249d85e20a632a0c3259e35f84d26278000d8`
2. **Defects caught during native Apple Silicon qualification:**
   - **`lib/brand-tokens/src/nucleusBusinessCase.ts` → `nucleusBusinessCaseModel.ts` (fixed in this commit):** On case-insensitive macOS APFS, `lib/brand-tokens/src/NucleusBusinessCase.tsx` collided with `lib/brand-tokens/src/nucleusBusinessCase.ts` during `guardian-qs` TypeScript compilation (`TS2305`, because TypeScript resolves `.ts` before `.tsx`). Renamed the model file to `nucleusBusinessCaseModel.ts` while preserving the public `@workspace/brand-tokens/nucleus-business-case` package export.
   - **`scripts/offline/build-isolated-mac-hub.cjs` (fixed in this commit):** Guarded reading `artifacts/guardian-qs/dist/public/jacob-desktop-build.json` when a build target has already failed, so failed builds write a clean `NATIVE_BUILD_FAILED` receipt instead of throwing `ENOENT`.
   - **`scripts/offline/mac-isolated-build-source.cjs` (applied on isolated Mac clone only; preserved unchanged in repo to avoid regenerating historical pin):** `deliveryRows()` excludes `.agents/memory/` and `.agents/outputs/` but allows 19 other `.agents/` files (including `.agents/agent_assets_metadata.toml`) into the staged source tree, where `scripts/release-content-gate.py` blocks them (`RELEASE_CONTENT_BLOCKED reason=retired-content locator=c3436fc2c4cdab02`). Because `render_dependency_preparation.py` holds a historical SHA-256 pin (`5ab412bb87f6d38cccb098932ee5c3e2780a1f28e4468ef447e59a57d4ee5b94`) covering `mac-isolated-build-source.cjs`, this file was left unchanged in the repository and tracked as an explicit remaining gap.
3. **Qualified Mac build commit:** `29f997b9437b42462a5c34e6602854912c0bb2a9` (base commit plus the three fixes above).

## 2. Retained Unsigned Candidate & Inventories (on `kojietest`)

| Artifact / Record | Retained Path on `kojietest` | SHA-256 / Summary |
|---|---|---|
| Isolated Native Build Stage | `/Users/kojietest/GuardianPosseHub-isolated-build.RLLTP5` | `NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED`, 10/10 steps passed, 1 unified frontend (`guardian-qs`), 10 modules, 1,022 artifacts, 0 unexpected source mutations |
| Retained Build Receipt | `.../unsigned-stage/candidate/build-records/build-receipt.json` | `9b7b9edf1e73d1638447406b8e300d3a426e121380d7d0d6586d7e67aaa96d14` |
| Build Artifact Inventory | `.../unsigned-stage/candidate/build-records/build-artifact-inventory.json` | `3e85667bb99722047c85f166e6170ce7bdeea9d3f3798fb20f4a8cb4f321b0f4` (1,022 files) |
| Post-build Source Inventory | `.../unsigned-stage/candidate/build-records/postbuild-source-inventory.json` | `feb3dd36e233a55d1f779762574a6daaf1c60f0401781c3830a0fab691086ae9` |
| Staged Unsigned Candidate | `/Users/kojietest/jacob-qual-9/unsigned-stage/candidate` | `STAGED_FOR_REVIEW_NOT_APPROVED`, 11,488 copied inventoried files, 9 proposed public files (`reviewProposalSha256: 1fccf859a11d32b9e2e0fc7e7bc8fd7adae38e9927222dc2c8010848fcff0038`) |
| Confined Runtime Dependency Inventory | `/Users/kojietest/jacob-qual-9/unsigned-stage/confined-runtime-dependency-inventory.json` | `cc9b8bd0caffb32b3a512309c8c01f6ca22579e2df1b75958b0892e05f1080ad` (99,863 regular files, 4,443 symlinks, 1,512 packages, **0 escaping symlinks**, **0 broken symlinks**) |
| Offline Runtime Execution Receipt | `/Users/kojietest/jacob-qual-9/unsigned-stage/offline-runtime-execution-receipt.json` | `485f7a2202e8be4c7fc9344166a5fd4621a04132b211efb1939a436ae3f50197` |

## 3. Offline Runtime Execution Results (No Source Checkout, Blocked Outbound Proxy)

All checks ran from `/Users/kojietest/jacob-qual-9/unsigned-stage/candidate/hub-runtime` with `HTTP_PROXY=HTTPS_PROXY=ALL_PROXY=http://127.0.0.1:1`, `NO_PROXY=127.0.0.1,localhost`, and disposable local PostgreSQL (`LC_ALL=C`, port `55432`):

| Component | Verification | Result |
|---|---|---|
| **API Server** (`artifacts/api-server/dist/index.mjs`) | Started on `127.0.0.1:18181`, `GET /api/healthz` | **PASS** (`HTTP 200`, `{"status":"ok",...}`) |
| **Preview Server** (`vite preview` serving `artifacts/guardian-qs/dist/public`) | Started on `127.0.0.1:15173`, `GET /` and `GET /assets/main-D36sc3tE.js` | **PASS** (`HTTP 200` HTML + `HTTP 200` built bundle) |
| **SDK CLI** (`artifacts/api-server/node_modules/.bin/nucleus-field`) | Started with `PORT=17340 NUCLEUS_MODE=encoder`, `GET /health` | **PASS** (`HTTP 200`, `{"ok":true,"mode":"encoder",...}`) |
| **Nucleus SDK** (`lib/nucleus-sdk/dist/index.js`) | Node `22.23.1` `require()` from confined runtime | **PASS** (`exit 0`, 58 exports loaded cleanly) |
| **Required SpiderClaw** | `bash -n scripts/offline/install-spiderclaw.sh`, live `GET /api/spiderclaw/field/status` → `check-spiderclaw-field-status.mjs --shape`, synthetic `--ready` | **PASS** (`install-spiderclaw.sh` syntax `0`, live API `HTTP 200` phase 2 `arm64/darwin`, `--shape` exit `0`, synthetic `--ready` exit `0`) |
| **Governance Monitor** (`isolated-governance-monitor/hub-governance-monitor.mjs`) | `--check-config --config <0600-offline-config.json>` | **PASS** (`exit 0`, `CONFIGURATION_VALID_ONLY`, `targets: 1`, `credentialAccess: NOT_RUN`, `networkAccess: NOT_RUN`) |
| **Native `arm64` ABI Loads** (Node `22.23.1`) | Direct `require()` of `sharp`, `@napi-rs/canvas`, `fsevents`, `lightningcss` | **PASS** (all 4 `loaded: true` on `darwin-arm64`) |

## 4. Explicit Remaining Gaps (Pre-Signing / Pre-Release)

1. **`dependency_floor()` single missing package (`pptxgenjs@4.0.1` → `image-size`):** `jacob_runtime.py`’s `dependency_floor()` visited 1,210 runtime packages and failed on exactly one package: `pptxgenjs@4.0.1` declares `image-size: ^1.2.1` in its `package.json`, while `pnpm-lock.yaml` only records `@types/node`, `https`, and `jszip` for `pptxgenjs@4.0.1`. Until resolved (either in `pnpm-lock.yaml` / package overrides or `dependency_floor()` policy), `validate_inputs(..., dependencies=True)` will fail closed before `build_mac_hub_app.py`.
2. **`nucleus-field` launcher inventory drift after `pnpm install`:** `build-artifact-inventory.json` records the 175-byte launcher created by `ensure-staged-nucleus-launcher.cjs` at `artifacts/api-server/node_modules/.bin/nucleus-field`, whereas running `pnpm install` inside `hub-runtime` writes pnpm’s 2,134-byte bin shim at the same path, causing `verify_rows()` in `mac_app_inputs.py` to report `retained bytes changed`.
3. **Non-macOS native binaries inside `@electron-internal/extract-zip@1.0.5`:** The confined `node_modules` contains 8 Linux/Windows `.node` binaries alongside `index.darwin-universal.node`. These do not break `darwin-arm64` execution, but should be reviewed or pruned before Apple notarization / nested Mach-O verification.
4. **Release-content gate host prerequisite:** `scripts/release-content-gate.py` requires `pdftotext` on `PATH` to inspect tracked PDFs; Apple Silicon build hosts without Poppler installed will fail closed with `pdf-inspection-unavailable` unless `pdftotext` is provisioned.
5. **Out of scope for this task (not performed):** Code signing, notarization, Electron `.app` bundle assembly and GUI launch, live Keychain-backed governance monitor polling, full database schema migration on a production Hub, and installation over the working Mac.
