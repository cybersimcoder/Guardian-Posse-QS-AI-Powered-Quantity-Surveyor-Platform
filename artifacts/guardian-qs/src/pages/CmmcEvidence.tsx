/**
 * CMMC L2 Evidence Hub — moved to the AI Governance Evidence artifact.
 * This stub redirects users there.
 */
import { useEffect } from "react";
import { Shield, ExternalLink } from "lucide-react";

const EVIDENCE_HUB = "/ai-governance-evidence/cmmc-l2";

export default function CmmcEvidence() {
  useEffect(() => {
    // Auto-redirect after a brief moment so users see the message
    const t = setTimeout(() => { window.location.href = EVIDENCE_HUB; }, 2000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center space-y-5 max-w-md px-6">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl border border-primary/30 bg-primary/10">
          <Shield className="w-7 h-7 text-primary" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-foreground">CMMC L2 Evidence Hub</h1>
          <p className="text-sm text-muted-foreground">
            This page has moved to the <strong className="text-foreground">AI Governance Evidence</strong> artifact —
            the dedicated posture and evidence codebase.
          </p>
          <p className="text-xs text-muted-foreground/60">Redirecting in 2 seconds…</p>
        </div>
        <a
          href={EVIDENCE_HUB}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity"
        >
          Go to Evidence Hub
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
