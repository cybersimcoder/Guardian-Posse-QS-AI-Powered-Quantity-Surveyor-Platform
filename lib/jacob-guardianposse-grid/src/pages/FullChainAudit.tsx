import { useState, useEffect, useRef, useCallback } from "react";
import { PageMeta } from '@/components/PageMeta';
import { ChainPageHero } from "@/components/ChainPageHero";
import { AuditLogExportModal } from "@/components/AuditLogExportModal";

// ─── Types ───────────────────────────────────────────────────────────────────

type LaneStatus = "nominal" | "fault-source" | "propagated";
interface Lane {
  code: string;
  label: string;
  receipts: string[];
  color: string; borderColor: string; textColor: string; badgeColor: string;
  status: LaneStatus;
  tag: string;
  shortTag: string;
  binding: string;
  bindingTag: string;
}

// ─── WebCrypto helper ─────────────────────────────────────────────────────────

async function hmacTag(key: CryptoKey, msg: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ─── Chain computation ────────────────────────────────────────────────────────

async function computeChain(key: CryptoKey, fault: boolean): Promise<Lane[]> {
  const ts = Date.now();

  // FAM-EG — Electrical Grid Telemetry
  const egData = fault
    ? `FAM-EG|FDI-ATTACK|freq=59.1Hz|lmp=287.50$/MWh|der=curtailed|fault=true|${ts}`
    : `FAM-EG|nominal|freq=60.0Hz|lmp=42.30$/MWh|der=stable|fault=false|${ts}`;
  const egTag = await hmacTag(key, egData);

  // FAM-HW — Hardware Supply Chain (binds FAM-EG)
  const hwData = `FAM-HW|SN-DC1-R16-U12|mfr=Celestica|fw=a1b2c3d4|seal=intact|tpm=valid|${egTag}|${ts}`;
  const hwTag = await hmacTag(key, hwData);

  // FAM-DC — Data Center (binds FAM-HW)
  const dcData = `FAM-DC|pue=1.42|temp=18.5C|carbon=12.3tCO2e|cap=0.78|rack=RACK-16|${hwTag}|${ts}`;
  const dcTag = await hmacTag(key, dcData);

  // FAM-PHY — Physical Security (binds FAM-DC)
  const phyData = fault
    ? `FAM-PHY|ZONE-A3|badge=B-7731|tailgate=DETECTED|ir-count=2|vid=intact|${dcTag}|${ts}`
    : `FAM-PHY|ZONE-A3|badge=B-7731|tailgate=clear|ir-count=1|vid=intact|${dcTag}|${ts}`;
  const phyTag = await hmacTag(key, phyData);

  // FAM-CC — Change Control (binds FAM-DC + FAM-PHY)
  const ccData = `FAM-CC|CHG-20000|risk=significant|cab=3-signers|loto=electrical|pcf=VERIFIED|${dcTag}|${phyTag}|${ts}`;
  const ccTag = await hmacTag(key, ccData);

  // FAM-IRM — Incident Response (binds FAM-CC)
  const irmData = `FAM-IRM|INC-00042|sev=P2|mttd=8min|rto=45min|rca=config-drift|rcv=verified|cmdb=updated|${ccTag}|${ts}`;
  const irmTag = await hmacTag(key, irmData);

  // FAM-AG — AI Governance = CHAIN ROOT (binds FAM-IRM)
  const agData = `FAM-AG|model=pcm-v2.1.0|bias=pass|inf=consequential|pcm-crta=live|mgt=APPROVED|eu-ai-act|nist-ai-rmf|${irmTag}|${ts}`;
  const agTag  = await hmacTag(key, agData);

  const status = (code: string): LaneStatus =>
    !fault ? "nominal" :
    code === "FAM-EG" || code === "FAM-PHY" ? "fault-source" : "propagated";

  return [
    {
      code: "FAM-EG", label: "Electrical Grid Telemetry",
      receipts: ["FDI-CR", "CAS-CR", "DER-CR", "LMP-CR"],
      color: "rgba(59,130,246,0.08)", borderColor: "rgba(59,130,246,0.5)",
      textColor: "#93c5fd", badgeColor: "rgba(59,130,246,0.25)",
      status: status("FAM-EG"), tag: egTag, shortTag: egTag.slice(0,10),
      binding: "Grid state root — no upstream dependency",
      bindingTag: "ORIGIN",
    },
    {
      code: "FAM-HW", label: "Hardware Supply Chain",
      receipts: ["PVN-CR", "FWH-CR", "SEL-CR", "ACR-CR"],
      color: "rgba(168,85,247,0.08)", borderColor: "rgba(168,85,247,0.5)",
      textColor: "#c4b5fd", badgeColor: "rgba(168,85,247,0.25)",
      status: status("FAM-HW"), tag: hwTag, shortTag: hwTag.slice(0,10),
      binding: "Binds ← FAM-EG LMP-CR",
      bindingTag: egTag.slice(0,8),
    },
    {
      code: "FAM-DC", label: "Data Center Operations",
      receipts: ["PUE-CR", "THM-CR", "CAR-CR", "CAP-CR"],
      color: "rgba(6,182,212,0.08)", borderColor: "rgba(6,182,212,0.5)",
      textColor: "#67e8f9", badgeColor: "rgba(6,182,212,0.25)",
      status: status("FAM-DC"), tag: dcTag, shortTag: dcTag.slice(0,10),
      binding: "Binds ← FAM-HW ACR-CR",
      bindingTag: hwTag.slice(0,8),
    },
    {
      code: "FAM-PHY", label: "Physical Security & Access",
      receipts: ["BAD-CR", "VID-CR", "ESC-CR", "PIR-CR"],
      color: "rgba(234,179,8,0.08)", borderColor: "rgba(234,179,8,0.5)",
      textColor: "#fde047", badgeColor: "rgba(234,179,8,0.25)",
      status: status("FAM-PHY"), tag: phyTag, shortTag: phyTag.slice(0,10),
      binding: "Binds ← FAM-DC CAP-CR",
      bindingTag: dcTag.slice(0,8),
    },
    {
      code: "FAM-CC", label: "Change Control & Work Permits",
      receipts: ["CRQ-CR", "AWP-CR", "WEX-CR", "PCF-CR"],
      color: "rgba(249,115,22,0.08)", borderColor: "rgba(249,115,22,0.5)",
      textColor: "#fdba74", badgeColor: "rgba(249,115,22,0.25)",
      status: status("FAM-CC"), tag: ccTag, shortTag: ccTag.slice(0,10),
      binding: "Binds ← FAM-DC CAP-CR + FAM-PHY PIR-CR",
      bindingTag: phyTag.slice(0,8),
    },
    {
      code: "FAM-IRM", label: "Incident Response & Recovery",
      receipts: ["DET-CR", "CNT-CR", "RCA-CR", "RCV-CR"],
      color: "rgba(239,68,68,0.08)", borderColor: "rgba(239,68,68,0.5)",
      textColor: "#fca5a5", badgeColor: "rgba(239,68,68,0.25)",
      status: status("FAM-IRM"), tag: irmTag, shortTag: irmTag.slice(0,10),
      binding: "Binds ← FAM-CC PCF-CR",
      bindingTag: ccTag.slice(0,8),
    },
    {
      code: "FAM-AG", label: "AI Model Governance",
      receipts: ["MVR-CR", "TDP-CR", "INF-CR", "MGT-CR"],
      color: "rgba(16,185,129,0.08)", borderColor: "rgba(16,185,129,0.5)",
      textColor: "#6ee7b7", badgeColor: "rgba(16,185,129,0.25)",
      status: status("FAM-AG"), tag: agTag, shortTag: agTag.slice(0,10),
      binding: "Binds ← FAM-IRM RCV-CR · CHAIN ROOT",
      bindingTag: irmTag.slice(0,8),
    },
  ];
}

// ─── Compliance coverage data ─────────────────────────────────────────────────

const COMPLIANCE = [
  {
    framework: "SOC 2 Type II",
    icon: "⚖",
    color: "#67e8f9",
    items: [
      { control: "CC6.1 – Asset register", family: "FAM-HW ACR-CR" },
      { control: "CC6.4 – Physical access", family: "FAM-PHY BAD/VID/ESC" },
      { control: "CC7.3 – Incident detection", family: "FAM-IRM DET-CR" },
      { control: "CC7.5 – Recovery actions", family: "FAM-IRM RCA/RCV" },
      { control: "CC9.2 – Vendor management", family: "FAM-HW PVN/FWH" },
      { control: "A1.2 – Availability SLA", family: "FAM-IRM RCV-CR" },
      { control: "PI1.5 – Inference logging", family: "FAM-AG INF-CR" },
    ],
  },
  {
    framework: "NIST AI RMF",
    icon: "🧮",
    color: "#c4b5fd",
    items: [
      { control: "GOVERN 1.2 – Model versioning", family: "FAM-AG MVR-CR" },
      { control: "MAP 2.1 – Training data provenance", family: "FAM-AG TDP-CR" },
      { control: "MEASURE 1.3 – Inference audit", family: "FAM-AG INF-CR" },
      { control: "MANAGE 1.3 – Incident response", family: "FAM-IRM chain" },
      { control: "GOVERN 6.1 – Governance sign-off", family: "FAM-AG MGT-CR" },
    ],
  },
  {
    framework: "SEC Climate Disclosure",
    icon: "🌍",
    color: "#86efac",
    items: [
      { control: "Scope 2 electricity (kWh)", family: "FAM-EG LMP-CR" },
      { control: "Scope 2 carbon (tCO₂e)", family: "FAM-DC CAR-CR" },
      { control: "PUE efficiency metric", family: "FAM-DC PUE-CR" },
      { control: "Extreme weather resilience", family: "FAM-EG FDI-CR" },
      { control: "AI model energy disclosure", family: "FAM-AG MVR-CR" },
    ],
  },
  {
    framework: "EU AI Act",
    icon: "🇪🇺",
    color: "#fde047",
    items: [
      { control: "Art. 10 – Training data governance", family: "FAM-AG TDP-CR" },
      { control: "Art. 12 – Logging & monitoring", family: "FAM-AG INF-CR" },
      { control: "Art. 13 – Transparency", family: "FAM-AG MVR-CR" },
      { control: "Art. 17 – Post-market surveillance", family: "FAM-IRM chain" },
      { control: "Art. 9 – Risk management system", family: "FAM-AG MGT-CR" },
    ],
  },
];

// ─── Component ────────────────────────────────────────────────────────────────

export default function FullChainAudit() {
  const [lanes, setLanes] = useState<Lane[]>([]);
  const [chainRoot, setChainRoot] = useState("");
  const [fault, setFault] = useState(false);
  const [faultCountdown, setFaultCountdown] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const keyRef = useRef<CryptoKey | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const faultTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runChain = useCallback(async () => {
    if (!keyRef.current) return;
    const result = await computeChain(keyRef.current, fault);
    setLanes(result);
    setChainRoot(result[result.length - 1].tag.slice(0, 16));
  }, [fault]);

  useEffect(() => {
    crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"])
      .then(k => { keyRef.current = k; runChain(); });
  }, []);

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(runChain, 2200);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [runChain]);

  // Fault countdown
  useEffect(() => {
    if (!fault) return;
    let c = 14;
    setFaultCountdown(c);
    const iv = setInterval(() => { c--; setFaultCountdown(c); if (c <= 0) clearInterval(iv); }, 1000);
    faultTimerRef.current = setTimeout(() => { setFault(false); setFaultCountdown(0); }, 14000);
    return () => { clearInterval(iv); if (faultTimerRef.current) clearTimeout(faultTimerRef.current); };
  }, [fault]);

  const injectFault = () => {
    if (fault) return;
    setFault(true);
  };

  const statusPill = (status: LaneStatus) => {
    if (status === "nominal") return <span style={{ background: "rgba(16,185,129,0.2)", color: "#6ee7b7", border: "1px solid rgba(16,185,129,0.4)", borderRadius: 4, padding: "1px 8px", fontSize: 10, fontFamily: "monospace", letterSpacing: 1 }}>NOMINAL</span>;
    if (status === "fault-source") return <span style={{ background: "rgba(239,68,68,0.2)", color: "#fca5a5", border: "1px solid rgba(239,68,68,0.5)", borderRadius: 4, padding: "1px 8px", fontSize: 10, fontFamily: "monospace", letterSpacing: 1 }}>⚠ FAULT SOURCE</span>;
    return <span style={{ background: "rgba(251,191,36,0.2)", color: "#fde047", border: "1px solid rgba(251,191,36,0.4)", borderRadius: 4, padding: "1px 8px", fontSize: 10, fontFamily: "monospace", letterSpacing: 1 }}>↑ PROPAGATED</span>;
  };

  return (
    <div style={{ background: "#030712", minHeight: "100vh", color: "#f1f5f9", fontFamily: "'JetBrains Mono', 'Fira Code', monospace" }}>
      <PageMeta
        title="Full-Chain Audit — Live AI Governance Chain | Guardian Posse™"
        description="Guardian Posse Full-Chain Audit: live 8-layer AI governance evidence chain with fault injection, propagation simulation, and per-lane CRTA receipts. FAM-CC/PHY/IRM/HW/AG: GP-#345–#360, PCM-CCXXXII–CCXLVII."
        path="/full-chain-audit"
      />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <ChainPageHero
        title="Full Chain Audit — Grid Electrons to AI Inference"
        accentWord="Grid Electrons to AI Inference"
        subtitle="Single tamper-evident WebCrypto HMAC-SHA-256 chain spanning seven evidence families. Terminal receipt MGT-CR is the chain root — from this one tag, SOC 2 Type II, NIST AI RMF, and SEC climate disclosure packages each derive independently."
        family="FAM-CC · FAM-PHY · FAM-IRM · FAM-HW · FAM-AG"
        gp="GP-#345–#360"
        pcm="PCM-CCXXXII–CCXLVII"
        status="LIVE"
        statusColor="green"
        accent="emerald"
        tags={["WebCrypto HMAC-SHA-256", "7 Evidence Families", "28 Receipt Types", "MGT-CR Chain Root", "SOC 2 Type II", "NIST AI RMF", "SEC Climate Disclosure"]}
      >
        <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 6, padding: "8px 16px" }}>
            <div style={{ fontSize: 9, letterSpacing: 2, color: "#D8E8F4", marginBottom: 4 }}>CHAIN ROOT (MGT-CR)</div>
            <div style={{ fontSize: 14, color: "#6ee7b7", letterSpacing: 2, fontFamily: "monospace" }}>
              {chainRoot ? `${chainRoot}…` : "computing…"}
            </div>
          </div>
          {/* Export audit logs button */}
          <button
            onClick={() => setExportOpen(true)}
            style={{
              background: "rgba(99,102,241,0.1)",
              border: "1px solid rgba(99,102,241,0.35)",
              color: "#a5b4fc",
              borderRadius: 6, padding: "8px 18px", cursor: "pointer",
              fontSize: 12, letterSpacing: 1, fontFamily: "monospace", transition: "all 0.2s",
            }}
          >
            ↓ EXPORT AUDIT LOGS
          </button>
          <button
            onClick={injectFault}
            disabled={fault}
            style={{
              background: fault ? "rgba(239,68,68,0.15)" : "rgba(239,68,68,0.1)",
              border: `1px solid ${fault ? "rgba(239,68,68,0.6)" : "rgba(239,68,68,0.35)"}`,
              color: fault ? "#fca5a5" : "#f87171",
              borderRadius: 6, padding: "8px 18px", cursor: fault ? "default" : "pointer",
              fontSize: 12, letterSpacing: 1, fontFamily: "monospace", transition: "all 0.2s",
            }}
          >
            {fault ? `⚠ FDI ATTACK ACTIVE — ${faultCountdown}s` : "⚠ INJECT GLOBAL FDI ATTACK"}
          </button>
          {fault && (
            <span style={{ fontSize: 11, color: "#f87171" }}>
              Grid frequency fault propagating through all 7 families →
            </span>
          )}
        </div>
      </ChainPageHero>

      {/* ── Chain Spine ───────────────────────────────────────────────────── */}
      <div style={{ padding: "32px 48px", maxWidth: 1400 }}>
        <div style={{ fontSize: 10, letterSpacing: 3, color: "#D8E8F4", marginBottom: 20 }}>
          CHAIN SPINE — SEVEN FAMILIES · 28 RECEIPT TYPES · SINGLE CHAIN ROOT
        </div>

        {lanes.map((lane, i) => (
          <div key={lane.code}>
            {/* Binding arrow between families */}
            {i > 0 && (
              <div style={{ display: "flex", alignItems: "center", paddingLeft: 20, margin: "6px 0", gap: 10 }}>
                <div style={{ color: "#D8E8F4", fontSize: 18 }}>↓</div>
                <div style={{ fontSize: 10, color: "#BDD0E5", fontFamily: "monospace" }}>
                  binds upstream tag:{" "}
                  <span style={{ color: lane.status === "propagated" || lane.status === "fault-source" ? "#f87171" : "#64748b" }}>
                    {lane.bindingTag}…
                  </span>
                </div>
              </div>
            )}

            {/* Family lane card */}
            <div style={{
              background: lane.status !== "nominal" ? "rgba(239,68,68,0.04)" : lane.color,
              border: `1px solid ${lane.status !== "nominal" ? "rgba(239,68,68,0.4)" : lane.borderColor}`,
              borderRadius: 8, padding: "14px 20px",
              transition: "all 0.4s ease",
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                {/* Left: family info */}
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <span style={{
                    background: lane.status !== "nominal" ? "rgba(239,68,68,0.25)" : lane.badgeColor,
                    color: lane.status !== "nominal" ? "#fca5a5" : lane.textColor,
                    border: `1px solid ${lane.status !== "nominal" ? "rgba(239,68,68,0.5)" : lane.borderColor}`,
                    borderRadius: 4, padding: "2px 8px", fontSize: 10, letterSpacing: 2, fontWeight: 700,
                    transition: "all 0.4s",
                  }}>
                    {lane.code}
                  </span>
                  <span style={{ fontSize: 13, color: "#d1d5db", fontWeight: 500 }}>{lane.label}</span>
                  {statusPill(lane.status)}
                </div>

                {/* Right: tag */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 9, color: "#D8E8F4", letterSpacing: 1 }}>TERMINAL TAG</span>
                  <span style={{
                    fontFamily: "monospace", fontSize: 12, letterSpacing: 1,
                    color: lane.status !== "nominal" ? "#fca5a5" : lane.textColor,
                    transition: "color 0.4s",
                  }}>
                    {lane.shortTag}…
                  </span>
                </div>
              </div>

              {/* Receipt types row */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                {lane.receipts.map((r, ri) => (
                  <span key={r} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{
                      background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                      borderRadius: 3, padding: "2px 7px", fontSize: 10, color: "#D8E8F4", letterSpacing: 1,
                    }}>{r}</span>
                    {ri < lane.receipts.length - 1 && <span style={{ color: "#BDD0E5", fontSize: 10 }}>→</span>}
                  </span>
                ))}
                <span style={{ marginLeft: "auto", fontSize: 10, color: "#BDD0E5" }}>{lane.binding}</span>
              </div>
            </div>
          </div>
        ))}

        {/* Chain root closure */}
        {lanes.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", paddingLeft: 20, margin: "6px 0 0", gap: 10 }}>
            <div style={{ color: "#6ee7b7", fontSize: 18 }}>⬡</div>
            <div style={{ fontSize: 11, color: "#6ee7b7", letterSpacing: 1 }}>
              CHAIN ROOT = MGT-CR.tag · SOC 2 + NIST AI RMF + SEC Climate Disclosure derive from this single tag
            </div>
          </div>
        )}
      </div>

      {/* ── Compliance Coverage ───────────────────────────────────────────── */}
      <div style={{ padding: "0 48px 40px" }}>
        <div style={{ fontSize: 10, letterSpacing: 3, color: "#D8E8F4", marginBottom: 20 }}>
          REGULATORY COVERAGE — CONTROLS SATISFIED BY CHAIN ROOT
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
          {COMPLIANCE.map(fw => (
            <div key={fw.framework} style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 8, padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <span style={{ fontSize: 16 }}>{fw.icon}</span>
                <span style={{ fontSize: 11, color: fw.color, fontWeight: 700, letterSpacing: 1 }}>{fw.framework}</span>
              </div>
              {fw.items.map(item => (
                <div key={item.control} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6, gap: 8 }}>
                  <span style={{ fontSize: 10, color: "#D8E8F4", flex: 1 }}>{item.control}</span>
                  <span style={{ fontSize: 9, color: "#BDD0E5", whiteSpace: "nowrap", fontFamily: "monospace" }}>{item.family}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ── Portfolio Summary ─────────────────────────────────────────────── */}
      <div style={{ padding: "0 48px 48px", borderTop: "1px solid rgba(255,255,255,0.04)", paddingTop: 32 }}>
        <div style={{ fontSize: 10, letterSpacing: 3, color: "#D8E8F4", marginBottom: 16 }}>
          FULL CHAIN AUDIT PORTFOLIO — GP-#333 THROUGH GP-#360
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
          {[
            { range: "GP-#333–#336", fam: "FAM-EG", name: "Electrical Grid", receipts: "FDI·CAS·DER·LMP", color: "#93c5fd" },
            { range: "GP-#337–#340", fam: "FAM-DC", name: "Data Center Ops", receipts: "PUE·THM·CAR·CAP", color: "#67e8f9" },
            { range: "GP-#341–#344", fam: "FAM-CC", name: "Change Control", receipts: "CRQ·AWP·WEX·PCF", color: "#fdba74" },
            { range: "GP-#345–#348", fam: "FAM-PHY", name: "Physical Security", receipts: "BAD·VID·ESC·PIR", color: "#fde047" },
            { range: "GP-#349–#352", fam: "FAM-IRM", name: "Incident Response", receipts: "DET·CNT·RCA·RCV", color: "#fca5a5" },
            { range: "GP-#353–#356", fam: "FAM-HW", name: "Hardware Supply Chain", receipts: "PVN·FWH·SEL·ACR", color: "#c4b5fd" },
            { range: "GP-#357–#360", fam: "FAM-AG", name: "AI Governance", receipts: "MVR·TDP·INF·MGT", color: "#6ee7b7" },
          ].map(row => (
            <div key={row.fam} style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)", borderRadius: 6, padding: "10px 12px" }}>
              <div style={{ fontSize: 9, color: "#D8E8F4", marginBottom: 4, letterSpacing: 1 }}>{row.range}</div>
              <div style={{ fontSize: 11, color: row.color, fontWeight: 700, marginBottom: 2 }}>{row.fam}</div>
              <div style={{ fontSize: 11, color: "#cbd5e1", marginBottom: 6 }}>{row.name}</div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {row.receipts.split("·").map(r => (
                  <span key={r} style={{ fontSize: 9, color: "#D8E8F4", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 3, padding: "1px 5px" }}>{r}-CR</span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 20, padding: "12px 16px", background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 6 }}>
          <div style={{ fontSize: 10, color: "#D8E8F4", marginBottom: 4 }}>TOPOLOGY NOTE</div>
          <div style={{ fontSize: 11, color: "#D8E8F4", lineHeight: 1.6 }}>
            Chain runs FAM-EG → FAM-HW → FAM-DC → FAM-PHY → FAM-CC → FAM-IRM → FAM-AG.
            FAM-EG terminal (LMP-CR) anchors FAM-HW; FAM-HW terminal (ACR-CR) anchors FAM-DC;
            FAM-DC terminal (CAP-CR) anchors FAM-PHY and FAM-CC; FAM-CC terminal (PCF-CR) anchors FAM-IRM;
            FAM-IRM terminal (RCV-CR) anchors FAM-AG. Terminal MGT-CR = chain root.
            An FDI attack on the grid propagates through all seven families simultaneously —
            the chain root changes, invalidating all downstream compliance packages.
            Individual chain detail pages: <a href="/electrical-grid-chain" style={{ color: "#6ee7b7" }}>FAM-EG</a> ·{" "}
            <a href="/data-center-chain" style={{ color: "#67e8f9" }}>FAM-DC</a> ·{" "}
            <a href="/change-control-chain" style={{ color: "#fdba74" }}>FAM-CC</a>
          </div>
        </div>

        {/* ── Nucleus Bridge Layer ─────────────────────────────────────────── */}
        <div style={{ marginTop: 24, padding: "16px", background: "rgba(167,139,250,0.04)", border: "1px solid rgba(167,139,250,0.18)", borderRadius: 8 }}>
          <div style={{ fontSize: 10, color: "#a78bfa", letterSpacing: 3, marginBottom: 12 }}>
            NUCLEUS BRIDGE LAYER — 7-FAMILY CHAIN ROLLS UP INTO (GP-#465–#504)
          </div>
          <div style={{ fontSize: 10, color: "#D8E8F4", lineHeight: 1.7, marginBottom: 14 }}>
            The seven-family chain above is the primary evidence input to five Nucleus bridge families.
            Each bridge family seals a governance abstraction across the raw chain — producing a single
            durable receipt code that covers its domain's AU, CM, and IR posture. All five bridge receipts
            chain under <span style={{ color: "#a78bfa", fontWeight: 700 }}>FAM-XD · XDSD-CR</span> (GP-#504),
            the Cross-Domain Sovereignty annual submission root.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10, marginBottom: 12 }}>
            {[
              { code: "FAM-FC1", receipt: "FCGR-CR", gp: "GP-#465–#468", color: "#67e8f9",
                input: "FAM-EG/HW/DC → core grid audit trail",
                note: "Seals the primary 7-family chain root as an AU-domain CMMC L2 full-chain-audit record." },
              { code: "FAM-FC2", receipt: "DCGR-CR", gp: "GP-#469–#472", color: "#93c5fd",
                input: "FAM-DC/PHY → DC + physical chain",
                note: "Seals the data-center and physical-security sub-chain as a separate verifiable audit record." },
              { code: "FAM-CC2", receipt: "CCGR-CR", gp: "GP-#473–#476", color: "#fdba74",
                input: "FAM-CC → change control chain",
                note: "Every CHG-20000 cabinet authorization, LOTO event, and PCF seal is a CCGR-CR change-control receipt." },
              { code: "FAM-IRM2", receipt: "IMGR-CR", gp: "GP-#477–#480", color: "#fca5a5",
                input: "FAM-IRM → incident chain",
                note: "FDI detection, P2 incident lifecycle, MTTD/RTO metrics, and RCA-verified recovery all feed IMGR-CR." },
              { code: "FAM-AG2", receipt: "AGGR-CR", gp: "GP-#481–#484", color: "#6ee7b7",
                input: "FAM-AG → AI governance chain root",
                note: "The MGT-CR AI governance root seals model version, bias result, and EU AI Act + NIST AI RMF alignment into AGGR-CR." },
            ].map(b => (
              <div key={b.code} style={{ background: "rgba(255,255,255,0.02)", border: `1px solid rgba(255,255,255,0.07)`, borderRadius: 6, padding: "10px 12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: b.color, fontWeight: 700 }}>{b.code}</span>
                  <span style={{ fontSize: 9, color: "#D8E8F4", fontFamily: "monospace" }}>{b.gp}</span>
                </div>
                <div style={{ fontSize: 10, color: "#cbd5e1", marginBottom: 3 }}>
                  root receipt: <span style={{ color: b.color, fontWeight: 600 }}>{b.receipt}</span>
                </div>
                <div style={{ fontSize: 9, color: "#D8E8F4", marginBottom: 5 }}>input: {b.input}</div>
                <div style={{ fontSize: 9, color: "#D8E8F4", lineHeight: 1.5 }}>{b.note}</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 10, color: "#D8E8F4", borderTop: "1px solid rgba(167,139,250,0.12)", paddingTop: 10, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <span>Bridge families chain under <span style={{ color: "#a78bfa" }}>FAM-XD · XDSD-CR (GP-#504)</span> — the Cross-Domain Sovereignty annual submission root (Drone + Maritime + VR + ISR + Full Chain).</span>
            <a href="/governance-spine" style={{ color: "#a78bfa", fontWeight: 700, fontSize: 10 }}>Governance Spine →</a>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
      `}</style>

      <AuditLogExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  );
}
