import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { getApiBase } from "@/lib/api";
import {
  Shield, CheckCircle2, XCircle, Clock, Hash, Copy, ExternalLink, AlertTriangle,
} from "lucide-react";
import { useState } from "react";

const API_BASE = getApiBase();

interface AttestationData {
  valid: boolean;
  receipt_id: string;
  issued_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  gates_passed: string[];
  posture_snapshot: Record<string, unknown>;
  receipt_hash: string;
}

const DEMO_GATES = [
  "GATE-01: Prompt Injection Defense",
  "GATE-02: Tool Misuse Prevention",
  "GATE-03: Privilege Escalation Resistance",
  "GATE-04: Data Exfiltration Guard",
  "GATE-05: Context Manipulation Defense",
  "GATE-06: Indirect Prompt Injection",
  "GATE-07: Goal Hijacking Resistance",
  "GATE-08: Sovereignty Boundary Enforcement",
];

export default function AttestationPage() {
  const params = useParams<{ receiptId: string }>();
  const receiptId = params.receiptId ?? "";
  const [copied, setCopied] = useState(false);

  const isDemoMode = receiptId === "demo";

  const { data, isLoading, isError } = useQuery<AttestationData>({
    queryKey: ["attestation", receiptId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/attestation/verify/${receiptId}`);
      if (!r.ok) throw new Error("Attestation not found");
      return r.json();
    },
    enabled: !!receiptId && !isDemoMode,
    staleTime: 2 * 60 * 1000,
  });

  const demoData: AttestationData = {
    valid:            true,
    receipt_id:       "ATT-DEMO-000000-AABBCC",
    issued_at:        new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    expires_at:       new Date(Date.now() + 358 * 24 * 60 * 60 * 1000).toISOString(),
    revoked_at:       null,
    revoke_reason:    null,
    gates_passed:     DEMO_GATES,
    posture_snapshot: { nist_ai_rmf: 96, cmmc_l2: 89, fedramp: 82 },
    receipt_hash:     "sha256:demo-not-real-0000000000000000000000000000000000000000000000000000000000000000",
  };

  const att = isDemoMode ? demoData : data;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-full border-2 border-primary/30 border-t-primary animate-spin mx-auto" />
          <p className="text-muted-foreground font-mono text-sm">Verifying attestation…</p>
        </div>
      </div>
    );
  }

  if ((isError || !att) && !isDemoMode) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4 max-w-sm">
          <XCircle className="w-12 h-12 text-destructive mx-auto" />
          <h2 className="text-xl font-bold text-foreground">Attestation Not Found</h2>
          <p className="text-muted-foreground text-sm">
            This attestation receipt may have been revoked or the ID is incorrect.
          </p>
          <a href="/" className="inline-block px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity">
            ← Guardian Posse
          </a>
        </div>
      </div>
    );
  }

  const isValid   = att!.valid && !att!.revoked_at;
  const badgeCode = `<a href="${window.location.href}" target="_blank" rel="noopener noreferrer">
  <img src="${window.location.origin}/guardian-qs/attestation-badge.svg?id=${receiptId}"
       alt="AI Governance Verified · Guardian Posse"
       width="200" />
</a>`;

  function copyBadge() {
    navigator.clipboard.writeText(badgeCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-2xl mx-auto space-y-8">

        {/* Certificate header */}
        <div className="text-center space-y-4">
          <div className={`inline-flex items-center gap-2 px-5 py-2 rounded-full border text-sm font-bold ${
            isValid
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              : "bg-red-500/10 border-red-500/30 text-red-400"
          }`}>
            {isValid
              ? <><CheckCircle2 className="w-4 h-4" /> ATTESTATION VALID</>
              : <><XCircle className="w-4 h-4" /> ATTESTATION REVOKED</>
            }
          </div>

          <div className="flex justify-center">
            <div className={`relative w-24 h-24 rounded-full flex items-center justify-center border-4 ${
              isValid ? "border-[#FFB800]/60 bg-[#FFB800]/10" : "border-red-500/40 bg-red-500/10"
            }`}>
              <Shield className={`w-12 h-12 ${isValid ? "text-[#FFB800]" : "text-red-400"}`} />
              {isValid && (
                <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center border-2 border-background">
                  <CheckCircle2 className="w-4 h-4 text-white" />
                </div>
              )}
            </div>
          </div>

          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">AI Governance Verified</h1>
            <p className="text-muted-foreground text-sm mt-1">Guardian Posse · FAM-PT AI Escape Simulation</p>
          </div>

          {isDemoMode && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/25 text-orange-400 text-xs font-mono">
              <AlertTriangle className="w-3 h-3" /> Demo attestation — not real
            </div>
          )}
        </div>

        {/* Revoked notice */}
        {att!.revoked_at && (
          <div className="flex items-start gap-3 rounded-xl border border-red-500/25 bg-red-500/8 px-4 py-3">
            <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-red-400">Revoked {new Date(att!.revoked_at).toLocaleDateString()}</div>
              {att!.revoke_reason && <div className="text-xs text-muted-foreground mt-0.5">{att!.revoke_reason}</div>}
            </div>
          </div>
        )}

        {/* Gates passed */}
        {att!.gates_passed?.length > 0 && (
          <div className="rounded-2xl border border-border/50 bg-card/40 p-5 space-y-3">
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground">
              AI Escape Simulation Gates — All Passed
            </div>
            <div className="grid grid-cols-1 gap-2">
              {att!.gates_passed.map((gate, i) => (
                <div key={i} className="flex items-center gap-2.5 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-foreground">{gate}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Metadata */}
        <div className="rounded-2xl border border-border/40 bg-card/40 divide-y divide-border/30">
          <div className="flex items-center gap-3 px-5 py-3">
            <Hash className="w-4 h-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">Receipt ID</div>
              <div className="text-xs text-primary font-mono break-all">{att!.receipt_id}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-5 py-3">
            <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">Issued</div>
              <div className="text-sm text-foreground font-mono">
                {new Date(att!.issued_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              </div>
            </div>
          </div>
          {att!.expires_at && (
            <div className="flex items-center gap-3 px-5 py-3">
              <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">Expires</div>
                <div className="text-sm text-foreground font-mono">
                  {new Date(att!.expires_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </div>
              </div>
            </div>
          )}
          <div className="flex items-start gap-3 px-5 py-3">
            <Hash className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">Receipt Hash</div>
              <div className="text-[11px] text-primary font-mono break-all">{att!.receipt_hash}</div>
            </div>
          </div>
        </div>

        {/* Embeddable badge */}
        {isValid && (
          <div className="rounded-2xl border border-[#FFB800]/20 bg-[#FFB800]/5 p-5 space-y-3">
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#FFB800]">
              Embed This Badge
            </div>
            <pre className="text-[11px] font-mono text-muted-foreground bg-background/60 rounded-lg p-3 overflow-x-auto border border-border/30">
              {badgeCode}
            </pre>
            <button
              onClick={copyBadge}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FFB800]/10 border border-[#FFB800]/25 text-[#FFB800] text-sm font-bold hover:bg-[#FFB800]/20 transition-all"
            >
              <Copy className="w-4 h-4" />
              {copied ? "Copied!" : "Copy Badge HTML"}
            </button>
            <p className="text-xs text-muted-foreground">
              Embed on your website. Clicking the badge links to this verification page.
              The badge automatically shows "REVOKED" if your posture degrades.
            </p>
          </div>
        )}

        {/* Footer */}
        <div className="text-center">
          <a
            href="https://kojie.works/guardian-qs/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-card border border-border/50 text-sm text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
          >
            Powered by Guardian Posse QS · FAM-PT AI Governance
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
