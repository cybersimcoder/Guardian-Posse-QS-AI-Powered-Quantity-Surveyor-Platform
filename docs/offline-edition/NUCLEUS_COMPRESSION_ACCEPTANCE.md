# Nucleus file-workspace evidence and production gates

## Scope of this check

Source/API checks performed on 2026-11-24 in the Linux development workspace,
with FFmpeg 7.1.1, real NC2/FFmpeg execution, a disposable PostgreSQL database,
generated non-sensitive inputs and isolated local file custody. No customer
files, production records, credentials, network configuration or device
enrollment were changed. This is not installed Mac/Pi acceptance, a release
signature, a hosted-storage qualification or a compliance determination.

Public discovery is `/nucleus` and `/kojie-tools/nucleus`; the canonical
`/products` encoder/decoder cards link to the same offer. The hosted operating
destination is `/sovereign-wl-composer/launch`, followed by explicit Nucleus
Only configuration, entitlement, launch approval and opening the workspace.
Local operation uses the installed `workspace.html?native=1&product=nucleus`,
with a named active local operator. A query parameter cannot turn a hosted
build into a native installation.

Unauthenticated browser snapshots verified the public overview and canonical
catalogue at desktop and 390-pixel mobile widths, and the Composer launch
entry's signed-out state. The actual signed-in browser console was not
verified; its profile isolation, consent/retry and result rendering were
checked with component fixtures and real API tests instead. No authentication
guard was removed from operating endpoints or workspace pages.

## Measured synthetic controls

Each of the following six jobs was executed three times through the authorized
upload → durable queue → actual codec → verification → stored result →
authorized download path. Byte sizes and quality measurements were identical
across repeats. Times varied; they are not hardware-throughput claims.

| Generated workload | Mode / actual encoder | Input B | Output B | Delivered decoder B | Net savings |
| --- | --- | ---: | ---: | ---: | ---: |
| Service logs | Data lossless / Nucleus NC2-LZ77 v2, NC2F v1 | 518,683 | 115,665 | 2,086 | 77.30% |
| gzip of those logs | Data lossless / Nucleus NC2-LZ77 v2, NC2F v1 | 53,127 | 48,664 | 2,086 | 4.47% |
| Moving test pattern with tone | Video lossless / FFmpeg FFV1 | 277,661 | 758,024 | 0* | −173.00% |
| Moving test pattern with tone | Video lossy / libx264 medium CRF 23 | 277,661 | 233,269 | 0* | 15.99% |
| Screen grid and pointer | Video lossless / FFmpeg FFV1 | 5,910 | 294,294 | 0* | −4,879.59% |
| Screen grid and pointer | Video lossy / libx264 medium CRF 23 | 5,910 | 5,454 | 0* | 7.72% |

`net savings = (input − output − delivered decoder) / input`.
Negative savings mean expansion. These generated controls are not a prediction
for customer workloads or a superiority claim. The moving-pattern lossy result
measured PSNR 43.641926 dB / SSIM 0.994790; the screen-grid lossy result measured
PSNR 54.075978 dB / SSIM 0.998608. These are aggregate frame-aligned decoded
measurements, not original-byte preservation or a perceptual guarantee.

*Video assumes an already-installed compatible Matroska/codec player. Its
installation bytes are excluded; no per-file decoder or Codebook is delivered.
NC2's portable Node 20+ decoder is included once per delivery. Data checks
compared original and restored bytes and ran the actual downloadable decoder.
Video lossless checked canonical frames and optional PCM samples, not original
container bytes. Separate codec tests independently decoded output and FFV1
reference files and detected reordered/retimed frames and changed/missing audio.

A generated 642×64 video was rejected by the supported-profile gate, without
an output download. Invalid consent/CRF, anonymous/viewer access, other-owner
downloads, expired files, modified receipt checksums and revoked operator
authority were also rejected. Tests exercised persistent list/readback,
same-request retry, queued/running cancellation, orphaned-running-job recovery,
deletion and retained receipts. Orphaned-state recovery is a source fixture,
not a witnessed physical restart.

## Production acceptance remains target-specific

| Profile / target | Established here | Blocking requirements before target production acceptance |
| --- | --- | --- |
| NC2 / development Linux worker | Actual encoding, strict restoration, delivered decoder, persistence and owner-authorized downloads | Exact-release signature verification, representative approved workload, independent installed-target qualification |
| Video / development Linux worker | Actual isolated FFV1 and libx264 execution, restoration/quality checks and authorized playable downloads | Supported FFmpeg/ffprobe build, working unshare/prlimit, exact release and independent target/workload qualification |
| Hosted private-storage worker | Authorized workspace/profile/entitlement gates and rendering tested | Actual hosted storage/custody and retention acceptance, release/target/workload qualification; no real cloud file job was run here |
| Installed Mac/Windows video | Unsupported in this Linux-isolated worker | Native worker implementation and independent acceptance; never silently send local files to hosted custody |
| Installed Mac/Pi NC2 | No physical target checked in this run | Verify installed exact release, native runtime, local custody and real workload; source fixtures do not satisfy this |
| Full Codebook | Separate signed-artifact evaluation and independent promotion contract retained | Pinned trust, exact signed artifact, representative acceptance with independent attestation, explicit promotion and target/release qualification |

The console's readiness panel reports current dependency availability and
historical verified job results separately. It does not infer missing release
or installed-target evidence. Runtime errors remain errors; no external
processing fallback is introduced.

File receipts are server-retained SHA-256 checksums, not signatures. PCM
disposition records a bounded policy result, never automatic compliance or
independent approval. Nucleus compression is not encryption. Network telemetry,
native field servers, Codebook evaluation and the manual file console remain
separate operating paths.

## Reproduce without touching customer data

Run from the repository root:

```sh
pnpm run qualify:nucleus-file-workspace-db
```

This is the separately named **database-backed file-workspace qualification**,
not `qualify:nucleus-pcm`. The latter intentionally continues to report
`fileWorkspacePersistence: NOT_VERIFIED`. The database command uses the existing
native `initdb`/`pg_ctl`/`createdb` harness with a new private socket-only cluster
and the production schema on every invocation. It never connects to a working
database, truncates tables, or uses containers. It needs those PostgreSQL tools,
the installed workspace dependencies, pnpm, Node, and a non-root account able to
run PostgreSQL. Missing prerequisites, failed schema setup, missing required
cases, skipped tests and failed assertions all fail qualification.

The wrapper supplies an allowlisted environment (PATH plus a fresh HOME/TMPDIR
and fixed test settings), not inherited `DATABASE_URL`, `PG*`, session keys,
integration secrets, `NODE_OPTIONS` or shell startup hooks. The harness creates
its own fixture URL/session key. Before test writes, the fixture independently
checks private runner metadata and the connected server's database and data
directory. Synthetic named users and generated bytes are confined to this
cluster and temporary file custody; cluster shutdown and removal happen on exit.
No customer data is copied. The selected NC2 cases cover actual multipart upload,
durable queue/list/readback, NC2 encoding/restoration, delivered decoder and
downloads, owner isolation, idempotent request retries/conflicts, queued
cancellation, orphaned-running-row recovery, expiry/deletion and retained
receipt checks (including altered-checksum rejection and authority revocation).
Recovery here is an interrupted-state fixture, not a witnessed process crash
or physical Mac/Pi restart.

Video is deliberately separate:

```sh
pnpm run qualify:nucleus-file-workspace-video
```

This command requires the actual Linux FFmpeg/ffprobe + unshare/prlimit
capabilities, FFV1/libx264, PSNR and SSIM. Unsupported execution **fails** this
video qualification instead of silently skipping; it does not invalidate an
independent NC2 pass or establish native Mac/Windows video support. Both commands
write a private `qualification.json`, Vitest JSON and fixture log in a fresh
`generated-artifacts/nucleus-file-workspace-*` directory. NC2 reports video
`NOT_RUN_SEPARATE_QUALIFICATION_REQUIRED`; a database-backed pass is not
installed-target acceptance, signed evidence, production readiness or activation.

For the opt-in synthetic control study, choose a **new** report filename:

```sh
mkdir -p generated-artifacts
COMPRESSION_SYNTHETIC_BENCHMARK=1 \
COMPRESSION_SYNTHETIC_REPORT="$PWD/generated-artifacts/nucleus-synthetic-new.json" \
bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/services/compression/jobs.integration.test.ts \
  -t 'measures synthetic workloads'
```

The report is an unsigned test output, not release evidence. The report writer
refuses overwrite. Generated inputs and local copies are removed by fixture
teardown; generated reports are excluded from Git and deployment.
