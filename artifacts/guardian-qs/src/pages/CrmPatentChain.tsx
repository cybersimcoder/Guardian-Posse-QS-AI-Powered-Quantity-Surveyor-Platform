import { ShieldCheck, Database, Activity, Link, FileCheck, Users, BarChart3, Lock } from "lucide-react";

const PATENTS = [
  {
    gp: "GP-#1236",
    code: "CRMCD",
    title: "Cryptographic Contact Dossier",
    desc: "SHA256-anchored contact record with per-field hash chain. Every contact stage transition emits a CRTA receipt — provable lineage from prospect to closed.",
    gate: "CONTACT → CRTA RECEIPT",
    cmmc: "AC.1.001",
    color: "gold",
  },
  {
    gp: "GP-#1237",
    code: "CRMDA",
    title: "Deal Attestation Engine",
    desc: "Pipeline deal lifecycle with VeriGate CRTA anchoring on every state change. Deal value + probability × Ω score = mathematically governed pipeline.",
    gate: "DEAL STATE → CRTA SEAL",
    cmmc: "AU.2.041",
    color: "gold",
  },
  {
    gp: "GP-#1238",
    code: "CRMAL",
    title: "Activity Ledger with GOV^RND Co-Signature",
    desc: "Every logged activity (call, email, meeting, proposal, demo) receives a SHA256 receipt co-signed by GOV^RND. First CRM where sales evidence is cryptographically provable.",
    gate: "ACTIVITY → GOV^RND CO-SIG",
    cmmc: "AU.2.042",
    color: "gold",
  },
  {
    gp: "GP-#1239",
    code: "CRMOM",
    title: "Omega Score Measurement Engine",
    desc: "Truth Algorithm Ω = N·(Φ_W·R·Ψ_B·δ_A) applied to every contact and deal. Stage weight × CMMC posture × activity normalized score × recency decay.",
    gate: "Ω SCORE → MATHEMATICAL PROOF",
    cmmc: "RA.3.077",
    color: "gold",
  },
  {
    gp: "GP-#1240",
    code: "CRMPL",
    title: "Pipeline Sovereignty Layer",
    desc: "Kanban pipeline where every stage column carries its SHA256 average Ω and total deal attestation hash. No deal advances without a CRTA receipt.",
    gate: "PIPELINE STAGE → HASH ANCHOR",
    cmmc: "CM.2.061",
    color: "gold",
  },
  {
    gp: "GP-#1241",
    code: "CRMCC",
    title: "CMMC Compliance Posture Binding",
    desc: "Contact and deal records bind CMMC posture (L1/L2/L3) as a first-class field. Posture gates the Ω score multiplier — L3 clients score higher by design.",
    gate: "CMMC POSTURE → Ω MULTIPLIER",
    cmmc: "AC.2.005",
    color: "gold",
  },
  {
    gp: "GP-#1242",
    code: "CRMAC",
    title: "Audit Chain State Machine",
    desc: "Append-only SHA256 hash chain on all CRM mutations. Each entry carries chainPosition, prevHash, and sha256Hash — tamper-evident by construction, auditor-ready.",
    gate: "MUTATION → CHAIN APPEND",
    cmmc: "AU.3.045",
    color: "gold",
  },
  {
    gp: "GP-#1243",
    code: "CRMDV",
    title: "Deal Valuation with Weighted Ω",
    desc: "Pipeline value reported as both raw and weighted by probability × Ω. Weighted value is the first mathematically defensible pipeline forecast in CRM history.",
    gate: "VALUE × PROBABILITY × Ω",
    cmmc: "RA.2.141",
    color: "gold",
  },
  {
    gp: "GP-#1244",
    code: "CRMGI",
    title: "GOV^RND Identity Co-Signature Chain",
    desc: "GOV^RND co-signs every CRTA receipt with a deterministic signature anchored to the GP patent series. Dual-authority attestation on every business action.",
    gate: "RECEIPT → GOV^RND ANCHOR",
    cmmc: "IA.3.083",
    color: "gold",
  },
  {
    gp: "GP-#1245",
    code: "CRMSD-CR",
    title: "CRM System Disclosure + Chain Receipt",
    desc: "Apex receipt sealing the FAM-CRM family. Chain closes at GP-#1245. Every GP patent in this family is filed, sealed, and co-signed. Next free: GP-#1246.",
    gate: "SYSTEM DISCLOSURE → CHAIN SEAL",
    cmmc: "AU.3.046",
    color: "rose",
    apex: true,
  },
];

const GATE_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  CRMCD: Database,
  CRMDA: Link,
  CRMAL: FileCheck,
  CRMOM: Activity,
  CRMPL: BarChart3,
  CRMCC: ShieldCheck,
  CRMAC: Lock,
  CRMDV: BarChart3,
  CRMGI: Users,
  "CRMSD-CR": ShieldCheck,
};

export default function CrmPatentChain() {
  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-8 font-sans">
      <header className="space-y-1">
        <div className="flex items-center gap-3">
          <Database size={28} className="text-yellow-400" />
          <h1 className="text-2xl font-bold tracking-tight text-white">
            FAM-CRM · Guardian Posse CRM Patent Chain
          </h1>
        </div>
        <p className="text-sm text-zinc-400 font-mono">
          GP-#1236–#1245 · 10 inventions · stage:preparing · GOV^RND co-signed · CMMC L1 governed
        </p>
        <div className="flex gap-3 flex-wrap mt-2">
          <span className="text-xs bg-yellow-400/10 border border-yellow-400/30 text-yellow-400 px-2 py-0.5 rounded font-mono">
            Truth Algorithm Ω = N·(Φ_W·R·Ψ_B·δ_A)
          </span>
          <span className="text-xs bg-zinc-800 border border-zinc-600 text-zinc-300 px-2 py-0.5 rounded font-mono">
            SHA256 chain · CRTA receipts · GOV^RND co-sig
          </span>
          <span className="text-xs bg-zinc-800 border border-zinc-600 text-zinc-300 px-2 py-0.5 rounded font-mono">
            PCM-CCLXXIII–CCLXXXII
          </span>
        </div>
      </header>

      <section className="bg-zinc-900 border border-zinc-700 rounded-lg p-5 space-y-2">
        <h2 className="text-xs font-mono uppercase tracking-widest text-zinc-400">
          Chain Summary · 10 Gates → CRMSD-CR Apex
        </h2>
        <div className="grid grid-cols-5 gap-2 mt-3">
          {PATENTS.map((p) => (
            <div
              key={p.code}
              className={`rounded p-2 text-center border ${
                p.apex
                  ? "border-rose-500/40 bg-rose-950/30"
                  : "border-yellow-400/20 bg-yellow-400/5"
              }`}
            >
              <div className={`text-xs font-mono font-bold ${p.apex ? "text-rose-400" : "text-yellow-400"}`}>
                {p.code}
              </div>
              <div className="text-[10px] text-zinc-500 mt-0.5">{p.gp}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        {PATENTS.map((p, i) => {
          const Icon = GATE_ICONS[p.code] ?? ShieldCheck;
          return (
            <div
              key={p.code}
              className={`rounded-lg border p-5 space-y-3 ${
                p.apex
                  ? "border-rose-500/30 bg-rose-950/20"
                  : "border-zinc-700 bg-zinc-900"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded ${p.apex ? "bg-rose-900/40" : "bg-yellow-400/10"}`}>
                    <Icon size={18} className={p.apex ? "text-rose-400" : "text-yellow-400"} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-mono font-bold ${p.apex ? "text-rose-400" : "text-yellow-400"}`}>
                        {p.code}
                      </span>
                      <span className="text-xs text-zinc-500 font-mono">{p.gp}</span>
                      {p.apex && (
                        <span className="text-[10px] bg-rose-900/50 border border-rose-500/30 text-rose-300 px-1.5 py-0.5 rounded font-mono">
                          APEX
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-white mt-0.5">{p.title}</h3>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className="text-[10px] font-mono bg-zinc-800 border border-zinc-600 text-zinc-300 px-2 py-0.5 rounded">
                    GATE {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[10px] font-mono text-blue-400 bg-blue-950/30 border border-blue-500/20 px-2 py-0.5 rounded">
                    {p.cmmc}
                  </span>
                </div>
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed">{p.desc}</p>
              <div className="flex items-center gap-2 pt-1">
                <ShieldCheck size={12} className={p.apex ? "text-rose-400" : "text-yellow-400"} />
                <span className={`text-[11px] font-mono uppercase tracking-wider ${p.apex ? "text-rose-400" : "text-yellow-400"}`}>
                  {p.gate}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      <footer className="text-xs text-zinc-500 font-mono border-t border-zinc-800 pt-4 space-y-1">
        <p>
          FAM-CRM · Guardian Posse CRM — Provable Business Development · GP-#1236–#1245 · stage:preparing · 10 inventions in GP patent record.
        </p>
        <p>
          PCM-FRIEND co-prerequisite: FRSD-CR (GP-#1235). Next free: GP-#1246.
        </p>
        <p className="text-zinc-600">
          Truth Algorithm Ω = N·(Φ_W·R·Ψ_B·δ_A) = 1.0 at CRMSD-CR apex. GOV^RND + GPCybersecurity.com co-sig on all 10 receipts.
        </p>
      </footer>
    </div>
  );
}
