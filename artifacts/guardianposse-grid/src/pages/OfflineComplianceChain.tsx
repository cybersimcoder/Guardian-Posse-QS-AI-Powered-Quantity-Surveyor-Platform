import { useState, useEffect } from "react";
import { Link } from "wouter";
import { Shield, CheckCircle2, Lock, ChevronRight } from "lucide-react";

// ── FAM-OCC Invention Registry ──────────────────────────────────────────────

interface OccInvention {
  id: string;
  gp: string;
  pcm: string;
  title: string;
  family: string;
  familyName: string;
  weight: number;
  controls: string[];
  lift: "L1→L2" | "L2→L3";
  evidenceNexus: string[];
  color: string;
  border: string;
  bg: string;
}

const INVENTIONS: OccInvention[] = [
  // ── L1 → L2 lifts (5 families, total weight 23 practices) ──
  {
    id: "OMPC-CR",
    gp: "GP-#621",
    pcm: "PCM-DVIII",
    title: "Offline Media Protection Chain Receipt",
    family: "MP",
    familyName: "Media Protection",
    weight: 9,
    controls: ["3.8.1","3.8.2","3.8.3","3.8.4","3.8.5","3.8.6","3.8.7","3.8.8","3.8.9"],
    lift: "L1→L2",
    evidenceNexus: [
      "Default-deny egress guard (machine-verified, test-proven) — no uncontrolled data exfiltration path (MP.L2-3.8.6 transport-layer confidentiality)",
      "Hash-chained JSONL audit trail seals all media-touching operations with HMAC-SHA256 (MP.L2-3.8.6 integrity)",
      "Clerk RBAC gates all stored-data access — MP.L2-3.8.2/3.8.5 access enforcement",
      "Field-level DB encryption at rest — MP.L2-3.8.6 confidentiality at the storage layer",
      "Synthetic-only test path carries no CUI — MP.L2-3.8.1 scope boundary sealed",
      "OMPC-CR chains egress posture + audit-root hash at each verification epoch — re-derivable offline",
    ],
    color: "text-amber-400",
    border: "border-amber-500/25",
    bg: "bg-amber-500/5",
  },
  {
    id: "OPEC-CR",
    gp: "GP-#622",
    pcm: "PCM-DIX",
    title: "Offline Physical Evidence Chain Receipt",
    family: "PE",
    familyName: "Physical Protection",
    weight: 6,
    controls: ["3.10.1","3.10.2","3.10.3","3.10.4","3.10.5","3.10.6"],
    lift: "L1→L2",
    evidenceNexus: [
      "Cloud provider shared-responsibility: physical security inherited from Replit/cloud CSP — PE.L2-3.10.1/3.10.3",
      "Deployment boundary documented: TLS at provider edge, no physical server access in scope",
      "All ingress/egress flows are software-layer only — no physical media access path within system boundary",
      "OPEC-CR seals shared-responsibility posture assertion + deployment boundary hash — re-derivable offline",
    ],
    color: "text-teal-400",
    border: "border-teal-500/25",
    bg: "bg-teal-500/5",
  },
  {
    id: "OATC-CR",
    gp: "GP-#623",
    pcm: "PCM-DX",
    title: "Offline Awareness Training Chain Receipt",
    family: "AT",
    familyName: "Awareness & Training",
    weight: 3,
    controls: ["3.2.1","3.2.2","3.2.3"],
    lift: "L1→L2",
    evidenceNexus: [
      "Security Posture Briefing page (/security-briefing) — structured operator onboarding documents all system controls (AT.L2-3.2.1 awareness activity)",
      "Dep-audit gate surfaces disclosed CVEs to operators at every CI run — supply-chain threat awareness (AT.L2-3.2.2)",
      "Insider threat posture documented in security briefing — AT.L2-3.2.3 applicable scope covered",
      "OATC-CR seals briefing content hash + dep-audit CVE surface state — awareness posture re-derivable offline",
    ],
    color: "text-blue-400",
    border: "border-blue-500/25",
    bg: "bg-blue-500/5",
  },
  {
    id: "OIRC-CR",
    gp: "GP-#624",
    pcm: "PCM-DXI",
    title: "Offline Incident Response Chain Receipt",
    family: "IR",
    familyName: "Incident Response",
    weight: 3,
    controls: ["3.6.1","3.6.2","3.6.3"],
    lift: "L1→L2",
    evidenceNexus: [
      "VeriGate CRTA chain verdict=REJECTED events → structured IR detection records (IR.L2-3.6.1 detection phase per NIST SP 800-61r2 §3.2)",
      "GET /api/verigate/nuclear/incidents surfaces all REJECTED anchors as IR events with regulation tags (CMMC 3.6.1, NQA-1 Req 16, 10 CFR 73.77)",
      "Guardian QS audit trail provides 'track and document' scaffold for IR.L2-3.6.2",
      "HMAC-keyed audit origin ties each record to its source for post-incident forensics (IR.L2-3.6.3 partial)",
      "OIRC-CR seals incident-detection posture: active REJECTED-event count + HMAC key state + audit-chain root",
    ],
    color: "text-rose-400",
    border: "border-rose-500/25",
    bg: "bg-rose-500/5",
  },
  {
    id: "OPSC-CR",
    gp: "GP-#625",
    pcm: "PCM-DXII",
    title: "Offline Personnel Security Chain Receipt",
    family: "PS",
    familyName: "Personnel Security",
    weight: 2,
    controls: ["3.9.1","3.9.2"],
    lift: "L1→L2",
    evidenceNexus: [
      "Clerk identity gate — every system-access session requires an authenticated Clerk identity (PS.L2-3.9.1 authorize access to organizational systems)",
      "Clerk user-disable propagates immediately to all session gates — transfer/termination revocation (PS.L2-3.9.2)",
      "Per-session JWT binds user identity to authorized access scope — personnel identity chain audit record",
      "OPSC-CR seals Clerk identity-gate posture hash + user-disable propagation state — re-derivable offline",
    ],
    color: "text-violet-400",
    border: "border-violet-500/25",
    bg: "bg-violet-500/5",
  },

  // ── L2 → L3 lifts (3 families, total weight 39 practices) ──
  {
    id: "OACP-CR",
    gp: "GP-#626",
    pcm: "PCM-DXIII",
    title: "Offline Access Control Policy Chain Receipt",
    family: "AC",
    familyName: "Access Control",
    weight: 22,
    controls: [
      "3.1.1","3.1.2","3.1.3","3.1.4","3.1.5","3.1.6","3.1.7","3.1.8","3.1.9","3.1.10","3.1.11",
      "3.1.12","3.1.13","3.1.14","3.1.15","3.1.16","3.1.17","3.1.18","3.1.19","3.1.20","3.1.21","3.1.22",
    ],
    lift: "L2→L3",
    evidenceNexus: [
      "Clerk identities + JWT sessions + constant-time API-key + RBAC claim + same-origin guard (existing L2 code nexus)",
      "BPAR receipt seals authorizedCapabilities at RTOS boot — task-scope least-privilege AC.L2-3.1.1/3.1.2",
      "Access Control Policy document (DRAFT): account lifecycle, session lock/timeout, remote-access, CUI data-flow boundaries",
      "OACP-CR seals AC policy hash + BPAR chain root + Clerk RBAC config hash → tamper-evident AC posture",
      "Re-derivable: any auditor recomputes chain from same policy document + BPAR receipt — L3 Evidenced",
    ],
    color: "text-cyan-400",
    border: "border-cyan-500/25",
    bg: "bg-cyan-500/5",
  },
  {
    id: "OIAP-CR",
    gp: "GP-#627",
    pcm: "PCM-DXIV",
    title: "Offline IA Authenticator Policy Chain Receipt",
    family: "IA",
    familyName: "Identification & Authentication",
    weight: 11,
    controls: ["3.5.1","3.5.2","3.5.3","3.5.4","3.5.5","3.5.6","3.5.7","3.5.8","3.5.9","3.5.10","3.5.11"],
    lift: "L2→L3",
    evidenceNexus: [
      "Clerk identities + JWT signing + constant-time API-key + MFA on admin surface (existing L2 code nexus)",
      "BPAR receipt seals deviceId at RTOS boot — machine identity assertion IA.L2-3.5.3",
      "Authenticator Policy document (DRAFT): authenticator management, replay-resistant auth, MFA enforcement",
      "OIAP-CR seals IA policy hash + Clerk MFA config + BPAR device-identity root → re-derivable IA posture",
      "MFA evidence: requireClerkAdmin checks Clerk's live twoFactorEnabled flag, vitest-covered — L3 Evidenced",
    ],
    color: "text-emerald-400",
    border: "border-emerald-500/25",
    bg: "bg-emerald-500/5",
  },
  {
    id: "OMAC-CR",
    gp: "GP-#628",
    pcm: "PCM-DXV",
    title: "Offline Maintenance Authorization Chain Receipt",
    family: "MA",
    familyName: "Maintenance",
    weight: 6,
    controls: ["3.7.1","3.7.2","3.7.3","3.7.4","3.7.5","3.7.6"],
    lift: "L2→L3",
    evidenceNexus: [
      "FAM-X THR/PBR/WCR receipts: hardware maintenance state sealing (MA.L2-3.7.1/3.7.2) — existing L2 code nexus",
      "SBOM: component inventory for maintenance scope assessment (MA.L2-3.7.2 partial)",
      "Clerk MFA remote-admin gate — maintenance session authentication (MA.L2-3.7.5)",
      "Maintenance Procedures document (DRAFT): tool approval, personnel authorization, sanitization procedures",
      "OMAC-CR seals FAM-X chain roots (PBR/WCR/THR) + SBOM hash → re-derivable MA posture, L3 Evidenced",
    ],
    color: "text-orange-400",
    border: "border-orange-500/25",
    bg: "bg-orange-500/5",
  },
];

// ── CRTA Receipt Computation (browser WebCrypto, demo key) ──────────────────

async function computeOccReceipt(inv: OccInvention, prevTag: string): Promise<string> {
  const DEMO_KEY = new Uint8Array(32);
  const key = await crypto.subtle.importKey(
    "raw", DEMO_KEY as unknown as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const msg = `${inv.id}|${inv.gp}|${inv.family}|${inv.controls.join(",")}|${prevTag}`;
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function OfflineComplianceChain() {
  const [receipts, setReceipts] = useState<Record<string, string>>({});
  const [chainRoot, setChainRoot] = useState<string>("");
  const [computing, setComputing] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const tags: Record<string, string> = {};
      let prev = "0".repeat(32);
      for (const inv of INVENTIONS) {
        const tag = await computeOccReceipt(inv, prev);
        tags[inv.id] = tag;
        prev = tag;
      }
      if (!cancelled) {
        setReceipts(tags);
        setChainRoot(prev);
        setComputing(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const l1Invs = INVENTIONS.filter(i => i.lift === "L1→L2");
  const l2Invs = INVENTIONS.filter(i => i.lift === "L2→L3");

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-primary" />
            <span className="font-mono font-bold text-sm tracking-widest uppercase text-primary">
              FAM-OCC · Illustrative Offline Chain
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Link href="/cmmc" className="hover:text-foreground transition-colors">CMMC Map</Link>
            <Link href="/compliance-hub" className="hover:text-foreground transition-colors">Readiness</Link>
            <Link href="/" className="hover:text-foreground transition-colors">← Home</Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-5xl space-y-12">

        {/* Masthead */}
        <div className="border border-primary/20 rounded-2xl bg-card/30 p-6 md:p-8">
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className="font-mono text-[13px] text-primary/60 border border-primary/20 rounded px-2 py-px uppercase tracking-widest">FAM-OCC</span>
            <span className="font-mono text-[13px] text-muted-foreground/50 border border-border/30 rounded px-2 py-px">GP-#621–#628 · PCM-DVIII–DXV</span>
            <span className="font-mono text-[13px] text-amber-400/80 border border-amber-500/25 rounded px-2 py-px">stage: preparing</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground leading-snug mb-2">
            Offline structural-chain demonstration
          </h1>
          <p className="text-sm text-muted-foreground/80 leading-relaxed max-w-3xl">
            An illustrative, local browser computation of linked records. It demonstrates structural
            re-derivation only; it does not collect evidence, validate scope, obtain human review, or
            adjudicate any CMMC L2 or NIST SP 800-171 control.
          </p>

          {/* Chain root */}
          <div className="mt-4 flex items-center gap-3 rounded-lg bg-muted/10 border border-border/20 p-3">
            <Lock className="w-3.5 h-3.5 text-primary/60 shrink-0" />
            <div className="min-w-0">
              <span className="font-mono text-[13px] text-muted-foreground/50">LOCAL DEMO CHAIN · STRUCTURAL {computing ? "CHECKING" : "PASS"} · </span>
              <span className="font-mono text-[13px] text-primary/80 break-all">
                {computing ? "computing…" : chainRoot}
              </span>
            </div>
          </div>

          {/* Quick family map */}
          <div className="mt-4 grid grid-cols-4 md:grid-cols-8 gap-2">
            {INVENTIONS.map(inv => (
              <div key={inv.id}
                className={`rounded-lg border ${inv.border} ${inv.bg} p-2 text-center`}>
                <div className={`font-mono text-xs font-bold ${inv.color}`}>{inv.family}</div>
                <div className="text-[8px] font-mono text-muted-foreground/50 mt-0.5">illustrative</div>
              </div>
            ))}
          </div>
        </div>

        {/* Illustrative scenarios */}
        <section>
          <div className="flex items-center gap-3 mb-5">
            <div className="h-px flex-1 bg-border/30" />
            <div className="text-center">
              <div className="font-mono text-xs uppercase tracking-widest text-amber-400">Illustrative record set A</div>
              <div className="font-mono text-[13px] text-muted-foreground/50 mt-0.5">
                Local receipt inputs; not observations or control outcomes
              </div>
            </div>
            <div className="h-px flex-1 bg-border/30" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {l1Invs.map(inv => (
              <InventionCard key={inv.id} inv={inv} receipt={receipts[inv.id]} />
            ))}
          </div>
        </section>

        {/* More illustrative scenarios */}
        <section>
          <div className="flex items-center gap-3 mb-5">
            <div className="h-px flex-1 bg-border/30" />
            <div className="text-center">
              <div className="font-mono text-xs uppercase tracking-widest text-primary">Illustrative record set B</div>
              <div className="font-mono text-[13px] text-muted-foreground/50 mt-0.5">
                Local receipt inputs; not observations or control outcomes
              </div>
            </div>
            <div className="h-px flex-1 bg-border/30" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {l2Invs.map(inv => (
              <InventionCard key={inv.id} inv={inv} receipt={receipts[inv.id]} />
            ))}
          </div>
        </section>

        {/* Honesty note */}
        <div className="rounded-xl border border-border/25 bg-card/15 p-5 space-y-2.5">
          <p className="font-mono text-[13px] uppercase tracking-widest text-muted-foreground/50">Honesty Boundary</p>
          <p className="text-xs text-muted-foreground/70 leading-relaxed">
            Demo/local receipts use an all-zero, 32-byte HMAC key. A displayed structural PASS means only that
            this browser recomputed its illustrative links; it is not evidence collection, acceptance, or SAT.
          </p>
          <p className="text-xs text-muted-foreground/70 leading-relaxed">
            Text in the cards is implementation guidance and test input description, not collected evidence.
            Framework/control references are orientation only. A qualified reviewer must evaluate a captured,
            fresh, in-scope observation before any separate SAT/UNSAT adjudication.
          </p>
          <p className="text-xs text-muted-foreground/70 leading-relaxed">
            CMMC certification requires a C3PAO assessment. This demonstration makes no compliance finding.
          </p>
          <div className="flex gap-3 pt-1">
            <Link href="/cmmc"
              className="text-[13px] font-mono text-primary/70 hover:text-primary transition-colors border border-primary/25 rounded px-2.5 py-1">
              Full CMMC Readiness Map →
            </Link>
            <Link href="/compliance-hub"
              className="text-[13px] font-mono text-muted-foreground/60 hover:text-foreground transition-colors border border-border/30 rounded px-2.5 py-1">
              Unified Readiness Dashboard →
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

// ── Invention card ────────────────────────────────────────────────────────────

function InventionCard({ inv, receipt }: { inv: OccInvention; receipt?: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`rounded-xl border ${inv.border} ${inv.bg} p-4 space-y-3`}>
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
            <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
            <span className="font-mono text-[13px] border border-primary/25 text-primary/60 rounded px-1.5 py-px">{inv.gp}</span>
            <span className="font-mono text-[13px] border border-border/30 text-muted-foreground/50 rounded px-1.5 py-px">{inv.pcm}</span>
          </div>
          <h3 className="text-sm font-semibold text-foreground/90 leading-snug">{inv.title}</h3>
        </div>
        <span className="shrink-0 rounded px-2 py-0.5 text-[13px] font-mono font-bold border whitespace-nowrap text-amber-400 border-amber-500/30 bg-amber-500/10">ILLUSTRATIVE</span>
      </div>

      {/* Family + weight */}
      <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
        <span className={`font-bold ${inv.color}`}>{inv.family}</span>
        <span className="text-muted-foreground/40">·</span>
        <span className="text-muted-foreground/70">{inv.familyName}</span>
        <span className="text-muted-foreground/40">·</span>
        <span className="text-muted-foreground/60">framework references only</span>
      </div>

      {/* Controls chips */}
      <div className="flex flex-wrap gap-1">
        {inv.controls.slice(0, 8).map(c => (
          <span key={c} className="font-mono text-[8px] border border-border/20 text-muted-foreground/50 rounded px-1 py-px">
            {c}
          </span>
        ))}
        {inv.controls.length > 8 && (
          <span className="font-mono text-[8px] text-muted-foreground/40">+{inv.controls.length - 8}</span>
        )}
      </div>

      {/* Expand evidence */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 text-[13px] font-mono text-muted-foreground/60 hover:text-foreground/80 transition-colors"
      >
        <ChevronRight className={`w-3 h-3 transition-transform ${expanded ? "rotate-90" : ""}`} />
        Implementation guidance / local inputs
      </button>

      {expanded && (
        <ul className="space-y-1.5 pl-2 border-l border-border/20 mt-1">
          {inv.evidenceNexus.map((e, i) => (
            <li key={i} className="flex gap-2 text-[13px] text-muted-foreground/75 leading-relaxed">
              <CheckCircle2 className={`w-3 h-3 shrink-0 mt-0.5 ${inv.color}`} />
              <span>{e}</span>
            </li>
          ))}
        </ul>
      )}

      {/* CRTA receipt */}
      <div className="rounded bg-black/20 border border-border/15 px-3 py-2 flex items-center gap-2">
        <Lock className="w-3 h-3 shrink-0 text-muted-foreground/30" />
        <div className="min-w-0">
          <span className="font-mono text-[13px] text-muted-foreground/40">LOCAL DEMO TAG · </span>
          <span className="font-mono text-[13px] text-primary/70 break-all">
            {receipt ?? "computing…"}
          </span>
        </div>
      </div>
    </div>
  );
}
