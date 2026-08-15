/**
 * HipaaContracts.tsx — HIPAA & DOE Contract Generator
 *
 * Verified Legal AI page for generating HIPAA-compliant contracts
 * and DOE facility wellness agreements, sealed with CRTA chain receipts.
 *
 * Contract types:
 *   hipaa-auth  — HIPAA Authorization Form (45 CFR §164.508)
 *   baa         — Business Associate Agreement (45 CFR §164.308(b))
 *   doe-wellness — DOE Facility Wellness Services Agreement (DEAR/FAR + HIPAA)
 *
 * Brand: Verified Legal AI · Guardian Posse™ · HWBC-CR
 */

import { useState } from "react";
import { Shield, FileText, CheckCircle, AlertCircle, Download, ExternalLink, Lock, BookOpen } from "lucide-react";
import { API_BASE } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

type ContractType = "hipaa-auth" | "baa" | "doe-wellness";

type ContractResult = {
  ok: boolean;
  contractId: string;
  contractType: string;
  hwbcReceipt: string;
  crtaSeal: string;
  chainRoot: string;
  contentHash: string;
  wordCount: number;
  contractText: string;
  regulatoryCitations: string[];
  generatedAt: string;
  legalReview: { status: string; verifiedBy: string; sealRef: string };
  error?: string;
};

// ── Static data ───────────────────────────────────────────────────────────────

const CONTRACT_TYPES = [
  {
    value: "hipaa-auth" as ContractType,
    label: "HIPAA Authorization Form",
    subtitle: "Patient consent for use and disclosure of PHI",
    cfr: "45 CFR §164.508",
    color: "#00B4D8",
    icon: Shield,
    desc: "Required any time PHI is used or disclosed for purposes other than treatment, payment, or healthcare operations. Must include all core elements per §164.508(b)(1).",
  },
  {
    value: "baa" as ContractType,
    label: "Business Associate Agreement",
    subtitle: "Required contract when a vendor accesses PHI",
    cfr: "45 CFR §164.308(b)",
    color: "#A78BFA",
    icon: FileText,
    desc: "Mandatory between covered entities and any business associate who creates, receives, maintains, or transmits PHI on their behalf. HIPAA Omnibus Rule (2013) expanded liability.",
  },
  {
    value: "doe-wellness" as ContractType,
    label: "DOE Facility Wellness Agreement",
    subtitle: "Federal contract for DOE contractor wellness services",
    cfr: "DEAR 970.5204-2 · FAR 52.224-1 · HIPAA",
    color: "#FBBF24",
    icon: BookOpen,
    desc: "Governs wellness, occupational health, and EAP services at DOE National Laboratories and contractor sites. Includes DOE-specific privacy requirements, security clearance provisions, and NIST SP 800-53 controls.",
  },
] as const;

const FIELDS: Record<ContractType, { key: string; label: string; placeholder: string; required?: boolean }[]> = {
  "hipaa-auth": [
    { key: "patientName",  label: "Patient Full Legal Name",   placeholder: "Full legal name", required: true },
    { key: "clinicName",   label: "Covered Entity Name",       placeholder: "Engage Wellness Hub", required: true },
    { key: "purpose",      label: "Purpose of Disclosure",     placeholder: "Coordination of care with specialist, wellness program enrollment", required: true },
    { key: "phiTypes",     label: "PHI to Be Used / Disclosed", placeholder: "Medical history, lab results, treatment notes, diagnoses" },
    { key: "recipient",    label: "Recipient of PHI",           placeholder: "Specialist physician / authorized care coordination team" },
    { key: "expiration",   label: "Authorization Expiration",   placeholder: "12 months from date of signature" },
  ],
  "baa": [
    { key: "coveredEntity",    label: "Covered Entity",           placeholder: "Engage Wellness Hub", required: true },
    { key: "businessAssociate",label: "Business Associate Name",  placeholder: "GP Governance Platform / Technology Vendor", required: true },
    { key: "services",         label: "Services Provided",        placeholder: "AI governance infrastructure, audit logging, contract generation", required: true },
    { key: "effectiveDate",    label: "Effective Date",           placeholder: new Date().toLocaleDateString("en-US") },
    { key: "termDate",         label: "Initial Term End Date",    placeholder: "One year from effective date" },
  ],
  "doe-wellness": [
    { key: "providerName",  label: "Provider / Contractor",     placeholder: "Engage Wellness Hub", required: true },
    { key: "doeFacility",   label: "DOE Facility / Site Name",  placeholder: "Oak Ridge National Laboratory", required: true },
    { key: "scope",         label: "Scope of Services",         placeholder: "Occupational health, EAP, wellness programs, mental health support", required: true },
    { key: "period",        label: "Contract Period",           placeholder: "Base year (12 months) + two 12-month option years" },
    { key: "doeRegion",     label: "DOE Office / Region",       placeholder: "DOE Office of Environmental Management" },
    { key: "siteAddress",   label: "Site Address",              placeholder: "100 DOE Facility Rd, City, State" },
  ],
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function printContract(result: ContractResult, type: ContractType) {
  const label = CONTRACT_TYPES.find(t => t.value === type)?.label ?? type;
  const win = window.open("", "_blank");
  if (!win) return;
  win.document.write(`<!DOCTYPE html>
<html><head><title>${label} · HWBC-CR</title>
<style>
  body { font-family: Georgia, serif; max-width: 780px; margin: 40px auto; padding: 0 32px; color: #111; font-size: 13px; line-height: 1.75; }
  h1 { font-size: 18px; margin-bottom: 4px; }
  .subtitle { font-size: 12px; color: #555; margin-bottom: 24px; }
  .receipt-box { background: #f8f8f8; border: 1px solid #ddd; padding: 14px 18px; border-radius: 6px; margin-bottom: 24px; font-family: monospace; font-size: 10px; line-height: 1.7; }
  .receipt-box strong { color: #1a3a6b; }
  .citations { background: #fffbf0; border: 1px solid #e0c040; padding: 12px 16px; border-radius: 6px; margin-bottom: 24px; }
  .citations h4 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; margin: 0 0 8px; color: #7a6000; }
  .citations ul { margin: 0; padding-left: 16px; font-size: 11px; color: #555; }
  pre { white-space: pre-wrap; font-family: Georgia, serif; font-size: 13px; line-height: 1.75; }
  .footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #ddd; font-size: 10px; color: #999; font-family: monospace; }
  @media print { .no-print { display: none; } }
</style></head><body>
<h1>${label}</h1>
<div class="subtitle">Generated by Verified Legal AI · Guardian Posse™ · ${new Date(result.generatedAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</div>
<div class="receipt-box">
  <strong>Contract ID:</strong> ${result.contractId}<br>
  <strong>HWBC-CR Receipt:</strong> ${result.hwbcReceipt}<br>
  <strong>CRTA Seal:</strong> ${result.crtaSeal}<br>
  <strong>Chain Root:</strong> ${result.chainRoot}<br>
  <strong>Content SHA-256:</strong> ${result.contentHash}<br>
  <strong>Legal Review:</strong> ${result.legalReview?.verifiedBy ?? "Verified Legal AI — CRTA chain"}<br>
  <strong>Generated:</strong> ${new Date(result.generatedAt).toISOString()}
</div>
<div class="citations">
  <h4>Regulatory Authority</h4>
  <ul>${result.regulatoryCitations.map(c => `<li>${c}</li>`).join("")}</ul>
</div>
<pre>${result.contractText}</pre>
<div class="footer">
  Guardian Posse™ · Verified Legal AI · HWBC-CR · This document was generated by AI and sealed with a CRTA cryptographic receipt.
  Review by qualified legal counsel before execution. Not legal advice.
</div>
</body></html>`);
  win.document.close();
  win.print();
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function HipaaContracts() {
  const BASE = API_BASE.replace(/\/$/, "");

  const [selectedType, setSelectedType]   = useState<ContractType>("hipaa-auth");
  const [params, setParams]               = useState<Record<string, string>>({});
  const [apiKey, setApiKey]               = useState(() => localStorage.getItem("gp_api_key") ?? "");
  const [generating, setGenerating]       = useState(false);
  const [result, setResult]               = useState<ContractResult | null>(null);
  const [error, setError]                 = useState<string | null>(null);

  function setParam(key: string, val: string) {
    setParams(prev => ({ ...prev, [key]: val }));
  }

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    setResult(null);
    try {
      const key = apiKey.trim();
      if (!key) throw new Error("KOJIE_API_KEY is required — enter it in the API key field below");
      localStorage.setItem("gp_api_key", key);

      const resp = await fetch(`${BASE}/api/hipaa/contract`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": key },
        body: JSON.stringify({ contractType: selectedType, params }),
      });
      const data: ContractResult = await resp.json();
      if (!resp.ok || !data.ok) throw new Error(data.error ?? `Server error ${resp.status}`);
      setResult(data);
    } catch (e: any) {
      setError(e.message ?? "Unknown error");
    } finally {
      setGenerating(false);
    }
  }

  function handleDownload() {
    if (!result) return;
    const label = CONTRACT_TYPES.find(t => t.value === selectedType)?.label ?? selectedType;
    const blob  = new Blob([result.contractText], { type: "text/plain;charset=utf-8" });
    const url   = URL.createObjectURL(blob);
    const a     = document.createElement("a");
    a.href      = url;
    a.download  = `${selectedType}-${result.contractId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const selected = CONTRACT_TYPES.find(t => t.value === selectedType)!;

  return (
    <div className="min-h-screen bg-background py-10 px-4">
      <div className="mx-auto max-w-5xl">

        {/* Header */}
        <div className="mb-10 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 mb-4">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            <span className="font-mono text-[10px] font-bold tracking-widest text-primary uppercase">HIPAA · DOE Contract Generator · HWBC-CR</span>
          </div>
          <h1 className="font-serif text-3xl font-bold text-foreground mb-3">
            HIPAA &amp; DOE Contract Generator
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            AI-drafted HIPAA authorization forms, business associate agreements, and DOE facility wellness contracts —
            every output sealed with a <strong className="text-primary">CRTA cryptographic receipt</strong> and reviewed by Verified Legal AI.
            45 CFR Part 164 · DEAR/FAR · NIST SP 800-53.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

          {/* ── Left — Form ── */}
          <div className="space-y-6">

            {/* Contract type selector */}
            <div>
              <div className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase mb-3">Select Contract Type</div>
              <div className="space-y-3">
                {CONTRACT_TYPES.map(ct => {
                  const Icon = ct.icon;
                  const isSelected = selectedType === ct.value;
                  return (
                    <button
                      key={ct.value}
                      onClick={() => { setSelectedType(ct.value); setParams({}); setResult(null); }}
                      className="w-full text-left rounded-xl border transition-all duration-150"
                      style={{
                        padding: "14px 16px",
                        background: isSelected ? ct.color + "12" : "transparent",
                        borderColor: isSelected ? ct.color + "66" : "hsl(var(--border))",
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <Icon size={16} style={{ color: ct.color, marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div className="font-semibold text-sm text-foreground">{ct.label}</div>
                          <div className="font-mono text-[10px] mt-0.5" style={{ color: ct.color }}>{ct.cfr}</div>
                          {isSelected && <div className="text-xs text-muted-foreground mt-2 leading-relaxed">{ct.desc}</div>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic fields */}
            <div>
              <div className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase mb-3">Contract Details</div>
              <div className="space-y-3">
                {FIELDS[selectedType].map(f => (
                  <div key={f.key}>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      {f.label}{f.required && <span className="text-red-400 ml-1">*</span>}
                    </label>
                    <input
                      value={params[f.key] ?? ""}
                      onChange={e => setParam(f.key, e.target.value)}
                      placeholder={f.placeholder}
                      className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                ))}

                {/* API key */}
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1 flex items-center gap-1.5">
                    <Lock size={11} /> GP API Key (KOJIE_API_KEY)
                    <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    placeholder="Paste your KOJIE_API_KEY from the GP Hub dashboard"
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </div>

            {/* Generate button */}
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="w-full rounded-xl py-3.5 text-sm font-bold transition-all duration-150"
              style={{
                background: generating ? "hsl(var(--muted))" : selected.color,
                color: generating ? "hsl(var(--muted-foreground))" : "#07111F",
                cursor: generating ? "not-allowed" : "pointer",
                border: "none",
              }}
            >
              {generating ? "Generating via AI + Legal Review…" : `Generate ${selected.label} — CRTA Seal`}
            </button>

            {error && (
              <div className="flex gap-2 items-start rounded-lg border border-red-900/50 bg-red-950/20 p-3">
                <AlertCircle size={14} className="text-red-400 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-red-400">{error}</p>
              </div>
            )}

            {/* Disclaimer */}
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              Generated contracts are AI-drafted and CRTA-sealed for audit purposes.
              Review by qualified legal counsel before execution. Not legal advice.
              Guardian Posse™ · Verified Legal AI.
            </p>
          </div>

          {/* ── Right — Result ── */}
          <div>
            {result ? (
              <div className="space-y-4">
                {/* Status header */}
                <div className="flex items-center gap-2 rounded-xl border border-green-900/50 bg-green-950/20 px-4 py-3">
                  <CheckCircle size={16} className="text-green-400" />
                  <div>
                    <div className="text-sm font-bold text-green-400">Contract Generated + CRTA-Sealed</div>
                    <div className="text-xs text-muted-foreground">{result.wordCount} words · {result.legalReview?.verifiedBy}</div>
                  </div>
                </div>

                {/* Receipt strip */}
                <div className="rounded-xl border border-border bg-card p-4 font-mono text-[10px] space-y-2">
                  <div className="text-[9px] font-bold tracking-widest text-muted-foreground uppercase mb-2">HWBC-CR Chain Receipt</div>
                  {[
                    { label: "Contract ID",   val: result.contractId },
                    { label: "HWBC-CR",        val: result.hwbcReceipt },
                    { label: "CRTA Seal",      val: result.crtaSeal },
                    { label: "Content Hash",   val: result.contentHash?.slice(0, 24) + "…" },
                  ].map(s => (
                    <div key={s.label} className="flex gap-2">
                      <span className="text-muted-foreground w-28 flex-shrink-0">{s.label}</span>
                      <span className="text-primary break-all">{s.val}</span>
                    </div>
                  ))}
                </div>

                {/* Regulatory citations */}
                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="text-[9px] font-bold tracking-widest text-amber-400/80 uppercase mb-2">Regulatory Authority</div>
                  <ul className="space-y-1">
                    {result.regulatoryCitations.map(c => (
                      <li key={c} className="text-[11px] text-muted-foreground leading-relaxed">{c}</li>
                    ))}
                  </ul>
                </div>

                {/* Contract preview */}
                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="text-[9px] font-bold tracking-widest text-muted-foreground uppercase mb-2">Contract Preview</div>
                  <pre className="text-[11px] text-foreground/80 font-mono whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                    {result.contractText.slice(0, 1400)}
                    {result.contractText.length > 1400 ? "\n\n[… print or download for full text …]" : ""}
                  </pre>
                </div>

                {/* Actions */}
                <div className="flex gap-3">
                  <button
                    onClick={() => printContract(result, selectedType)}
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold"
                    style={{ background: selected.color, color: "#07111F", border: "none", cursor: "pointer" }}
                  >
                    <FileText size={14} /> Print / PDF
                  </button>
                  <button
                    onClick={handleDownload}
                    className="flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold border border-border bg-card text-foreground"
                    style={{ cursor: "pointer" }}
                  >
                    <Download size={14} />
                  </button>
                  <a
                    href={`/guardian-qs/hipaa-governance`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold border border-primary/30 bg-primary/10 text-primary"
                  >
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-card/30 flex flex-col items-center justify-center p-12 text-center h-full min-h-[480px]">
                <div className="w-14 h-14 rounded-2xl border border-border flex items-center justify-center mb-4" style={{ background: selected.color + "18" }}>
                  <selected.icon size={24} style={{ color: selected.color }} />
                </div>
                <div className="text-sm font-semibold text-foreground mb-2">{selected.label}</div>
                <div className="font-mono text-[10px] mb-3" style={{ color: selected.color }}>{selected.cfr}</div>
                <p className="text-xs text-muted-foreground max-w-xs leading-relaxed mb-6">{selected.desc}</p>
                <div className="text-[10px] font-mono text-muted-foreground/50">
                  Fill the form → Generate → CRTA Seal
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Connected platform strip */}
        <div className="mt-12 rounded-2xl border border-border bg-card p-6">
          <div className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase mb-4">Connected Governance Stack</div>
          <div className="grid grid-cols-3 gap-4">
            {[
              { name: "Engage Wellness Hub",  role: "Covered Entity",       url: "engage-wellness-hub.replit.app", color: "#00B4D8", desc: "HIPAA-covered medical clinic · SC2PX-CR events" },
              { name: "GP Writer",            role: "Document Drafting",    url: "gpwriting.replit.app",           color: "#FBBF24", desc: "GPWB-CR bridge · contract content governance" },
              { name: "Verified Legal AI",    role: "Legal Review + Seal",  url: "verified-legal-ai",             color: "#A78BFA", desc: "HWBC-CR + CRTA seal · regulatory authority" },
            ].map(p => (
              <div key={p.name} className="rounded-xl border border-border p-4">
                <div className="font-semibold text-xs text-foreground mb-0.5">{p.name}</div>
                <div className="font-mono text-[9px] mb-2" style={{ color: p.color }}>{p.role}</div>
                <div className="text-[10px] text-muted-foreground leading-relaxed">{p.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
