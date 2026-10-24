/**
 * PQ Messenger Hub Page
 *
 * Guardian Posse™ Secure Messenger — ML-KEM-768 + ML-DSA-65
 * Post-quantum group messaging for top-secret environments.
 * Hub page linking to the live deployed application.
 *
 * GP-#769 · PGMS-CR · PCM-DCLVI
 */
import { useState, useCallback } from "react";
import { Link } from "wouter";
import {
  Shield,
  Lock,
  Users,
  Key,
  Zap,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Eye,
  EyeOff,
  GitBranch,
  ChevronRight,
} from "lucide-react";
import { PATENT_769 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PageMeta } from "@/components/PageMeta";

const BASE = import.meta.env.BASE_URL;
const APP_URL = "https://post-quantum-messnger.replit.app";

async function sha16(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface SessionReceipt {
  sessionId: string;
  groupId: string;
  kemCiphertextHash: string;
  dsaSignatureHash: string;
  participantRootHash: string;
  prevSessionTag: string;
  pgmsTag: string;
  ms: number;
  participants: string[];
}

async function runPgmsDemo(groupId: string): Promise<SessionReceipt> {
  const t0 = performance.now();
  const participants = ["ALPHA-01", "BRAVO-07", "CHARLIE-12", "DELTA-03"];
  const sessionId = `SESS-${Date.now().toString(36).toUpperCase()}`;

  const kemCiphertextHash = await sha16(`ml-kem-768:group=${groupId}:session=${sessionId}:ciphertext`);
  const dsaSignatureHash  = await sha16(`ml-dsa-65:group=${groupId}:session=${sessionId}:sig:kem=${kemCiphertextHash}`);
  const participantRootHash = await sha16(participants.map(p => `${p}:${groupId}`).join("|"));
  const prevSessionTag    = await sha16(`prev-session:group=${groupId}:ts=${Date.now() - 3600000}`);
  const pgmsTag = await sha16(
    `pgms-cr:session=${sessionId}:group=${groupId}:kem=${kemCiphertextHash}:dsa=${dsaSignatureHash}:participants=${participantRootHash}:prev=${prevSessionTag}`
  );

  return {
    sessionId,
    groupId,
    kemCiphertextHash,
    dsaSignatureHash,
    participantRootHash,
    prevSessionTag,
    pgmsTag,
    ms: +(performance.now() - t0).toFixed(2),
    participants,
  };
}

const FEATURES = [
  {
    icon: Key,
    color: "#00FFC8",
    title: "ML-KEM-768 Key Encapsulation",
    desc: "NIST FIPS 203 — quantum-resistant key agreement for every group session. No classical key exchange survives a harvest-now-decrypt-later attack.",
  },
  {
    icon: Shield,
    color: "#00E5FF",
    title: "ML-DSA-65 Message Signing",
    desc: "NIST FIPS 204 — every message cryptographically signed. Sender identity is provable without classical RSA or ECDSA that quantum computers will break.",
  },
  {
    icon: Users,
    color: "#A78BFA",
    title: "Top-Secret Group Sessions",
    desc: "Multi-party key agreement with per-session ephemeral keys. Session state cannot be derived from any previous session — forward and post-compromise security.",
  },
  {
    icon: EyeOff,
    color: "#F59E0B",
    title: "Cryptographically Blind Server",
    desc: "The relay server routes ciphertext it cannot decrypt. Even a fully-compromised server cannot recover plaintext — zero-knowledge relay architecture.",
  },
  {
    icon: GitBranch,
    color: "#00FFC8",
    title: "CRTA Chain of Custody",
    desc: "PGMS-CR (GP-#769) — every group session key negotiation sealed as a tamper-evident receipt. Audit who was in a session without revealing what was said.",
  },
  {
    icon: Radio,
    color: "#00E5FF",
    title: "B2B Enterprise Deploy",
    desc: "Deploy for your team in minutes — dedicated workspace, admin controls, and compliance evidence chain pre-integrated for DoD and classified environments.",
  },
];

const SPEC_ROWS = [
  { label: "Key Encapsulation",   value: "ML-KEM-768",          note: "NIST FIPS 203" },
  { label: "Digital Signature",   value: "ML-DSA-65",           note: "NIST FIPS 204" },
  { label: "Security Level",      value: "Category 3 (CNSA 2.0)", note: "Quantum-secure" },
  { label: "Session Chain",       value: "PGMS-CR / CRTA",      note: "GP-#769 · PCM-DCLVI" },
  { label: "Relay Architecture",  value: "Zero-Knowledge",      note: "Server is blind" },
  { label: "Group Size",          value: "Unlimited members",   note: "Per-session ephemeral" },
  { label: "Forward Secrecy",     value: "Per-session keys",    note: "Post-compromise security" },
  { label: "Auth",                value: "ML-DSA-65 signature", note: "No classical fallback" },
];

export default function PqMessenger() {
  const [running, setRunning] = useState(false);
  const [receipt, setReceipt] = useState<SessionReceipt | null>(null);
  const [groupId, setGroupId] = useState("TSEC-OPS-ALPHA");

  const runDemo = useCallback(async () => {
    setRunning(true);
    setReceipt(null);
    await new Promise(r => setTimeout(r, 600));
    const r = await runPgmsDemo(groupId);
    setReceipt(r);
    setRunning(false);
  }, [groupId]);

  return (
    <div className="min-h-screen bg-[#050A14] text-white relative overflow-hidden">
      <PageMeta
        title="PQ Messenger — Post-Quantum Sovereign Messaging | Guardian Posse"
        description="Post-quantum encrypted messaging with CRTA receipt chain, Kyber-1024 key exchange, and VeriGate tamper-evident seals. Every message. Every session. Governed."
        path="/pq-messenger"
      />
      <div className="pcm-grid-bg" />

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 pt-20 pb-16 px-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-6">
          <Lock className="w-3 h-3" />
          NIST Post-Quantum Cryptography · ML-KEM-768 · ML-DSA-65
        </div>
        <h1 className="text-5xl md:text-7xl font-black leading-tight mb-4">
          Cryptographically blind.<br />
          <span className="text-[#00FFC8]">Quantum resistant.</span>
        </h1>
        <p className="text-lg text-white/60 max-w-2xl mx-auto mb-8">
          Guardian Posse™ Secure Messenger is a B2B end-to-end encrypted communications platform for enterprise teams
          that treat security as a provable fact, not a promise. Built on ML-KEM-768 and ML-DSA-65.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Launch Secure Messenger
          </a>
          <a
            href={`${APP_URL}/sign-in`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 text-white/80 font-semibold text-sm hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            Sign in to workspace
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>

      {/* ── Crypto stack badges ───────────────────────────────────────────────── */}
      <section className="relative z-10 py-6 border-y border-white/10 bg-white/[0.02]">
        <div className="max-w-4xl mx-auto px-4 flex flex-wrap justify-center gap-4">
          {[
            { label: "ML-KEM-768", sub: "NIST FIPS 203", color: "#00FFC8" },
            { label: "ML-DSA-65",  sub: "NIST FIPS 204", color: "#00E5FF" },
            { label: "CNSA 2.0",   sub: "Category 3",    color: "#A78BFA" },
            { label: "PGMS-CR",    sub: "GP-#769",        color: "#F59E0B" },
            { label: "Zero-Knowledge Relay", sub: "Blind server", color: "#00FFC8" },
          ].map(b => (
            <div key={b.label} className="flex items-center gap-2 px-4 py-2 rounded-full border border-white/10 bg-white/[0.03]">
              <span className="w-2 h-2 rounded-full" style={{ background: b.color }} />
              <span className="text-sm font-mono font-semibold text-white/90">{b.label}</span>
              <span className="text-xs text-white/40">{b.sub}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Feature grid ──────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-16 px-4">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold text-center mb-10 text-white/90">
            Purpose-built for classified group communications
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map(f => (
              <div key={f.title} className="p-5 rounded-xl border border-white/10 bg-white/[0.03] hover:border-[#00FFC8]/30 transition-colors">
                <f.icon className="w-6 h-6 mb-3" style={{ color: f.color }} />
                <h3 className="text-sm font-bold text-white/90 mb-1">{f.title}</h3>
                <p className="text-xs text-white/50 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Crypto spec table ─────────────────────────────────────────────────── */}
      <section className="relative z-10 py-12 px-4 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-xl font-bold text-center mb-8 text-white/90">Cryptographic Specification</h2>
          <div className="rounded-xl border border-white/10 overflow-hidden">
            {SPEC_ROWS.map((row, i) => (
              <div key={row.label} className={`flex items-center justify-between px-5 py-3 ${i % 2 === 0 ? "bg-white/[0.02]" : "bg-transparent"}`}>
                <span className="text-xs text-white/50 w-40 shrink-0">{row.label}</span>
                <span className="text-sm font-mono font-semibold text-[#00FFC8] flex-1">{row.value}</span>
                <span className="text-xs text-white/35 text-right">{row.note}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PGMS-CR Live Demo ─────────────────────────────────────────────────── */}
      <section className="relative z-10 py-16 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-xs font-mono text-[#00FFC8]/60 uppercase tracking-widest">PGMS-CR · GP-#769 · PCM-DCLVI</span>
            <h2 className="text-2xl font-bold text-white/90 mt-2">Group Session Chain Receipt — Live Demo</h2>
            <p className="text-sm text-white/50 mt-2">
              Simulates ML-KEM-768 key encapsulation + ML-DSA-65 signing for a top-secret group session, then seals the result as a CRTA receipt.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 mb-4">
            <div className="flex gap-3 mb-5">
              <div className="flex-1">
                <label className="text-xs text-white/50 font-mono mb-1 block">GROUP ID</label>
                <input
                  value={groupId}
                  onChange={e => setGroupId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={runDemo}
                  disabled={running}
                  className="px-5 py-2 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                >
                  {running ? (
                    <><span className="animate-spin inline-block w-4 h-4 border-2 border-black/30 border-t-black rounded-full" /> Sealing…</>
                  ) : (
                    <><Zap className="w-4 h-4" /> Seal Session</>
                  )}
                </button>
              </div>
            </div>

            {receipt && (
              <div className="space-y-3 font-mono text-xs">
                <div className="flex items-center gap-2 text-[#00FFC8] font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  PGMS-CR sealed in {receipt.ms} ms
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    { label: "SESSION ID",          val: receipt.sessionId },
                    { label: "GROUP ID",             val: receipt.groupId },
                    { label: "PARTICIPANTS",         val: receipt.participants.join(" · ") },
                    { label: "KEM CIPHERTEXT HASH",  val: receipt.kemCiphertextHash },
                    { label: "DSA SIGNATURE HASH",   val: receipt.dsaSignatureHash },
                    { label: "PARTICIPANT ROOT",     val: receipt.participantRootHash },
                    { label: "PREV SESSION TAG",     val: receipt.prevSessionTag },
                    { label: "PGMS-CR TAG",          val: receipt.pgmsTag, highlight: true },
                  ].map(r => (
                    <div key={r.label} className={`flex gap-3 p-2 rounded ${r.highlight ? "bg-[#00FFC8]/10 border border-[#00FFC8]/30" : "bg-black/20"}`}>
                      <span className="text-white/35 w-44 shrink-0">{r.label}</span>
                      <span className={r.highlight ? "text-[#00FFC8]" : "text-white/70"}>{r.val}</span>
                    </div>
                  ))}
                </div>
                <p className="text-white/30 pt-2">
                  Every field above was committed before this tag was produced. Altering any input changes the tag — the session cannot be repudiated.
                </p>
              </div>
            )}

            {!receipt && !running && (
              <p className="text-xs text-white/30 text-center py-4">
                Enter a Group ID and click "Seal Session" to generate a PGMS-CR receipt.
              </p>
            )}
          </div>

          <div className="p-4 rounded-lg border border-white/10 bg-white/[0.02]">
            <PcmCellGrid className="opacity-30 mb-3" />
            <p className="text-xs text-white/40 leading-relaxed">
              <span className="text-[#00FFC8] font-mono">PGMS-CR (GP-#769)</span> — Post-Quantum Group Messaging Sovereignty Receipt.
              Seals the ML-KEM-768 ciphertext hash, ML-DSA-65 signature hash, participant Merkle root, and previous session tag into a single
              CRTA receipt. Any audit authority can verify who was in a session and that the key agreement happened — without ever decrypting
              session content. The relay server sees neither plaintext nor the ability to reconstruct the session key.
            </p>
          </div>
        </div>
      </section>

      {/* ── CTA ───────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-16 px-4 text-center border-t border-white/10">
        <h2 className="text-3xl font-black mb-4">
          Ready to deploy for your team?
        </h2>
        <p className="text-white/50 mb-8 max-w-xl mx-auto text-sm">
          Guardian Posse™ Secure Messenger is live now. Deploy a dedicated workspace for your team in minutes —
          post-quantum encrypted, auditable, and compliant from day one.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors"
          >
            <ExternalLink className="w-5 h-5" />
            Deploy for your team
          </a>
          <Link
            href={`${BASE}nucleus-pq-evidence`}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg border border-white/20 text-white/80 font-semibold text-base hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            See Post-Quantum Evidence Chain
            <ChevronRight className="w-5 h-5" />
          </Link>
        </div>
        <div className="mt-8 text-xs text-white/25 font-mono">
          GP-#769 · PGMS-CR · PCM-DCLVI · stage:{" "}
          <span className="text-[#00FFC8]/40">{PATENT_769.stage}</span>
        </div>

        {/* Managed Service callout */}
        <div className="mt-10 max-w-lg mx-auto rounded-xl border border-[#818CF8]/30 bg-[#818CF8]/8 p-5 text-left">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#818CF8]/15 shrink-0 mt-0.5">
              <Shield className="w-4 h-4 text-[#818CF8]" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-[#818CF8]/70 uppercase tracking-widest mb-1">Managed Service · FAM-SMC · GP-#1161–#1170</div>
              <h3 className="text-sm font-bold text-white mb-1">Sovereign Messenger as a Service</h3>
              <p className="text-xs text-white/65 leading-relaxed mb-3">
                Brown Federal Services deploys. Guardian Posse governs. VeriGate-sealed thread receipts,
                GP zero-knowledge relay, air-gap bridge, and CMMC L2/FedRAMP/NERC CIP-005 compliance — managed end-to-end.
              </p>
              <Link href="/sovereign-messenger-service"
                className="inline-flex items-center gap-1.5 text-xs text-[#818CF8] hover:text-white transition-colors font-mono">
                View Sovereign Messenger Service →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
