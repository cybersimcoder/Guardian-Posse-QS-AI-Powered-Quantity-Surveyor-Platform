export interface NucleusLiveRun {
  receivedAt: string;
  outcome: "VERIFIED_ROUNDTRIP" | "FAILED_OR_UNVERIFIED";
  elapsedMs: number | null;
  inputBytes: number | null;
  applicationBytes: number | null;
  effectiveInputBytesPerSecond: number | null;
  netPayloadSavingsPercent: number | null;
  encoderReference: string | null;
  decoderReference: string | null;
  pcmAcceptance: "UNVERIFIED";
}

/** Browser-observed API duration, not codec-only timing or link capacity. */
export function observedApiDuration(start: number | null, end: number): number | null {
  const elapsed = start === null ? NaN : end - start;
  return Number.isFinite(elapsed) && elapsed > 0 ? elapsed : null;
}

/** Call only after the native roundtrip contract and both references pass. */
export function verifiedLiveRun(input: {
  receivedAt: string; elapsedMs: number | null; inputBytes: number;
  applicationBytes: number; encoderReference: string; decoderReference: string;
}): NucleusLiveRun {
  if (!Number.isSafeInteger(input.inputBytes) || input.inputBytes <= 0 ||
      !Number.isSafeInteger(input.applicationBytes) || input.applicationBytes < 0)
    throw new Error("Invalid live byte measurements.");
  const elapsedMs = input.elapsedMs !== null && Number.isFinite(input.elapsedMs) &&
    input.elapsedMs > 0 ? input.elapsedMs : null;
  const rate = elapsedMs === null ? null : input.inputBytes * 1000 / elapsedMs;
  return {
    ...input, elapsedMs, outcome: "VERIFIED_ROUNDTRIP",
    effectiveInputBytesPerSecond: rate !== null && Number.isFinite(rate) ? rate : null,
    netPayloadSavingsPercent: (1 - input.applicationBytes / input.inputBytes) * 100,
    pcmAcceptance: "UNVERIFIED",
  };
}

export function failedLiveRun(receivedAt: string, elapsedMs: number | null): NucleusLiveRun {
  return { receivedAt, elapsedMs, outcome: "FAILED_OR_UNVERIFIED", inputBytes: null,
    applicationBytes: null, effectiveInputBytesPerSecond: null, netPayloadSavingsPercent: null,
    encoderReference: null, decoderReference: null, pcmAcceptance: "UNVERIFIED" };
}

export function appendLiveRun(history: NucleusLiveRun[], run: NucleusLiveRun): NucleusLiveRun[] {
  return [run, ...history].slice(0, 10);
}
