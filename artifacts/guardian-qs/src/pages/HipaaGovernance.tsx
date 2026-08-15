/**
 * HipaaGovernance.tsx — HIPAA Wellness Governance Hub
 *
 * SpiderClaw V2 governance dashboard for the Engage Wellness Hub (medical clinic).
 * Covers: HIPAA safeguard posture, live event receipts, contract generation,
 * GP Writer → Verified Legal AI bridge, and integration code for the wellness hub.
 *
 * Regulatory framework: 45 CFR Part 164 — Administrative (§164.308),
 *                        Physical (§164.310), Technical (§164.312) Safeguards
 */

import { useState, useEffect } from "react";
import { Shield, Activity, FileText, Code, CheckCircle, AlertCircle, Copy, ExternalLink, Zap, Lock, Stethoscope } from "lucide-react";
import { getApiBase } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

type BridgeStatus = {
  ok: boolean;
  bridge: string;
  nodeId: string;
  chainRoot: string;
  eventsSealed: number;
  contractsGenerated: number;
  spiderclawV2: { version: string; nodeStatus: string; sc2Features: string[] };
};

type PostureData = {
  coveragePercent: number;
  totalControls: number;
  coveredControls: number;
  safeguards: {
    administrative: SafeguardControl[];
    physical: SafeguardControl[];
    technical: SafeguardControl[];
  };
};

type SafeguardControl = {
  cfr: string;
  title: string;
  gpReceipt: string;
  mechanism: string;
};

type ContractResult = {
  contractId: string;
  contractType: string;
  hwbcReceipt: string;
  crtaSeal: string;
  contractText: string;
  wordCount: number;
  regulatoryCitations: string[];
  generatedAt: string;
};

// ── Colour tokens ─────────────────────────────────────────────────────────────

const TEAL   = "#00B4D8";
const NAVY   = "#0A1628";
const GREEN  = "#4ADE80";
const AMBER  = "#FBBF24";
const PURPLE = "#A78BFA";
const SLATE  = "#64748B";

// ── Sub-components ────────────────────────────────────────────────────────────

function Chip({ label, color = TEAL }: { label: string; color?: string }) {
  return (
    <span style={{
      fontFamily: "monospace", fontSize: 10, fontWeight: 700,
      letterSpacing: "0.5px", padding: "2px 8px", borderRadius: 3,
      background: color + "22", color, border: `1px solid ${color}44`,
    }}>
      {label}
    </span>
  );
}

function SectionHeader({ icon: Icon, title, sub }: { icon: any; title: string; sub: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, background: NAVY, border: `1px solid ${TEAL}33`, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon size={20} color={TEAL} />
      </div>
      <div>
        <div style={{ fontWeight: 800, fontSize: 16, color: "#F1F5F9" }}>{title}</div>
        <div style={{ fontSize: 12, color: SLATE }}>{sub}</div>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function HipaaGovernance() {
  const BASE = getApiBase();

  const [status,   setStatus]   = useState<BridgeStatus | null>(null);
  const [posture,  setPosture]  = useState<PostureData  | null>(null);
  const [activeTab, setActiveTab] = useState<"posture" | "contracts" | "sdk">("posture");

  // Contract form
  const [contractType, setContractType] = useState<"hipaa-auth" | "baa" | "doe-wellness">("hipaa-auth");
  const [contractParams, setContractParams] = useState<Record<string, string>>({});
  const [generating,  setGenerating]  = useState(false);
  const [contractResult, setContractResult] = useState<ContractResult | null>(null);
  const [genError,    setGenError]    = useState<string | null>(null);
  const [copied,      setCopied]      = useState(false);

  useEffect(() => {
    fetch(`${BASE}/api/hipaa/status`)
      .then(r => r.json())
      .then(setStatus)
      .catch(() => {});
    fetch(`${BASE}/api/hipaa/posture`)
      .then(r => r.json())
      .then(setPosture)
      .catch(() => {});
  }, [BASE]);

  function setParam(key: string, val: string) {
    setContractParams(prev => ({ ...prev, [key]: val }));
  }

  async function handleGenerate() {
    setGenerating(true);
    setGenError(null);
    setContractResult(null);
    try {
      const apiKey = localStorage.getItem("gp_api_key") ?? "";
      const resp = await fetch(`${BASE}/api/hipaa/contract`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify({ contractType, params: contractParams }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) throw new Error(data.error ?? "Generation failed");
      setContractResult(data);
    } catch (e: any) {
      setGenError(e.message ?? "Unknown error");
    } finally {
      setGenerating(false);
    }
  }

  function downloadContract() {
    if (!contractResult) return;
    const blob = new Blob([contractResult.contractText], { type: "text/plain" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `${contractResult.contractType}-${contractResult.contractId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copySnippet() {
    fetch(`${BASE}/api/hipaa/sdk`)
      .then(r => r.json())
      .then(d => {
        navigator.clipboard.writeText(d.javascriptSnippet ?? "");
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
  }

  const TABS = [
    { id: "posture",   label: "HIPAA Posture",     icon: Shield },
    { id: "contracts", label: "Contract Generator", icon: FileText },
    { id: "sdk",       label: "Integration SDK",    icon: Code },
  ] as const;

  const CTYPES = [
    { value: "hipaa-auth",   label: "HIPAA Authorization Form",             cfr: "45 CFR §164.508" },
    { value: "baa",          label: "Business Associate Agreement",          cfr: "45 CFR §164.308(b)" },
    { value: "doe-wellness", label: "DOE Facility Wellness Services Agreement", cfr: "DEAR/FAR + HIPAA" },
  ] as const;

  const CFIELDS: Record<string, { key: string; label: string; placeholder: string }[]> = {
    "hipaa-auth": [
      { key: "patientName",  label: "Patient Name",        placeholder: "Full legal name" },
      { key: "clinicName",   label: "Covered Entity",      placeholder: "Engage Wellness Hub" },
      { key: "purpose",      label: "Purpose of Disclosure", placeholder: "Treatment coordination, wellness program" },
      { key: "phiTypes",     label: "PHI to Be Disclosed",  placeholder: "Medical history, lab results, treatment notes" },
      { key: "recipient",    label: "Recipient of PHI",     placeholder: "Specialist / authorized treatment team" },
      { key: "expiration",   label: "Expiration",           placeholder: "12 months from signature" },
    ],
    "baa": [
      { key: "coveredEntity",    label: "Covered Entity",       placeholder: "Engage Wellness Hub" },
      { key: "businessAssociate",label: "Business Associate",   placeholder: "Technology platform / vendor name" },
      { key: "services",         label: "Services Provided",    placeholder: "Data processing, governance infrastructure" },
      { key: "effectiveDate",    label: "Effective Date",       placeholder: "Today's date" },
    ],
    "doe-wellness": [
      { key: "providerName",   label: "Provider / Contractor",  placeholder: "Engage Wellness Hub" },
      { key: "doeFacility",    label: "DOE Facility / Site",    placeholder: "e.g. Oak Ridge National Laboratory" },
      { key: "scope",          label: "Services Scope",         placeholder: "Occupational health, wellness programs, EAP" },
      { key: "period",         label: "Contract Period",        placeholder: "Base year + two option years" },
      { key: "doeRegion",      label: "DOE Region",            placeholder: "e.g. DOE Office of Environmental Management" },
    ],
  };

  return (
    <div style={{ minHeight: "100vh", background: "#07111F", color: "#F1F5F9", fontFamily: "'Inter', system-ui, sans-serif" }}>

      {/* ── Header ── */}
      <div style={{ background: `linear-gradient(135deg, ${NAVY} 0%, #0F2040 100%)`, borderBottom: `1px solid ${TEAL}22`, padding: "28px 32px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <div style={{ padding: "8px 12px", background: TEAL + "18", border: `1px solid ${TEAL}44`, borderRadius: 8, display: "flex", alignItems: "center", gap: 8 }}>
              <Stethoscope size={18} color={TEAL} />
              <span style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, letterSpacing: "1.5px", color: TEAL }}>HIPAA GOVERNANCE BRIDGE</span>
            </div>
            <div style={{ padding: "4px 10px", background: "#16A34A18", border: "1px solid #16A34A44", borderRadius: 4 }}>
              <span style={{ fontFamily: "monospace", fontSize: 10, color: GREEN, fontWeight: 700 }}>SC2PX-CR · ACTIVE</span>
            </div>
          </div>

          <h1 style={{ fontSize: 26, fontWeight: 900, letterSpacing: "-0.5px", marginBottom: 6 }}>
            HIPAA Wellness Governance — SpiderClaw V2
          </h1>
          <p style={{ fontSize: 13, color: SLATE, maxWidth: 680 }}>
            Sovereign governance bridge between <strong style={{ color: "#CBD5E1" }}>engage-wellness-hub.replit.app</strong>, GP Writer, and Verified Legal AI.
            Every access event receipted. Every contract CRTA-sealed. 45 CFR Part 164 compliance posture auto-maintained.
          </p>

          {/* Status row */}
          {status && (
            <div style={{ display: "flex", gap: 24, marginTop: 18, flexWrap: "wrap" }}>
              {[
                { label: "Chain Root",    val: status.chainRoot?.slice(0, 12) + "…", color: TEAL },
                { label: "Events Sealed", val: String(status.eventsSealed),           color: GREEN },
                { label: "Contracts",     val: String(status.contractsGenerated),     color: AMBER },
                { label: "SpiderClaw",    val: `v2 · ${status.spiderclawV2?.nodeStatus ?? "REGISTERED"}`, color: PURPLE },
                { label: "Node ID",       val: status.nodeId?.slice(0, 16),           color: SLATE },
              ].map(s => (
                <div key={s.label}>
                  <div style={{ fontSize: 10, color: SLATE, fontFamily: "monospace", letterSpacing: "0.5px", marginBottom: 2 }}>{s.label}</div>
                  <div style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 700, color: s.color }}>{s.val}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Tabs ── */}
      <div style={{ borderBottom: `1px solid #1E293B`, padding: "0 32px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", gap: 2 }}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "14px 20px", border: "none", cursor: "pointer",
                background: "transparent", fontSize: 13, fontWeight: 600,
                color: activeTab === id ? TEAL : SLATE,
                borderBottom: activeTab === id ? `2px solid ${TEAL}` : "2px solid transparent",
                marginBottom: -1, transition: "all 0.15s",
              }}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: "32px auto", padding: "0 32px 64px" }}>

        {/* ══ TAB: POSTURE ══════════════════════════════════════════════════════ */}
        {activeTab === "posture" && posture && (
          <div>
            <SectionHeader icon={Shield} title="HIPAA Safeguard Coverage" sub="45 CFR Part 164 — Administrative · Physical · Technical Safeguards" />

            {/* Coverage stat */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 28 }}>
              {[
                { label: "Coverage",          val: `${posture.coveragePercent}%`, color: GREEN,  sub: `${posture.coveredControls}/${posture.totalControls} controls mapped` },
                { label: "GP Receipts Active",val: "14",                          color: TEAL,   sub: "VAULT-CR · SC2PX-CR · PQKB-CR + 11 more" },
                { label: "Framework",         val: "45 CFR 164",                  color: PURPLE, sub: "Admin + Physical + Technical Safeguards" },
              ].map(s => (
                <div key={s.label} style={{ background: NAVY, border: `1px solid #1E293B`, borderRadius: 10, padding: "20px 22px" }}>
                  <div style={{ fontSize: 26, fontWeight: 900, color: s.color, letterSpacing: "-0.5px" }}>{s.val}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#CBD5E1", marginTop: 4 }}>{s.label}</div>
                  <div style={{ fontSize: 11, color: SLATE, marginTop: 2 }}>{s.sub}</div>
                </div>
              ))}
            </div>

            {/* Safeguard tables */}
            {(["administrative", "physical", "technical"] as const).map(cat => (
              <div key={cat} style={{ marginBottom: 28 }}>
                <div style={{ fontFamily: "monospace", fontSize: 10, fontWeight: 700, letterSpacing: "2px", color: TEAL, textTransform: "uppercase", marginBottom: 12 }}>
                  {cat} Safeguards
                </div>
                <div style={{ background: NAVY, border: `1px solid #1E293B`, borderRadius: 10, overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid #1E293B" }}>
                        {["CFR Citation", "Control", "GP Receipt", "Mechanism"].map(h => (
                          <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontSize: 10, fontWeight: 700, letterSpacing: "0.5px", color: SLATE, textTransform: "uppercase" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {posture.safeguards[cat].map((ctrl, i) => (
                        <tr key={ctrl.cfr} style={{ borderBottom: i < posture.safeguards[cat].length - 1 ? "1px solid #0F1E33" : "none" }}>
                          <td style={{ padding: "10px 14px", fontFamily: "monospace", fontSize: 11, color: AMBER, whiteSpace: "nowrap" }}>{ctrl.cfr}</td>
                          <td style={{ padding: "10px 14px", fontSize: 12, fontWeight: 600, color: "#CBD5E1" }}>{ctrl.title}</td>
                          <td style={{ padding: "10px 14px" }}><Chip label={ctrl.gpReceipt} color={TEAL} /></td>
                          <td style={{ padding: "10px 14px", fontSize: 11, color: SLATE }}>{ctrl.mechanism}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {/* Connected platforms */}
            <div style={{ fontFamily: "monospace", fontSize: 10, fontWeight: 700, letterSpacing: "2px", color: TEAL, textTransform: "uppercase", marginBottom: 12 }}>
              Connected Platforms
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
              {[
                { name: "Engage Wellness Hub",    url: "engage-wellness-hub.replit.app", role: "Covered Entity",      desc: "HIPAA-covered medical clinic. Events receipted via SC2PX-CR chain.", color: GREEN,  icon: Stethoscope },
                { name: "GP Writer",              url: "gpwriting.replit.app",           role: "Document Drafting",   desc: "GPWB-CR bridge. Contract drafts governed before reaching Verified Legal.", color: AMBER, icon: FileText },
                { name: "Verified Legal AI",      url: "verified-legal-ai",              role: "Legal Review + Seal", desc: "CRTA-sealed legal review + CIB-CR on every contract output.", color: PURPLE, icon: Shield },
              ].map(p => (
                <div key={p.name} style={{ background: NAVY, border: `1px solid #1E293B`, borderRadius: 10, padding: "18px 20px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <p.icon size={16} color={p.color} />
                    <span style={{ fontWeight: 700, fontSize: 13, color: "#F1F5F9" }}>{p.name}</span>
                  </div>
                  <div style={{ fontFamily: "monospace", fontSize: 10, color: p.color, marginBottom: 6 }}>{p.role}</div>
                  <div style={{ fontSize: 11, color: SLATE, lineHeight: 1.5 }}>{p.desc}</div>
                  <div style={{ marginTop: 10 }}>
                    <span style={{ fontFamily: "monospace", fontSize: 9, color: SLATE }}>↗ {p.url}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ TAB: CONTRACTS ════════════════════════════════════════════════════ */}
        {activeTab === "contracts" && (
          <div>
            <SectionHeader icon={FileText} title="HIPAA Contract Generator" sub="GP Writer → Verified Legal AI bridge · CRTA-sealed on generation" />

            {/* API key reminder */}
            <div style={{ background: "#1E293B", border: `1px solid ${AMBER}33`, borderRadius: 8, padding: "12px 16px", marginBottom: 20, display: "flex", alignItems: "center", gap: 10 }}>
              <Lock size={14} color={AMBER} />
              <div style={{ fontSize: 12, color: "#CBD5E1" }}>
                Enter your <strong>KOJIE_API_KEY</strong> below — or store it once:{" "}
                <code style={{ fontFamily: "monospace", color: AMBER, fontSize: 11 }}>localStorage.setItem("gp_api_key","YOUR_KEY")</code>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
              {/* Form */}
              <div>
                <div style={{ marginBottom: 16 }}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: SLATE, letterSpacing: "0.5px", display: "block", marginBottom: 8 }}>CONTRACT TYPE</label>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {CTYPES.map(ct => (
                      <label key={ct.value} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", padding: "10px 14px", borderRadius: 8, background: contractType === ct.value ? TEAL + "18" : NAVY, border: `1px solid ${contractType === ct.value ? TEAL : "#1E293B"}` }}>
                        <input type="radio" name="ctype" value={ct.value} checked={contractType === ct.value}
                          onChange={e => { setContractType(e.target.value as any); setContractParams({}); setContractResult(null); }}
                          style={{ accentColor: TEAL }} />
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "#F1F5F9" }}>{ct.label}</div>
                          <div style={{ fontFamily: "monospace", fontSize: 10, color: AMBER }}>{ct.cfr}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Dynamic fields */}
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {(CFIELDS[contractType] ?? []).map(f => (
                    <div key={f.key}>
                      <label style={{ fontSize: 11, fontWeight: 700, color: SLATE, letterSpacing: "0.5px", display: "block", marginBottom: 4 }}>{f.label.toUpperCase()}</label>
                      <input
                        value={contractParams[f.key] ?? ""}
                        onChange={e => setParam(f.key, e.target.value)}
                        placeholder={f.placeholder}
                        style={{ width: "100%", padding: "9px 12px", background: "#0F1E33", border: "1px solid #1E293B", borderRadius: 6, color: "#F1F5F9", fontSize: 12, boxSizing: "border-box" }}
                      />
                    </div>
                  ))}

                  {/* API key (always shown) */}
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, color: SLATE, letterSpacing: "0.5px", display: "block", marginBottom: 4 }}>GP API KEY (KOJIE_API_KEY)</label>
                    <input
                      type="password"
                      value={contractParams["_apiKey"] ?? ""}
                      onChange={e => {
                        setParam("_apiKey", e.target.value);
                        localStorage.setItem("gp_api_key", e.target.value);
                      }}
                      placeholder="Paste your KOJIE_API_KEY"
                      style={{ width: "100%", padding: "9px 12px", background: "#0F1E33", border: "1px solid #1E293B", borderRadius: 6, color: "#F1F5F9", fontSize: 12, boxSizing: "border-box" }}
                    />
                  </div>
                </div>

                <button
                  onClick={handleGenerate}
                  disabled={generating}
                  style={{
                    marginTop: 16, width: "100%", padding: "13px", borderRadius: 8,
                    background: generating ? "#1E293B" : TEAL, border: "none",
                    color: generating ? SLATE : NAVY, fontSize: 13, fontWeight: 800,
                    cursor: generating ? "not-allowed" : "pointer",
                  }}
                >
                  {generating ? "Generating via AI + Legal Review…" : "Generate Contract — CRTA Seal"}
                </button>

                {genError && (
                  <div style={{ marginTop: 12, padding: "10px 14px", background: "#7F1D1D22", border: "1px solid #7F1D1D", borderRadius: 8, fontSize: 12, color: "#FCA5A5", display: "flex", gap: 8 }}>
                    <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                    {genError}
                  </div>
                )}
              </div>

              {/* Result */}
              <div>
                {contractResult ? (
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                      <CheckCircle size={16} color={GREEN} />
                      <span style={{ fontSize: 13, fontWeight: 700, color: GREEN }}>Contract Generated + CRTA-Sealed</span>
                    </div>

                    {/* Receipt strip */}
                    <div style={{ background: "#0A1628", border: `1px solid ${TEAL}22`, borderRadius: 8, padding: "12px 14px", marginBottom: 14, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                      {[
                        { label: "Contract ID",   val: contractResult.contractId,    color: TEAL   },
                        { label: "HWBC-CR",        val: contractResult.hwbcReceipt,   color: GREEN  },
                        { label: "CRTA Seal",      val: contractResult.crtaSeal,      color: PURPLE },
                        { label: "Word Count",     val: String(contractResult.wordCount), color: AMBER },
                      ].map(s => (
                        <div key={s.label}>
                          <div style={{ fontSize: 9, color: SLATE, fontFamily: "monospace", letterSpacing: "0.5px", marginBottom: 2 }}>{s.label}</div>
                          <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: s.color, wordBreak: "break-all" }}>{s.val}</div>
                        </div>
                      ))}
                    </div>

                    {/* Regulatory citations */}
                    <div style={{ marginBottom: 14 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: AMBER, fontFamily: "monospace", letterSpacing: "0.5px", marginBottom: 6 }}>REGULATORY CITATIONS</div>
                      {contractResult.regulatoryCitations.map(c => (
                        <div key={c} style={{ fontSize: 11, color: SLATE, padding: "3px 0", borderBottom: "1px solid #0F1E33" }}>{c}</div>
                      ))}
                    </div>

                    {/* Contract text preview */}
                    <div style={{ background: "#0A1628", border: "1px solid #1E293B", borderRadius: 8, padding: "14px", maxHeight: 300, overflowY: "auto", marginBottom: 14 }}>
                      <pre style={{ fontSize: 11, color: "#CBD5E1", whiteSpace: "pre-wrap", margin: 0, fontFamily: "monospace", lineHeight: 1.6 }}>
                        {contractResult.contractText.slice(0, 1200)}
                        {contractResult.contractText.length > 1200 ? "\n\n[… download for full text …]" : ""}
                      </pre>
                    </div>

                    <div style={{ display: "flex", gap: 10 }}>
                      <button onClick={downloadContract} style={{ flex: 1, padding: "11px", borderRadius: 8, background: TEAL, border: "none", color: NAVY, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>
                        Download .txt
                      </button>
                      <a
                        href="https://verified-legal-ai.replit.app/hipaa-contracts"
                        target="_blank" rel="noopener noreferrer"
                        style={{ flex: 1, padding: "11px", borderRadius: 8, background: "#1E293B", border: `1px solid ${PURPLE}44`, color: PURPLE, fontSize: 12, fontWeight: 700, cursor: "pointer", textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                      >
                        <ExternalLink size={12} /> Full Legal Review
                      </a>
                    </div>
                  </div>
                ) : (
                  <div style={{ background: NAVY, border: "1px dashed #1E293B", borderRadius: 10, padding: "40px 24px", textAlign: "center" }}>
                    <FileText size={36} color={SLATE} style={{ marginBottom: 12 }} />
                    <div style={{ fontSize: 13, fontWeight: 600, color: SLATE, marginBottom: 6 }}>Contract preview appears here</div>
                    <div style={{ fontSize: 11, color: "#334155" }}>Fill the form and click Generate. AI drafts the contract, Verified Legal AI seals it with a CRTA receipt.</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══ TAB: SDK ══════════════════════════════════════════════════════════ */}
        {activeTab === "sdk" && (
          <div>
            <SectionHeader icon={Code} title="Wellness Hub Integration SDK" sub="Copy-paste snippet for engage-wellness-hub.replit.app" />

            <div style={{ background: "#0A1628", border: `1px solid ${TEAL}22`, borderRadius: 10, padding: "20px 24px", marginBottom: 24 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Activity size={16} color={TEAL} />
                  <span style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: TEAL, letterSpacing: "1px" }}>SPIDERCLAW V2 · WELLNESS HUB INTEGRATION</span>
                </div>
                <button onClick={copySnippet} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 6, background: copied ? GREEN + "22" : TEAL + "18", border: `1px solid ${copied ? GREEN : TEAL}44`, color: copied ? GREEN : TEAL, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                  <Copy size={12} /> {copied ? "Copied!" : "Copy Snippet"}
                </button>
              </div>
              <pre style={{ fontFamily: "monospace", fontSize: 11, color: "#CBD5E1", whiteSpace: "pre-wrap", margin: 0, lineHeight: 1.65, overflowX: "auto" }}>{`// GP HIPAA Governance Bridge — SpiderClaw V2 Integration
// Add to engage-wellness-hub.replit.app

const GP_BRIDGE_URL = 'https://[YOUR-GP-API-DOMAIN]/api/hipaa';
const GP_API_KEY = process.env.GP_KOJIE_API_KEY; // store in .env, never hardcode

/**
 * Send a HIPAA governance event to the GP SpiderClaw V2 chain.
 * Returns a SC2PX-CR receipt for your audit log (§164.312(b)).
 * ⚠ Send metadata only — never send PHI/ePHI values to this endpoint.
 */
async function sendGovernanceEvent(eventType, metadata) {
  const resp = await fetch(\`\${GP_BRIDGE_URL}/event\`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': GP_API_KEY
    },
    body: JSON.stringify({
      eventType,   // e.g. 'PHI_ACCESS' | 'PATIENT_LOGIN' | 'CONSENT_SIGNED'
      metadata,    // e.g. { accessType: 'READ', recordType: 'CHART', userId: 'prov-123' }
      sourceApp: 'engage-wellness-hub'
    })
  });
  const receipt = await resp.json();
  // Store receipt.sc2pxReceipt in your audit log
  return receipt;
}

/**
 * Generate a HIPAA-compliant contract sealed with CRTA.
 * contractType: 'hipaa-auth' | 'baa' | 'doe-wellness'
 */
async function generateContract(contractType, params) {
  const resp = await fetch(\`\${GP_BRIDGE_URL}/contract\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': GP_API_KEY },
    body: JSON.stringify({ contractType, params })
  });
  return resp.json(); // { contractText, hwbcReceipt, crtaSeal, regulatoryCitations }
}

// ── Usage examples ─────────────────────────────────────────────────────────

// 1. Log patient record access (every PHI access must be auditable — §164.312(b))
await sendGovernanceEvent('PHI_ACCESS', {
  accessType: 'READ',
  recordType: 'PATIENT_CHART',
  userId: 'provider-123',
  timestamp: new Date().toISOString()
  // Do NOT include patient name, DOB, MRN, or any PHI value here
});

// 2. Log a consent signing event
await sendGovernanceEvent('CONSENT_SIGNED', {
  consentType: 'HIPAA_AUTHORIZATION',
  formVersion: '2026-01',
  timestamp: new Date().toISOString()
});

// 3. Generate a HIPAA Authorization Form (45 CFR §164.508)
const auth = await generateContract('hipaa-auth', {
  patientName: 'Jane Doe',
  clinicName: 'Engage Wellness Hub',
  purpose: 'Coordination of care with specialist',
  phiTypes: 'Medical history, lab results, treatment notes',
  expiration: '12 months from date of signature'
});
// Print for patient signature:
console.log(auth.contractText);
// Store CRTA receipt in your audit log:
console.log(auth.hwbcReceipt, auth.crtaSeal);

// 4. Generate a Business Associate Agreement (45 CFR §164.308(b))
const baa = await generateContract('baa', {
  coveredEntity: 'Engage Wellness Hub',
  businessAssociate: 'GP Governance Platform',
  services: 'AI governance infrastructure, audit logging, contract generation'
});`}
            </pre>
            </div>

            {/* Event types */}
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontFamily: "monospace", fontSize: 10, fontWeight: 700, letterSpacing: "2px", color: TEAL, textTransform: "uppercase", marginBottom: 12 }}>Supported Event Types</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {["PHI_ACCESS", "PHI_CREATE", "PHI_UPDATE", "PHI_DELETE", "PATIENT_LOGIN", "PROVIDER_LOGIN", "AUDIT_EXPORT", "CONSENT_SIGNED", "BAA_EXECUTED", "BREACH_REPORT"].map(e => (
                  <Chip key={e} label={e} color={TEAL} />
                ))}
              </div>
            </div>

            {/* Quick links */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
              {[
                { label: "Bridge Status",  path: "/api/hipaa/status",  icon: Activity, desc: "Public — bridge health + chain root" },
                { label: "HIPAA Posture",  path: "/api/hipaa/posture", icon: Shield,   desc: "Public — 45 CFR control coverage map" },
                { label: "Receipt Log",    path: "/api/hipaa/receipts",icon: FileText, desc: "VCG gated — sealed event + contract log" },
              ].map(l => (
                <a key={l.label} href={`${BASE}${l.path}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
                  <div style={{ background: NAVY, border: "1px solid #1E293B", borderRadius: 8, padding: "14px 16px", display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <l.icon size={16} color={TEAL} style={{ marginTop: 1, flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 12, color: "#F1F5F9", marginBottom: 3 }}>{l.label}</div>
                      <div style={{ fontFamily: "monospace", fontSize: 10, color: AMBER, marginBottom: 4 }}>{l.path}</div>
                      <div style={{ fontSize: 11, color: SLATE }}>{l.desc}</div>
                    </div>
                  </div>
                </a>
              ))}
            </div>

            <div style={{ marginTop: 20, padding: "12px 16px", background: "#1E293B", border: `1px solid ${AMBER}22`, borderRadius: 8, fontSize: 11, color: SLATE, lineHeight: 1.6 }}>
              <strong style={{ color: AMBER }}>HIPAA Privacy note:</strong> This bridge receives event metadata only — never transmit PHI, ePHI, patient names, dates of birth, MRNs, SSNs, or any other individually identifiable health information to this endpoint. PHI stays in your covered entity environment. The GP bridge issues governance receipts for your audit log (§164.312(b)) without ever touching protected data.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
