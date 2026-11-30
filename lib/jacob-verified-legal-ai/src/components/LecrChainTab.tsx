/**
 * PCM-CIII/CIV/CV · FAM-AD: Legal Engine Compliance Chain Tab.
 *
 * Shows the three FAM-AD receipts that back the /certification regulatory claims:
 *   - LECR: engine config sealed at deployment
 *   - RCFR: regulatory corpus version sealed
 *   - AQIR: quorum configuration sealed per run
 *
 * This panel is informational — it surfaces the chain hashes that appear
 * in the certification bundle so attorneys can verify the chain independently.
 */
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Shield, ChevronDown, ChevronUp, BookOpen, Users, Settings } from "lucide-react";

interface ChainEntry {
  label: string;
  pcm: string;
  icon: React.ReactNode;
  rootLabel: string;
  rootValue: string;
  tagValue: string | null;
  serial: number;
  issuedAt: string;
  keyed: boolean;
  fields: { label: string; value: string }[];
  complianceRefs: string[];
}

interface Props {
  lecr?: {
    lecrSerial: number; lecrRoot: string; lecrTag: string | null;
    keyed: boolean; issuedAt: string;
    modelId: string; engineVersion: string; deployedAt: string;
  };
  rcfr?: {
    rcfrSerial: number; rcfrRoot: string; rcfrTag: string | null;
    keyed: boolean; issuedAt: string;
    corpusId: string; corpusVersion: string; effectiveDate: string; jurisdiction: string;
  };
  aqir?: {
    aqirSerial: number; aqirRoot: string; aqirTag: string | null;
    keyed: boolean; issuedAt: string;
    runId: string; agentCount: number; kappaThreshold: string; quorumResult: string;
  };
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[9px] text-muted-foreground/60 uppercase tracking-wider">{label}</span>
      <span className="text-[10px] font-mono text-cyan-300/80 break-all">{value}</span>
    </div>
  );
}

function ChainCard({ entry }: { entry: ChainEntry }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-cyan-500/20 bg-cyan-500/4 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-cyan-500/8 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <span className="text-cyan-400 shrink-0">{entry.icon}</span>
        <span className="text-xs font-mono font-semibold text-cyan-200">{entry.pcm}</span>
        <span className="text-xs text-muted-foreground ml-1">{entry.label}</span>
        <Badge variant="outline"
          className={`ml-auto text-[9px] shrink-0 ${entry.keyed ? "text-emerald-400 border-emerald-500/40" : "text-yellow-500/80 border-yellow-500/30"}`}>
          {entry.keyed ? "keyed" : "unkeyed"}
        </Badge>
        {open ? <ChevronUp className="w-3 h-3 text-muted-foreground ml-1 shrink-0" /> : <ChevronDown className="w-3 h-3 text-muted-foreground ml-1 shrink-0" />}
      </button>
      {open && (
        <div className="px-3 pb-3 border-t border-cyan-500/15 space-y-2 pt-2.5">
          <div className="grid gap-1.5">
            <Row label={entry.rootLabel} value={entry.rootValue} />
            <Row label="tag" value={entry.tagValue ?? "(unkeyed — set LEGAL_PCM_HMAC_KEY)"} />
            <Row label="serial" value={`#${entry.serial}`} />
            <Row label="issuedAt" value={entry.issuedAt} />
            {entry.fields.map(f => <Row key={f.label} label={f.label} value={f.value} />)}
          </div>
          <div className="flex flex-wrap gap-1 pt-1">
            {entry.complianceRefs.map(r => (
              <Badge key={r} variant="outline" className="text-[9px] text-cyan-400 border-cyan-500/30 bg-cyan-500/5">{r}</Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function LecrChainTab({ lecr, rcfr, aqir }: Props) {
  const [open, setOpen] = useState(false);

  const entries: ChainEntry[] = [];

  if (lecr) entries.push({
    label: "Legal Engine Configuration Receipt",
    pcm: "PCM-CIII · LECR",
    icon: <Settings className="w-3.5 h-3.5" />,
    rootLabel: "lecrRoot",
    rootValue: lecr.lecrRoot,
    tagValue: lecr.lecrTag,
    serial: lecr.lecrSerial,
    issuedAt: lecr.issuedAt,
    keyed: lecr.keyed,
    fields: [
      { label: "modelId", value: lecr.modelId },
      { label: "engineVersion", value: lecr.engineVersion },
      { label: "deployedAt", value: lecr.deployedAt },
    ],
    complianceRefs: ["Invention #04", "NIST AI RMF GOVERN", "FO-512"],
  });

  if (rcfr) entries.push({
    label: "Regulatory Corpus Freshness Receipt",
    pcm: "PCM-CIV · RCFR",
    icon: <BookOpen className="w-3.5 h-3.5" />,
    rootLabel: "rcfrRoot",
    rootValue: rcfr.rcfrRoot,
    tagValue: rcfr.rcfrTag,
    serial: rcfr.rcfrSerial,
    issuedAt: rcfr.issuedAt,
    keyed: rcfr.keyed,
    fields: [
      { label: "corpusId", value: rcfr.corpusId },
      { label: "corpusVersion", value: rcfr.corpusVersion },
      { label: "effectiveDate", value: rcfr.effectiveDate },
      { label: "jurisdiction", value: rcfr.jurisdiction },
    ],
    complianceRefs: ["ABA 1.1 (current law)", "EU AI Act Art. 13", "Invention #09"],
  });

  if (aqir) entries.push({
    label: "Agent Quorum Integrity Receipt",
    pcm: "PCM-CV · AQIR",
    icon: <Users className="w-3.5 h-3.5" />,
    rootLabel: "aqirRoot",
    rootValue: aqir.aqirRoot,
    tagValue: aqir.aqirTag,
    serial: aqir.aqirSerial,
    issuedAt: aqir.issuedAt,
    keyed: aqir.keyed,
    fields: [
      { label: "runId", value: aqir.runId },
      { label: "agentCount", value: String(aqir.agentCount) },
      { label: "kappaThreshold (Fleiss' κ)", value: aqir.kappaThreshold },
      { label: "quorumResult", value: aqir.quorumResult },
    ],
    complianceRefs: ["Invention #13", "NIST AI RMF MEASURE", "EU AI Act Art. 14"],
  });

  if (entries.length === 0) return null;

  return (
    <div className="border border-cyan-500/25 bg-cyan-500/4 rounded-lg overflow-hidden mt-3">
      <button
        className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-cyan-500/8 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <Shield className="w-4 h-4 text-cyan-400 shrink-0" />
        <span className="text-sm font-mono font-semibold text-cyan-300">
          FAM-AD · Legal Engine Compliance Chain
        </span>
        <div className="ml-auto flex items-center gap-1.5 flex-wrap">
          {[
            { code: "FAM-AG2", cls: "border-violet-500/40 text-violet-300" },
            { code: "FAM-FC",  cls: "border-cyan-500/40 text-cyan-300" },
            { code: "FAM-CC2", cls: "border-blue-500/40 text-blue-300" },
          ].map(f => (
            <Badge key={f.code} variant="outline" className={`text-[9px] font-mono ${f.cls}`}
              title={`${f.code} — this chain feeds the ${f.code} Nucleus bridge family (GP patent-pending)`}>
              {f.code}
            </Badge>
          ))}
          <Badge variant="outline" className="text-[9px] text-cyan-400 border-cyan-500/30">
            {entries.length} receipt{entries.length !== 1 ? "s" : ""}
          </Badge>
        </div>
        {open ? <ChevronUp className="w-3 h-3 text-muted-foreground ml-1" /> : <ChevronDown className="w-3 h-3 text-muted-foreground ml-1" />}
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-cyan-500/15 space-y-2 pt-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Three CRTA chain receipts sealing the legal engine's trust chain: engine config at
            deployment (LECR), regulatory corpus version (RCFR), and per-run quorum gate
            parameters (AQIR). Together they prove which model, which regulation version, and
            which consensus configuration governed each verification run.
          </p>
          {entries.map(e => <ChainCard key={e.pcm} entry={e} />)}
        </div>
      )}
    </div>
  );
}
