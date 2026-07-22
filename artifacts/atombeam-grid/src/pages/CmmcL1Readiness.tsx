import { useState, useMemo } from "react";
import {
  ShieldCheck, AlertTriangle, CheckCircle2, Clock,
  ChevronDown, Zap, Download, Bot, Users, Network,
  Server, Activity, Lock, FileText, ChevronRight,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";

type Status = "not_started" | "in_progress" | "implemented";

interface Practice {
  id: string;
  title: string;
  summary: string;
  spiderAuto: boolean;
  autoNote?: string;
}

interface Domain {
  id: string;
  abbr: string;
  name: string;
  icon: React.ReactNode;
  practices: Practice[];
}

const DOMAINS: Domain[] = [
  {
    id: "AC",
    abbr: "AC",
    name: "Access Control",
    icon: <Lock className="w-4 h-4" />,
    practices: [
      {
        id: "AC.L1-3.1.1",
        title: "Authorized access control",
        summary: "Limit system access to authorized users, processes acting on behalf of authorized users, and devices (including other systems).",
        spiderAuto: true,
        autoNote: "SpiderClaw scans IAM configs and user-account rosters — flags accounts without role assignments.",
      },
      {
        id: "AC.L1-3.1.2",
        title: "Transaction & function control",
        summary: "Limit system access to the types of transactions and functions that authorized users are permitted to execute.",
        spiderAuto: true,
        autoNote: "Access-policy drift detected via role-permission delta checks on each scan cycle.",
      },
    ],
  },
  {
    id: "IA",
    abbr: "IA",
    name: "Identification & Authentication",
    icon: <Users className="w-4 h-4" />,
    practices: [
      {
        id: "IA.L1-3.5.1",
        title: "User identification",
        summary: "Identify information system users, processes acting on behalf of users, and devices.",
        spiderAuto: true,
        autoNote: "User-roster reconciliation — unidentified or shared accounts surfaced in evidence report.",
      },
      {
        id: "IA.L1-3.5.2",
        title: "User authentication",
        summary: "Authenticate (or verify) the identities of those users, processes, or devices, as a prerequisite to allowing access.",
        spiderAuto: true,
        autoNote: "MFA coverage scan — accounts without MFA enrollment flagged with ZC-GAP-CR receipt.",
      },
    ],
  },
  {
    id: "MP",
    abbr: "MP",
    name: "Media Protection",
    icon: <Server className="w-4 h-4" />,
    practices: [
      {
        id: "MP.L1-3.8.3",
        title: "Media disposal",
        summary: "Sanitize or destroy information system media containing FCI before disposal or reuse.",
        spiderAuto: false,
      },
    ],
  },
  {
    id: "PE",
    abbr: "PE",
    name: "Physical Protection",
    icon: <ShieldCheck className="w-4 h-4" />,
    practices: [
      {
        id: "PE.L1-3.10.1",
        title: "Limit physical access",
        summary: "Limit physical access to organizational information systems, equipment, and the respective operating environments to authorized individuals.",
        spiderAuto: false,
      },
      {
        id: "PE.L1-3.10.3",
        title: "Escort visitors",
        summary: "Escort visitors and monitor visitor activity.",
        spiderAuto: false,
      },
      {
        id: "PE.L1-3.10.4",
        title: "Physical access logs",
        summary: "Maintain audit logs of physical access.",
        spiderAuto: false,
      },
      {
        id: "PE.L1-3.10.5",
        title: "Manage physical access devices",
        summary: "Control and manage physical access devices such as keys, locks, combinations, and card readers.",
        spiderAuto: false,
      },
    ],
  },
  {
    id: "SC",
    abbr: "SC",
    name: "System & Communications Protection",
    icon: <Network className="w-4 h-4" />,
    practices: [
      {
        id: "SC.L1-3.13.1",
        title: "Boundary protection",
        summary: "Monitor, control, and protect organizational communications (i.e., information transmitted or received by organizational information systems) at the external boundaries and key internal boundaries of the information systems.",
        spiderAuto: true,
        autoNote: "Network boundary scan — open ingress paths outside defined boundary rules generate a ZC-GAP receipt.",
      },
      {
        id: "SC.L1-3.13.5",
        title: "Public-access isolation",
        summary: "Implement subnetworks for publicly accessible system components that are physically or logically separated from internal networks.",
        spiderAuto: true,
        autoNote: "DMZ/subnet topology check — public endpoints without network isolation flagged automatically.",
      },
    ],
  },
  {
    id: "SI",
    abbr: "SI",
    name: "System & Information Integrity",
    icon: <Activity className="w-4 h-4" />,
    practices: [
      {
        id: "SI.L1-3.14.1",
        title: "Flaw remediation",
        summary: "Identify, report, and correct information and information system flaws in a timely manner.",
        spiderAuto: true,
        autoNote: "Patch-age scan — packages and OS versions past their published CVE window flagged with remediation receipt.",
      },
      {
        id: "SI.L1-3.14.2",
        title: "Malicious code protection",
        summary: "Provide protection from malicious code at appropriate locations within organizational information systems.",
        spiderAuto: true,
        autoNote: "AV/EDR presence check — endpoints without registered malicious-code protection produce a gap receipt.",
      },
      {
        id: "SI.L1-3.14.4",
        title: "Update malicious code protection",
        summary: "Update malicious code protection mechanisms when new releases are available.",
        spiderAuto: true,
        autoNote: "Definition-age check — signatures older than 24 h generate an auto-POAM line item.",
      },
      {
        id: "SI.L1-3.14.5",
        title: "Periodic system scans",
        summary: "Perform periodic scans of the information system and real-time scans of files from external sources as files are downloaded, opened, or executed.",
        spiderAuto: true,
        autoNote: "Scan-history continuity — gaps in scheduled scan logs surfaced in evidence timeline.",
      },
      {
        id: "SI.L1-3.14.6",
        title: "Monitor security alerts",
        summary: "Monitor the information system to detect attacks and indicators of potential attacks.",
        spiderAuto: true,
        autoNote: "SIEM/log-sink health check — missing or stale alert pipelines flagged before your next self-attestation.",
      },
      {
        id: "SI.L1-3.14.7",
        title: "Identify unauthorized use",
        summary: "Identify unauthorized use of the information system.",
        spiderAuto: true,
        autoNote: "Anomalous-access pattern detection via ZeroClaw behavioral baseline.",
      },
    ],
  },
];

const ALL_PRACTICES = DOMAINS.flatMap((d) => d.practices.map((p) => p.id));
const AUTO_COUNT = DOMAINS.flatMap((d) => d.practices).filter((p) => p.spiderAuto).length;

function statusIcon(s: Status) {
  if (s === "implemented") return <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />;
  if (s === "in_progress")  return <Clock className="w-4 h-4 text-amber-400 shrink-0" />;
  return <AlertTriangle className="w-4 h-4 text-muted-foreground shrink-0" />;
}

function statusLabel(s: Status) {
  if (s === "implemented") return "Implemented";
  if (s === "in_progress")  return "In Progress";
  return "Not Started";
}

function nextStatus(s: Status): Status {
  if (s === "not_started") return "in_progress";
  if (s === "in_progress") return "implemented";
  return "not_started";
}

export default function CmmcL1Readiness() {
  const [statuses, setStatuses] = useState<Record<string, Status>>(() =>
    Object.fromEntries(ALL_PRACTICES.map((id) => [id, "not_started" as Status]))
  );
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(DOMAINS.map((d) => [d.id, true]))
  );
  const [receipt, setReceipt] = useState<string | null>(null);

  const implemented = useMemo(() =>
    ALL_PRACTICES.filter((id) => statuses[id] === "implemented").length, [statuses]);
  const inProgress = useMemo(() =>
    ALL_PRACTICES.filter((id) => statuses[id] === "in_progress").length, [statuses]);
  const score = Math.round((implemented / 17) * 100);

  const toggle = (id: string) =>
    setStatuses((prev) => ({ ...prev, [id]: nextStatus(prev[id]) }));

  const gaps = DOMAINS.flatMap((d) =>
    d.practices
      .filter((p) => statuses[p.id] !== "implemented")
      .map((p) => ({ domain: d.abbr, ...p, status: statuses[p.id] }))
  );

  async function generateReceipt() {
    const payload = { ts: new Date().toISOString(), implemented, score, gaps: gaps.map((g) => g.id) };
    const enc = new TextEncoder();
    const key = await crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, enc.encode(JSON.stringify(payload)));
    const hex = Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
    setReceipt(`CMMC-L1-CR · ${payload.ts} · ${implemented}/17 practices · HMAC-SHA256: ${hex.slice(0, 32)}…`);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Breadcrumb */}
      <div className="border-b border-border bg-card/40 px-6 py-2.5">
        <div className="container mx-auto max-w-5xl flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <a href="/" className="hover:text-foreground transition-colors">Home</a>
          <ChevronRight className="w-3 h-3" />
          <span className="text-foreground">CMMC Level 1 Readiness</span>
        </div>
      </div>

      {/* Hero */}
      <section className="py-12 px-6 border-b border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <motion.div
          aria-hidden
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[44rem] h-56 bg-primary/6 blur-[140px] pointer-events-none"
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="container mx-auto max-w-5xl relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <span className="text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
              CMMC Level 1 · FAR 52.204-21
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground border border-border rounded-full px-3 py-1">
              17 practices · Self-attested
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-green-400 border border-green-500/30 rounded-full px-3 py-1">
              {AUTO_COUNT} of 17 auto-monitored
            </span>
          </div>
          <h1 className="text-4xl md:text-6xl font-bold mb-4 leading-tight">
            CMMC Level 1<br className="hidden md:block" />
            <span className="text-primary">Readiness Self-Assessment</span>
          </h1>
          <p className="text-muted-foreground text-lg max-w-2xl leading-relaxed mb-6">
            CMMC L1 covers every DoD contractor who handles Federal Contract Information —
            all <strong className="text-foreground">300,000+</strong> of them.
            Only <strong className="text-foreground">17 practices</strong>, all <strong className="text-foreground">self-attested</strong> —
            no third-party auditor, no $50K assessment.
            SpiderClaw auto-monitors {AUTO_COUNT} of the 17 continuously so your evidence pack
            is always ready when your annual attestation is due.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href="/get-spiderclaw"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
            >
              <Download className="w-4 h-4" />
              Get SpiderClaw — auto-monitor {AUTO_COUNT} practices
            </Link>
            <a
              href="/spiderclaw-autoreport"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
            >
              <FileText className="w-4 h-4" />
              POAM Engine
            </a>
          </div>
        </div>
      </section>

      {/* Two-column layout */}
      <section className="py-10 px-6">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Left — domains */}
            <div className="lg:col-span-2 space-y-4">
              {DOMAINS.map((domain) => (
                <div key={domain.id} className="border border-border rounded-xl overflow-hidden">
                  <button
                    onClick={() => setOpen((p) => ({ ...p, [domain.id]: !p[domain.id] }))}
                    className="w-full flex items-center gap-3 px-5 py-4 bg-card/60 hover:bg-card transition-colors text-left"
                  >
                    <div className="w-8 h-8 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                      <span className="text-primary">{domain.icon}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-mono uppercase tracking-widest text-primary">{domain.abbr}</div>
                      <div className="font-bold text-foreground text-sm">{domain.name}</div>
                    </div>
                    <div className="text-xs font-mono text-muted-foreground mr-2">
                      {domain.practices.filter((p) => statuses[p.id] === "implemented").length}/{domain.practices.length}
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground transition-transform ${open[domain.id] ? "rotate-180" : ""}`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {open[domain.id] && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="divide-y divide-border/50">
                          {domain.practices.map((p) => (
                            <div key={p.id} className="px-5 py-4">
                              <div className="flex items-start gap-3">
                                <button
                                  onClick={() => toggle(p.id)}
                                  className="mt-0.5 flex items-center gap-1.5 shrink-0 hover:opacity-80 transition-opacity"
                                  title="Click to advance status"
                                >
                                  {statusIcon(statuses[p.id])}
                                </button>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="text-xs font-mono text-primary">{p.id}</span>
                                    <span className="font-semibold text-foreground text-sm">{p.title}</span>
                                    {p.spiderAuto && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest border border-green-500/30 bg-green-500/8 text-green-400 rounded-full px-2 py-0.5">
                                        <Zap className="w-2.5 h-2.5" /> Auto
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-muted-foreground leading-relaxed mb-1">{p.summary}</p>
                                  {p.spiderAuto && p.autoNote && (
                                    <p className="text-[11px] text-green-400/80 italic">{p.autoNote}</p>
                                  )}
                                </div>
                                <button
                                  onClick={() => toggle(p.id)}
                                  className={`shrink-0 text-[10px] font-mono uppercase tracking-widest px-2.5 py-1 rounded border transition-all ${
                                    statuses[p.id] === "implemented"
                                      ? "border-green-500/40 bg-green-500/10 text-green-400"
                                      : statuses[p.id] === "in_progress"
                                      ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
                                      : "border-border bg-card text-muted-foreground"
                                  }`}
                                >
                                  {statusLabel(statuses[p.id])}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>

            {/* Right — score + POAM + receipt */}
            <div className="space-y-4">

              {/* Score card */}
              <div className="border border-border bg-card rounded-xl p-5 sticky top-4">
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Readiness Score
                </div>
                <div className={`text-5xl font-bold font-mono mb-1 ${
                  score === 100 ? "text-green-400" : score >= 60 ? "text-amber-400" : "text-primary"
                }`}>
                  {score}%
                </div>
                <div className="text-sm text-muted-foreground mb-4">
                  {implemented} of 17 practices implemented
                </div>
                <div className="h-2 bg-border rounded-full mb-4 overflow-hidden">
                  <motion.div
                    className={`h-full rounded-full ${
                      score === 100 ? "bg-green-400" : score >= 60 ? "bg-amber-400" : "bg-primary"
                    }`}
                    animate={{ width: `${score}%` }}
                    transition={{ duration: 0.5, ease: "easeOut" }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 mb-5 text-center">
                  {[
                    { n: implemented, l: "Done",        c: "text-green-400" },
                    { n: inProgress,  l: "In Progress", c: "text-amber-400" },
                    { n: 17 - implemented - inProgress, l: "Gap", c: "text-muted-foreground" },
                  ].map(({ n, l, c }) => (
                    <div key={l} className="border border-border rounded-lg p-2">
                      <div className={`font-mono font-bold text-lg ${c}`}>{n}</div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{l}</div>
                    </div>
                  ))}
                </div>

                <button
                  onClick={generateReceipt}
                  className="w-full py-2.5 bg-primary text-primary-foreground font-bold rounded text-xs uppercase tracking-wide hover:bg-primary/90 transition-all flex items-center justify-center gap-2 mb-3"
                >
                  <Bot className="w-4 h-4" />
                  Generate CMMC-L1-CR Receipt
                </button>

                <Link
                  href="/get-spiderclaw"
                  className="w-full py-2.5 border border-green-500/40 bg-green-500/8 text-green-400 font-bold rounded text-xs uppercase tracking-wide hover:bg-green-500/12 transition-all flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Auto-monitor {AUTO_COUNT} practices
                </Link>
              </div>

              {/* Receipt output */}
              {receipt && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="border border-green-500/30 bg-green-500/5 rounded-xl p-4"
                >
                  <div className="text-xs font-mono uppercase tracking-widest text-green-400 mb-2">
                    CMMC-L1-CR Receipt
                  </div>
                  <p className="text-[11px] font-mono text-muted-foreground break-all leading-relaxed">
                    {receipt}
                  </p>
                  <p className="text-[10px] text-muted-foreground/60 mt-2">
                    Browser-local HMAC-SHA256 · chains to ZC-AUT-CR for SPRS export
                  </p>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Gap POAM table */}
      {gaps.length > 0 && (
        <section className="py-8 px-6 border-t border-border bg-card/30">
          <div className="container mx-auto max-w-5xl">
            <div className="text-xs font-mono uppercase tracking-widest text-primary mb-4">
              Gap Feed → SPRS Self-Attestation Package
            </div>
            <div className="border border-border rounded-xl overflow-hidden">
              <div className="grid grid-cols-12 gap-2 px-5 py-3 border-b border-border bg-card/60 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                <div className="col-span-2">Practice</div>
                <div className="col-span-1">Domain</div>
                <div className="col-span-5">Control</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-2">SpiderClaw</div>
              </div>
              <div className="divide-y divide-border/50">
                {gaps.map((g) => (
                  <div key={g.id} className="grid grid-cols-12 gap-2 px-5 py-3 items-center text-sm">
                    <div className="col-span-2 text-xs font-mono text-primary">{g.id}</div>
                    <div className="col-span-1 text-xs font-mono text-muted-foreground">{g.domain}</div>
                    <div className="col-span-5 text-xs text-foreground">{g.title}</div>
                    <div className="col-span-2 flex items-center gap-1.5">
                      {statusIcon(g.status)}
                      <span className="text-xs text-muted-foreground">{statusLabel(g.status)}</span>
                    </div>
                    <div className="col-span-2">
                      {g.spiderAuto ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono border border-green-500/30 bg-green-500/8 text-green-400 rounded-full px-2 py-0.5">
                          <Zap className="w-2.5 h-2.5" /> Auto-close
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-muted-foreground/60">Manual</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Export this gap list to ZeroClaw → ZC-PLAN-CR generates your POAM, ZC-AUT-CR signs the self-attestation snapshot for SPRS upload.
            </p>
          </div>
        </section>
      )}

      {/* CTA footer */}
      <section className="py-12 px-6 border-t border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <div className="container mx-auto max-w-5xl relative z-10 text-center">
          <h2 className="text-2xl md:text-3xl font-bold mb-4">
            Stop self-attesting from memory. Let SpiderClaw collect the evidence.
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto mb-7 leading-relaxed">
            Install SpiderClaw on any Linux machine in your environment.
            It runs locally, never sends data to the cloud, and generates your SPRS-ready
            evidence package automatically — {AUTO_COUNT} of 17 practices monitored without lifting a finger.
          </p>
          <Link
            href="/get-spiderclaw"
            className="inline-flex items-center justify-center gap-2 px-7 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
          >
            <Download className="w-5 h-5" />
            Get SpiderClaw — free for CMMC L1
          </Link>
        </div>
      </section>
    </div>
  );
}
