import { execFile } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { pqaGate } from "@workspace/nucleus-pcm";
import { hash, MAX_OUTPUT, POLICY, Rejected, type Execution, type Mode } from "./policy.js";

const runtimeEnv = () => ({ PATH: process.env.PATH, LANG: "C", HOME: "/nonexistent" });
function run(tool: "ffmpeg" | "ffprobe", args: string[], cwd?: string, signal?: AbortSignal) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    // Fresh Linux network namespace; no service secrets in the child environment.
    execFile("unshare", ["-Urn", "--", "prlimit", "--as=2147483648", "--cpu=40", "--fsize=67108864", "--core=0",
      "--nofile=128", "--", tool, ...args], {
      cwd, env: runtimeEnv(), signal, timeout: 45_000, killSignal: "SIGKILL", maxBuffer: 512 * 1024,
    }, (error, stdout, stderr) => error ? reject(error) : resolve({ stdout, stderr }));
  });
}
let capability: { until: number; value: Promise<{ version: string | null; ffv1: boolean; x264: boolean }> } | undefined;
export function mediaCapability() {
  if (!capability || capability.until <= Date.now()) capability = { until: Date.now() + 30_000,
    value: (async () => {
      if (process.platform !== "linux") return { version: null, ffv1: false, x264: false };
      try {
        const [version, encoders, probe, filters] = await Promise.all([
          run("ffmpeg", ["-version"]), run("ffmpeg", ["-encoders"]), run("ffprobe", ["-version"]), run("ffmpeg", ["-filters"]),
        ]);
        if (!probe.stdout.startsWith("ffprobe version") || !version.stdout.startsWith("ffmpeg version")) throw new Error();
        return { version: version.stdout.split("\n")[0]!, ffv1: /\bffv1\b/.test(encoders.stdout),
          x264: /\blibx264\b/.test(encoders.stdout) && /\bpsnr\b/.test(filters.stdout) && /\bssim\b/.test(filters.stdout) };
      } catch { return { version: null, ffv1: false, x264: false }; }
    })() };
  return capability.value;
}

type Track = {
  codec_type: string; codec_name: string; width?: number; height?: number; pix_fmt?: string;
  avg_frame_rate?: string; field_order?: string; channels?: number; sample_rate?: string;
  color_space?: string; color_range?: string; color_primaries?: string; color_transfer?: string;
  disposition?: { attached_pic?: number }; side_data_list?: unknown[]; sample_aspect_ratio?: string;
};
const inputArgs = (file: string, format: string) => ["-protocol_whitelist", "file,pipe", "-format_whitelist", "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm",
  "-probesize", "8388608", "-analyzeduration", "15000000", "-f", format, ...(format === "mov" ? ["-enable_drefs", "0"] : []), "-i", file];
const fpsOf = (track: Track) => { const [n, d] = (track.avg_frame_rate ?? "").split("/").map(Number); return Number(n) / Number(d); };

export async function executeVideo(mode: Exclude<Mode, "data-lossless">, input: Buffer, crf: number | null, cwd: string,
  signal: AbortSignal, phase: (name: string) => Promise<void>): Promise<Execution> {
  const detected = input.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) ? "matroska"
    : input.toString("ascii", 4, 8) === "ftyp" ? "mov" : null;
  if (!detected) throw new Rejected("Choose an MP4/MOV or Matroska file with a supported video track.");
  const format: string = detected;
  const cap = await mediaCapability();
  if (!cap.version || !(mode === "video-lossless" ? cap.ffv1 : cap.x264)) throw new Error("Media execution target unavailable.");
  const probe = async (file: string, fmt: string) => JSON.parse((await run("ffprobe", ["-v", "error", "-max_alloc", "67108864",
    "-show_streams", "-show_format", "-show_chapters", "-of", "json", ...inputArgs(file, fmt)], cwd, signal)).stdout) as
      { streams: Track[]; format: { duration?: string; tags?: Record<string,string> }; chapters: unknown[] };
  const source = await probe("input", format).catch(error => { signal.throwIfAborted(); if (error.killed) throw error; throw new Rejected("The source container could not be read."); });
  const video = source.streams.filter(s => s.codec_type === "video");
  const audio = source.streams.filter(s => s.codec_type === "audio");
  const v = video[0];
  const duration = Number(source.format.duration);
  if (video.length !== 1 || !v || audio.length > 1 || source.streams.length !== 1 + audio.length || source.chapters.length ||
      v.disposition?.attached_pic || v.side_data_list?.length || !["h264", "ffv1"].includes(v.codec_name) ||
      v.pix_fmt !== "yuv420p" || ![undefined, "unknown", "progressive"].includes(v.field_order) ||
      !v.width || !v.height || v.width % 2 || v.height % 2 || v.width < 8 || v.height < 8 ||
      v.width > POLICY.width || v.height > POLICY.height || !(fpsOf(v) > 0 && fpsOf(v) <= POLICY.fps) ||
      !(duration > 0 && duration <= POLICY.seconds) || audio.some(a => !["aac", "flac", "opus", "pcm_s16le"].includes(a.codec_name) ||
        ![1, 2].includes(a.channels ?? 0) || !(Number(a.sample_rate) >= 8000 && Number(a.sample_rate) <= 48000))) {
    throw new Rejected("Unsupported media profile. Use one progressive H.264/FFV1 8-bit yuv420p track (8–640 × 8–480, even dimensions, ≤30 fps, ≤15 s) and optionally one mono/stereo AAC, FLAC, Opus or PCM track. Chapters, rotation side data and extra tracks are not accepted.");
  }
  const ff = (args: string[]) => run("ffmpeg", ["-nostdin", "-hide_banner", "-xerror", "-max_alloc", "67108864",
    "-filter_threads", "1", "-filter_complex_threads", "1", ...args], cwd, signal);
  const decode = (file: string, fmt: string) => ["-threads", "1", "-noautorotate", ...inputArgs(file, fmt)];
  const lossless = mode === "video-lossless";
  async function encode(file: string, reference = false) {
    const start = performance.now();
    const codec = lossless ? ["-c:v", "ffv1", "-level", "3", "-coder", reference ? "0" : "1"]
      : ["-c:v", "libx264", "-preset", reference ? "veryfast" : "medium", "-crf", String(reference ? 23 : crf)];
    await ff(["-v", "error", ...decode("input", format), "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1",
      "-map_chapters", "-1", "-fps_mode", "passthrough", "-pix_fmt", "yuv420p", ...codec,
      "-threads", "1", "-c:a", "pcm_s16le", "-f", "matroska", file]);
    const { size } = await stat(`${cwd}/${file}`);
    if (!size || size >= MAX_OUTPUT) throw new Rejected("The encoded output exceeded the size limit.");
    return { bytes: size, encodeMs: performance.now() - start };
  }
  await phase("encoding");
  const measured = await encode("output");
  await phase("verifying");
  const verifyStart = performance.now();
  async function frames(file: string, fmt: string) {
    const { stdout } = await ff(["-v", "error", ...decode(file, fmt), "-map", "0:v:0", "-an", "-fps_mode", "passthrough",
      "-pix_fmt", "yuv420p", "-c:v", "rawvideo", "-threads", "1", "-enc_time_base", "1/1000", "-f", "framehash", "-"]);
    return stdout.split("\n").filter(s => /^\s*0,/.test(s)).map(row => {
      const [, , pts, , size, digest] = row.split(",").map(part => part.trim());
      if (!/^[a-f0-9]{64}$/.test(digest ?? "") || Number(size) !== v!.width! * v!.height! * 1.5 || !Number.isSafeInteger(Number(pts))) {
        throw new Rejected("Unexpected canonical video frame format.");
      }
      return { pts: Number(pts), digest };
    });
  }
  async function samples(file: string, fmt: string) {
    if (!audio.length) return null;
    const { stdout } = await ff(["-v", "error", ...decode(file, fmt), "-map", "0:a:0", "-vn", "-c:a", "pcm_s16le", "-f", "hash", "-"]);
    const match = /^SHA256=([a-f0-9]{64})$/m.exec(stdout);
    if (!match) throw new Rejected("Audio sample verification failed.");
    return match[1];
  }
  const originalFrames = await frames("input", format);
  const finalFrames = await frames("output", "matroska");
  const inAudio = await samples("input", format);
  const outAudio = await samples("output", "matroska");
  const finalTrack = (await probe("output", "matroska")).streams[0];
  const colorFields = ["color_space", "color_range", "color_primaries", "color_transfer", "sample_aspect_ratio"] as const;
  const color = Object.fromEntries(colorFields.map(key => [key, v[key] ?? "unspecified"]));
  if (!finalTrack || colorFields.some(key => (v[key] ?? "unknown") !== (finalTrack[key] ?? "unknown")) ||
    !originalFrames.length || originalFrames.length > POLICY.seconds * POLICY.fps || originalFrames.length !== finalFrames.length ||
    originalFrames.some((frame, i) => (i > 0 && frame.pts <= originalFrames[i - 1]!.pts) ||
      Math.abs((frame.pts - originalFrames[0]!.pts) - (finalFrames[i]!.pts - finalFrames[0]!.pts)) > 1 ||
      (lossless && frame.digest !== finalFrames[i]!.digest)) || inAudio !== outAudio) {
    throw new Rejected("Decoded frame alignment, color/geometry signaling, or audio verification failed.");
  }
  async function quality(file: string) {
    const { stderr } = await ff(["-v", "info", ...decode("input", format), ...decode(file, "matroska"),
      "-filter_complex", "[0:v]settb=1/1000,setpts=N[a];[1:v]settb=1/1000,setpts=N[b];[a]split[p][s];[b]split[q][t];[p][q]psnr=shortest=1[pout];[s][t]ssim=shortest=1[sout]",
      "-map", "[pout]", "-map", "[sout]", "-an", "-fps_mode", "passthrough", "-f", "null", "-"]);
    const db = /PSNR[^\n]*average:(inf|[\d.]+)/.exec(stderr)?.[1];
    const ssim = /SSIM[^\n]*All:([\d.]+)/.exec(stderr)?.[1];
    if (!db || !ssim) throw new Rejected("Full-frame quality measurements were unavailable.");
    return { psnrDb: db === "inf" ? "infinite" as const : Number(db), ssim: Number(ssim) };
  }
  const observed = lossless ? null : await quality("output");
  if (observed && pqaGate(observed.psnrDb === "infinite" ? Infinity : observed.psnrDb, observed.ssim,
    { psnrFloorDb: POLICY.lossyPsnrFloorDb, psnrThresholdDb: Infinity, ssimThreshold: 1 }) === "REJECTED") {
    throw new Rejected(`PCM quality rejected: measured PSNR ${observed.psnrDb} dB; minimum ${POLICY.lossyPsnrFloorDb} dB. Retry with a lower CRF.`);
  }
  const verifyMs = performance.now() - verifyStart;
  await phase("benchmarking");
  const baseline = await encode("baseline", true);
  const baselineQuality = lossless ? null : await quality("baseline");
  return { encoder: `${lossless ? "FFV1 level 3 / Matroska" : `libx264 medium CRF ${crf} / Matroska`} · ${cap.version}`,
    scope: lossless ? "Exact canonical 8-bit YUV420 frames and optional signed 16-bit PCM samples; not original container bytes"
      : "Lossy video; frame-aligned decoded quality verified; optional canonical PCM audio samples verified independently",
    output: await readFile(`${cwd}/output`), decoderOverheadBytes: 0, encodeMs: measured.encodeMs, verifyMs,
    nucleus: "Not applied to video. No secondary NC2 layer or codebook required.", codebook: null,
    pcmVerdict: lossless ? "verified_canonical_samples" : "quality_bounded_lossy",
    details: { width: v.width, height: v.height, sourceCodec: v.codec_name, sourceDurationSeconds: duration, frames: originalFrames.length,
      frameAlignment: "Decode order by presentation, relative millisecond timestamps within 1 ms; absolute/audio timing not attested",
      inputFrameSequenceSha256: hashFrames(originalFrames), outputFrameSequenceSha256: hashFrames(finalFrames),
      inputPcmSha256: inAudio, outputPcmSha256: outAudio, audioChannels: audio[0]?.channels ?? 0, sampleRate: audio[0]?.sample_rate ?? null,
      color, metadata: "Source tags stripped; chapters, rotation side data and additional tracks rejected. Original file not reconstructed.",
      quality: observed, baselineQuality, qualityMethod: observed ? "FFmpeg aggregate PSNR and SSIM across the frame-aligned 8-bit YUV420 planes" : null,
      decoder: "Compatible Matroska/codec player already installed; no per-file sidecar or codebook bytes" },
    baseline: { encoder: lossless ? `FFV1 level 3 Rice coder · ${cap.version}` : `libx264 veryfast CRF 23 · ${cap.version}`, ...baseline } };
}

const hashFrames = (frames: { digest?: string }[]) => hash(frames.map(frame => frame.digest).join(""));
