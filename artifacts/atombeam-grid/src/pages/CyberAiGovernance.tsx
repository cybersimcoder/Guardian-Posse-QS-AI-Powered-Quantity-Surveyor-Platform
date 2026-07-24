import { useState } from "react";
import { Link } from "wouter";
import {
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  Minus,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import {
  COMPLIANCE_MATRIX,
  GOVERN_2X_TABLE,
  OPEN_GAPS,
  type CellStatus,
  type ComplianceCell,
  type ComplianceRow,
  type AccountabilityRole,
  type GapItem,
} from "@/data/cyberGovData";
import { AIGovAmbient } from "@/components/AIGovAmbient";

// ── Cell status helpers ───────────────────────────────────────────────────────

function cellMeta(status: CellStatus) {
  switch (status) {
    case "satisfied":
      return {
        icon: <ShieldCheck className="w-3.5 h-3.5" />,
        label: "Satisfied",
        bg: "bg-emerald-500/10",
        border: "border-emerald-500/50",
        text: "text-emerald-400",
        badge: "bg-emerald-500/20 text-emerald-300",
      };
    case "connector":
      return {
        icon: <Clock className="w-3.5 h-3.5" />,
        label: "Connector",
        bg: "bg-amber-500/10",
        border: "border-amber-500/50",
        text: "text-amber-400",
        badge: "bg-amber-500/20 text-amber-300",
      };
    case "gap":
      return {
        icon: <ShieldX className="w-3.5 h-3.5" />,
        label: "Gap",
        bg: "bg-red-500/10",
        border: "border-red-500/50",
        text: "text-red-400",
        badge: "bg-red-500/20 text-red-300",
      };
    case "na":
      return {
        icon: <Minus className="w-3.5 h-3.5" />,
        label: "N/A",
        bg: "bg-muted/30",
        border: "border-border/40",
        text: "text-muted-foreground",
        badge: "bg-muted/30 text-muted-foreground",
      };
  }
}

function accountabilityStatusMeta(status: AccountabilityRole["status"]) {
  switch (status) {
    case "defined":
      return { label: "Defined", cls: "bg-emerald-500/20 text-emerald-300" };
    case "partial":
      return { label: "Partial", cls: "bg-amber-500/20 text-amber-300" };
    case "open":
      return { label: "Open", cls: "bg-red-500/20 text-red-300" };
  }
}

// ── Compliance Cell component ─────────────────────────────────────────────────

function MatrixCell({
  cell,
  colLabel,
  active,
  onClick,
}: {
  cell: ComplianceCell;
  colLabel: string;
  active: boolean;
  onClick: () => void;
}) {
  const m = cellMeta(cell.status);
  return (
    <button
      onClick={onClick}
      className={`
        w-full text-left p-3 rounded-lg border transition-all duration-150
        ${m.bg} ${m.border}
        ${active ? "ring-1 ring-offset-0 ring-white/20 shadow-lg" : "hover:brightness-110"}
      `}
    >
      <div className={`flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide mb-1 ${m.text}`}>
        {m.icon}
        <span>{m.label}</span>
      </div>
      <div className="text-[13px] font-mono text-muted-foreground/80">{cell.ref}</div>
      <div className="text-[13px] text-foreground/80 mt-0.5 line-clamp-1">{cell.shortNote}</div>
    </button>
  );
}

// ── Evidence panel ────────────────────────────────────────────────────────────

function EvidencePanel({
  row,
  col,
  cell,
  colLabel,
  onClose,
}: {
  row: ComplianceRow;
  col: string;
  cell: ComplianceCell;
  colLabel: string;
  onClose: () => void;
}) {
  const m = cellMeta(cell.status);
  return (
    <div className={`rounded-xl border p-5 ${m.bg} ${m.border}`}>
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <div className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider mb-1 ${m.text}`}>
            {m.icon}
            <span>{m.label}</span>
            <span className="text-muted-foreground/50 font-normal">·</span>
            <span className="font-mono">{cell.ref}</span>
          </div>
          <h3 className="text-sm font-semibold text-foreground">
            {row.innovation} → {colLabel}
          </h3>
          <div className="text-xs text-muted-foreground mt-0.5">{cell.shortNote}</div>
        </div>
        <button
          onClick={onClose}
          className="shrink-0 text-muted-foreground hover:text-foreground text-xs px-2 py-1 rounded border border-border/50 hover:border-border transition-colors"
        >
          close
        </button>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{cell.evidence}</p>
      {cell.linkPath && (
        <Link href={cell.linkPath}>
          <span className={`inline-flex items-center gap-1 mt-3 text-xs font-medium ${m.text} hover:underline`}>
            View implementation <ArrowRight className="w-3 h-3" />
          </span>
        </Link>
      )}
    </div>
  );
}

// ── Row component ─────────────────────────────────────────────────────────────

type ColKey = "eu" | "nist" | "iso" | "cisa";
const COLS: { key: ColKey; label: string; sub: string }[] = [
  { key: "eu", label: "EU AI Act", sub: "Reg. (EU) 2024/1689" },
  { key: "nist", label: "NIST AI RMF", sub: "v1.0 · Jan 2023" },
  { key: "iso", label: "ISO/IEC 42001", sub: "AI management systems" },
  { key: "cisa", label: "CISA AI", sub: "Secure AI guidelines" },
];

function ComplianceMatrixRow({ row }: { row: ComplianceRow }) {
  const [active, setActive] = useState<ColKey | null>(null);

  function toggle(key: ColKey) {
    setActive((prev) => (prev === key ? null : key));
  }

  const activeCell = active ? row[active] : null;
  const activeCol = active ? COLS.find((c) => c.key === active) : null;

  return (
    <div className="border border-border/50 rounded-xl overflow-hidden bg-card/30">
      {/* Row header */}
      <div className="px-4 py-3 border-b border-border/30 bg-muted/20 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground">{row.innovation}</span>
            {row.linkPath && (
              <Link href={row.linkPath}>
                <ExternalLink className="w-3 h-3 text-muted-foreground hover:text-foreground transition-colors" />
              </Link>
            )}
          </div>
          <div className="text-xs text-muted-foreground">{row.subtitle}</div>
          {row.patentRef && (
            <div className="text-[13px] text-muted-foreground/60 font-mono mt-0.5">{row.patentRef}</div>
          )}
        </div>
        <div className="flex items-center gap-1">
          {(["eu", "nist", "iso", "cisa"] as ColKey[]).map((k) => {
            const m = cellMeta(row[k].status);
            return (
              <span key={k} className={`w-2 h-2 rounded-full ${m.bg} border ${m.border}`} title={m.label} />
            );
          })}
        </div>
      </div>

      {/* Cells grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 p-3">
        {COLS.map((col) => (
          <MatrixCell
            key={col.key}
            cell={row[col.key]}
            colLabel={col.label}
            active={active === col.key}
            onClick={() => toggle(col.key)}
          />
        ))}
      </div>

      {/* Evidence panel (expands inline) */}
      {activeCell && activeCol && (
        <div className="px-3 pb-3">
          <EvidencePanel
            row={row}
            col={active!}
            cell={activeCell}
            colLabel={activeCol.label}
            onClose={() => setActive(null)}
          />
        </div>
      )}
    </div>
  );
}

// ── GOVERN 2.x Accountability Table ──────────────────────────────────────────

function AccountabilityTable() {
  return (
    <div className="rounded-xl border border-border/50 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30 bg-muted/20">
        <h3 className="text-sm font-semibold text-foreground">NIST AI RMF — GOVERN 2.x Accountability Matrix</h3>
        <p className="text-xs text-muted-foreground mt-1">
          Mapping PCM-XXXII evidence receipts to organizational accountability requirements.
          Open items require a named owner and a documented review cycle.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border/30 bg-muted/10">
              <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Ref</th>
              <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Requirement</th>
              <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Role</th>
              <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Current Owner</th>
              <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/20">
            {GOVERN_2X_TABLE.map((row) => {
              const s = accountabilityStatusMeta(row.status);
              return (
                <tr key={row.nistRef} className="hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3 font-mono text-primary/80 whitespace-nowrap">{row.nistRef}</td>
                  <td className="px-4 py-3 text-foreground/80 max-w-[220px]">{row.requirement}</td>
                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.role}</td>
                  <td className="px-4 py-3 text-muted-foreground max-w-[200px]">{row.owner}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-[13px] font-semibold uppercase tracking-wide ${s.cls}`}>
                      {s.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-5 py-3 border-t border-border/30 bg-muted/10">
        <p className="text-[13px] text-muted-foreground">
          <strong className="text-amber-400">Next step:</strong> Designate owners for GOVERN 2.2, 2.4, 2.5 and run a documented review against the PCM-XXXII evidence chain.
          The evidence receipts already exist — only the org assignment is missing.
        </p>
      </div>
    </div>
  );
}

// ── Gap Analysis ──────────────────────────────────────────────────────────────

function GapCard({ gap }: { gap: GapItem }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-red-500/40 bg-red-500/5 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-red-500/5 transition-colors"
      >
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
          <div className="text-left">
            <div className="text-xs font-mono text-red-400">{gap.framework} · {gap.ref}</div>
            <div className="text-sm font-semibold text-foreground mt-0.5">{gap.title}</div>
          </div>
        </div>
        {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open && (
        <div className="px-5 pb-4 border-t border-red-500/10">
          <p className="text-xs text-muted-foreground leading-relaxed mt-3">{gap.description}</p>
          {gap.connector && (
            <div className="mt-3 flex items-start gap-2 bg-amber-500/10 border border-amber-500/40 rounded-lg p-3">
              <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-300/90 leading-relaxed">{gap.connector}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Legend ────────────────────────────────────────────────────────────────────

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
      {(["satisfied", "connector", "gap", "na"] as CellStatus[]).map((s) => {
        const m = cellMeta(s);
        return (
          <div key={s} className="flex items-center gap-1.5">
            <span className={`${m.text}`}>{m.icon}</span>
            <span className="font-medium">{m.label}</span>
            <span className="text-muted-foreground/50">—</span>
            <span>
              {s === "satisfied" && "running code re-derives the property"}
              {s === "connector" && "implementation exists; formalization needed"}
              {s === "gap" && "genuine open requirement; no implementation"}
              {s === "na" && "not applicable to this innovation's scope"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CyberAiGovernance() {
  const satisfiedCount = COMPLIANCE_MATRIX.flatMap((r) =>
    (["eu", "nist", "iso", "cisa"] as ColKey[]).map((k) => r[k].status)
  ).filter((s) => s === "satisfied").length;

  const connectorCount = COMPLIANCE_MATRIX.flatMap((r) =>
    (["eu", "nist", "iso", "cisa"] as ColKey[]).map((k) => r[k].status)
  ).filter((s) => s === "connector").length;

  const totalCells = COMPLIANCE_MATRIX.length * 4;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      {/* Header */}
      <div className="border-b border-border/50 bg-muted/20">
        <div className="max-w-5xl mx-auto px-6 py-10">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground mb-4">
            <Link href="/">
              <span className="hover:text-foreground transition-colors">AtomBeam × GP</span>
            </Link>
            <span>/</span>
            <span className="text-foreground">Cybersecurity × AI Governance</span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Cybersecurity × AI Governance
          </h1>
          <p className="text-muted-foreground max-w-2xl">
            Compliance bridge mapping Guardian Posse innovations to EU AI Act,
            NIST AI RMF, ISO/IEC 42001, and CISA AI requirements.
            Click any cell to see the specific evidence backing.
          </p>

          {/* Summary stats */}
          <div className="flex flex-wrap gap-4 mt-6">
            <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/50 rounded-lg px-4 py-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold text-emerald-400">{satisfiedCount} Satisfied</span>
              <span className="text-xs text-muted-foreground">of {totalCells} cells</span>
            </div>
            <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/50 rounded-lg px-4 py-2">
              <Clock className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-semibold text-amber-400">{connectorCount} Connectors</span>
              <span className="text-xs text-muted-foreground">need formalization</span>
            </div>
            <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/50 rounded-lg px-4 py-2">
              <ShieldAlert className="w-4 h-4 text-red-400" />
              <span className="text-sm font-semibold text-red-400">{OPEN_GAPS.length} Open Gaps</span>
              <span className="text-xs text-muted-foreground">honest accounting</span>
            </div>
          </div>

          {/* Column headers — desktop hint */}
          <div className="hidden md:grid grid-cols-4 gap-2 mt-6 text-center">
            {COLS.map((c) => (
              <div key={c.key} className="text-xs">
                <div className="font-semibold text-foreground">{c.label}</div>
                <div className="text-muted-foreground/70">{c.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-10">
        {/* Legend */}
        <Legend />

        {/* Compliance matrix */}
        <section>
          <h2 className="text-lg font-semibold text-foreground mb-4">Compliance Matrix</h2>
          <div className="space-y-3">
            {COMPLIANCE_MATRIX.map((row) => (
              <ComplianceMatrixRow key={row.id} row={row} />
            ))}
          </div>
        </section>

        {/* GOVERN 2.x accountability */}
        <section>
          <h2 className="text-lg font-semibold text-foreground mb-2">GOVERN 2.x Accountability</h2>
          <p className="text-sm text-muted-foreground mb-4">
            First-draft accountability mapping against NIST AI RMF GOVERN 2.x.
            Open items require a named owner and a documented review cycle. The PCM-XXXII evidence
            receipts are the technical backing — only the org assignment is missing.
          </p>
          <AccountabilityTable />
        </section>

        {/* Open gaps */}
        <section>
          <h2 className="text-lg font-semibold text-foreground mb-2">Open Gaps</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Genuine requirements with no current implementation. Each card shows the gap and,
            where one exists, the connector path that gets closest to closing it.
          </p>
          <div className="space-y-3">
            {OPEN_GAPS.map((gap) => (
              <GapCard key={gap.id} gap={gap} />
            ))}
          </div>
        </section>

        {/* Policy connector docs — formerly open gaps, now documented */}
        <section>
          <h2 className="text-lg font-semibold text-foreground mb-2">Policy Documents</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Requirements that now have documented implementation. The documentation is self-authored;
            technical enforcement automation and formal exercises are the remaining connector steps.
          </p>
          <div className="space-y-4">
            {/* Log Retention Policy */}
            <div className="rounded-xl border border-amber-500/50 bg-amber-500/5 p-5">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-mono text-[13px] uppercase tracking-widest text-amber-400">Connector</span>
                    <span className="font-mono text-[13px] uppercase tracking-widest text-muted-foreground/60">EU AI Act Art. 12</span>
                  </div>
                  <h3 className="text-sm font-semibold text-foreground">Log Retention &amp; Data Governance Policy</h3>
                </div>
                <a href="/security-briefing#log-retention" className="shrink-0 text-[13px] font-mono text-primary/80 hover:text-primary border border-primary/20 rounded px-2 py-1 whitespace-nowrap flex items-center gap-1">
                  <ExternalLink className="w-2.5 h-2.5" /> View Policy
                </a>
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs mb-3">
                {[
                  { label: "Retention Period", val: "90 days minimum; contractual obligations may extend" },
                  { label: "Access Control", val: "Audit ledger: Admin only. Run records: Owner + Admin." },
                  { label: "Deletion", val: "On verified GDPR/CCPA request; chain head preserved for integrity" },
                ].map(r => (
                  <div key={r.label} className="rounded border border-border/40 bg-muted/10 p-3">
                    <div className="font-mono text-[13px] uppercase tracking-widest text-foreground/70 mb-1">{r.label}</div>
                    <p className="text-muted-foreground/80 leading-relaxed">{r.val}</p>
                  </div>
                ))}
              </div>
              <p className="text-[13px] font-mono text-amber-400/70">
                Remaining connector step: automated purge daemon enforcing the 90-day floor (org IT action).
              </p>
            </div>

            {/* AI IR Playbook */}
            <div className="rounded-xl border border-amber-500/50 bg-amber-500/5 p-5">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-mono text-[13px] uppercase tracking-widest text-amber-400">Connector</span>
                    <span className="font-mono text-[13px] uppercase tracking-widest text-muted-foreground/60">NIST AI RMF MANAGE IR.1</span>
                  </div>
                  <h3 className="text-sm font-semibold text-foreground">AI Incident Response Playbook</h3>
                </div>
                <a href="/security-briefing#ir-playbook" className="shrink-0 text-[13px] font-mono text-primary/80 hover:text-primary border border-primary/20 rounded px-2 py-1 whitespace-nowrap flex items-center gap-1">
                  <ExternalLink className="w-2.5 h-2.5" /> View Playbook
                </a>
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs mb-3">
                {[
                  { label: "Detection Layer", val: "CRTA chain REJECTED/FAIL events + enclave monitor chain-freshness checks" },
                  { label: "Escalation Path", val: "HIGH: Principal → Engineering → external counsel within 4 hrs; EU Art. 73 within 72 hrs if PII" },
                  { label: "Closure", val: "Root-cause analysis → code/config fix → re-anchor → ledger closure annotation" },
                ].map(r => (
                  <div key={r.label} className="rounded border border-border/40 bg-muted/10 p-3">
                    <div className="font-mono text-[13px] uppercase tracking-widest text-foreground/70 mb-1">{r.label}</div>
                    <p className="text-muted-foreground/80 leading-relaxed">{r.val}</p>
                  </div>
                ))}
              </div>
              <p className="text-[13px] font-mono text-amber-400/70">
                Remaining connector step: tabletop exercise with named IR team (org action); playbook AI-IR-PLAYBOOK-001 issued 2026-07-11.
              </p>
            </div>
          </div>
        </section>

        {/* Honest scope note */}
        <section className="border border-border/30 rounded-xl p-5 bg-muted/10">
          <h3 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Honest scope of this bridge
          </h3>
          <ul className="text-xs text-muted-foreground space-y-1.5 leading-relaxed">
            <li>
              <strong className="text-foreground">Satisfied</strong> means running production code re-derives the
              claimed property. It is not a certification claim and does not substitute for a third-party
              conformity assessment.
            </li>
            <li>
              <strong className="text-foreground">ISO 42001</strong> coverage is entirely self-assessed.
              No certification body has reviewed this mapping.
            </li>
            <li>
              <strong className="text-foreground">EU AI Act</strong> Art. 6 high-risk classification
              and conformity assessment have not been filed with a notified body.
            </li>
            <li>
              <strong className="text-foreground">NIST AI RMF</strong> GOVERN 2.x open items are organizational
              obligations. Software cannot discharge them — only named individuals with a documented review cycle can.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
