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
// Test-only oracle: raw decoded planes and PCM, with ffprobe timestamps.
// Deliberately does not reuse media.ts's framehash parser or console verdict.
function canonicalSamples(file: string) {
  const options = { timeout: 15_000, maxBuffer: 8 * 1024 * 1024 };
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams",
    "-show_frames", "-show_entries",
    "stream=codec_type,width,height,channels,sample_rate:frame=media_type,best_effort_timestamp_time",
    "-of", "json", file], options).toString()) as {
      streams: { codec_type: string; width?: number; height?: number; channels?: number; sample_rate?: string }[];
      frames: { media_type: string; best_effort_timestamp_time?: string }[];
    };
  const video = probe.streams.find(s => s.codec_type === "video")!;
  const frameBytes = video.width! * video.height! * 3 / 2;
  const decode = (args: string[]) => execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-xerror",
    "-threads", "1", "-i", file, ...args, "-threads", "1", "-"], options);
  const planes = decode(["-map", "0:v:0", "-an", "-fps_mode", "passthrough",
    "-pix_fmt", "yuv420p", "-c:v", "rawvideo", "-f", "rawvideo"]);
  const pts = probe.frames.filter(f => f.media_type === "video")
    .map(f => Number(f.best_effort_timestamp_time) * 1000);
  expect(frameBytes).toBeGreaterThan(0);
  expect(planes.length % frameBytes).toBe(0);
  expect(pts.length).toBeGreaterThan(0);
  expect(pts.length).toBe(planes.length / frameBytes);
  expect(pts.every((t, i) => Number.isFinite(t) && (i === 0 || t > pts[i - 1]!))).toBe(true);
  const audio = probe.streams.find(s => s.codec_type === "audio");
  return {
    width: video.width, height: video.height,
    frames: pts.map((_, i) => hash(planes.subarray(i * frameBytes, (i + 1) * frameBytes))),
    relativeMs: pts.map(t => t - pts[0]!),
    pcm: audio ? { channels: audio.channels, sampleRate: audio.sample_rate,
      bytes: decode(["-map", "0:a:0", "-vn", "-c:a", "pcm_s16le", "-f", "s16le"]) } : null,
  };
}
function expectSameSamples(source: ReturnType<typeof canonicalSamples>, decoded: ReturnType<typeof canonicalSamples>) {
  expect([decoded.width, decoded.height]).toEqual([source.width, source.height]);
  expect(decoded.frames, "ordered YUV420 frames").toEqual(source.frames);
  expect(decoded.relativeMs).toHaveLength(source.relativeMs.length);
  decoded.relativeMs.forEach((t, i) => {
    expect(Math.abs(t - source.relativeMs[i]!), "relative timestamp drift in ms").toBeLessThanOrEqual(1);
  });
  expect(decoded.pcm, "optional PCM samples and format").toEqual(source.pcm);
}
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
  for (const withAudio of [true, false]) {
    it.skipIf(!media.ffv1)(`independently verifies the Rice reference against its source (${withAudio ? "PCM" : "no audio"})`, async () => {
      const dir = await mkdtemp(join(tmpdir(), "compression-rice-control-"));
      try {
        makeVideoFixture(dir);
        if (!withAudio) {
          execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-i", join(dir, "input"),
            "-map", "0:v:0", "-c", "copy", "-f", "matroska", join(dir, "silent")], { timeout: 15_000 });
          await writeFile(join(dir, "input"), await readFile(join(dir, "silent")));
        }
        const source = canonicalSamples(join(dir, "input"));
        expect(source.frames).toHaveLength(10);
        expect(new Set(source.frames).size).toBeGreaterThan(1);
        expect(source.relativeMs).toEqual(Array.from({ length: 10 }, (_, i) => i * 100));
        if (withAudio) {
          expect(source.pcm?.bytes.length).toBeGreaterThan(0);
          expect(source.pcm).toMatchObject({ channels: 1, sampleRate: "16000" });
        } else expect(source.pcm).toBeNull();
        const result = await executeVideo("video-lossless", await readFile(join(dir, "input")), null,
          dir, new AbortController().signal, phase);
        expect(result.baseline.encoder).toContain("Rice coder");
        expect((await readFile(join(dir, "baseline"))).length).toBe(result.baseline.bytes);
        // Read the actual worker files, not a separately recreated reference.
        expectSameSamples(source, canonicalSamples(join(dir, "output")));
        expectSameSamples(source, canonicalSamples(join(dir, "baseline")));

        if (withAudio) {
          for (const [name, changes, reason] of [
            ["reordered", ["-vf", "reverse"], /ordered YUV420 frames/],
            ["retimed", ["-vf", "setpts=2*PTS"], /relative timestamp drift/],
            ["changed-audio", ["-af", "volume=0.5"], /optional PCM samples/],
            ["missing-audio", ["-an"], /optional PCM samples/],
          ] as const) {
            const altered = join(dir, name);
            execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-threads", "1",
              "-i", join(dir, "baseline"), "-map", "0:v:0", "-map", "0:a:0?",
              ...changes, "-fps_mode", "passthrough", "-pix_fmt", "yuv420p",
              "-c:v", "ffv1", "-level", "3", "-coder", "0", "-threads", "1",
              "-c:a", "pcm_s16le", "-f", "matroska", altered], { timeout: 15_000 });
            const decoded = canonicalSamples(altered);
            expect(() => expectSameSamples(source, decoded)).toThrow(reason);
          }
        }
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
