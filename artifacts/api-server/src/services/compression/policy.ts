import { createHash } from "node:crypto";

export const modes = ["data-lossless", "video-lossless", "video-lossy"] as const;
export type Mode = typeof modes[number];
export const MAX_INPUT = 8 * 1024 * 1024;
export const MAX_OUTPUT = 64 * 1024 * 1024;
export const RETENTION_HOURS = 24;
export const POLICY = Object.freeze({ id: "pcm-compression-v1", lossyPsnrFloorDb: 30, maxInputBytes: MAX_INPUT,
  maxOutputBytes: MAX_OUTPUT, retentionHours: RETENTION_HOURS, width: 640, height: 480, fps: 30, seconds: 15 });
export const hash = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
export class Rejected extends Error {}
export type Execution = {
  encoder: string; scope: string; output: Buffer; restoredSha256?: string;
  decoderOverheadBytes: number; encodeMs: number; verifyMs: number;
  nucleus: string; codebook: null; pcmVerdict: string; details: Record<string, unknown>;
  baseline: { encoder: string; bytes: number; encodeMs: number };
};
