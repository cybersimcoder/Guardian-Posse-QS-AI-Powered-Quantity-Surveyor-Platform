import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation, useParams } from "wouter";
import {
  Mic, MicOff, Video, VideoOff, Lock, CheckCircle2,
  ArrowRight, Settings, Cpu
} from "lucide-react";
import { useMeetingReceipts } from "@/hooks/useMeetingReceipts";

const BG_OPTIONS = [
  { id: "NONE",    label: "None",      style: "",        preview: "bg-white/10" },
  { id: "BLUR",    label: "Soft Blur", style: "blur-sm", preview: "bg-gradient-to-br from-slate-500 to-slate-700" },
  { id: "GP_TEAL", label: "GP Teal",   style: "",        preview: "bg-[#006666]" },
  { id: "GP_DEEP", label: "Deep Blue", style: "",        preview: "bg-[#07102a]" },
  { id: "NAVY",    label: "Navy",      style: "",        preview: "bg-[#1e3a5f]" },
  { id: "FOREST",  label: "Forest",    style: "",        preview: "bg-[#0a4a22]" },
];

const BG_COLORS: Record<string, string> = {
  GP_TEAL: "#006666",
  GP_DEEP:  "#0D2040",
  NAVY:     "#1e3a5f",
  FOREST:   "#0a4a22",
};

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
  const [selectedBg,  setSelectedBg]  = useState("NONE");
  const [sealing,     setSealing]     = useState(false);
  const [cameraError, setCameraError] = useState(false);

  const {
    receipts,
    sealLinkShare,
    sealBackground,
    sealBrowserCapability,
    sealPreJoin,
  } = useMeetingReceipts();

  useEffect(() => {
    let active = true;
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => { if (active) setCameraError(true); });
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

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
    sessionStorage.setItem("gp-meet-bg", selectedBg);

    const bgR = await sealBackground(selectedBg, participantId);
    const wcR = await sealBrowserCapability(participantId, detectBrowserMode());
    await sealPreJoin(roomId, participantId, bgR.tag, wcR.tag);

    sessionStorage.setItem("gp-meet-prejoin-receipts", JSON.stringify([bgR, wcR]));
    navigate(`/secure-meet/room/${roomId}`);
  }, [roomId, displayName, selectedBg, navigate, sealBackground, sealBrowserCapability, sealPreJoin]);

  const videoContainerStyle: React.CSSProperties =
    selectedBg !== "NONE" && selectedBg !== "BLUR" && BG_COLORS[selectedBg]
      ? { background: BG_COLORS[selectedBg] }
      : {};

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
            className="rounded-2xl overflow-hidden aspect-video relative border border-white/20"
            style={videoContainerStyle}
          >
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                <VideoOff className="w-10 h-10 text-white/60 mb-2" />
                <span className="text-sm text-white/70">Camera not available</span>
              </div>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover scale-x-[-1] ${selectedBg === "BLUR" ? "blur-sm" : ""}`}
              />
            )}
            {!camOn && (
              <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                <VideoOff className="w-8 h-8 text-white/70" />
              </div>
            )}
            {receipts.length > 0 && (
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-black/70 rounded-lg px-2 py-1">
                <CheckCircle2 className="w-3 h-3 text-[#00FFC8]" />
                <span className="text-[13px] font-mono text-[#00FFC8]">{receipts[0]?.receiptId} sealed</span>
              </div>
            )}
            {/* BG label */}
            {selectedBg !== "NONE" && (
              <div className="absolute top-3 right-3 flex items-center gap-1 bg-black/60 rounded-md px-2 py-0.5">
                <span className="text-[8px] font-mono text-[#00E5FF]">
                  {BG_OPTIONS.find(b => b.id === selectedBg)?.label}
                </span>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex gap-3 justify-center">
            <button
              onClick={toggleMic}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                micOn
                  ? "border-white/30 bg-white/[0.08] text-white hover:bg-white/[0.14]"
                  : "border-red-500/50 bg-red-500/20 text-red-300"
              }`}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              {micOn ? "Mic On" : "Mic Off"}
            </button>
            <button
              onClick={toggleCam}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                camOn
                  ? "border-white/30 bg-white/[0.08] text-white hover:bg-white/[0.14]"
                  : "border-red-500/50 bg-red-500/20 text-red-300"
              }`}
            >
              {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              {camOn ? "Camera On" : "Camera Off"}
            </button>
          </div>

          {/* Background options */}
          <div>
            <div className="text-[13px] font-mono text-white/65 uppercase tracking-widest mb-2">Virtual Background (MBBG-CR sealed)</div>
            <div className="grid grid-cols-6 gap-2">
              {BG_OPTIONS.map((bg) => (
                <button
                  key={bg.id}
                  onClick={() => setSelectedBg(bg.id)}
                  className={`rounded-lg overflow-hidden border transition-all ${
                    selectedBg === bg.id
                      ? "border-[#00FFC8] ring-2 ring-[#00FFC8]/40 shadow-[0_0_12px_rgba(0,255,200,0.25)]"
                      : "border-white/20 hover:border-white/40"
                  }`}
                  title={bg.label}
                >
                  <div className={`h-10 ${bg.preview} relative`}>
                    {bg.id === "BLUR" && (
                      <div className="absolute inset-0 flex items-center justify-center backdrop-blur-sm">
                        <span className="text-[8px] text-white font-mono font-bold drop-shadow">blur</span>
                      </div>
                    )}
                    {bg.id === "NONE" && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[8px] text-white/70 font-mono">none</span>
                      </div>
                    )}
                  </div>
                  <div className={`text-[7px] font-mono text-center py-0.5 ${
                    selectedBg === bg.id ? "text-[#00FFC8] bg-[#00FFC8]/10" : "text-white/55 bg-white/[0.03]"
                  }`}>
                    {bg.label}
                  </div>
                </button>
              ))}
            </div>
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
