import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { executeData, restoreNc2File } from "./data.js";
import { executeVideo, mediaCapability } from "./media.js";
import { hash } from "./policy.js";

const phase = async () => {};
const media = await mediaCapability();
export function makeVideoFixture(dir: string) {
  execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=96x64:rate=10",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=16000", "-t", "1", "-c:v", "ffv1", "-pix_fmt", "yuv420p", "-threads", "1",
    "-c:a", "pcm_s16le", "-metadata", "title=Source fixture", "-f", "matroska", join(dir, "input")]);
}
describe("real compression codecs", () => {
  it("round trips binary NC2, accounts for expansion and rejects corruption", async () => {
    const input = Buffer.alloc(32000, 254);
    const result = await executeData(input, phase);
    expect(result.restoredSha256).toBe(hash(input));
    expect(restoreNc2File(result.output)).toEqual(input);
    expect(result.output.length).toBeLessThan(input.length);
    const noisy = randomBytes(4096);
    const raw = await executeData(noisy, phase);
    expect(raw.output.length).toBeGreaterThan(noisy.length);
    expect(restoreNc2File(raw.output)).toEqual(noisy);
    raw.output[raw.output.length - 1] = raw.output[raw.output.length - 1]! ^ 1;
    expect(() => restoreNc2File(raw.output)).toThrow(/checksum/);
  });
  for (const mode of ["video-lossless", "video-lossy"] as const) {
    it.skipIf(!media.ffv1 || !media.x264)(`encodes and verifies ${mode} with audio and real baseline`, async () => {
      const dir = await mkdtemp(join(tmpdir(), "compression-codec-test-"));
      try {
        makeVideoFixture(dir);
        const bytes = await readFile(join(dir, "input"));
        const r = await executeVideo(mode, bytes, mode === "video-lossy" ? 20 : null, dir, new AbortController().signal, phase);
        expect(r.output.length).toBeGreaterThan(0);
        expect(r.baseline.bytes).toBeGreaterThan(0);
        expect(r.details.frames).toBe(10);
        expect(r.details.inputPcmSha256).toMatch(/^[a-f0-9]{64}$/);
        expect(r.details.outputPcmSha256).toBe(r.details.inputPcmSha256);
        expect(r.restoredSha256).toBeUndefined();
        if (mode === "video-lossless") {
          expect(r.details.inputFrameSequenceSha256).toBe(r.details.outputFrameSequenceSha256);
          expect(r.pcmVerdict).toBe("verified_canonical_samples");
        } else {
          expect(r.details.inputFrameSequenceSha256).not.toBe(r.details.outputFrameSequenceSha256);
          expect(r.details.quality).toMatchObject({ psnrDb: expect.any(Number), ssim: expect.any(Number) });
          expect(r.pcmVerdict).toBe("quality_bounded_lossy");
        }
        if (process.env.EPHEMERAL_DATABASE_TESTS) console.info(mode, { input: bytes.length, output: r.output.length, baseline: r.baseline, quality: r.details.quality, encodeMs: r.encodeMs });
      } finally { await rm(dir, { recursive: true, force: true }); }
    });
  }
  it.skipIf(!media.ffv1)("rejects a corrupt recognized video container", async () => {
    const dir = await mkdtemp(join(tmpdir(), "compression-bad-test-"));
    try {
      const broken = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0xff]);
      await writeFile(join(dir, "input"), broken);
      await expect(executeVideo("video-lossless", broken, null, dir, new AbortController().signal, phase)).rejects.toThrow(/could not be read/);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
