/**
 * IPNotice — drops above any detailed schema / receipt-field section.
 * Shows capability at claim level; gates implementation behind NDA.
 */
export function IPNotice({ context }: { context?: string }) {
  return (
    <div className="border border-amber-500/20 bg-amber-500/5 rounded px-4 py-3 mb-4 flex items-start gap-3">
      <span className="text-amber-400 font-mono text-[13px] shrink-0 mt-0.5">⚑</span>
      <div>
        <div className="text-[8px] font-mono uppercase tracking-[0.2em] text-amber-400 mb-1">
          Proprietary Implementation — Claim-Level Summary Only
        </div>
        <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
          The {context ?? "receipt architecture"} below is described at the capability and claim level consistent with filed and pending patent applications.
          Cryptographic protocol details, SDK interfaces, internal data schemas, and software architecture are{" "}
          <span className="text-foreground font-bold">proprietary to Guardian Posse, LLC</span>{" "}
          and are available to qualified DoD / SOCOM / USCG / coalition procurement authorities under an executed NDA.
          Patent applications protect the constructions described here — copying or substantially reproducing these claim descriptions without license is a patent infringement matter.
        </p>
        <p className="text-[8px] font-mono text-muted-foreground/60 mt-1">
          NDA requests: <a href="mailto:kojie@guardianposse.com" className="hover:text-primary transition-colors underline">kojie@guardianposse.com</a> · Reference: VeriGate AI Governance · Guardian Posse, LLC
        </p>
      </div>
    </div>
  );
}
