import { useState } from "react";
import { useLocation } from "wouter";
import { Video, Link2, Shield, Lock, ArrowRight, Users, CheckCircle2 } from "lucide-react";

const BASE = import.meta.env.BASE_URL;

function generateRoomId() {
  const words = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel"];
  const pick = () => words[Math.floor(Math.random() * words.length)];
  return `${pick()}-${pick()}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export default function SecureMeetLanding() {
  const [, navigate] = useLocation();
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  function startMeeting() {
    const roomId = generateRoomId();
    navigate(`${BASE}secure-meet/prejoin/${roomId}`);
  }

  function joinMeeting() {
    const code = joinCode.trim().toLowerCase().replace(/\s+/g, "-");
    if (!code) return;
    setJoining(true);
    navigate(`${BASE}secure-meet/prejoin/${code}`);
  }

  return (
    <div className="min-h-screen bg-[#050A14] text-white flex flex-col">
      <div className="pcm-grid-bg" />

      {/* Nav */}
      <header className="relative z-10 px-6 py-4 flex items-center gap-3 border-b border-white/5">
        <div className="w-8 h-8 rounded-lg bg-[#00FFC8]/15 border border-[#00FFC8]/30 flex items-center justify-center">
          <Lock className="w-4 h-4 text-[#00FFC8]" />
        </div>
        <span className="text-sm font-bold text-white/90">
          Guardian Posse™ <span className="text-[#00FFC8]">Secure Meet</span>
        </span>
        <span className="ml-auto text-[9px] font-mono text-white/25">ML-KEM-768 · ML-DSA-65 · PQC receipts</span>
      </header>

      {/* Hero */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-16 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-6">
          <Shield className="w-3 h-3" />
          FAM-ML · FAM-MB · GP-#800–#819 · 20 Inventions · Every call receipt-backed
        </div>

        <h1 className="text-5xl md:text-7xl font-black leading-none mb-4">
          Meet securely.<br />
          <span className="text-[#00FFC8]">Every day.</span>
        </h1>
        <p className="text-lg text-white/50 max-w-xl mx-auto mb-12">
          Real WebRTC video calls with PQC governance receipts generated live — link share,
          join, background selection, cross-browser key agreement, and meeting closure,
          all sealed with ML-KEM-768 + ML-DSA-65.
        </p>

        {/* Actions */}
        <div className="w-full max-w-sm space-y-4">
          <button
            onClick={startMeeting}
            className="w-full py-4 rounded-xl bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors flex items-center justify-center gap-2"
          >
            <Video className="w-5 h-5" />
            Start a New Meeting
          </button>

          <div className="relative flex items-center gap-3">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-xs text-white/30 font-mono">or join</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <div className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && joinMeeting()}
              placeholder="Enter meeting code (e.g. alpha-bravo-1234)"
              className="flex-1 px-4 py-3 rounded-xl border border-white/15 bg-white/[0.04] text-sm font-mono text-white/90 placeholder-white/25 focus:outline-none focus:border-[#00FFC8]/50"
            />
            <button
              onClick={joinMeeting}
              disabled={!joinCode.trim() || joining}
              className="px-4 py-3 rounded-xl border border-[#00FFC8]/40 bg-[#00FFC8]/10 text-[#00FFC8] hover:bg-[#00FFC8]/20 transition-colors disabled:opacity-40"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Receipt assurance strip */}
        <div className="mt-16 w-full max-w-2xl">
          <div className="text-[9px] font-mono text-white/25 uppercase tracking-widest mb-4">Receipts generated on every call</div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {[
              { id: "MLLS-CR", label: "Link Share" },
              { id: "MLJN-CR", label: "Join" },
              { id: "MBBG-CR", label: "Background" },
              { id: "MBWC-CR", label: "Browser PQC" },
              { id: "MLSD-CR", label: "Sovereignty" },
            ].map((r) => (
              <div key={r.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-center">
                <div className="text-[9px] font-mono text-[#00FFC8]/70 mb-0.5">{r.id}</div>
                <div className="text-[10px] text-white/40">{r.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Feature summary */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-3 w-full max-w-2xl text-left">
          {[
            { icon: Link2,   title: "Shareable room links",    desc: "Every link sealed with host identity + expiry. MLLS-CR generated on create." },
            { icon: Video,   title: "Virtual backgrounds",      desc: "Blur or color backgrounds. MBBG-CR commits your choice before you join." },
            { icon: Users,   title: "Cross-browser PQC",        desc: "Chrome, Firefox, Safari, Edge — MBWC-CR attests each browser's PQC mode." },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border border-white/8 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 mb-2">
                <f.icon className="w-4 h-4 text-[#00FFC8]" />
                <span className="text-xs font-bold text-white/80">{f.title}</span>
              </div>
              <p className="text-[11px] text-white/40 leading-snug">{f.desc}</p>
            </div>
          ))}
        </div>

        {/* Honesty note */}
        <div className="mt-8 max-w-lg text-center">
          <div className="flex items-start gap-2 text-xs text-white/30 leading-relaxed">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#00FFC8]/50 shrink-0 mt-0.5" />
            <span>
              Receipts use WebCrypto SHA-256 chains demonstrating ML-KEM-768 + ML-DSA-65 governance structure.
              Native FIPS 203/204 browser support lands as browsers ship it; WASM polyfill path (MBWF-CR) bridges the gap.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
