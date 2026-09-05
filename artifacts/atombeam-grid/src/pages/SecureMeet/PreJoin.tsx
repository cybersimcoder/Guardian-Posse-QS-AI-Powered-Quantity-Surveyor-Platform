import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation, useParams } from "wouter";
import {
  Mic, MicOff, Video, VideoOff, Lock, CheckCircle2,
  ArrowRight, Settings, Cpu
} from "lucide-react";
import { useMeetingReceipts } from "@/hooks/useMeetingReceipts";

function detectBrowserMode(): string {
  const ua = navigator.userAgent;
  if (ua.includes("Firefox")) return "WASM_POLYFILL";
  return "NATIVE_WEBCRYPTO";
}

function detectEngineClass(): string {
  const ua = navigator.userAgent;
  if (ua.includes("Firefox")) return "GECKO";
  if (ua.includes("Safari") && !ua.includes("Chrome")) return "WEBKIT";
  return "CHROMIUM";
}

export default function SecureMeetPreJoin() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId;
  const [, navigate] = useLocation();

  const videoRef  = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [displayName, setDisplayName] = useState("You");
  const [micOn,       setMicOn]       = useState(true);
  const [camOn,       setCamOn]       = useState(true);
  const [sealing,     setSealing]     = useState(false);
  const [cameraError, setCameraError] = useState(false);

  const {
    receipts,
    sealLinkShare,
    sealBrowserCapability,
    sealPreJoin,
  } = useMeetingReceipts();

  const initMedia = useCallback(() => {
    setCameraError(false);
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => {
        setCameraError(true);
      });
  }, []);

  useEffect(() => {
    initMedia();
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [initMedia]);

  useEffect(() => {
    if (roomId) {
      const hostId = sessionStorage.getItem("gp-meet-host-id") || crypto.randomUUID();
      sessionStorage.setItem("gp-meet-host-id", hostId);
      sealLinkShare(roomId, hostId);
    }
  }, [roomId, sealLinkShare]);

  const toggleMic = useCallback(() => {
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !micOn; });
    setMicOn((v) => !v);
  }, [micOn]);

  const toggleCam = useCallback(() => {
    streamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !camOn; });
    setCamOn((v) => !v);
  }, [camOn]);

  const handleJoin = useCallback(async () => {
    setSealing(true);
    const participantId = crypto.randomUUID();
    sessionStorage.setItem("gp-meet-participant-id", participantId);
    sessionStorage.setItem("gp-meet-display-name", displayName);

    const wcR = await sealBrowserCapability(participantId, detectBrowserMode());
    await sealPreJoin(roomId, participantId, wcR.tag);

    sessionStorage.setItem("gp-meet-prejoin-receipts", JSON.stringify([wcR]));
    navigate(`/secure-meet/room/${roomId}`);
  }, [roomId, displayName, navigate, sealBrowserCapability, sealPreJoin]);

  return (
    <div className="min-h-screen bg-[#050A14] text-white flex flex-col">
      <div className="pcm-grid-bg" />

      {/* Header */}
      <header className="relative z-10 px-6 py-4 flex items-center gap-3 border-b border-white/10">
        <Lock className="w-4 h-4 text-[#00FFC8]" />
        <span className="text-sm font-semibold text-white">
          Secure Meet — <span className="font-mono text-[#00FFC8]">{roomId}</span>
        </span>
        <span className="ml-auto text-[13px] font-mono text-white/55">{detectEngineClass()} · {detectBrowserMode()}</span>
      </header>

      <div className="relative z-10 flex-1 flex flex-col lg:flex-row gap-6 p-6 max-w-5xl mx-auto w-full items-start">

        {/* Left — Camera preview */}
        <div className="flex-1 flex flex-col gap-4">
          <div
            className="rounded-2xl overflow-hidden aspect-video relative border border-white/20 bg-[#07102a]"
          >
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 p-4 text-center">
                <VideoOff className="w-10 h-10 text-red-400 mb-3" />
                <span className="text-sm font-semibold text-white mb-2">Camera / Mic Access Denied</span>
                <span className="text-xs text-white/60 mb-4">Please allow permissions in your browser to join.</span>
                <button
                  onClick={initMedia}
                  className="px-4 py-2 bg-[#00FFC8]/10 text-[#00FFC8] border border-[#00FFC8]/30 rounded-lg text-xs font-mono hover:bg-[#00FFC8]/20 transition-colors"
                >
                  Try Again
                </button>
              </div>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover scale-x-[-1]`}
              />
            )}
            {!camOn && !cameraError && (
              <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                <VideoOff className="w-8 h-8 text-white/70" />
              </div>
            )}
            {receipts.length > 0 && (
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-[#001020]/90 border border-[#00FFC8]/30 rounded-lg px-2.5 py-1.5 backdrop-blur-sm">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00FFC8]" />
                <span className="text-[13px] font-mono text-[#00FFC8]">{receipts[0]?.receiptId} sealed</span>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex gap-4 justify-center py-4">
            <button
              onClick={toggleMic}
              className={`flex items-center justify-center gap-2 h-11 min-w-[120px] px-5 rounded-xl border text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050A14] ${
                micOn
                  ? "border-white/30 bg-[#0A1A3F] text-white hover:bg-[#0F2350] hover:border-white/40 focus:ring-[#00FFC8]"
                  : "border-[#FF4D4D]/50 bg-[#FF4D4D]/10 text-[#FF8080] hover:bg-[#FF4D4D]/20 focus:ring-[#FF4D4D]"
              }`}
            >
              {micOn ? <Mic className="w-4 h-4 text-[#00FFC8]" /> : <MicOff className="w-4 h-4" />}
              {micOn ? "Mic On" : "Mic Off"}
            </button>
            <button
              onClick={toggleCam}
              className={`flex items-center justify-center gap-2 h-11 min-w-[120px] px-5 rounded-xl border text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050A14] ${
                camOn
                  ? "border-white/30 bg-[#0A1A3F] text-white hover:bg-[#0F2350] hover:border-white/40 focus:ring-[#00FFC8]"
                  : "border-[#FF4D4D]/50 bg-[#FF4D4D]/10 text-[#FF8080] hover:bg-[#FF4D4D]/20 focus:ring-[#FF4D4D]"
              }`}
            >
              {camOn ? <Video className="w-4 h-4 text-[#00FFC8]" /> : <VideoOff className="w-4 h-4" />}
              {camOn ? "Cam On" : "Cam Off"}
            </button>
          </div>
        </div>

        {/* Right — Join settings + receipts */}
        <div className="lg:w-80 flex flex-col gap-4">

          {/* Name */}
          <div>
            <label className="text-xs text-white/80 font-mono font-bold mb-1.5 block tracking-wide">YOUR NAME</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-white/30 bg-white/[0.08] text-sm text-white focus:outline-none focus:border-[#00FFC8]/70 focus:bg-white/[0.12] font-mono placeholder-white/40 transition-colors"
              placeholder="Display name"
            />
          </div>

          {/* Browser mode */}
          <div className="rounded-xl border border-white/15 bg-white/[0.04] p-3">
            <div className="flex items-center gap-2 mb-1">
              <Cpu className="w-3.5 h-3.5 text-[#00FFC8]" />
              <span className="text-xs font-mono font-semibold text-white/85">Browser PQC Mode</span>
            </div>
            <div className="text-[13px] font-mono text-[#00FFC8] font-bold">{detectBrowserMode()}</div>
            <div className="text-[13px] text-white/55 mt-0.5">Engine: {detectEngineClass()} · MBWC-CR will seal this</div>
          </div>

          {/* Live receipt chain */}
          <div className="rounded-xl border border-white/15 bg-white/[0.02] p-3 flex-1">
            <div className="text-[13px] font-mono text-white/65 uppercase tracking-widest mb-2 flex items-center gap-1">
              <Settings className="w-3 h-3 opacity-70" />
              Pre-Join Receipt Chain
            </div>
            {receipts.length === 0 ? (
              <p className="text-[13px] text-white/50 font-mono">Receipts generated on join…</p>
            ) : (
              <div className="space-y-2">
                {receipts.map((r) => (
                  <div key={r.id} className="rounded-lg border border-[#00FFC8]/25 bg-[#00FFC8]/[0.07] p-2">
                    <div className="flex items-center gap-1.5 mb-1">
                      <CheckCircle2 className="w-3 h-3 text-[#00FFC8]" />
                      <span className="text-[13px] font-mono text-[#00FFC8] font-bold">{r.receiptId}</span>
                      <span className="text-[8px] font-mono text-white/55 ml-auto">{r.gp}</span>
                    </div>
                    <div className="text-[8px] text-white/65 font-mono truncate">{r.tag}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Join button */}
          <button
            onClick={handleJoin}
            disabled={sealing}
            className="w-full py-3.5 rounded-xl bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
          >
            {sealing ? (
              <><span className="animate-spin w-4 h-4 border-2 border-black/30 border-t-black rounded-full inline-block" /> Sealing…</>
            ) : (
              <><Lock className="w-4 h-4" /> Join Now <ArrowRight className="w-4 h-4" /></>
            )}
          </button>
          <p className="text-[13px] text-white/55 text-center font-mono">MBPJ-CR pre-join seal generated on click</p>
        </div>
      </div>
    </div>
  );
}
