/**
 * IEC 62443 Security Level (SL) Gap Assessor
 *
 * Regulatory basis:
 *   IEC 62443-3-3:2013   — System Security Requirements and Security Levels (7 FRs)
 *   IEC 62443-2-1:2010   — Establishing an IACS Security Management System
 *   IEC 62443-3-2:2020   — Zone and conduit model, Target SL assignment
 *   IEC 62443-4-2:2019   — Component security levels (for device-level SL)
 *   NIST SP 800-82 Rev 3 — OT profile maps to IEC 62443 SLs
 *   10 CFR 73.54          — NRC: CDAs must achieve and maintain security capabilities
 *   NRC RG 5.71           — Cyber Security Programs for NPPs — IEC 62443 alignment
 *
 * Scoring math:
 *   Security Level (SL) 0–4 per Foundational Requirement (FR) per Zone
 *   SL 1 = Low consequence, opportunistic threat; SL 4 = State-sponsored, sophisticated
 *   Gap (per FR) = Target SL − Achieved SL  (clamped to 0 if negative)
 *   Zone SL = min(SL across all 7 FRs)     (weakest link determines zone SL)
 *   Priority Index = Gap × Consequence (1–5 user-defined) × FR criticality weight
 *   Risk score = Σ(Priority Index) / Σ(max Priority Index) × 100
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { Shield, ShieldAlert, ChevronDown, Copy, Plus, Trash2, AlertTriangle } from "lucide-react";

const BASE = import.meta.env.BASE_URL as string;

// ── 7 Foundational Requirements — IEC 62443-3-3 §6 ──────────────────────────
const FRS = [
  {
    id: "FR1", name: "Identification & Authentication Control (IAC)",
    desc: "Identifying and authenticating all users, software processes, and devices before allowing access to the system.",
    critWeight: 1.5,
    sls: [
      "SL 1: Support for human user identification and authentication with passwords.",
      "SL 2: Unique user identification; multi-factor authentication for high-privilege accounts; account lockout.",
      "SL 3: MFA required for all users; PKI-based authentication; hardware token support; automated session management.",
      "SL 4: Strongest authentication — hardware security module (HSM), biometric, PKI for all entities including devices.",
    ],
  },
  {
    id: "FR2", name: "Use Control (UC)",
    desc: "Enforcing the assigned privileges of authenticated users — what they can read, write, execute, and which systems they can access.",
    critWeight: 1.5,
    sls: [
      "SL 1: Least privilege enforced at user level; basic role-based access control.",
      "SL 2: RBAC with separation of duties; privileged account monitoring; use logs retained.",
      "SL 3: Enforced workflow for privileged access; all use actions auditable; automated policy enforcement.",
      "SL 4: Dynamic least privilege; all use-control events logged and integrity protected.",
    ],
  },
  {
    id: "FR3", name: "System Integrity (SI)",
    desc: "Ensuring the integrity of the IACS in a manner appropriate to the risk, including protection from unauthorized change.",
    critWeight: 1.4,
    sls: [
      "SL 1: Malware protection; basic host-based integrity (file integrity monitoring if feasible).",
      "SL 2: Application whitelisting; signed software; automated patch management for known vulnerabilities.",
      "SL 3: Runtime integrity verification; code signing enforcement; tamper-evident hardware sealing.",
      "SL 4: Hardware Root of Trust (HRoT); secure boot; continuous runtime attestation.",
    ],
  },
  {
    id: "FR4", name: "Data Confidentiality (DC)",
    desc: "Ensuring the confidentiality of information on data links and in data repositories to the degree necessary.",
    critWeight: 1.2,
    sls: [
      "SL 1: Network segmentation prevents unauthorized access to sensitive data flows.",
      "SL 2: Encrypted communication on exposed network segments; encrypted storage for sensitive data.",
      "SL 3: All IACS communication encrypted (TLS 1.2+); key management process; DLP controls.",
      "SL 4: End-to-end encryption with hardware-enforced key management; data classification enforced.",
    ],
  },
  {
    id: "FR5", name: "Restricted Data Flow (RDF)",
    desc: "Restricting the flow of information to only what is required to carry out the required function — zone/conduit model.",
    critWeight: 1.3,
    sls: [
      "SL 1: DMZ between IT and OT; basic firewall rules limiting inter-zone traffic.",
      "SL 2: Defined conduits with firewall rules per IEC 62443-3-2; unidirectional gateways for critical data.",
      "SL 3: Application-aware firewalls; deep packet inspection on OT protocols; all conduits documented and reviewed.",
      "SL 4: Data diodes on all safety-critical boundaries; zero-trust data flow enforcement.",
    ],
  },
  {
    id: "FR6", name: "Timely Response to Events (TRE)",
    desc: "Responding to security violations by notifying the proper authority, reporting needed evidence of the violation, and taking timely corrective action.",
    critWeight: 1.2,
    sls: [
      "SL 1: Logging of security events; manual log review process; incident escalation path defined.",
      "SL 2: SIEM or equivalent; automated alerting on defined event types; documented response procedures.",
      "SL 3: 24/7 monitoring; automated response playbooks; mean-time-to-detect (MTTD) tracked and reported.",
      "SL 4: Automated containment; real-time forensic capture; OT-aware SOAR integration.",
    ],
  },
  {
    id: "FR7", name: "Resource Availability (RA)",
    desc: "Ensuring the availability of the IACS against denial of service attacks and other attacks that could compromise or deny the availability.",
    critWeight: 1.3,
    sls: [
      "SL 1: Redundant power; manual backup procedures; basic DDoS awareness.",
      "SL 2: N+1 redundancy on critical components; load testing; disaster recovery plan tested annually.",
      "SL 3: N+2 redundancy on safety-critical systems; automatic failover; RTO/RPO defined and tested.",
      "SL 4: Geographically redundant systems; zero-downtime failover; continuous availability monitoring.",
    ],
  },
];

interface Zone {
  id: string;
  name: string;
  consequence: number; // 1-5
  description: string;
  frScores: { frId: string; targetSL: number; achievedSL: number }[];
}

let _zoneId = 1;
function newZone(): Zone {
  return {
    id: `zone-${_zoneId++}`,
    name: "Zone 1 — Control Network",
    consequence: 3,
    description: "e.g., DCS/PLC zone, Safety Instrumented System zone",
    frScores: FRS.map(fr => ({ frId: fr.id, targetSL: 2, achievedSL: 1 })),
  };
}

export default function Iec62443SlAssessor() {
  const [zones, setZones] = useState<Zone[]>([newZone()]);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [expandedZone, setExpandedZone] = useState<string>(zones[0].id);

  function addZone() {
    const z = newZone();
    setZones(prev => [...prev, z]);
    setExpandedZone(z.id);
  }
  function removeZone(id: string) {
    setZones(prev => prev.filter(z => z.id !== id));
  }
  function updateZoneField(id: string, field: keyof Zone, val: unknown) {
    setZones(prev => prev.map(z => z.id === id ? { ...z, [field]: val } : z));
    trackCalcUse("iec62443-sl-assessor");
  }
  function updateFrScore(zoneId: string, frId: string, field: "targetSL" | "achievedSL", val: number) {
    setZones(prev => prev.map(z => z.id === zoneId ? {
      ...z,
      frScores: z.frScores.map(fr => fr.frId === frId ? { ...fr, [field]: val } : fr),
    } : z));
    trackCalcUse("iec62443-sl-assessor");
  }

  const zoneResults = useMemo(() => zones.map(zone => {
    const frDetails = FRS.map(fr => {
      const s = zone.frScores.find(f => f.frId === fr.id) ?? { targetSL: 2, achievedSL: 1 };
      const gap = Math.max(0, s.targetSL - s.achievedSL);
      const priorityIndex = gap * zone.consequence * fr.critWeight;
      return { fr, targetSL: s.targetSL, achievedSL: s.achievedSL, gap, priorityIndex };
    });
    const zoneSL = Math.min(...frDetails.map(f => f.achievedSL));
    const zoneTargetSL = Math.min(...frDetails.map(f => f.targetSL));
    const totalPriority = frDetails.reduce((s, f) => s + f.priorityIndex, 0);
    const maxPriority = frDetails.reduce((s, f) => s + 4 * zone.consequence * f.fr.critWeight, 0);
    const compliancePct = maxPriority > 0 ? (1 - totalPriority / maxPriority) * 100 : 100;
    const topGaps = [...frDetails].sort((a, b) => b.priorityIndex - a.priorityIndex);
    return { zone, frDetails, zoneSL, zoneTargetSL, totalPriority, compliancePct, topGaps };
  }), [zones]);

  function slColor(sl: number) {
    if (sl >= 4) return "text-green-400";
    if (sl === 3) return "text-yellow-400";
    if (sl === 2) return "text-orange-400";
    if (sl === 1) return "text-red-400";
    return "text-muted-foreground";
  }
  function slLabel(sl: number) {
    return ["SL 0", "SL 1", "SL 2", "SL 3", "SL 4"][sl] ?? "SL 0";
  }
  function consequenceLabel(c: number) {
    return ["", "Very Low", "Low", "Medium", "High", "Very High / Safety-Critical"][c] ?? "";
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 font-mono">
      <SiteMeta
        title="IEC 62443 Security Level Assessor — Zone SL Gap Analysis | OT/ICS/Nuclear"
        description="Assess IEC 62443-3-3 Security Levels per zone/conduit. 7 Foundational Requirements, Target vs Achieved SL, gap priority matrix. For industrial control systems, nuclear facilities (10 CFR 73.54), and data center OT."
        url={`${PLATFORM_URL}/iec62443-sl-assessor`}
        keywords="IEC 62443 security level, OT cybersecurity assessment, zone conduit model, foundational requirements, nuclear cyber 10 CFR 73.54, ICS security gap"
      />
      <CalcLeadCapture toolSlug="iec62443-sl-assessor" toolName="IEC 62443 Security Level Assessor" />

      <div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Shield className="w-4 h-4 text-primary" />
          <span className="uppercase tracking-widest">IEC 62443-3-3 · 7 Foundational Requirements · SL 0–4 · Zone/Conduit Model</span>
        </div>
        <h1 className="text-2xl font-bold font-display text-foreground">IEC 62443 Security Level Assessor</h1>
        <p className="text-sm text-muted-foreground mt-1 border-l-2 border-primary/30 pl-3">
          Target SL vs Achieved SL across all 7 FRs per zone → zone SL (weakest link) → priority gap matrix → remediation index. Zone SL = min(FR SLs) per IEC 62443-3-2. Applicable to nuclear CDAs (10 CFR 73.54), SCADA, DCS, safety systems.
        </p>
      </div>

      {/* Zones */}
      <div className="space-y-4">
        {zones.map(zone => {
          const res = zoneResults.find(r => r.zone.id === zone.id);
          const isOpen = expandedZone === zone.id;
          if (!res) return null;
          return (
            <div key={zone.id} className="rounded-xl border border-border bg-card overflow-hidden">
              <div
                className="flex items-center justify-between px-5 py-3 cursor-pointer hover:bg-muted/10"
                onClick={() => setExpandedZone(isOpen ? "" : zone.id)}
              >
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-foreground">{zone.name}</span>
                  <span className="text-[10px] text-muted-foreground">Consequence: {consequenceLabel(zone.consequence)}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className={`text-sm font-bold font-mono ${slColor(res.zoneSL)}`}>Zone {slLabel(res.zoneSL)}</span>
                    <span className="text-muted-foreground mx-1">/</span>
                    <span className={`text-sm font-mono ${slColor(res.zoneTargetSL)}`}>Target {slLabel(res.zoneTargetSL)}</span>
                  </div>
                  <span className={`text-xs font-mono ${res.compliancePct >= 90 ? "text-green-400" : res.compliancePct >= 60 ? "text-yellow-400" : "text-red-400"}`}>{res.compliancePct.toFixed(0)}%</span>
                  {zones.length > 1 && (
                    <button onClick={e => { e.stopPropagation(); removeZone(zone.id); }} className="text-muted-foreground hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                  )}
                  <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-border/40 p-5 space-y-5">
                  {/* Zone metadata */}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-[10px] text-muted-foreground mb-1 block">Zone Name</label>
                      <input value={zone.name} onChange={e => updateZoneField(zone.id, "name", e.target.value)}
                        className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground mb-1 block">Consequence Level (1–5)</label>
                      <select value={zone.consequence} onChange={e => updateZoneField(zone.id, "consequence", Number(e.target.value))}
                        className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary">
                        {[1,2,3,4,5].map(v => <option key={v} value={v}>{v} — {consequenceLabel(v)}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground mb-1 block">Description</label>
                      <input value={zone.description} onChange={e => updateZoneField(zone.id, "description", e.target.value)}
                        className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
                    </div>
                  </div>

                  {/* FR matrix */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] font-mono">
                      <thead>
                        <tr className="border-b border-border/40 text-muted-foreground">
                          <th className="text-left py-2 pr-4">Foundational Requirement</th>
                          <th className="text-center py-2 w-32">Target SL</th>
                          <th className="text-center py-2 w-32">Achieved SL</th>
                          <th className="text-center py-2 w-20">Gap</th>
                          <th className="text-center py-2 w-24">Priority Idx</th>
                        </tr>
                      </thead>
                      <tbody>
                        {FRS.map(fr => {
                          const detail = res.frDetails.find(f => f.fr.id === fr.id)!;
                          return (
                            <tr key={fr.id} className="border-b border-border/20 hover:bg-muted/5">
                              <td className="py-2 pr-4">
                                <div className="text-foreground font-bold">{fr.id}</div>
                                <div className="text-muted-foreground/80 text-[10px]">{fr.name}</div>
                              </td>
                              <td className="py-2 text-center">
                                <select value={detail.targetSL}
                                  onChange={e => updateFrScore(zone.id, fr.id, "targetSL", Number(e.target.value))}
                                  className="bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary">
                                  {[1,2,3,4].map(v => <option key={v} value={v}>SL {v}</option>)}
                                </select>
                              </td>
                              <td className="py-2 text-center">
                                <select value={detail.achievedSL}
                                  onChange={e => updateFrScore(zone.id, fr.id, "achievedSL", Number(e.target.value))}
                                  className="bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary">
                                  {[0,1,2,3,4].map(v => <option key={v} value={v}>SL {v}</option>)}
                                </select>
                              </td>
                              <td className={`py-2 text-center font-bold ${detail.gap > 2 ? "text-red-400" : detail.gap > 0 ? "text-orange-400" : "text-green-400"}`}>
                                {detail.gap === 0 ? "✓" : `Δ${detail.gap}`}
                              </td>
                              <td className={`py-2 text-center font-bold ${detail.priorityIndex > 8 ? "text-red-400" : detail.priorityIndex > 4 ? "text-orange-400" : detail.priorityIndex > 0 ? "text-yellow-400" : "text-green-400"}`}>
                                {detail.priorityIndex.toFixed(1)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Zone summary */}
                  <div className="grid grid-cols-3 gap-3 text-[11px] font-mono">
                    <div className="rounded border border-border/50 bg-background/50 px-3 py-2 text-center">
                      <div className="text-muted-foreground">Zone SL (weakest FR)</div>
                      <div className={`text-xl font-bold ${slColor(res.zoneSL)}`}>{slLabel(res.zoneSL)}</div>
                    </div>
                    <div className="rounded border border-border/50 bg-background/50 px-3 py-2 text-center">
                      <div className="text-muted-foreground">Compliance Index</div>
                      <div className={`text-xl font-bold ${res.compliancePct >= 80 ? "text-green-400" : res.compliancePct >= 60 ? "text-yellow-400" : "text-red-400"}`}>{res.compliancePct.toFixed(0)}%</div>
                    </div>
                    <div className="rounded border border-border/50 bg-background/50 px-3 py-2 text-center">
                      <div className="text-muted-foreground">Top Priority Gap</div>
                      <div className="text-sm font-bold text-red-400">{res.topGaps[0]?.gap > 0 ? `${res.topGaps[0].fr.id} Δ${res.topGaps[0].gap}` : "None"}</div>
                    </div>
                  </div>

                  {/* Top gap descriptions */}
                  {res.topGaps.filter(f => f.gap > 0).length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">Remediation Priority</p>
                      {res.topGaps.filter(f => f.gap > 0).slice(0, 3).map(f => (
                        <div key={f.fr.id} className="rounded border border-orange-400/20 bg-orange-400/5 p-3 text-[10px] font-mono">
                          <div className="flex justify-between mb-1">
                            <span className="text-orange-400 font-bold">{f.fr.id} — {f.fr.name}</span>
                            <span className="text-muted-foreground">Priority: {f.priorityIndex.toFixed(1)} · Δ{f.gap} SL</span>
                          </div>
                          <p className="text-muted-foreground">{f.fr.sls[(f.achievedSL)] ?? f.fr.desc} → Target: {f.fr.sls[(f.targetSL - 1)] ?? ""}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <button onClick={addZone} className="flex items-center gap-2 text-xs font-mono text-primary border border-primary/30 rounded-lg px-4 py-2 hover:bg-primary/10 transition-colors">
          <Plus className="w-3.5 h-3.5" /> Add Zone / Conduit
        </button>
      </div>

      {/* Formula */}
      <div className="rounded-xl border border-border/50 bg-card/50 p-5">
        <button className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground w-full" onClick={() => setFormulaOpen(v => !v)}>
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          SCORING MATH & REGULATORY BASIS — IEC 62443-3-3 / 10 CFR 73.54 / NIST SP 800-82
        </button>
        {formulaOpen && (
          <div className="mt-4 text-[11px] font-mono text-muted-foreground space-y-3">
            <div>
              <p className="text-foreground font-bold mb-1">Zone SL Determination (IEC 62443-3-2 §5)</p>
              <p>Zone SL = min(SL_FR1, SL_FR2, ..., SL_FR7) — security is bounded by the weakest requirement</p>
              <p>Target SL assigned per zone/conduit based on consequence and threat level (T-SL)</p>
              <p>Achieved SL = demonstrated capability per FR (A-SL)</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">Priority Index Formula</p>
              <p>Priority Index = Gap × Consequence (1–5) × FR criticality weight</p>
              <p>FR criticality weights: FR1/FR2 = 1.5 (IAC/UC — identity is critical); FR5/FR7 = 1.3 (data flow/availability); FR3 = 1.4 (integrity); FR4/FR6 = 1.2</p>
              <p>Compliance % = (1 − total priority / max possible priority) × 100</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">Nuclear Application — 10 CFR 73.54 / NRC RG 5.71</p>
              <p>Critical Digital Assets (CDAs): any digital devices that perform safety, security, or EEQ-relevant functions</p>
              <p>NRC expects CDAs to achieve and maintain IEC 62443-equivalent capability at FR1/FR2/FR3/FR5 minimum SL 2</p>
              <p>Safety systems (SIS/ESPS): typically T-SL 3 or 4 depending on consequence of compromise</p>
              <p>Data center OT (cooling controls, UPS BMS): T-SL 2 minimum per consequence level 3+</p>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-border/40 pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
        <span className="text-muted-foreground uppercase tracking-widest">Related tools:</span>
        <a href={`${BASE}nist-csf-assessment`} className="text-primary hover:underline">NIST CSF 2.0 Assessor →</a>
        <a href={`${BASE}nuclear-cyber-screener`} className="text-primary hover:underline">10 CFR 73.54 CDA Screener →</a>
        <a href={`${BASE}nist-800-171`} className="text-primary hover:underline">NIST 800-171 Tracker →</a>
        <a href={`${BASE}cvss-calculator`} className="text-primary hover:underline">CVSS v3.1 Calculator →</a>
      </div>
    </div>
  );
}
