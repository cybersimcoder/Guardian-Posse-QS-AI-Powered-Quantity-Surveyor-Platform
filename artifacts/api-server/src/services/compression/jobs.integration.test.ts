import express from "express";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { generatePlatformToken } from "../../middleware/security.js";
import { registerCompressionRoutes } from "../../routes/nucleus-compression.js";
import { isProtectedPrivateObjectPath } from "../../routes/storage.js";
import { readyJobs } from "./jobs.js";
import { mediaCapability } from "./media.js";
import { hash, type Mode } from "./policy.js";
import { assertGovernorTestDatabase, governorTestPreflight } from "../../../scripts/guardian-governor-test-isolation.js";
import { applicationLifecycle } from "../../lib/applicationLifecycle.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1";
// Synchronous children block Vitest's timer; enforce the deadline in Node too.
const commandDeadline = { timeout: 15_000, killSignal: "SIGKILL" as const };
const qualification = process.env.COMPRESSION_DATABASE_QUALIFICATION;
if (qualification && !["nc2", "video"].includes(qualification)) throw new Error("Unknown compression qualification profile");
const owner = randomUUID();
const other = randomUUID();
const viewer = randomUUID();
let dir: string;
let port: number;
let server: ReturnType<express.Express["listen"]>;
const api = "/nucleus/local-compression";
const email = (id: string) => `${id}@compression.test`;
function send(path: string, who: string | null = owner, init: RequestInit = {}) {
  return fetch(`http://127.0.0.1:${port}${path}`, { ...init,
    headers: who ? { Authorization: `Bearer ${generatePlatformToken(who, email(who), "Fixture operator", "operator")}` } : {} });
}
async function json(path: string, init: RequestInit = {}, status = 200, who = owner) {
  const r = await send(`${api}${path}`, who, init);
  const body = await r.json();
  expect(r.status, JSON.stringify(body)).toBe(status);
  return body;
}
function upload(bytes: Buffer, mode: Mode, requestId = randomUUID(), crf?: number) {
  const body = new FormData();
  body.set("file", new Blob([new Uint8Array(bytes)]), mode.startsWith("video") ? "fixture.mkv" : "binary.dat");
  body.set("mode", mode); body.set("requestId", requestId); body.set("custodyConfirmed", "true");
  if (crf !== undefined) body.set("crf", String(crf));
  return { method: "POST", body };
}
async function until(id: string, state: string) {
  let result;
  for (let i = 0; i < 100; i++) {
    result = await json(`/${id}`);
    if (result.state === state) return result;
    if (!["queued", "running"].includes(result.state) && state !== "deleted") break;
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error(`Expected ${state}; observed ${JSON.stringify(result)}`);
}
beforeAll(async () => {
  if (!enabled) return;
  // Opt-in alone is not permission to write to a working database. Bind the
  // connection to a private runner-owned cluster before any fixture mutation.
  await governorTestPreflight();
  await assertGovernorTestDatabase(pool);
  dir = await mkdtemp(join(tmpdir(), "compression-jobs-test-"));
  vi.stubEnv("GP_AUTH_MODE", "local");
  vi.stubEnv("GOVERNED_NUCLEUS_STATE_DIR", dir);
  await readyJobs();
  for (const [id, role] of [[owner, "operator"], [other, "operator"], [viewer, "viewer"]] as const)
    await pool.query("INSERT INTO platform_users(id,email,name,password_hash,role) VALUES($1,$2,'Fixture',$3,$4)", [id, email(id), "fixture-not-a-password", role]);
  await new Promise<void>(resolve => {
    const app = express();
    registerCompressionRoutes(app, async (_req, res) => { res.sendStatus(401); return null; });
    server = app.listen(0, "127.0.0.1", () => { port = (server.address() as { port: number }).port; resolve(); });
  });
});
afterAll(async () => {
  if (!enabled) return;
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  // Stop and drain the real worker before deleting its private file custody.
  await applicationLifecycle.shutdown();
  await pool.end();
  if (dir) await rm(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});
if (qualification !== "video") {
it("keeps compression storage out of generic serving paths", () => {
  expect(isProtectedPrivateObjectPath("nucleus-compression/x/output")).toBe(true);
  expect(isProtectedPrivateObjectPath("x/../%4eucleus-Compression/x/input")).toBe(true);
  expect(isProtectedPrivateObjectPath("uploads/not-compression.bin")).toBe(false);
});
it.skipIf(!enabled)("authenticates jobs, restores exact data, handles retries, cancels and recovers stale jobs, and purges only copies", async () => {
  expect((await send(api, null)).status).toBe(401);
  expect((await send(api, viewer)).status).toBe(403);
  expect((await send("/white-label-customers/acme/compression")).status).toBe(404);
  // Block the worker to reliably exercise queued cancellation and recovery.
  const lock = await pool.connect();
  try {
    await lock.query("SELECT pg_advisory_lock(hashtext('wl-compression-worker:native'))");
    const { id: cancelled } = await json("", upload(Buffer.from("cancel me"), "data-lossless"), 202);
    expect((await json(`/${cancelled}/cancel`, { method: "POST" })).state).toBe("cancelled");
    expect((await json(`/${cancelled}`)).receipt).toBeNull();
    await json(`/${cancelled}/download/output`, {}, 404);
    const { id: stale } = await json("", upload(Buffer.from("interrupted"), "data-lossless"), 202);
    await lock.query("UPDATE wl_compression_jobs SET state='running',phase='encoding' WHERE id=$1", [stale]);
    await lock.query("SELECT pg_advisory_unlock(hashtext('wl-compression-worker:native'))");
    expect((await until(stale, "interrupted")).error).toContain("Worker stopped");
    expect((await json(`/${stale}`)).receipt).toBeNull();
    await json(`/${stale}/download/output`, {}, 404);
  } finally { lock.release(true); }
  const input = randomBytes(2048);
  const requestId = randomUUID();
  const job = await json("", upload(input, "data-lossless", requestId), 202);
  expect((await json("", upload(input, "data-lossless", requestId), 202)).id).toBe(job.id);
  await json("", upload(Buffer.from("different"), "data-lossless", requestId), 409);
  await json(`/${job.id}/download/output`, {}, 404, other);
  await json(`/${job.id}/download/receipt`, {}, 404, other);
  await json(`/${job.id}`, {}, 404, other);
  await json(`/${job.id}/cancel`, { method: "POST" }, 404, other);
  await json(`/${job.id}`, { method: "DELETE" }, 404, other);
  expect((await json("", {}, 200, other)).jobs).toEqual([]);
  const final = await until(job.id, "succeeded");
  expect(final.receipt.result.netSavingsBytes).toBe(-42 - final.receipt.result.decoderOverheadBytes);
  const restored = await send(`${api}/${job.id}/download/restored`);
  expect(restored.status).toBe(200);
  expect(Buffer.from(await restored.arrayBuffer())).toEqual(input);
  const decoderResponse = await send(`${api}/${job.id}/download/decoder`);
  expect(decoderResponse.status).toBe(200);
  const decoder = Buffer.from(await decoderResponse.arrayBuffer());
  expect(decoder.length).toBe(final.receipt.result.decoderOverheadBytes);
  expect(hash(decoder)).toBe(final.receipt.result.details.decoderSha256);
  const nc2 = Buffer.from(await (await send(`${api}/${job.id}/download/output`)).arrayBuffer());
  await writeFile(join(dir, "nc2f-v1-decode.cjs"), decoder);
  await writeFile(join(dir, "packed.nc2"), nc2);
  execFileSync(process.execPath, [join(dir, "nc2f-v1-decode.cjs"), join(dir, "packed.nc2"), join(dir, "restored.bin")], commandDeadline);
  expect(await readFile(join(dir, "restored.bin"))).toEqual(input);
  expect((await json("", {})).jobs.some((j: { id: string }) => j.id === job.id)).toBe(true);
  await json(`/${job.id}`, { method: "DELETE" });
  await json(`/${job.id}/download/output`, {}, 410);
  const receipt = await json(`/${job.id}/download/receipt`);
  expect(receipt.digest).toBe(final.receipt.digest);
  expect(receipt.trust).toContain("not a signature");
  for (let i = 0; i < 100; i++) {
    if ((await json(`/${job.id}`)).phase === "files-deleted") break;
    await new Promise(r => setTimeout(r, 100));
  }
  await expect(stat(join(dir, "compression-jobs", job.id, "output"))).rejects.toHaveProperty("code", "ENOENT");
// The two state polls permit 15s each and purge permits 10s, before HTTP/codec
// assertions. Keep those bounds intact; allow the whole sequence to finish.
}, 60_000);
}
if (qualification !== "nc2") {
it.skipIf(!enabled)("runs both video modes through authorized upload, worker, result, and playable download", async context => {
  const caps = await mediaCapability();
  if (!caps.ffv1 || !caps.x264) {
    if (process.env.COMPRESSION_VIDEO_QUALIFICATION === "1")
      throw new Error("Video qualification requires isolated FFmpeg/ffprobe with FFV1, libx264, PSNR and SSIM; no video acceptance established.");
    context.skip(); return;
  }
  execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=96x64:rate=10",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=16000", "-t", "1", "-c:v", "ffv1", "-pix_fmt", "yuv420p", "-threads", "1",
    "-c:a", "pcm_s16le", "-metadata", "title=Generated qualification sample", join(dir, "source.mkv")], commandDeadline);
  const input = await readFile(join(dir, "source.mkv"));
  for (const [mode, crf, encoder] of [["video-lossless", undefined, "ffv1"], ["video-lossy", 20, "h264"]] as const) {
    const { id } = await json("", upload(input, mode, randomUUID(), crf), 202);
    const final = await until(id, "succeeded");
    expect(final.receipt.result.pcmVerdict).toBe(mode === "video-lossless" ? "verified_canonical_samples" : "quality_bounded_lossy");
    const output = await send(`${api}/${id}/download/output`);
    expect(output.status).toBe(200);
    const path = join(dir, `${mode}.mkv`);
    await writeFile(path, Buffer.from(await output.arrayBuffer()));
    expect(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name", "-of", "csv=p=0", path], { ...commandDeadline, encoding: "utf8" }).trim()).toBe(encoder);
    expect(await readFile(join(dir, "source.mkv"))).toEqual(input);
    console.info(mode, { inputBytes: input.length, outputBytes: final.receipt.result.outputBytes,
      netSavingsBytes: final.receipt.result.netSavingsBytes, encodeMs: final.receipt.result.encodeMs,
      verifyMs: final.receipt.result.verifyMs, baseline: final.receipt.result.baseline, quality: final.receipt.result.details.quality });
  }
  const { id } = await json("", upload(input, "video-lossy", randomUUID(), 20), 202);
  await until(id, "running");
  expect((await json(`/${id}/cancel`, { method: "POST" })).phase).toBe("cancellation-requested");
  expect((await until(id, "cancelled")).receipt).toBeNull();
  await json(`/${id}/download/output`, {}, 404);
}, 35_000);
}

if (qualification !== "video") {
it.skipIf(!enabled)("rejects unsupported input, blocks expired or altered results, and rechecks named operator authority", async () => {
  const malformed = upload(Buffer.from("not a supported video"), "video-lossy", randomUUID(), 20);
  const cap = await mediaCapability();
  if (cap.x264) {
    const { id } = await json("", malformed, 202);
    expect((await until(id, "rejected")).error).toMatch(/supported video track/);
    await json(`/${id}/download/output`, {}, 404);
  }
  const noConsent = upload(Buffer.from("consent required"), "data-lossless");
  (noConsent.body as FormData).set("custodyConfirmed", "false");
  await json("", noConsent, 400);
  const invalidCrf = upload(Buffer.from("invalid settings"), "video-lossy", randomUUID(), 40);
  await json("", invalidCrf, 400);
  const { id } = await json("", upload(Buffer.from("retained exact result".repeat(200)), "data-lossless"), 202);
  const result = await until(id, "succeeded");
  expect((await json(`/${id}`)).receipt).toEqual(result.receipt);
  await pool.query("UPDATE wl_compression_jobs SET expires=now()-interval '1 second' WHERE id=$1", [id]);
  await json(`/${id}/download/output`, {}, 410);
  // The receipt survives expiry, but altered evidence is never returned as verified.
  expect((await json(`/${id}/download/receipt`)).digest).toBe(result.receipt.digest);
  await pool.query(`UPDATE wl_compression_jobs SET receipt=jsonb_set(receipt,'{result,outputBytes}','1') WHERE id=$1`, [id]);
  expect((await json(`/${id}`)).receipt).toBeNull();
  await json(`/${id}/download/receipt`, {}, 503);

  const lock = await pool.connect();
  let revoked: string;
  try {
    await lock.query("SELECT pg_advisory_lock(hashtext('wl-compression-worker:native'))");
    revoked = (await json("", upload(Buffer.from("must not run after revocation"), "data-lossless"), 202)).id;
    await pool.query("UPDATE platform_users SET active=false WHERE id=$1", [owner]);
  } finally {
    await lock.query("SELECT pg_advisory_unlock(hashtext('wl-compression-worker:native'))");
    lock.release();
  }
  try {
    expect((await send(`${api}/${revoked!}/download/output`)).status).toBe(403);
    for (let i = 0; i < 100; i++) {
      const { rows: [row] } = await pool.query("SELECT state,receipt FROM wl_compression_jobs WHERE id=$1", [revoked!]);
      if (row.state === "rejected") { expect(row.receipt).toBeNull(); return; }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error("Worker did not reject the revoked operator's queued job.");
  } finally { await pool.query("UPDATE platform_users SET active=true WHERE id=$1", [owner]); }
}, 30_000);
}

// Opt-in study: never reads operator-provided paths or submits to a remote host.
if (!qualification) {
it.skipIf(!enabled || process.env.COMPRESSION_SYNTHETIC_BENCHMARK !== "1")("measures synthetic workloads through the compression console API", async () => {
  const reportPath = process.env.COMPRESSION_SYNTHETIC_REPORT;
  if (!reportPath) throw new Error("Set COMPRESSION_SYNTHETIC_REPORT to a new private results file.");
  const caps = await mediaCapability();
  expect(caps).toMatchObject({ ffv1: true, x264: true });
  const runFfmpeg = (args: string[]): Buffer => execFileSync("ffmpeg", args, commandDeadline);
  const makeClip = async (name: string, filter: string, seconds: string, audio = false) => {
    const path = join(dir, `${name}.mkv`);
    runFfmpeg(["-nostdin", "-v", "error", "-filter_threads", "1", "-f", "lavfi", "-i", filter,
      ...(audio ? ["-f", "lavfi", "-i", "sine=frequency=440:sample_rate=16000", "-c:a", "pcm_s16le"] : []),
      "-t", seconds, "-c:v", "libx264", "-preset", "medium", "-crf", "18",
      "-pix_fmt", "yuv420p", "-threads", "1", path]);
    return readFile(path);
  };
  const logs = Buffer.from(Array.from({ length: 8192 }, (_, i) =>
    `2026-01-01T00:${String(Math.floor(i / 60) % 60).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}Z rack=${i % 16} worker=${i % 64} status=${i % 31 ? "ok" : "retry"} request=${String(i).padStart(6, "0")}\n`,
  ).join(""));
  const controls: { name: string; input: Buffer; modes: Mode[] }[] = [
    { name: "generated-service-logs", input: logs, modes: ["data-lossless"] },
    { name: "gzip-of-generated-service-logs", input: gzipSync(logs, { level: 9 }), modes: ["data-lossless"] },
    { name: "generated-camera-motion-and-tone",
      input: await makeClip("camera", "testsrc2=size=320x240:rate=15", "4", true),
      modes: ["video-lossless", "video-lossy"] },
    { name: "generated-screen-grid-and-pointer",
      input: await makeClip("screen", "color=c=0x20304a:s=640x360:r=15,drawgrid=w=80:h=40:t=1:c=white@0.5,drawbox=x=20:y=20:w=140:h=22:c=cyan:t=fill,drawbox=x=300:y=80:w=20:h=20:c=yellow:t=fill:enable='lt(mod(t,2),1)'", "4"),
      modes: ["video-lossless", "video-lossy"] },
  ];
  const measuredSizes = new Map<string, number>();
  const measurements: Record<string, unknown>[] = [];
  for (let repeat = 1; repeat <= 3; repeat++) {
    for (const { name, input, modes } of controls) for (const mode of modes) {
      const crf = mode === "video-lossy" ? 23 : undefined;
      const { id } = await json("", upload(input, mode, randomUUID(), crf), 202);
      const final = await until(id, "succeeded");
      const { result } = await json(`/${id}/download/receipt`);
      expect(result).toEqual(final.receipt.result);
      expect(result.inputSha256).toBe(hash(input));
      expect(result.inputBytes).toBe(input.length);
      const downloadBytes = async (kind: string) => {
        const response = await send(`${api}/${id}/download/${kind}`);
        expect(response.status).toBe(200);
        return Buffer.from(await response.arrayBuffer());
      };
      const output = await downloadBytes("output");
      expect(output.length).toBe(result.outputBytes);
      expect(hash(output)).toBe(result.outputSha256);
      const netDeliveredBytes = output.length + result.decoderOverheadBytes;
      expect(result.netSavingsBytes).toBe(input.length - netDeliveredBytes);
      if (mode === "data-lossless") {
        expect(result.restoredSha256).toBe(hash(input));
        expect((await downloadBytes("restored")).equals(input)).toBe(true);
        const decoder = await downloadBytes("decoder");
        expect(decoder.length).toBe(result.decoderOverheadBytes);
        expect(hash(decoder)).toBe(result.details.decoderSha256);
        const packed = join(dir, "benchmark.nc2");
        const restored = join(dir, "benchmark-restored");
        const standalone = join(dir, "benchmark-decoder.cjs");
        await writeFile(packed, output);
        await writeFile(standalone, decoder);
        execFileSync(process.execPath, [standalone, packed, restored], commandDeadline);
        expect((await readFile(restored)).equals(input)).toBe(true);
        await rm(restored);
        const gzip = gzipSync(input, { level: 6 });
        expect(gzip.length).toBe(result.baseline.bytes);
        expect(gunzipSync(gzip).equals(input)).toBe(true);
      } else {
        expect(result.decoderOverheadBytes).toBe(0);
        expect(result.details.frames).toBe(60);
        expect(result.details.inputPcmSha256).toEqual(name.includes("tone") ? expect.stringMatching(/^[a-f0-9]{64}$/) : null);
        expect(result.details.outputPcmSha256).toBe(result.details.inputPcmSha256);
        if (mode === "video-lossless") {
          expect(result.pcmVerdict).toBe("verified_canonical_samples");
          expect(result.details.inputFrameSequenceSha256).toMatch(/^[a-f0-9]{64}$/);
          expect(result.details.outputFrameSequenceSha256).toBe(result.details.inputFrameSequenceSha256);
        } else {
          expect(result.pcmVerdict).toBe("quality_bounded_lossy");
          for (const q of [result.details.quality, result.details.baselineQuality]) {
            expect(Number.isFinite(q.psnrDb) || q.psnrDb === "infinite").toBe(true);
            expect(q.ssim).toBeGreaterThanOrEqual(0);
            expect(q.ssim).toBeLessThanOrEqual(1);
          }
        }
      }
      for (const [metric, value] of Object.entries({ inputBytes: input.length, netDeliveredBytes, baselineBytes: result.baseline.bytes })) {
        const key = `${name}/${mode}/${metric}`;
        expect(value).toBe(measuredSizes.get(key) ?? value);
        measuredSizes.set(key, value);
      }
      measurements.push({ name, repeat, mode, crf: crf ?? null, netDeliveredBytes, ...result });
    }
  }
  // Keep the 19 submissions below the route's per-minute mutation limit. The
  // integration teardown removes this run's entire private temporary custody.
  const outOfProfile = await makeClip("oversize-profile", "testsrc2=size=642x64:rate=10", "1");
  const { id } = await json("", upload(outOfProfile, "video-lossless"), 202);
  const rejected = await until(id, "rejected");
  expect(rejected.error).toMatch(/Unsupported media profile/);
  expect(rejected.receipt).toBeNull();
  await json(`/${id}/download/output`, {}, 404);
  const rejection = { name: "generated-642x64-video", inputBytes: outOfProfile.length, reason: rejected.error };
  await writeFile(reportPath, `${JSON.stringify({ kind: "synthetic-controls-only", measurements, rejection }, null, 2)}\n`,
    { flag: "wx", mode: 0o600 });
}, 180_000);
}
