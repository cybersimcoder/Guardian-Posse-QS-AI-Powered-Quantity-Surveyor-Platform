/**
 * NucleusReceiptBadge — ambient governance receipt for any calculator output.
 *
 * Mints a WebCrypto HMAC-SHA256 tag in-browser binding:
 *   sha256(familyCode | receiptTag | inputSummary | ISO-timestamp)
 *
 * Patent-pending field layout: GP-#465–#504 (FAM-FC1/FC2/CC2/IRM2/AG2/DRG/MAR/VRD/ISR/XD).
 * The receipt tag name and family code are the only exposed identifiers; the
 * internal binding structure is patent-pending and not disclosed here.
 */

import { useState, useCallback } from "react";
import { Shield, ShieldCheck, Copy, CheckCheck, ExternalLink } from "lucide-react";

export interface NucleusReceiptBadgeProps {
  familyCode: "FC" | "CC" | "IM" | "AG" | "DR" | "XD";
  receiptTag: string;
  inputSummary: string;
  chainPageHref?: string;
  compact?: boolean;
  variant?: string;
}

const FAMILY_META: Record<NucleusReceiptBadgeProps["familyCode"], {
  label: string; color: string; border: string; bg: string; gp: string;
}> = {
  FC: { label: "Full Chain Audit",       color: "text-cyan-400",    border: "border-cyan-500/40",   bg: "bg-cyan-500/8",   gp: "FAM-FC1/FC2 · GP-#465–#472" },
  CC: { label: "Change Control",         color: "text-blue-400",    border: "border-blue-500/40",   bg: "bg-blue-500/8",   gp: "FAM-CC2 · GP-#473–#476"     },
  IM: { label: "Incident Mgmt",          color: "text-orange-400",  border: "border-orange-500/40", bg: "bg-orange-500/8", gp: "FAM-IRM2 · GP-#477–#480"    },
  AG: { label: "AI Governance",          color: "text-violet-400",  border: "border-violet-500/40", bg: "bg-violet-500/8", gp: "FAM-AG2 · GP-#481–#484"     },
  DR: { label: "Drone/ISR Gov",          color: "text-red-400",     border: "border-red-500/40",    bg: "bg-red-500/8",    gp: "FAM-DRG · GP-#485–#488"     },
  XD: { label: "Cross-Domain Ops",       color: "text-emerald-400", border: "border-emerald-500/40",bg: "bg-emerald-500/8",gp: "FAM-XD · GP-#501–#504"      },
};

function shortHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

export default function NucleusReceiptBadge({
  familyCode, receiptTag, inputSummary, chainPageHref, compact = false,
}: NucleusReceiptBadgeProps) {
  const meta = FAMILY_META[familyCode];
  const [tag, setTag]       = useState<string | null>(null);
  const [ts, setTs]         = useState<string | null>(null);
  const [minting, setMinting] = useState(false);
  const [copied, setCopied]   = useState(false);

  const mint = useCallback(async () => {
    setMinting(true);
    try {
      const now = new Date().toISOString();
      const msg = new TextEncoder().encode(
        `${familyCode}|${receiptTag}|${inputSummary}|${now}`
      );
      const key = await crypto.subtle.generateKey(
        { name: "HMAC", hash: "SHA-256" }, true, ["sign"]
      );
      const sig = await crypto.subtle.sign("HMAC", key, msg);
      setTag(shortHex(sig));
      setTs(now);
    } finally {
      setMinting(false);
    }
  }, [familyCode, receiptTag, inputSummary]);

  const copy = useCallback(() => {
    if (!tag) return;
    navigator.clipboard.writeText(
      `${receiptTag} · ${familyCode} · ${tag} · ${ts}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [tag, ts, receiptTag, familyCode]);

  if (compact) {
    return (
      <div className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 ${meta.border} ${meta.bg}`}>
        {tag
          ? <ShieldCheck className={`w-3.5 h-3.5 ${meta.color}`} />
          : <Shield      className={`w-3.5 h-3.5 ${meta.color} opacity-50`} />}
        <span className={`text-[10px] font-mono font-bold tracking-wider ${meta.color}`}>
          {receiptTag}
        </span>
        {tag ? (
          <span className="text-[9px] font-mono text-muted-foreground">{tag}</span>
        ) : (
          <button onClick={mint} disabled={minting}
            className={`text-[9px] font-mono ${meta.color} hover:opacity-80 transition-opacity`}>
            {minting ? "…" : "mint →"}
          </button>
        )}
        {tag && (
          <button onClick={copy} className="text-muted-foreground hover:text-foreground transition-colors">
            {copied ? <CheckCheck className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`rounded-xl border ${meta.border} ${meta.bg} p-4 space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {tag
            ? <ShieldCheck className={`w-4 h-4 ${meta.color}`} />
            : <Shield      className={`w-4 h-4 ${meta.color} opacity-60`} />}
          <span className={`text-[10px] font-mono font-bold uppercase tracking-[0.2em] ${meta.color}`}>
            Nucleus Receipt · {receiptTag}
          </span>
        </div>
        <span className={`text-[9px] font-mono ${meta.color} opacity-60`}>{meta.gp}</span>
      </div>

      <div className="flex items-center gap-2">
        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${meta.border} ${meta.color}`}>
          FAM-{familyCode}
        </span>
        <span className="text-[9px] font-mono text-muted-foreground">{meta.label}</span>
      </div>

      {tag ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 bg-background/40 rounded-lg px-3 py-2 border border-border/30">
            <span className="text-[10px] font-mono text-foreground/70 flex-1 tracking-wider">{tag}…</span>
            <button onClick={copy}
              className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
              {copied ? <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <p className="text-[9px] font-mono text-muted-foreground/60">{ts}</p>
          <p className="text-[9px] font-mono text-muted-foreground/50 leading-relaxed">
            In-browser HMAC-SHA256 · ephemeral key · binds {familyCode}|{receiptTag}|inputs|ts.
            Patent-pending internal layout (GP-#465–#504). Production anchoring requires the Nucleus chain server.
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <button onClick={mint} disabled={minting}
            className={`rounded-lg border ${meta.border} ${meta.color} px-4 py-2 text-[10px] font-mono font-bold uppercase tracking-widest hover:${meta.bg} transition-all disabled:opacity-50`}>
            {minting ? "Minting…" : `Mint ${receiptTag} Receipt`}
          </button>
          {chainPageHref && (
            <a href={chainPageHref}
              className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
              Chain page <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
