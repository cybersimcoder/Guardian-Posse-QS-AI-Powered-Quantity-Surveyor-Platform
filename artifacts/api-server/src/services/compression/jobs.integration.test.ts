import express from "express";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { generatePlatformToken } from "../../middleware/security.js";
import { registerCompressionRoutes } from "../../routes/nucleus-compression.js";
import { isProtectedPrivateObjectPath } from "../../routes/storage.js";
import { readyJobs } from "./jobs.js";
import { mediaCapability } from "./media.js";
import { hash, type Mode } from "./policy.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1";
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
  if (dir) await rm(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});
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
    const { id: stale } = await json("", upload(Buffer.from("interrupted"), "data-lossless"), 202);
    await lock.query("UPDATE wl_compression_jobs SET state='running',phase='encoding' WHERE id=$1", [stale]);
    await lock.query("SELECT pg_advisory_unlock(hashtext('wl-compression-worker:native'))");
    expect((await until(stale, "interrupted")).error).toContain("Worker stopped");
  } finally { lock.release(true); }
  const input = randomBytes(2048);
  const requestId = randomUUID();
  const job = await json("", upload(input, "data-lossless", requestId), 202);
  expect((await json("", upload(input, "data-lossless", requestId), 202)).id).toBe(job.id);
  await json("", upload(Buffer.from("different"), "data-lossless", requestId), 409);
  await json(`/${job.id}/download/output`, {}, 404, other);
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
  execFileSync(process.execPath, [join(dir, "nc2f-v1-decode.cjs"), join(dir, "packed.nc2"), join(dir, "restored.bin")]);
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
}, 30_000);
it.skipIf(!enabled)("runs both video modes through authorized upload, worker, result, and playable download", async context => {
  const caps = await mediaCapability();
  if (!caps.ffv1 || !caps.x264) { context.skip(); return; }
  execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=96x64:rate=10",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=16000", "-t", "1", "-c:v", "ffv1", "-pix_fmt", "yuv420p", "-threads", "1",
    "-c:a", "pcm_s16le", "-metadata", "title=Generated qualification sample", join(dir, "source.mkv")]);
  const input = await readFile(join(dir, "source.mkv"));
  for (const [mode, crf, encoder] of [["video-lossless", undefined, "ffv1"], ["video-lossy", 20, "h264"]] as const) {
    const { id } = await json("", upload(input, mode, randomUUID(), crf), 202);
    const final = await until(id, "succeeded");
    expect(final.receipt.result.pcmVerdict).toBe(mode === "video-lossless" ? "verified_canonical_samples" : "quality_bounded_lossy");
    const output = await send(`${api}/${id}/download/output`);
    expect(output.status).toBe(200);
    const path = join(dir, `${mode}.mkv`);
    await writeFile(path, Buffer.from(await output.arrayBuffer()));
    expect(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name", "-of", "csv=p=0", path], { encoding: "utf8" }).trim()).toBe(encoder);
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
