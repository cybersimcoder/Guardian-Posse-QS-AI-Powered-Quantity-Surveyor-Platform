# Compression Operations Console — data-center workload benchmark

**Run date:** 2026-11-24 (UTC). **Status:** Synthetic procedure verified;
customer measurements pending. No customer input, approved benchmark custody
record, or customer-qualified target was available for this study. No customer
file was read, transferred or published.

## Workload and custody gate

Make the admission decision for each exact input before selecting it in the
console. A data owner must authorize the sample or specific derivative, its
processing purpose, its exact destination and custody (including scratch files,
job database, output, backups/replicas and retention), and the evidence that can
leave that custody. Record the approval reference, owner/operator/reviewer,
qualified host and source revision, class, size and exact input hash in the
private run record. The console's custody checkbox attests that the operator made
this decision; it does not grant permission. Do not substitute a host, upload to
an unapproved service, or downscale/trim/redact a file to make it admissible
without approval for that derivative. An approved derivative is not evidence
about the original.

| Workload | Customer input and execution status | Generated control used for procedure verification |
|---|---|---|
| Service logs | Absent; no approval or size supplied; pending | 8,192 generated UTF-8 lines with periodic rack, worker and status fields and sequential request numbers |
| Pre-compressed archives | Absent; no approval or size supplied; pending | The generated log file compressed as a gzip archive at level 9 |
| Camera footage | Absent; no approval or size supplied; pending | FFmpeg moving test pattern, 320×240 at 15 fps for 4 s, mono 16 kHz PCM test tone |
| Screen recordings | Absent; no approval or size supplied; pending | FFmpeg generated grid and blinking block, 640×360 at 15 fps for 4 s, no audio |

Treat log and archive inputs as opaque bytes (do not extract archives). The file
limit is 8 MiB. Video requires MP4/MOV or Matroska with one progressive H.264 or
FFV1 8-bit YUV420 track, even dimensions from 8×8 through 640×480, at most 30 fps
and 15 seconds, and at most one supported mono/stereo audio track (8–48 kHz AAC,
FLAC, Opus or PCM s16le). Chapters, rotation side data and extra tracks are
rejected. The output cap is 64 MiB. Do not bypass policy or broaden support for a
run. For absent, unapproved, unsupported, quality-rejected or failed cases, record
the status and reason, not zero-byte measurements. Customer media, logs, job
receipts, file hashes and identifiers stay in approved custody; only explicitly
cleared aggregate results may leave it.

## Test target and repeatable procedure

- **Synthetic target:** Isolated Replit Linux x86-64 development runner, kernel
  6.18.65, Intel Xeon Platinum 8581C, eight visible logical CPUs and an
  eight-CPU quota. This is a virtualized/shared environment; repeat timings can
  vary. Node 22.23.5, zlib 1.3.2, PostgreSQL 16.10, FFmpeg/ffprobe 7.1.1
  (libavcodec 61, x264 core 164, Nix build `0-unstable-2025-01-03`).
  Console source revision: `5f6c89cf0bf49aa62c6ab07dc2b680c5767eadeb`;
  benchmark-only test added alongside this report. Policy: `pcm-compression-v1`.
- **Synthetic scope and qualification:** The existing codec and job integration
  tests passed (7 tests, no skips) on this runner before the study. Both media
  capabilities were available through the existing Linux `unshare -Urn` and
  `prlimit` path. The study uses the real local-auth console routes, local worker
  and downloads with a fixture operator, loopback Express listener, disposable
  PostgreSQL on a private Unix socket and temporary local Nucleus custody.
  It does not use the hosted Composer, App Storage, a production database,
  a physical data-center host or a native Mac video worker. No browser session
  was used.
- **Reproduce the generated-control run** from the repository root with the
  checked-out workspace dependencies and the above Linux prerequisites:

  ```sh
  bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
    src/services/compression/codec.test.ts \
    src/services/compression/jobs.integration.test.ts

  report_dir="$(mktemp -d -t gp-compression-report-XXXXXX)"
  COMPRESSION_SYNTHETIC_BENCHMARK=1 \
  COMPRESSION_SYNTHETIC_REPORT="$report_dir/results.json" \
    bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
    src/services/compression/jobs.integration.test.ts \
    -t 'measures synthetic workloads'
  ```

  The opt-in benchmark generates all input locally, saves no media to the repo,
  and writes a new private JSON file with a measurement record for each repeat
  and an explicit rejection record. It does not overwrite an existing report
  or take a customer input path or a remote endpoint. Keep the JSON outside
  the repository. Media controls use H.264 `medium` CRF 18 in Matroska,
  yuv420p, one encoder thread
  and PCM s16le where present. Exact generator settings are in
  [`jobs.integration.test.ts`](../../artifacts/api-server/src/services/compression/jobs.integration.test.ts).
- **Repeat conditions:** Three serial jobs per workload and mode, cycling the
  same workload order each round, with no discarded warmup and no deliberate
  cache flush or fixed CPU affinity. The existing qualification run preceded
  the study. Reference and candidate run on the same source bytes and worker,
  with the reference always second. There were no concurrent compression jobs;
  other runner load was not controlled. Record and control background load
  for a customer run.
  Report byte counts and the median and range of wall times; do not interpret
  three repetitions as capacity, a latency SLA, or a statistical speed claim.
- **Timing and bytes:** `encodeMs` is the console's software encode wall time
  (video includes FFmpeg subprocess and size check); `verifyMs` is its
  candidate verification wall time; `baseline.encodeMs` uses the same codec
  family’s timing convention for the reference. `elapsedMs` starts when the
  worker begins execution and includes input read, verification, reference and
  output storage, not upload, queue wait, download or final receipt write.
  Net delivered bytes are the downloaded output plus required decoder bytes
  once per independently delivered file. Installed Node/gzip/player runtimes
  and optional audit receipts are not per-delivery sidecars; report them
  separately if the recipient does not already have them.

### Measured settings

| Mode | Console candidate | Console reference on the same input |
|---|---|---|
| Data (byte-exact) | Nucleus NC2-LZ77 v2 / NC2F v1; encoder selects packed or raw, with 42-byte NC2F framing and portable decoder counted | gzip level 6 via Node zlib 1.3.2, default other options, no sidecar with gzip already available |
| Lossless video (decoded samples) | FFV1 level 3 range coder (`coder=1`) in Matroska | FFV1 level 3 Rice coder (`coder=0`) in Matroska |
| Lossy video | libx264 `medium` CRF 23 in Matroska | libx264 `veryfast` CRF 23 in Matroska |

Both video encodes use FFmpeg 7.1.1, yuv420p, one decode and one encode
thread, timestamp passthrough, no autorotation, source metadata/chapter
mapping disabled, and PCM s16le audio when present. Video has no delivered
sidecar; a compatible already-installed player is required. The console uses
the same aligned-frame FFmpeg PSNR/SSIM method for both lossy outputs and
applies a 30 dB minimum to the candidate. Equal CRF is **not** equal quality.

### Run approved inputs on the qualified target

Use the [Compression Operations Console section](GUARDIAN_POSSE_OPERATIONS_MANUAL.md#compression-operations-console-file-jobs)
to confirm the displayed custody destination and authorized named operator.
Retain independent qualification for that exact target and mode before customer
submission. In the approved custody, submit one job at a time, use the settings
above, repeat against the same approved bytes, and save each terminal result and
reference measurement. For data download the NC2F, the restored file and the
matching standalone decoder; run it with Node 20+ to a new private output and
compare original/restored bytes (`cmp -s` on the approved host). For lossless
video verify matching ordered decoded-frame and optional PCM hashes and the
console alignment verdict; for lossy video retain both candidate and reference
PSNR/SSIM and the verdict. Do not treat the console's unkeyed receipt checksum as
a signature or infer original container restoration from decoded video.

Record input, output, sidecar and reference sizes; measured settings and
wall times; verification scope and verdict; and all rejected or missing cases.
Confirm output access and active-copy cleanup under the approved retention plan
(console file retention is 24 hours; replicas, backups and soft-delete are
separate). Export only the reviewed summary, never the input/output or raw
receipts. If no customer target or approval is available, stop at the synthetic
procedure and leave the four customer rows pending.

## Observed results — synthetic controls only

All 18 jobs below completed successfully and passed the applicable checks.
Each row summarizes three repeats; all byte counts and lossy quality values
were stable across the three. Negative savings mean expansion versus the input.

| Generated input and mode | Input bytes | Output bytes | Sidecar bytes | Net delivered bytes | Reference delivered bytes | Net saving vs input |
|---|---:|---:|---:|---:|---:|---:|
| Service logs / NC2F | 518,683 | 115,665 | 2,086 | 117,751 | 61,845 | 77.30% |
| Gzip archive / NC2F | 53,127 | 48,664 | 2,086 | 50,750 | 33,159 | 4.47% |
| Camera motion / FFV1 | 277,661 | 758,024 | 0 | 758,024 | 890,245 | −173.00% |
| Camera motion / H.264 | 277,661 | 233,269 | 0 | 233,269 | 233,680 | 15.99% |
| Screen grid / FFV1 | 5,910 | 294,294 | 0 | 294,294 | 491,911 | −4,879.59% |
| Screen grid / H.264 | 5,910 | 5,454 | 0 | 5,454 | 4,974 | 7.72% |

**Software wall time**, milliseconds, median (minimum–maximum):

| Generated input and mode | Candidate encode | Reference encode | Candidate verification | Worker elapsed |
|---|---:|---:|---:|---:|
| Service logs / NC2F | 20.7 (12.6–22.5) | 4.0 (3.8–4.1) | 18.3 (14.0–20.5) | 52.4 (35.5–52.7) |
| Gzip archive / NC2F | 11.4 (7.9–11.9) | 2.2 (2.0–2.2) | 3.4 (1.6–5.4) | 21.6 (15.7–23.2) |
| Camera motion / FFV1 | 208.7 (207.6–258.0) | 188.4 (178.2–190.4) | 760.8 (748.1–768.2) | 1,302.6 (1,296.0–1,343.2) |
| Camera motion / H.264 | 292.6 (281.0–295.4) | 210.3 (200.2–219.7) | 869.0 (829.8–880.2) | 1,647.6 (1,627.3–1,655.7) |
| Screen grid / FFV1 | 266.3 (246.6–276.2) | 237.7 (226.3–239.6) | 609.3 (578.3–614.6) | 1,253.6 (1,199.3–1,269.3) |
| Screen grid / H.264 | 257.7 (252.6–263.8) | 221.9 (201.0–236.0) | 664.9 (641.1–671.6) | 1,472.8 (1,432.1–1,588.9) |

**Lossy video quality**, measured against decoded source:

| Generated input | Candidate PSNR / SSIM | Reference PSNR / SSIM |
|---|---:|---:|
| Camera motion | 43.642 dB / 0.994790 | 41.502 dB / 0.992684 |
| Screen grid | 54.076 dB / 0.998608 | 51.545 dB / 0.996859 |

### Verification and tradeoffs

- **Generated logs:** The console's restoration endpoint and the downloaded
  standalone NC2F decoder each restored the exact input bytes in every repeat.
  Independently rerunning gzip level 6 matched the console's reference size
  and gunzip restored the same bytes. Both reduced delivery size, but gzip
  delivered fewer bytes for this specific generated log.
- **Generated gzip archive:** Both restoration checks recovered the original
  gzip container byte for byte, not just its decompressed contents, and the
  independently rerun gzip reference round-tripped. The NC2F decoder overhead
  materially reduced the net savings; the second gzip pass delivered fewer
  bytes on this specific input. This does not establish that arbitrary
  compressed archives can shrink under a second pass.
- **Generated camera motion:** FFV1 range coding delivered fewer bytes than
  the Rice reference, but both were larger than the original H.264 container.
  The candidate preserved the sequence of 60 decoded frames and the decoded
  PCM sample stream. Lossy `medium` emitted slightly fewer bytes and higher
  PSNR/SSIM than `veryfast` on this clip; the audio sample hash still matched.
- **Generated screen grid:** Both FFV1 encodes expanded this small H.264
  input, though the range coder delivered fewer bytes than Rice. The candidate
  preserved all 60 decoded frames; no audio was present. Lossy `medium`
  emitted more bytes than `veryfast` and had higher PSNR/SSIM on this clip.

The two lossless video verdicts check decoded images, relative video timestamps
within 1 ms, and PCM when present, not original container bytes or absolute
audio/video timing. FFV1 reference sizes are measured by the worker; this
study did not independently verify the Rice reference's decoded samples.
Lossy scores are against the decoded source, not against an uncompressed
camera master or an independently assessed perceptual quality threshold. Both
lossy candidates passed the console's 30 dB PSNR floor.

### Rejected and untested cases

The generated H.264 Matroska profile control (642×64, 10 fps, 1 s, no audio,
25,400 bytes) exceeded the 640-pixel width limit. The worker recorded
`rejected`, with no result receipt or downloadable output. It has no measured
delivery size or timing row. The four customer workload classes remain pending;
no customer input was submitted or rejected by the console.

Do not use these results to claim general codec superiority, performance at
customer scale, support beyond the stated bounds, production storage
qualification, hardware throughput, or Mac video support.
