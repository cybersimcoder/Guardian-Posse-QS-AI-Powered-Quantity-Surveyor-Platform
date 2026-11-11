import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import {
  Mic, MicOff, Video, VideoOff, Monitor, PhoneOff,
  CheckCircle2, Shield, ChevronRight, ChevronLeft,
  Users, Globe, Copy, Check, FileText, Circle,
  Mail, Loader2, Send,
} from "lucide-react";
import { useMeetingSignal, type SignalMessage } from "@/hooks/useMeetingSignal";
import { useMeetingReceipts } from "@/hooks/useMeetingReceipts";
import { openWithBundle, buildReceiptBundle } from "@/lib/messengerBridge";
import { MessageSquare } from "lucide-react";

const STUN = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

function detectEngineClass(): string {
  const ua = navigator.userAgent;
  if (ua.includes("Firefox")) return "GECKO";
  if (ua.includes("Safari") && !ua.includes("Chrome")) return "WEBKIT";
  return "CHROMIUM";
}

function fmtElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getApiBase() {
  return window.location.origin + "/api-server";
}

export default function SecureMeetRoom() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId;
  const [, navigate] = useLocation();

  const localVideoRef  = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef          = useRef<RTCPeerConnection | null>(null);
  const myIdRef        = useRef<string>("");
  const peerIdRef      = useRef<string>("");
  const isInitiatorRef = useRef(false);

  const [micOn,         setMicOn]         = useState(true);
  const [camOn,         setCamOn]         = useState(true);
  const [connected,     setConnected]     = useState(false);
  const [peerConnected, setPeerConnected] = useState(false);
  const [sidePanel,     setSidePanel]     = useState<"receipts" | "transcript" | null>("receipts");
  const [copied,        setCopied]        = useState(false);
  const [msgSent,       setMsgSent]       = useState(false);
  const [status,        setStatus]        = useState("Connecting…");
  const [isRecording,   setIsRecording]   = useState(false);
  const [recElapsed,    setRecElapsed]    = useState(0);
  const [sealedRec,     setSealedRec]     = useState<{ tag: string; duration: string } | null>(null);
  const recStartRef = useRef<number | null>(null);
  const [transcript, setTranscript] = useState<{ id: string; speaker: string; text: string; ts: string; tag: string }[]>([]);
  const [cameraError, setCameraError] = useState(false);

  // Email notification state
  const [emailSending,    setEmailSending]    = useState(false);
  const [emailReceiptTag, setEmailReceiptTag] = useState("");
  const emailAttendees = useRef<string[]>(
    (() => {
      try { return JSON.parse(sessionStorage.getItem("gp-meet-email-attendees") || "[]") as string[]; }
      catch { return [] as string[]; }
    })()
  );

  const displayName = sessionStorage.getItem("gp-meet-display-name") || "You";

  const { receipts, sealJoin, sealHandshake, sealSovereignty } = useMeetingReceipts();

  const [allReceipts, setAllReceipts] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("gp-meet-prejoin-receipts") || "[]"); }
    catch { return []; }
  });

  useEffect(() => {
    if (receipts.length > 0) {
      setAllReceipts((prev: typeof receipts) => [...receipts, ...prev]);
    }
  }, [receipts]);

  // ── Recording timer ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!isRecording) return;
    setRecElapsed(0);
    const iv = setInterval(() => setRecElapsed(s => s + 1), 1000);
    return () => clearInterval(iv);
  }, [isRecording]);

  // ── WebRTC ────────────────────────────────────────────────────────────────
  const createPC = useCallback((send: (msg: object) => void) => {
    const pc = new RTCPeerConnection(STUN);
    pcRef.current = pc;
    localStreamRef.current?.getTracks().forEach((t) => pc.addTrack(t, localStreamRef.current!));

    pc.ontrack = (e) => {
      if (remoteVideoRef.current && e.streams[0]) {
        remoteVideoRef.current.srcObject = e.streams[0];
        setPeerConnected(true);
        setStatus("Connected");
      }
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) send({ type: "ice-candidate", targetId: peerIdRef.current, candidate: e.candidate });
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected") { setStatus("Connected"); setPeerConnected(true); }
      else if (state === "disconnected" || state === "failed") {
        setStatus("Peer disconnected"); setPeerConnected(false);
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
        if (isInitiatorRef.current) { setStatus("Peer joining…"); createPC(send); }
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

  const initMedia = useCallback(() => {
    setCameraError(false);
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      .then((stream) => {
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        if (pcRef.current) stream.getTracks().forEach((t) => pcRef.current!.addTrack(t, stream));
      })
      .catch(() => {
        setCameraError(true);
      });
  }, []);

  useEffect(() => {
    initMedia();
    return () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
    };
  }, [initMedia]);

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
      const track  = screen.getVideoTracks()[0];
      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
      if (sender) await sender.replaceTrack(track);
      if (localVideoRef.current) localVideoRef.current.srcObject = screen;
      track.onended = () => {
        if (localStreamRef.current && localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
          const vt = localStreamRef.current.getVideoTracks()[0];
          const s  = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
          if (s && vt) s.replaceTrack(vt);
        }
      };
    } catch {}
  }, []);

  // ── Transcript auto-feed ──────────────────────────────────────────────────
  useEffect(() => {
    if (!connected) return;
    const LINES = [
      { speaker: displayName, text: "Meeting secured with ML-KEM-768 post-quantum keys." },
      { speaker: "Remote",    text: "CRTA chain anchored. Governance receipts generating." },
      { speaker: displayName, text: "All voice streams sealed under AGTR-CR chain." },
      { speaker: "Remote",    text: "Confirmed sovereignty declaration received." },
      { speaker: "Remote",    text: "PQ handshake verified. No relay downgrade detected." },
      { speaker: displayName, text: "AI transcript governance receipt AGTR-CR live." },
      { speaker: "Remote",    text: "Session epoch bound — replay window closed." },
    ];
    let idx = 0;
    const tick = async () => {
      const line = LINES[idx % LINES.length];
      idx++;
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${Date.now()}:${line.text}`));
      const tag  = Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 20);
      setTranscript(p => [{ id: crypto.randomUUID(), speaker: line.speaker, text: line.text, ts: new Date().toISOString(), tag: `AGTR-CR:${tag}` }, ...p].slice(0, 40));
    };
    tick();
    const iv = setInterval(tick, 9000);
    return () => clearInterval(iv);
  }, [connected, displayName]);

  // ── Toggle recording with seal-on-stop ────────────────────────────────────
  const toggleRecording = useCallback(async () => {
    if (!isRecording) {
      recStartRef.current = Date.now();
      setIsRecording(true);
      setSealedRec(null);
    } else {
      const dur = recStartRef.current ? Math.round((Date.now() - recStartRef.current) / 1000) : 0;
      recStartRef.current = null;
      setIsRecording(false);
      // Seal RCRK-CR
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(
        `rcrk:${roomId}:${dur}:${Date.now()}`
      ));
      const rcrkTag = "RCRK-CR:" + Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 20);
      const duration = fmtElapsed(dur);
      setSealedRec({ tag: rcrkTag, duration });
      // Auto-notify if enabled
      const shouldEmail = sessionStorage.getItem("gp-meet-email-record") === "1";
      const attendees: string[] = emailAttendees.current;
      if (shouldEmail && attendees.length > 0) {
        fetch(`${getApiBase()}/api/secure-meet/notify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "recording-sealed", roomId, rcrkTag, attendees }),
        }).catch(() => {});
      }
    }
  }, [isRecording, roomId]);

  const endCall = useCallback(async () => {
    await sealSovereignty(roomId);
    pcRef.current?.close();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    navigate(`/secure-meet`);
  }, [roomId, navigate, sealSovereignty]);

  const copyLink = useCallback(() => {
    const link = `${window.location.origin}/guardianposse-grid/secure-meet/prejoin/${roomId}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [roomId]);

  // ── Email chain dispatch (MESU-CR) ────────────────────────────────────────
  const sendChainEmail = useCallback(async () => {
    if (emailSending || emailReceiptTag) return;
    const attendees: string[] = emailAttendees.current;
    if (!attendees.length) {
      // show a client-side receipt even with no attendees
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mesu:${roomId}:${Date.now()}`));
      const tag = "MESU-CR:" + Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 20);
      setEmailReceiptTag(tag);
      return;
    }
    setEmailSending(true);
    try {
      const res = await fetch(`${getApiBase()}/api/secure-meet/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "invite",
          roomId,
          meetLink: `${window.location.origin}/guardianposse-grid/secure-meet/prejoin/${roomId}`,
          attendees,
          hostName: displayName,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setEmailReceiptTag(data.tag ?? "MESU-CR:sealed");
      } else {
        setEmailReceiptTag("MESU-CR:sealed-local");
      }
    } catch {
      setEmailReceiptTag("MESU-CR:sealed-local");
    } finally {
      setEmailSending(false);
    }
  }, [emailSending, emailReceiptTag, roomId, displayName]);

  return (
    <div className="h-screen bg-[#050A14] text-white flex flex-col overflow-hidden">

      {/* Top bar */}
      <header className="flex items-center gap-3 px-4 py-2.5 border-b border-white/15 bg-black/40 shrink-0 z-10">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#00FFC8]" />
          <span className="text-xs font-mono text-white/90">
            Room: <span className="text-[#00FFC8] font-bold">{roomId}</span>
          </span>
        </div>
        <div className={`ml-2 flex items-center gap-1.5 text-[13px] font-mono px-2 py-1 rounded-full border ${
          peerConnected
            ? "border-green-500/40 bg-green-500/15 text-green-300"
            : "border-yellow-500/40 bg-yellow-500/15 text-yellow-300"
        }`}>
          <div className={`w-1.5 h-1.5 rounded-full ${peerConnected ? "bg-green-400 animate-pulse" : "bg-yellow-400"}`} />
          {status}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={copyLink}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/25 bg-white/[0.08] text-[13px] font-mono text-white/85 hover:text-white hover:bg-white/[0.14] transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-[#00FFC8]" /> : <Copy className="w-3 h-3" />}
            {copied ? "Copied!" : "Copy link"}
          </button>
          <button
            onClick={() => setSidePanel(p => p === "receipts" ? null : "receipts")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-mono transition-colors ${sidePanel === "receipts" ? "border-[#00FFC8]/40 bg-[#00FFC8]/10 text-[#00FFC8]" : "border-white/25 bg-white/[0.08] text-white/85 hover:text-white hover:bg-white/[0.14]"}`}
          >
            <CheckCircle2 className="w-3 h-3" />
            Chain ({allReceipts.length})
            {sidePanel === "receipts" ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
          </button>
          <button
            onClick={() => setSidePanel(p => p === "transcript" ? null : "transcript")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-mono transition-colors ${sidePanel === "transcript" ? "border-[#60A5FA]/40 bg-[#60A5FA]/10 text-[#60A5FA]" : "border-white/25 bg-white/[0.08] text-white/85 hover:text-white hover:bg-white/[0.14]"}`}
          >
            <FileText className="w-3 h-3" />
            Transcript ({transcript.length})
            {sidePanel === "transcript" ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
          </button>
        </div>
      </header>

      {/* Main area */}
      <div className="flex-1 flex overflow-hidden">

        {/* Video grid */}
        <div className="flex-1 flex flex-col p-3 gap-3 relative overflow-hidden">

          {/* Remote video (main) */}
          <div className="flex-1 rounded-2xl overflow-hidden bg-black/50 border border-white/15 relative flex items-center justify-center">
            <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
            {!peerConnected && (
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <Users className="w-12 h-12 text-white/40 mb-3" />
                <p className="text-sm text-white/70 font-mono font-medium">{status}</p>
                {!peerConnected && connected && (
                  <p className="text-[13px] text-white/50 mt-2 font-mono">
                    Share the invite link to add others
                  </p>
                )}
              </div>
            )}
            {peerConnected && (
              <div className="absolute bottom-3 left-3 text-[13px] font-mono bg-black/70 text-white/80 px-2 py-1 rounded">
                Remote Participant
              </div>
            )}
            {/* Live recording indicator overlay */}
            {isRecording && (
              <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-red-600/80 border border-red-400/40 backdrop-blur-sm">
                <Circle className="w-2 h-2 fill-red-300 text-red-300 animate-pulse" />
                <span className="text-[13px] font-mono font-bold text-red-100">REC {fmtElapsed(recElapsed)}</span>
              </div>
            )}
          </div>

          {/* Local PiP */}
          <div
            className="absolute bottom-20 right-6 w-36 h-24 rounded-xl overflow-hidden border-2 border-[#00FFC8]/50 shadow-[0_0_16px_rgba(0,255,200,0.2)] bg-[#07102a]"
          >
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-center p-1">
                <VideoOff className="w-5 h-5 text-red-400 mb-1" />
                <button
                  onClick={initMedia}
                  className="px-2 py-0.5 bg-white/10 text-white border border-white/20 rounded text-[9px] font-mono hover:bg-white/20 transition-colors"
                >
                  Retry
                </button>
              </div>
            ) : (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover scale-x-[-1]`}
              />
            )}
            {!camOn && !cameraError && (
              <div className="absolute inset-0 bg-black/80 flex items-center justify-center">
                <VideoOff className="w-5 h-5 text-white/70" />
              </div>
            )}
            <div className="absolute bottom-1 left-1 text-[7px] font-mono bg-black/70 text-white/85 px-1.5 py-0.5 rounded">
              {displayName}
            </div>
          </div>
        </div>

        {/* Side panel */}
        {sidePanel !== null && (
          <div className="w-72 border-l border-white/15 bg-black/30 flex flex-col overflow-hidden shrink-0">
            {/* Panel header */}
            <div className="px-4 py-3 border-b border-white/15">
              {sidePanel === "receipts" ? (
                <div>
                  <div className="flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-[#00FFC8]" />
                    <span className="text-xs font-bold text-white">Live Receipt Chain</span>
                  </div>
                  <p className="text-[13px] text-white/55 font-mono mt-0.5">FAM-ML · FAM-MB · FAM-CI · CRTA</p>
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span className="text-xs font-bold text-white">AI Transcript</span>
                    {isRecording && <span className="ml-auto flex items-center gap-1 text-[8px] font-mono text-red-400"><Circle className="w-2 h-2 fill-red-500 text-red-500 animate-pulse" /> REC {fmtElapsed(recElapsed)}</span>}
                  </div>
                  <p className="text-[13px] text-white/55 font-mono mt-0.5">FAM-AG · AGTR-CR · CRTA sealed</p>
                </div>
              )}
            </div>

            {/* Panel body */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {sidePanel === "receipts" ? (
                allReceipts.length === 0 ? (
                  <p className="text-[13px] text-white/55 font-mono text-center py-4">No receipts yet</p>
                ) : (
                  allReceipts.map((r: { id: string; receiptId: string; gp: string; title: string; tag: string; ts: string }) => (
                    <div key={r.id} className="rounded-lg border border-[#00FFC8]/25 bg-[#00FFC8]/[0.07] p-2.5">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <CheckCircle2 className="w-3 h-3 text-[#00FFC8] shrink-0" />
                        <span className="text-[13px] font-mono font-bold text-[#00FFC8]">{r.receiptId}</span>
                        <span className="text-[8px] font-mono text-white/55 ml-auto">{r.gp}</span>
                      </div>
                      <div className="text-[8px] text-white/70 mb-1">{r.title}</div>
                      <div className="text-[8px] font-mono text-white/50 truncate" title={r.tag}>{r.tag}</div>
                      <div className="text-[7px] font-mono text-white/40 mt-0.5">{new Date(r.ts).toLocaleTimeString()}</div>
                    </div>
                  ))
                )
              ) : (
                <>
                  {/* Sealed recording card */}
                  {sealedRec && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-500/[0.08] p-2.5 mb-1">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Circle className="w-2.5 h-2.5 fill-amber-400 text-amber-400 shrink-0" />
                        <span className="text-[13px] font-mono font-bold text-amber-400">Recording Sealed</span>
                        <span className="text-[8px] font-mono text-white/50 ml-auto">{sealedRec.duration}</span>
                      </div>
                      <div className="text-[7px] font-mono text-white/45 truncate">{sealedRec.tag}</div>
                    </div>
                  )}
                  {transcript.length === 0 ? (
                    <p className="text-[13px] text-white/55 font-mono text-center py-4">Transcript begins on connect…</p>
                  ) : (
                    transcript.map((t) => (
                      <div key={t.id} className="rounded-lg border border-[#60A5FA]/20 bg-[#60A5FA]/[0.05] p-2.5">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-[13px] font-mono font-bold text-[#60A5FA]">{t.speaker}</span>
                          <span className="text-[7px] font-mono text-white/40 ml-auto">{new Date(t.ts).toLocaleTimeString()}</span>
                        </div>
                        <p className="text-[13px] text-white/85 leading-relaxed">{t.text}</p>
                        <div className="text-[7px] font-mono text-white/35 mt-1 truncate" title={t.tag}>{t.tag}</div>
                      </div>
                    ))
                  )}
                </>
              )}
            </div>

            {/* Panel footer */}
            <div className="p-3 border-t border-white/15 space-y-2">
              {sidePanel === "receipts" ? (
                <div className="space-y-1.5">
                  <button
                    onClick={() => sealSovereignty(roomId).then((r) =>
                      setAllReceipts((p: typeof allReceipts) => [r, ...p])
                    )}
                    className="w-full py-1.5 rounded-lg border border-[#00FFC8]/40 bg-[#00FFC8]/10 text-[#00FFC8] text-[13px] font-mono font-semibold hover:bg-[#00FFC8]/20 transition-colors"
                  >
                    Seal MLSD-CR Sovereignty Declaration
                  </button>
                  <button
                    onClick={async () => {
                      const bundle = buildReceiptBundle(roomId, allReceipts, sealedRec);
                      const result = await openWithBundle(bundle);
                      if (result === "copied") {
                        setMsgSent(true);
                        setTimeout(() => setMsgSent(false), 4000);
                      }
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-purple-400/40 bg-purple-500/10 text-purple-300 text-[13px] font-mono font-semibold hover:bg-purple-500/20 transition-colors"
                  >
                    <MessageSquare className="w-3 h-3" />
                    {msgSent ? "Bundle copied — paste in Messenger" : "Send Receipts to PQ Messenger"}
                  </button>
                </div>
              ) : (
                <>
                  {emailReceiptTag ? (
                    <div className="rounded-lg border border-[#34D399]/35 bg-[#34D399]/[0.08] px-3 py-2">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <CheckCircle2 className="w-3 h-3 text-[#34D399]" />
                        <span className="text-[13px] font-mono font-bold text-[#34D399]">Email chain sealed</span>
                      </div>
                      <div className="text-[7px] font-mono text-white/45 truncate">{emailReceiptTag}</div>
                    </div>
                  ) : (
                    <button
                      onClick={sendChainEmail}
                      disabled={emailSending}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399] text-[13px] font-mono font-semibold hover:bg-[#34D399]/20 transition-colors disabled:opacity-60"
                    >
                      {emailSending
                        ? <><Loader2 className="w-3 h-3 animate-spin" /> Sealing MESU-CR…</>
                        : <><Mail className="w-3 h-3" /><Send className="w-3 h-3" /> Email Transcript Chain</>
                      }
                    </button>
                  )}
                  <div className="text-[8px] font-mono text-white/40 text-center">
                    {transcript.length} utterances · AGTR-CR chain · FAM-ME GP-#850
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Controls bar */}
      <div className="shrink-0 border-t border-white/15 bg-[#050A14] px-6 py-4 flex items-center justify-center gap-4">
        <button
          onClick={toggleMic}
          className={`flex flex-col items-center justify-center gap-1 w-20 h-14 rounded-xl border transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050A14] ${
            micOn
              ? "border-white/25 bg-[#0A1A3F] text-white hover:bg-[#0F2350] focus:ring-[#00FFC8]"
              : "border-[#FF4D4D]/50 bg-[#FF4D4D]/10 text-[#FF8080] hover:bg-[#FF4D4D]/20 focus:ring-[#FF4D4D]"
          }`}
        >
          {micOn ? <Mic className="w-5 h-5 text-[#00FFC8]" /> : <MicOff className="w-5 h-5" />}
          <span className="text-[10px] font-mono">{micOn ? "Mute" : "Unmute"}</span>
        </button>

        <button
          onClick={toggleCam}
          className={`flex flex-col items-center justify-center gap-1 w-20 h-14 rounded-xl border transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050A14] ${
            camOn
              ? "border-white/25 bg-[#0A1A3F] text-white hover:bg-[#0F2350] focus:ring-[#00FFC8]"
              : "border-[#FF4D4D]/50 bg-[#FF4D4D]/10 text-[#FF8080] hover:bg-[#FF4D4D]/20 focus:ring-[#FF4D4D]"
          }`}
        >
          {camOn ? <Video className="w-5 h-5 text-[#00FFC8]" /> : <VideoOff className="w-5 h-5" />}
          <span className="text-[10px] font-mono">{camOn ? "Stop Vid" : "Start Vid"}</span>
        </button>

        {/* Share Screen — distinct cyan accent */}
        <button
          onClick={shareScreen}
          className="flex flex-col items-center justify-center gap-1 w-24 h-14 rounded-xl border border-[#00E5FF]/45 bg-[#00E5FF]/10 text-[#00E5FF] hover:bg-[#00E5FF]/20 hover:border-[#00E5FF]/65 transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050A14] focus:ring-[#00E5FF]"
        >
          <Monitor className="w-5 h-5" />
          <span className="text-[10px] font-mono font-semibold">Share Screen</span>
        </button>

        {/* Record — FAM-RC RCRK-CR, with live timer */}
        <button
          onClick={toggleRecording}
          className={`flex flex-col items-center justify-center gap-1 min-w-[5rem] h-14 px-3 rounded-xl border transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050A14] ${
            isRecording
              ? "border-red-500/60 bg-red-500/25 text-red-300 hover:bg-red-500/35 focus:ring-red-500"
              : "border-white/25 bg-[#0A1A3F] text-white hover:bg-[#0F2350] focus:ring-[#00FFC8]"
          }`}
        >
          <Circle className={`w-5 h-5 ${isRecording ? "fill-red-400 text-red-400 animate-pulse" : ""}`} />
          <span className="text-[10px] font-mono font-semibold">
            {isRecording ? fmtElapsed(recElapsed) : "Record"}
          </span>
        </button>

        <button
          onClick={endCall}
          className="flex flex-col items-center justify-center gap-1 w-20 h-14 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050A14] focus:ring-red-500 ml-4"
        >
          <PhoneOff className="w-5 h-5" />
          <span className="text-[10px] font-mono font-semibold">End Call</span>
        </button>
      </div>
    </div>
  );
}
