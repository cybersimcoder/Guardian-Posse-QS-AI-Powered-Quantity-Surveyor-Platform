import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import {
  Mic, MicOff, Video, VideoOff, Monitor, PhoneOff,
  CheckCircle2, Shield, ChevronRight, ChevronLeft,
  Users, Globe, Copy, Check,
} from "lucide-react";
import { useMeetingSignal, type SignalMessage } from "@/hooks/useMeetingSignal";
import { useMeetingReceipts } from "@/hooks/useMeetingReceipts";

const BASE = import.meta.env.BASE_URL;

const STUN = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

const BG_COLORS: Record<string, string> = {
  GP_TEAL: "#001a1a",
  GP_DEEP:  "#050A14",
  NAVY:     "#0f172a",
  FOREST:   "#052e16",
};

function detectEngineClass(): string {
  const ua = navigator.userAgent;
  if (ua.includes("Firefox")) return "GECKO";
  if (ua.includes("Safari") && !ua.includes("Chrome")) return "WEBKIT";
  return "CHROMIUM";
}

export default function SecureMeetRoom() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId;
  const [, navigate] = useLocation();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const myIdRef = useRef<string>("");
  const peerIdRef = useRef<string>("");
  const isInitiatorRef = useRef(false);

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [connected, setConnected] = useState(false);
  const [peerConnected, setPeerConnected] = useState(false);
  const [showReceipts, setShowReceipts] = useState(true);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("Connecting…");

  const bg = sessionStorage.getItem("gp-meet-bg") || "NONE";
  const displayName = sessionStorage.getItem("gp-meet-display-name") || "You";

  const {
    receipts,
    sealJoin,
    sealHandshake,
    sealSovereignty,
  } = useMeetingReceipts();

  // Restore pre-join receipts from sessionStorage
  const [allReceipts, setAllReceipts] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("gp-meet-prejoin-receipts") || "[]");
    } catch { return []; }
  });

  // Merge live receipts on top
  useEffect(() => {
    if (receipts.length > 0) {
      setAllReceipts((prev: typeof receipts) => [...receipts, ...prev]);
    }
  }, [receipts]);

  // ── WebRTC helpers ────────────────────────────────────────────────────────
  const createPC = useCallback((send: (msg: object) => void) => {
    const pc = new RTCPeerConnection(STUN);
    pcRef.current = pc;

    // Add local tracks
    localStreamRef.current?.getTracks().forEach((t) => pc.addTrack(t, localStreamRef.current!));

    pc.ontrack = (e) => {
      if (remoteVideoRef.current && e.streams[0]) {
        remoteVideoRef.current.srcObject = e.streams[0];
        setPeerConnected(true);
        setStatus("Connected");
      }
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        send({ type: "ice-candidate", targetId: peerIdRef.current, candidate: e.candidate });
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected") { setStatus("Connected"); setPeerConnected(true); }
      else if (state === "disconnected" || state === "failed") {
        setStatus("Peer disconnected");
        setPeerConnected(false);
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      }
    };

    return pc;
  }, []);

  const handleSignalMessage = useCallback(async (msg: SignalMessage, send: (m: object) => void) => {
    switch (msg.type) {
      case "joined": {
        myIdRef.current = msg.participantId;
        isInitiatorRef.current = msg.isInitiator;
        setConnected(true);
        setStatus(msg.isInitiator ? "Waiting for others…" : "Joining…");

        const participantId = sessionStorage.getItem("gp-meet-participant-id") || msg.participantId;
        await sealJoin(roomId, participantId, detectEngineClass());

        // If not initiator and there are existing peers, start handshake
        if (!msg.isInitiator && msg.peers.length > 0) {
          peerIdRef.current = msg.peers[0];
          const pc = createPC(send);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          send({ type: "offer", targetId: peerIdRef.current, sdp: pc.localDescription });
          await sealHandshake(roomId, detectEngineClass(), "CHROMIUM");
        }
        break;
      }

      case "peer-joined": {
        peerIdRef.current = msg.participantId;
        if (isInitiatorRef.current) {
          setStatus("Peer joining…");
          createPC(send);
        }
        break;
      }

      case "offer": {
        peerIdRef.current = msg.fromId;
        let pc = pcRef.current;
        if (!pc) pc = createPC(send);
        await pc.setRemoteDescription(msg.sdp);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        send({ type: "answer", targetId: msg.fromId, sdp: pc.localDescription });
        await sealHandshake(roomId, detectEngineClass(), "GECKO");
        break;
      }

      case "answer": {
        await pcRef.current?.setRemoteDescription(msg.sdp);
        break;
      }

      case "ice-candidate": {
        try { await pcRef.current?.addIceCandidate(msg.candidate); } catch {}
        break;
      }

      case "peer-left": {
        setPeerConnected(false);
        setStatus("Peer left the meeting");
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
        break;
      }

      default: break;
    }
  }, [roomId, createPC, sealJoin, sealHandshake]);

  const { send } = useMeetingSignal(roomId, (msg) => handleSignalMessage(msg, send));

  // Get local media
  useEffect(() => {
    let active = true;
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return; }
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        // If we already have a peer connection, add tracks
        if (pcRef.current) {
          stream.getTracks().forEach((t) => pcRef.current!.addTrack(t, stream));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
    };
  }, []);

  const toggleMic = useCallback(() => {
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !micOn; });
    setMicOn((v) => !v);
  }, [micOn]);

  const toggleCam = useCallback(() => {
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !camOn; });
    setCamOn((v) => !v);
  }, [camOn]);

  const shareScreen = useCallback(async () => {
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = screen.getVideoTracks()[0];
      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
      if (sender) await sender.replaceTrack(track);
      if (localVideoRef.current) localVideoRef.current.srcObject = screen;
      track.onended = () => {
        if (localStreamRef.current && localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
          const vt = localStreamRef.current.getVideoTracks()[0];
          const s = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
          if (s && vt) s.replaceTrack(vt);
        }
      };
    } catch {}
  }, []);

  const endCall = useCallback(async () => {
    await sealSovereignty(roomId);
    pcRef.current?.close();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    navigate(`/secure-meet`);
  }, [roomId, navigate, sealSovereignty]);

  const copyLink = useCallback(() => {
    const base = window.location.origin;
    const link = `${base}/guardianposse-grid/secure-meet/prejoin/${roomId}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [roomId]);

  const videoContainerStyle: React.CSSProperties =
    bg !== "NONE" && bg !== "BLUR" && BG_COLORS[bg] ? { background: BG_COLORS[bg] } : {};

  return (
    <div className="h-screen bg-[#050A14] text-white flex flex-col overflow-hidden">

      {/* Top bar */}
      <header className="flex items-center gap-3 px-4 py-2.5 border-b border-white/10 shrink-0 z-10">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#00FFC8]" />
          <span className="text-xs font-mono text-white/60">
            <span className="text-[#00FFC8] font-bold">{roomId}</span>
          </span>
        </div>
        <div className={`ml-2 flex items-center gap-1.5 text-[9px] font-mono px-2 py-1 rounded-full border ${
          peerConnected
            ? "border-green-500/30 bg-green-500/10 text-green-400"
            : "border-yellow-500/30 bg-yellow-500/10 text-yellow-400"
        }`}>
          <div className={`w-1.5 h-1.5 rounded-full ${peerConnected ? "bg-green-400 animate-pulse" : "bg-yellow-400"}`} />
          {status}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={copyLink}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-[10px] font-mono text-white/60 hover:text-white/80 hover:bg-white/10 transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-[#00FFC8]" /> : <Copy className="w-3 h-3" />}
            {copied ? "Copied!" : "Copy invite link"}
          </button>
          <button
            onClick={() => setShowReceipts((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-[10px] font-mono text-white/60 hover:text-white/80 hover:bg-white/10 transition-colors"
          >
            <CheckCircle2 className="w-3 h-3 text-[#00FFC8]" />
            Receipts ({allReceipts.length})
            {showReceipts ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
          </button>
        </div>
      </header>

      {/* Main area */}
      <div className="flex-1 flex overflow-hidden">

        {/* Video grid */}
        <div className="flex-1 flex flex-col p-3 gap-3 relative overflow-hidden">

          {/* Remote video (main) */}
          <div className="flex-1 rounded-2xl overflow-hidden bg-black/40 border border-white/10 relative flex items-center justify-center">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
            {!peerConnected && (
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <Users className="w-12 h-12 text-white/15 mb-3" />
                <p className="text-sm text-white/35 font-mono">{status}</p>
                {!peerConnected && connected && (
                  <p className="text-[10px] text-white/20 mt-2 font-mono">
                    Share the invite link to add others
                  </p>
                )}
              </div>
            )}
            {peerConnected && (
              <div className="absolute bottom-3 left-3 text-[9px] font-mono bg-black/60 text-white/60 px-2 py-1 rounded">
                Remote Participant
              </div>
            )}
          </div>

          {/* Local video (PiP) */}
          <div
            className="absolute bottom-20 right-6 w-36 h-24 rounded-xl overflow-hidden border-2 border-[#00FFC8]/30 shadow-lg"
            style={videoContainerStyle}
          >
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover scale-x-[-1] ${bg === "BLUR" ? "blur-sm" : ""}`}
            />
            {!camOn && (
              <div className="absolute inset-0 bg-black/80 flex items-center justify-center">
                <VideoOff className="w-5 h-5 text-white/40" />
              </div>
            )}
            <div className="absolute bottom-1 left-1 text-[7px] font-mono bg-black/60 text-white/50 px-1.5 py-0.5 rounded">
              {displayName}
            </div>
          </div>
        </div>

        {/* Receipt sidebar */}
        {showReceipts && (
          <div className="w-72 border-l border-white/10 bg-black/20 flex flex-col overflow-hidden shrink-0">
            <div className="px-4 py-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Globe className="w-3.5 h-3.5 text-[#00FFC8]" />
                <span className="text-xs font-bold text-white/80">Live Receipt Chain</span>
              </div>
              <p className="text-[9px] text-white/30 font-mono mt-0.5">FAM-ML · FAM-MB · CRTA</p>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {allReceipts.length === 0 ? (
                <p className="text-[10px] text-white/25 font-mono text-center py-4">No receipts yet</p>
              ) : (
                allReceipts.map((r: { id: string; receiptId: string; gp: string; title: string; tag: string; ts: string }) => (
                  <div key={r.id} className="rounded-lg border border-[#00FFC8]/20 bg-[#00FFC8]/5 p-2.5">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <CheckCircle2 className="w-3 h-3 text-[#00FFC8] shrink-0" />
                      <span className="text-[9px] font-mono font-bold text-[#00FFC8]">{r.receiptId}</span>
                      <span className="text-[8px] font-mono text-white/25 ml-auto">{r.gp}</span>
                    </div>
                    <div className="text-[8px] text-white/50 mb-1">{r.title}</div>
                    <div className="text-[8px] font-mono text-white/30 truncate" title={r.tag}>{r.tag}</div>
                    <div className="text-[7px] font-mono text-white/20 mt-0.5">
                      {new Date(r.ts).toLocaleTimeString()}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="p-3 border-t border-white/10">
              <button
                onClick={() => sealSovereignty(roomId).then((r) =>
                  setAllReceipts((p: typeof allReceipts) => [r, ...p])
                )}
                className="w-full py-1.5 rounded-lg border border-[#00FFC8]/30 bg-[#00FFC8]/8 text-[#00FFC8] text-[9px] font-mono hover:bg-[#00FFC8]/15 transition-colors"
              >
                Seal MLSD-CR Sovereignty Declaration
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls bar */}
      <div className="shrink-0 border-t border-white/10 bg-black/30 px-6 py-3 flex items-center justify-center gap-3">
        <button
          onClick={toggleMic}
          className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl border transition-colors ${
            micOn ? "border-white/15 bg-white/5 text-white/70 hover:bg-white/10" : "border-red-500/40 bg-red-500/15 text-red-400"
          }`}
        >
          {micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          <span className="text-[8px] font-mono">{micOn ? "Mute" : "Unmute"}</span>
        </button>
        <button
          onClick={toggleCam}
          className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl border transition-colors ${
            camOn ? "border-white/15 bg-white/5 text-white/70 hover:bg-white/10" : "border-red-500/40 bg-red-500/15 text-red-400"
          }`}
        >
          {camOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          <span className="text-[8px] font-mono">{camOn ? "Stop Video" : "Start Video"}</span>
        </button>
        <button
          onClick={shareScreen}
          className="flex flex-col items-center gap-1 px-4 py-2 rounded-xl border border-white/15 bg-white/5 text-white/70 hover:bg-white/10 transition-colors"
        >
          <Monitor className="w-5 h-5" />
          <span className="text-[8px] font-mono">Share Screen</span>
        </button>
        <button
          onClick={endCall}
          className="flex flex-col items-center gap-1 px-5 py-2 rounded-xl border border-red-500/40 bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors ml-4"
        >
          <PhoneOff className="w-5 h-5" />
          <span className="text-[8px] font-mono">End Call</span>
        </button>
      </div>
    </div>
  );
}
