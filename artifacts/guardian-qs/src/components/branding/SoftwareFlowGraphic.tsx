import type { ReactNode } from "react";
import { Radio, Download, Monitor, Server, ShieldCheck, ScanSearch, Globe, ArrowLeftRight, ArrowUpDown, ChevronRight } from "lucide-react";
import "./SoftwareFlowGraphic.css";

type Zone = { id: string; kicker: string; title: string; icon: ReactNode; items: string[]; extra?: ReactNode; href?: string; cta?: string; testId?: string; gold?: boolean };

const icn = "h-5 w-5";

const JACOB: Zone = {
  id: "jacob", kicker: "Operator workstation", title: "Jacob Desktop", icon: <Monitor className={icn} />,
  items: ["Local Ollama models", "Local Machine Governor", "Opt-in Hub session", "Completed-chat receipt metadata"],
  href: "/lsoa-desktop-agent/#install", cta: "Jacob setup", testId: "flow-link-jacob",
};
const HUB: Zone = {
  id: "hub", kicker: "Coordination + evidence", title: "Guardian Posse Hub", gold: true, icon: <Server className={icn} />,
  items: ["Coordination + local PostgreSQL evidence", "Integrated SpiderClaw governed tools", "PQCB v2 ML-DSA-65 receipt signatures (implemented)", "Human approval stays explicit"],
  extra: (
    <p className="gp-codec">
      <strong>Nucleus NC2 decoder</strong> (plus local encoder where configured). Pi 1 encodes, Hub decodes;
      VeriGate verifies exact-byte restoration on round-trip receipts.
    </p>
  ),
  href: "/kojie", cta: "Open Hub", testId: "flow-link-hub",
};
const ONLINE: Zone = {
  id: "online", kicker: "Explicit approved connections", title: "Online ecosystem", icon: <Globe className={icn} />,
  items: ["GP Cybersecurity, OTComply, Evidence, QS/Grid", "No automatic CUI or cloud replication"],
  href: "/ai-governance-evidence/", cta: "Open Evidence", testId: "flow-link-evidence",
};
const PI1: Zone = {
  id: "pi1", kicker: "Independently enrolled", title: "Pi 1 · Sovereign", icon: <ShieldCheck className={icn} />,
  items: ["Governance + defensive observation", "Nucleus NC2 encoder (lossless)", "Codebook Full v2 is evaluation-only; 4-bit K16 is not PQC"],
  href: "/guardianposse-grid/pi-fleet", cta: "Add a Pi", testId: "flow-link-pi",
};
const PI2: Zone = {
  id: "pi2", kicker: "Independently enrolled", title: "Pi 2 · Pen Testing Pi", icon: <ScanSearch className={icn} />,
  items: ["Separate security assessment", "Requires scoped authorization", "Own direct link to the Hub"],
};

function ZoneCard({ z }: { z: Zone }) {
  return (
    <li className={`gp-zone ${z.gold ? "gp-zone-gold" : ""}`} data-testid={`flow-node-${z.id}`}>
      <div className="gp-head">
        <span className="gp-icon" aria-hidden="true">{z.icon}</span>
        <div>
          <p className="gp-kicker">{z.kicker}</p>
          <h3>{z.title}</h3>
        </div>
      </div>
      <ul>{z.items.map((i) => <li key={i}>{i}</li>)}</ul>
      {z.extra}
      {z.href && <a href={z.href} className="gp-link" data-testid={z.testId}>{z.cta} &rarr;</a>}
    </li>
  );
}

function Conn({ label, gold, vertical }: { label: string; gold?: boolean; vertical?: boolean }) {
  return (
    <li className={`gp-conn ${gold ? "gp-conn-gold" : ""} ${vertical ? "gp-conn-vertical" : ""}`} aria-label={label} style={{ listStyle: "none" }}>
      <span className="gp-conn-line" aria-hidden="true" />
      {vertical ? (
        <ArrowUpDown className="h-5 w-5" aria-hidden="true" />
      ) : (
        <>
          <ArrowUpDown className="gp-v h-5 w-5" aria-hidden="true" />
          <ArrowLeftRight className="gp-h h-5 w-5" aria-hidden="true" />
        </>
      )}
      <span className="gp-conn-label" aria-hidden="true">{label}</span>
      <span className="gp-conn-line" aria-hidden="true" />
    </li>
  );
}

const LIFECYCLE = ["Ask", "Approve", "Execute supported action", "Verify", "Record", "Human review"];

export function SoftwareFlowGraphic() {
  return (
    <section className="gp-arch relative z-[1] border-b border-cyan-500/20 bg-[#07182b]" data-testid="software-flow-graphic" aria-labelledby="software-flow-title">
      <div className="qs-landing-inner py-12">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="gp-kicker">Documented architecture, not live status</p>
            <h2 id="software-flow-title" className="mt-1 text-3xl sm:text-4xl font-display font-bold text-foreground">From Jacob Desktop to your Hub and two Pis</h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href="/lsoa-desktop-agent/#install" data-testid="link-flow-jacob-setup" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-300 px-5 py-3 text-sm font-bold text-[#07182b] transition-colors hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300">
              <Monitor className="h-5 w-5" aria-hidden="true" />
              Set up Jacob Desktop <span aria-hidden="true">&rarr;</span>
            </a>
            <a href="/sovereign-hub" data-testid="link-flow-edge-control-center" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-lg border border-cyan-300/50 px-5 py-3 text-sm font-bold text-cyan-200 transition-colors hover:bg-cyan-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300">
              <Radio className="h-5 w-5" aria-hidden="true" />
              Edge Control Center
            </a>
          </div>
        </div>

        <div className="mt-6 rounded-3xl border border-cyan-400/25 bg-[#0a1f36] p-4 sm:p-6">
          <p className="gp-kicker">Local network (LAN)</p>
          <div className="gp-stage mt-3">
            <ol className="gp-row m-0 p-0" aria-label="Jacob Desktop, Hub and online ecosystem">
              <ZoneCard z={JACOB} />
              <Conn label="Opt-in session + receipts" />
              <ZoneCard z={HUB} />
              <Conn label="Explicit approved connection" gold />
              <ZoneCard z={ONLINE} />
            </ol>
            <ol className="gp-pis m-0 p-0" aria-label="Pis, each connected independently to the Hub">
              <li className="gp-pi" style={{ listStyle: "none" }}>
                <ol className="m-0 p-0">
                  <Conn vertical label="Pi 1 ↔ Hub · NC2 encode → decode" />
                  <ZoneCard z={PI1} />
                </ol>
              </li>
              <li className="gp-pi" style={{ listStyle: "none" }}>
                <ol className="m-0 p-0">
                  <Conn vertical label="Pi 2 ↔ Hub · scoped assessment" />
                  <ZoneCard z={PI2} />
                </ol>
              </li>
            </ol>
          </div>

          <div className="mt-6">
            <p className="gp-kicker">Governed action lifecycle</p>
            <ol className="gp-lifecycle mt-2" data-testid="flow-lifecycle">
              {LIFECYCLE.map((s, i) => (
                <li key={s}>
                  {s}
                  {i < LIFECYCLE.length - 1 && <ChevronRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />}
                </li>
              ))}
            </ol>
          </div>

          <div className="gp-bounds mt-5">
            <p className="gp-bound"><strong>Signatures and trust:</strong> PQCB v2 ML-DSA-65 receipt signatures are implemented; trust requires persistent pinned keys and current deployment evidence. No live activation is claimed. Ed25519 node signatures are separate from PQC.</p>
            <p className="gp-bound"><strong>Remote access:</strong> optional operator-configured VPN (e.g. Tailscale). It does not establish PQC transport or authority, and is never drawn across a true air gap.</p>
            <p className="gp-bound"><strong>CMMC L2 posture support:</strong> inventory, access/approval, signed evidence, SSP/review. Validated crypto and scoped qualification still require deployment evidence and an assessor. No certification claimed.</p>
            <p className="gp-bound"><strong>PCM governance + GP_RTOS:</strong> hosted POSIX harness, not hardware RTOS qualification. Optional Edge layer: <a href="/sovereign-hub" className="gp-link" style={{ marginTop: 0, minHeight: 0 }} data-testid="flow-link-edge">Edge control &rarr;</a></p>
          </div>
        </div>

        <p className="mt-6 text-sm text-cyan-100/80" data-testid="text-grid-quick-reference">
          <strong className="text-[#f5d16c]">Guardian Posse Grid</strong> is the operator workspace for enrolling Pi 1 &amp; Pi 2, reviewing signed Nucleus telemetry, and inspecting governance receipts.
        </p>

        <nav aria-label="Operational links" className="mt-3 flex flex-wrap gap-3" data-testid="flow-operational-links">
          <a href="/guardianposse-grid/" data-testid="link-operator-workspace-grid" className="rounded-lg bg-[#f5d16c] px-4 py-2 text-sm font-bold text-[#07182b] hover:opacity-90">Operator Workspace (Grid)</a>
          <a href="/guardianposse-grid/pi-fleet" data-testid="link-add-a-pi" className="rounded-lg border border-cyan-300/60 px-4 py-2 text-sm font-bold text-cyan-200 hover:bg-cyan-300/10">Add a Pi</a>
          <a href="/guardianposse-grid/nucleus-telemetry" data-testid="link-nucleus-telemetry" className="rounded-lg border border-cyan-300/60 px-4 py-2 text-sm font-bold text-cyan-200 hover:bg-cyan-300/10">Nucleus Telemetry</a>
          <a href="/kojie" data-testid="link-guardian-posse-hub" className="rounded-lg bg-cyan-300 px-4 py-2 text-sm font-bold text-[#07182b] hover:opacity-90">Guardian Posse Hub</a>
          <a href="/guardian-posse-governance-architecture.svg" download data-testid="link-download-architecture-svg" className="inline-flex items-center gap-2 rounded-lg border border-[#f5d16c]/60 px-4 py-2 text-sm font-bold text-[#f5d16c] hover:bg-[#f5d16c]/10">
            <Download className="h-4 w-4" aria-hidden="true" /> Download architecture SVG
          </a>
        </nav>

        <p className="mt-5 max-w-3xl text-xs text-foreground/60">
          Conceptual topology only. Documented architecture, not live telemetry; it does not indicate a connection, authorization,
          approval, or production qualification. Human approval stays explicit. Receipts are recorded for review, not used for automatic model training.
        </p>
      </div>
    </section>
  );
}

export default SoftwareFlowGraphic;
