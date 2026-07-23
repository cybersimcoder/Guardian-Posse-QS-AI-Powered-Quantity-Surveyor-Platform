import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation, useParams } from "wouter";
import {
  Mic, MicOff, Video, VideoOff, Lock, CheckCircle2,
  ArrowRight, Settings, Cpu
} from "lucide-react";
import { useMeetingReceipts } from "@/hooks/useMeetingReceipts";

const BASE = import.meta.env.BASE_URL;

const BG_OPTIONS = [
  { id: "NONE",    label: "None",     style: "",          preview: "bg-transparent" },
  { id: "BLUR",    label: "Blur",     style: "blur-sm",   preview: "bg-gradient-to-br from-slate-600 to-slate-800" },
  { id: "GP_TEAL", label: "GP Teal",  style: "",          preview: "bg-[#001a1a]" },
  { id: "GP_DEEP", label: "Deep",     style: "",          preview: "bg-[#050A14]" },
  { id: "NAVY",    label: "Navy",     style: "",          preview: "bg-[#0f172a]" },
  { id: "FOREST",  label: "Forest",   style: "",          preview: "bg-[#052e16]" },
];

const BG_COLORS: Record<string, string> = {
  GP_TEAL: "#001a1a",
  GP_DEEP: "#050A14",
  NAVY:    "#0f172a",
  FOREST:  "#052e16",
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

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [displayName, setDisplayName] = useState("You");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [selectedBg, setSelectedBg] = useState("NONE");
  const [sealing, setSealing] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  const {
    receipts,
    sealLinkShare,
    sealBackground,
    sealBrowserCapability,
    sealPreJoin,
  } = useMeetingReceipts();

  // Get camera
  useEffect(() => {
    let active = true;
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => { if (active) setCameraError(true); });
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Seal link share receipt on load
  useEffect(() => {
    if (roomId) {
      const hostId = sessionStorage.getItem("gp-meet-host-id") || crypto.randomUUID();
      sessionStorage.setItem("gp-meet-host-id", hostId);
      sealLinkShare(roomId, hostId);
    }
  }, [roomId, sealLinkShare]);

  const toggleMic = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getAudioTracks().forEach((t) => { t.enabled = !micOn; });
    setMicOn((v) => !v);
  }, [micOn]);

  const toggleCam = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getVideoTracks().forEach((t) => { t.enabled = !camOn; });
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

    // Store receipts for room to pick up
    sessionStorage.setItem("gp-meet-prejoin-receipts", JSON.stringify([bgR, wcR]));

    navigate(`${BASE}secure-meet/room/${roomId}`);
  }, [roomId, displayName, selectedBg, navigate, sealBackground, sealBrowserCapability, sealPreJoin]);

  const videoContainerStyle: React.CSSProperties =
    selectedBg !== "NONE" && selectedBg !== "BLUR" && BG_COLORS[selectedBg]
      ? { background: BG_COLORS[selectedBg] }
      : {};

  return (
    <div className="min-h-screen bg-[#050A14] text-white flex flex-col">
      <div className="pcm-grid-bg" />

      {/* Header */}
      <header className="relative z-10 px-6 py-4 flex items-center gap-3 border-b border-white/5">
        <Lock className="w-4 h-4 text-[#00FFC8]" />
        <span className="text-sm font-semibold text-white/80">
          Secure Meet — <span className="font-mono text-[#00FFC8]/80">{roomId}</span>
        </span>
        <span className="ml-auto text-[9px] font-mono text-white/25">{detectEngineClass()} · {detectBrowserMode()}</span>
      </header>

      <div className="relative z-10 flex-1 flex flex-col lg:flex-row gap-6 p-6 max-w-5xl mx-auto w-full items-start">

        {/* Left — Camera preview */}
        <div className="flex-1 flex flex-col gap-4">
          <div
            className="rounded-2xl overflow-hidden aspect-video relative border border-white/10"
            style={videoContainerStyle}
          >
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                <VideoOff className="w-10 h-10 text-white/30 mb-2" />
                <span className="text-sm text-white/40">Camera not available</span>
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
                <VideoOff className="w-8 h-8 text-white/40" />
              </div>
            )}
            {/* Live receipt badge */}
            {receipts.length > 0 && (
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-black/70 rounded-lg px-2 py-1">
                <CheckCircle2 className="w-3 h-3 text-[#00FFC8]" />
                <span className="text-[9px] font-mono text-[#00FFC8]">{receipts[0]?.receiptId} sealed</span>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex gap-3 justify-center">
            <button
              onClick={toggleMic}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                micOn
                  ? "border-white/20 bg-white/5 text-white/70 hover:bg-white/10"
                  : "border-red-500/40 bg-red-500/15 text-red-400"
              }`}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              {micOn ? "Mic On" : "Mic Off"}
            </button>
            <button
              onClick={toggleCam}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                camOn
                  ? "border-white/20 bg-white/5 text-white/70 hover:bg-white/10"
                  : "border-red-500/40 bg-red-500/15 text-red-400"
              }`}
            >
              {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              {camOn ? "Camera On" : "Camera Off"}
            </button>
          </div>

          {/* Background options */}
          <div>
            <div className="text-[9px] font-mono text-white/35 uppercase tracking-widest mb-2">Background (MBBG-CR sealed)</div>
            <div className="grid grid-cols-6 gap-2">
              {BG_OPTIONS.map((bg) => (
                <button
                  key={bg.id}
                  onClick={() => setSelectedBg(bg.id)}
                  className={`rounded-lg overflow-hidden border transition-all ${
                    selectedBg === bg.id
                      ? "border-[#00FFC8] ring-1 ring-[#00FFC8]/50"
                      : "border-white/15 hover:border-white/30"
                  }`}
                  title={bg.label}
                >
                  <div className={`h-10 ${bg.preview} relative`}>
                    {bg.id === "BLUR" && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[8px] text-white/60 font-mono">blur</span>
                      </div>
                    )}
                    {bg.id === "NONE" && (
                      <div className="absolute inset-0 flex items-center justify-center bg-white/5">
                        <span className="text-[8px] text-white/40 font-mono">none</span>
                      </div>
                    )}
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
            <label className="text-xs text-white/50 font-mono mb-1 block">YOUR NAME</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-white/[0.04] text-sm text-white/90 focus:outline-none focus:border-[#00FFC8]/50 font-mono"
              placeholder="Display name"
            />
          </div>

          {/* Browser mode */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="flex items-center gap-2 mb-1">
              <Cpu className="w-3.5 h-3.5 text-[#00FFC8]/70" />
              <span className="text-xs font-mono text-white/60">Browser PQC Mode</span>
            </div>
            <div className="text-[10px] font-mono text-[#00FFC8]">{detectBrowserMode()}</div>
            <div className="text-[9px] text-white/30 mt-0.5">Engine: {detectEngineClass()} · MBWC-CR will seal this</div>
          </div>

          {/* Live receipt chain */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 flex-1">
            <div className="text-[9px] font-mono text-white/35 uppercase tracking-widest mb-2">
              <Settings className="w-3 h-3 inline mr-1 opacity-50" />
              Pre-Join Receipt Chain
            </div>
            {receipts.length === 0 ? (
              <p className="text-[10px] text-white/25 font-mono">Receipts generated on join…</p>
            ) : (
              <div className="space-y-2">
                {receipts.map((r) => (
                  <div key={r.id} className="rounded-lg border border-[#00FFC8]/20 bg-[#00FFC8]/5 p-2">
                    <div className="flex items-center gap-1.5 mb-1">
                      <CheckCircle2 className="w-3 h-3 text-[#00FFC8]" />
                      <span className="text-[9px] font-mono text-[#00FFC8]">{r.receiptId}</span>
                      <span className="text-[8px] font-mono text-white/25 ml-auto">{r.gp}</span>
                    </div>
                    <div className="text-[8px] text-white/40 font-mono truncate">{r.tag}</div>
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
          <p className="text-[9px] text-white/25 text-center font-mono">MBPJ-CR pre-join seal generated on click</p>
        </div>
      </div>
    </div>
  );
}
