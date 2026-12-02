import { useCallback, useEffect, useRef, useState } from "react";
import type { MeetingPreferences } from "./meetingFlow";

export const stopStream = (s: MediaStream | null) => s?.getTracks().forEach(t => t.stop());
/** Generations own pending permission requests as well as already returned streams. */
export class MediaLease {
  private generation = 0;
  private stream: MediaStream | null = null;
  stop() { ++this.generation; stopStream(this.stream); this.stream = null; }
  async acquire(get: () => Promise<MediaStream>): Promise<MediaStream | null> {
    this.stop();
    const generation = this.generation;
    try {
      const stream = await get();
      if (generation !== this.generation) { stopStream(stream); return null; }
      this.stream = stream;
      return stream;
    } catch (error) {
      if (generation !== this.generation) return null;
      throw error;
    }
  }
}
export function mediaError(error: unknown): string {
  if (window.isSecureContext === false) return "Camera and microphone require HTTPS or localhost. Open the secure Hub address, or choose listen only.";
  // DOMException and cross-realm browser errors need not be instanceof Error.
  const name = error && typeof error === "object" && "name" in error && typeof error.name === "string" ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Camera or microphone permission was denied. Update browser permissions and retry, or choose listen only.";
  if (name === "NotFoundError") return "A selected camera or microphone was not found. Change your choices and retry, or choose listen only.";
  if (name === "NotReadableError") return "A selected device is busy or unavailable. Close other capture applications and retry.";
  return "Could not start the selected devices. Retry or choose listen only.";
}
export function useMeetingMedia(initial: MeetingPreferences, autoStart = false) {
  const [choices, setChoices] = useState(initial);
  const wanted = useRef(choices);
  const lease = useRef(new MediaLease());
  const alive = useRef(false);
  const revision = useRef(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [phase, setPhase] = useState<"idle" | "requesting" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const start = useCallback(async () => {
    const request = ++revision.current;
    setError(""); setStream(null);
    const { mic, cam } = wanted.current;
    if (!mic && !cam) { lease.current.stop(); setPhase("ready"); return; }
    setPhase("requesting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Media unavailable");
      const result = await lease.current.acquire(() => navigator.mediaDevices.getUserMedia({ audio: mic, video: cam }));
      if (!alive.current || request !== revision.current || !result) return;
      result.getAudioTracks().forEach(t => { t.enabled = wanted.current.mic; });
      result.getVideoTracks().forEach(t => { t.enabled = wanted.current.cam; });
      setStream(result); setPhase("ready");
    } catch (e) {
      if (alive.current && request === revision.current) { setError(mediaError(e)); setPhase("error"); }
    }
  }, []);
  const stop = useCallback(() => {
    ++revision.current; lease.current.stop(); setStream(null); setPhase("idle");
  }, []);
  const choose = useCallback((kind: "mic" | "cam", value: boolean) => {
    wanted.current = { ...wanted.current, [kind]: value };
    setChoices(wanted.current);
    const tracks = kind === "mic" ? stream?.getAudioTracks() : stream?.getVideoTracks();
    tracks?.forEach(t => { t.enabled = value; });
    // Turning a device off while permission is pending invalidates that request.
    // It must not start the previously selected devices after the user cancels.
    if (phase === "requesting") stop();
  }, [stream, phase, stop]);
  const listenOnly = useCallback(() => {
    stop(); wanted.current = { ...wanted.current, mic: false, cam: false };
    setChoices(wanted.current); setError(""); setPhase("ready");
  }, [stop]);
  useEffect(() => {
    alive.current = true;
    if (autoStart) void start();
    return () => { alive.current = false; ++revision.current; lease.current.stop(); };
  }, [autoStart, start]);
  const ready = (!choices.mic && !choices.cam) || (phase === "ready" &&
    (!choices.mic || !!stream?.getAudioTracks().some(t => t.readyState === "live")) &&
    (!choices.cam || !!stream?.getVideoTracks().some(t => t.readyState === "live")));
  return { choices, stream, phase, error, ready, start, stop, choose, listenOnly };
}
