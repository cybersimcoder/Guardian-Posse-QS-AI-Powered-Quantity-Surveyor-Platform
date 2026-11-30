/**
 * Radiation Work Permit (RWP) Builder
 *
 * Generates a defensible RWP per 10 CFR 835.502 (DOE) and the equivalent NRC
 * practice under 10 CFR 20 access-control rules. Captures the eight RWP
 * elements DOE-STD-1098-2008 §3.7 requires: scope, location, conditions, dose
 * estimates, worker qualifications, dosimetry, PPE, special requirements.
 *
 * RWP types (DOE-STD-1098-2008 §3.7.2):
 *   GENERAL — routine work, low dose, low contamination, blanket coverage
 *   SPECIFIC — non-routine task, elevated dose-rate or contamination, single scope
 *   HOT-PARTICLE / RESPIRATOR — special airborne or hot-particle controls
 *
 * Codes:
 *   10 CFR 835.501       Radiological work planning (DOE)
 *   10 CFR 835.502       Work permits (DOE — RWP requirement)
 *   10 CFR 835.503       Entry control program
 *   10 CFR 20.1601       NRC access controls for high radiation areas
 *   10 CFR 20.1602       NRC access controls for VHRAs
 *   10 CFR 20.1701/.1702 Respiratory protection program
 *   10 CFR 835.1101      DOE respiratory protection
 *   10 CFR 835 Subpart E Monitoring of individuals (TLD/EPD)
 *   DOE-STD-1098-2008 §3.7  RWP requirements & content
 *   NRC IP 83822         Inspection procedure for occupational radiation exposure
 *   ANSI/HPS N13.6       Practice for occupational radiation exposure records
 */
import { useState, useMemo } from "react";
import { Shield, Download, Info, Plus, Trash2 } from "lucide-react";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";

const bg = "#080b0d";
const card = "#0f1316";
const cardDeep = "#0a0d10";
const fg = "#ffffff";
const muted = "rgba(255,255,255,0.72)";
const mutedHi = "rgba(255,255,255,0.88)";
const border = "rgba(255,255,255,0.08)";
const primary = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";
const danger = "#ef6b6b";

type RwpType = "GENERAL" | "SPECIFIC" | "HOT_PARTICLE";

interface Worker { id: string; name: string; qual: string; tldId: string; }
const newWorker = (): Worker => ({ id: Math.random().toString(36).slice(2, 9), name: "", qual: "Rad Worker II", tldId: "" });

interface Hazard { id: string; tag: string; value: string; }
const newHazard = (): Hazard => ({ id: Math.random().toString(36).slice(2, 9), tag: "", value: "" });

const PPE_OPTIONS = [
  "Anti-C coveralls (single set)",
  "Anti-C coveralls (double set)",
  "Cotton glove liner + nitrile outer (single)",
  "Cotton glove liner + double nitrile (double-glove)",
  "Lead-lined apron (0.5 mm Pb-eq)",
  "Lead-lined gloves (0.35 mm Pb-eq)",
  "Half-face APR (P100)",
  "Full-face APR (P100)",
  "PAPR (full-face)",
  "Supplied-air respirator (Grade D, ≥1 hr)",
  "Plastic suit (TyVek over Anti-C)",
  "Bubble suit (continuous-flow supplied-air)",
  "Cloth shoe covers",
  "Rubber overshoes",
  "Cap / hood",
];

const DOSIMETRY_OPTIONS = [
  "TLD (whole-body, monthly badge)",
  "EPD with alarm setpoint",
  "Extremity TLD (ring) — both hands",
  "Lens-of-eye dosimeter",
  "Multi-point passive dosimetry (chest + extremities + lens)",
  "Bioassay (urinalysis, weekly during job)",
  "Bioassay (in vivo lung counting, post-job)",
  "Nasal smears at egress",
  "Whole-body friskers at egress (mandatory)",
];

export default function RwpBuilder() {
  trackCalcUse("rwp-builder");

  const [rwpId, setRwpId] = useState("RWP-2026-0142");
  const [rwpType, setRwpType] = useState<RwpType>("SPECIFIC");
  const [revisionNo, setRevisionNo] = useState(0);
  const [effectiveStart, setEffectiveStart] = useState("2026-05-12");
  const [effectiveEnd, setEffectiveEnd] = useState("2026-05-30");
  const [workScope, setWorkScope] = useState("Removal and packaging of fixed Cs-137 source from Hot Cell B-12 floor mount, including source-extraction tooling install, lead-shielded transfer to Type B cask, decontamination of work area, and closeout survey.");
  const [location, setLocation] = useState("Hot Cell B-12, Bldg 304, North wing");

  // Radiological conditions
  const [doseRateGen, setDoseRateGen] = useState("4 mrem/h general area, 50 mrem/h at work face, 220 mrem/h at unshielded source");
  const [contamination, setContamination] = useState("Removable Cs-137: 8000 dpm/100 cm² floor; up to 110,000 dpm/100 cm² near source mount");
  const [airborne, setAirborne] = useState("Up to 0.6 DAC during cutting/extraction operations; <0.1 DAC for survey-only tasks");
  const [areaPosting, setAreaPosting] = useState("High Radiation Area + Contamination Area + Airborne Radioactivity Area");

  // Dose budget (links to ALARA tool)
  const [alaraBudgetMrem, setAlaraBudgetMrem] = useState(2500);
  const [adminLimitDaily, setAdminLimitDaily] = useState(150);
  const [adminLimitTotal, setAdminLimitTotal] = useState(400);

  // Workers
  const [workers, setWorkers] = useState<Worker[]>([
    { id: "w1", name: "—", qual: "Rad Worker II", tldId: "" },
    { id: "w2", name: "—", qual: "Rad Worker II", tldId: "" },
  ]);
  const updateWorker = (id: string, p: Partial<Worker>) => setWorkers(s => s.map(w => w.id === id ? { ...w, ...p } : w));
  const removeWorker = (id: string) => setWorkers(s => s.filter(w => w.id !== id));
  const addWorker = () => setWorkers(s => [...s, newWorker()]);

  // PPE
  const [ppe, setPpe] = useState<string[]>([
    "Anti-C coveralls (double set)",
    "Cotton glove liner + double nitrile (double-glove)",
    "Full-face APR (P100)",
    "Rubber overshoes",
    "Cap / hood",
  ]);
  const togglePpe = (item: string) => setPpe(s => s.includes(item) ? s.filter(x => x !== item) : [...s, item]);

  // Dosimetry
  const [dosimetry, setDosimetry] = useState<string[]>([
    "TLD (whole-body, monthly badge)",
    "EPD with alarm setpoint",
    "Extremity TLD (ring) — both hands",
    "Whole-body friskers at egress (mandatory)",
  ]);
  const toggleDose = (item: string) => setDosimetry(s => s.includes(item) ? s.filter(x => x !== item) : [...s, item]);
  const [epdAlarmDose, setEpdAlarmDose] = useState(100);   // mrem
  const [epdAlarmRate, setEpdAlarmRate] = useState(250);   // mrem/h

  // Hazards / special requirements
  const [hazards, setHazards] = useState<Hazard[]>([
    { id: "h1", tag: "Continuous Air Monitoring", value: "CAM required at work face for duration; alarm setpoint 0.3 DAC" },
    { id: "h2", tag: "RP Coverage",                value: "Continuous RP coverage during all extraction evolutions" },
    { id: "h3", tag: "Pre-job Briefing",           value: "Mandatory ALARA brief by RP supervisor; review Hot-Particle response procedure" },
    { id: "h4", tag: "Bioassay",                   value: "Pre-job baseline urinalysis; weekly during work; post-job in vivo lung count" },
  ]);
  const updateHazard = (id: string, p: Partial<Hazard>) => setHazards(s => s.map(h => h.id === id ? { ...h, ...p } : h));
  const removeHazard = (id: string) => setHazards(s => s.filter(h => h.id !== id));
  const addHazard = () => setHazards(s => [...s, newHazard()]);

  // Approvals
  const [approverRP, setApproverRP] = useState("");
  const [approverALARA, setApproverALARA] = useState("");
  const [approverFM, setApproverFM] = useState("");

  // ── Compliance flags ────────────────────────────────────────────────────
  const flags = useMemo(() => {
    const out: { tone: string; msg: string }[] = [];
    if (areaPosting.toLowerCase().includes("very high") && !ppe.some(p => p.toLowerCase().includes("supplied-air"))) {
      out.push({ tone: danger, msg: "VHRA work without supplied-air respirator — re-evaluate (10 CFR 20.1602)" });
    }
    if (areaPosting.toLowerCase().includes("airborne") && !ppe.some(p => p.toLowerCase().includes("apr") || p.toLowerCase().includes("respirator") || p.toLowerCase().includes("supplied-air") || p.toLowerCase().includes("papr"))) {
      out.push({ tone: danger, msg: "Airborne Radioactivity Area entry without respiratory protection (10 CFR 835.1101 / 20.1701)" });
    }
    if (areaPosting.toLowerCase().includes("contamination") && !ppe.some(p => p.toLowerCase().includes("anti-c"))) {
      out.push({ tone: gold, msg: "Contamination Area entry without Anti-C coverage — verify with RP" });
    }
    if (!dosimetry.some(d => d.toLowerCase().includes("tld"))) {
      out.push({ tone: danger, msg: "No TLD specified — required for occupational dose-of-record (10 CFR 835 Subpart E / 20.1502)" });
    }
    if (areaPosting.toLowerCase().includes("high radiation") && !dosimetry.some(d => d.toLowerCase().includes("epd"))) {
      out.push({ tone: gold, msg: "High Radiation Area without EPD — strongly recommended for real-time alarm (10 CFR 20.1601)" });
    }
    if (epdAlarmDose > adminLimitDaily * 1.0) {
      out.push({ tone: gold, msg: `EPD alarm dose (${epdAlarmDose} mrem) ≥ daily admin limit (${adminLimitDaily} mrem) — alarm should trip before limit` });
    }
    if (adminLimitTotal > alaraBudgetMrem) {
      out.push({ tone: gold, msg: "Per-worker total admin limit exceeds job ALARA budget — single worker could consume entire budget" });
    }
    if (!approverRP || !approverALARA || !approverFM) {
      out.push({ tone: muted, msg: "Approvals incomplete — RP / ALARA / Facility Mgr signatures required to issue" });
    }
    return out;
  }, [areaPosting, ppe, dosimetry, epdAlarmDose, adminLimitDaily, adminLimitTotal, alaraBudgetMrem, approverRP, approverALARA, approverFM]);

  // ── Markdown export ─────────────────────────────────────────────────────
  const buildReport = async (): Promise<string> => {
    const blob = JSON.stringify({ rwpId, rwpType, revisionNo, effectiveStart, effectiveEnd, workScope, location, doseRateGen, contamination, airborne, areaPosting, alaraBudgetMrem, adminLimitDaily, adminLimitTotal, workers, ppe, dosimetry, epdAlarmDose, epdAlarmRate, hazards, approverRP, approverALARA, approverFM });
    const enc = new TextEncoder().encode(blob);
    const hash = await crypto.subtle.digest("SHA-256", enc);
    const sha = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
    const ts = new Date().toISOString();
    const L: string[] = [];
    L.push(`# RADIATION WORK PERMIT — ${rwpId} · Rev ${revisionNo}`);
    L.push(``);
    L.push(`**Type:** ${rwpType.replace("_", "-")}  `);
    L.push(`**Effective:** ${effectiveStart} → ${effectiveEnd}  `);
    L.push(`**Location:** ${location}  `);
    L.push(`**Issued:** ${ts}  `);
    L.push(`**Input fingerprint (sha256):** \`${sha}\`  `);
    L.push(`**Generated by:** kojie.works · RWP Builder · v1.0`);
    L.push(``);
    L.push(`---`);
    L.push(``);
    L.push(`## §1 · Authorized Work Scope`);
    L.push(``);
    L.push(workScope || "*(not specified)*");
    L.push(``);
    L.push(`## §2 · Radiological Conditions`);
    L.push(``);
    L.push(`| Parameter | Condition |`);
    L.push(`|:---|:---|`);
    L.push(`| General-area + work-face dose rate | ${doseRateGen} |`);
    L.push(`| Surface contamination | ${contamination} |`);
    L.push(`| Airborne | ${airborne} |`);
    L.push(`| Area posting | ${areaPosting} |`);
    L.push(``);
    L.push(`## §3 · Dose Budget & Administrative Limits`);
    L.push(``);
    L.push(`| Limit | Value |`);
    L.push(`|:---|---:|`);
    L.push(`| Job ALARA budget (collective) | ${alaraBudgetMrem} person-mrem |`);
    L.push(`| Per-worker admin limit (daily) | ${adminLimitDaily} mrem |`);
    L.push(`| Per-worker admin limit (RWP total) | ${adminLimitTotal} mrem |`);
    L.push(`| 10 CFR 20.1201 annual TEDE limit | 5000 mrem |`);
    L.push(``);
    L.push(`## §4 · Worker Qualifications & Dosimetry Assignment`);
    L.push(``);
    L.push(`| Worker | Qualification | TLD ID |`);
    L.push(`|:---|:---|:---|`);
    workers.forEach(w => L.push(`| ${w.name || "—"} | ${w.qual} | ${w.tldId || "—"} |`));
    L.push(``);
    L.push(`## §5 · Required PPE`);
    L.push(``);
    if (ppe.length === 0) L.push(`*(no PPE specified — verify with RP)*`);
    else ppe.forEach(p => L.push(`- ${p}`));
    L.push(``);
    L.push(`## §6 · Required Dosimetry`);
    L.push(``);
    dosimetry.forEach(d => L.push(`- ${d}`));
    L.push(``);
    L.push(`**EPD alarm setpoints:** dose ${epdAlarmDose} mrem · rate ${epdAlarmRate} mrem/h`);
    L.push(``);
    L.push(`## §7 · Special Requirements & Hazard Controls`);
    L.push(``);
    L.push(`| Control | Specification |`);
    L.push(`|:---|:---|`);
    hazards.forEach(h => L.push(`| ${h.tag || "—"} | ${h.value || "—"} |`));
    L.push(``);
    L.push(`## §8 · Compliance Flags (Auto-Generated)`);
    L.push(``);
    if (flags.length === 0) L.push(`*No flags — RWP appears complete and consistent.*`);
    else flags.forEach(f => L.push(`- ${f.msg}`));
    L.push(``);
    L.push(`## §9 · Approvals`);
    L.push(``);
    L.push(`| Role | Signature | Date |`);
    L.push(`|:---|:---|:---|`);
    L.push(`| Radiation Protection Supervisor | ${approverRP || "________________"} | ____________ |`);
    L.push(`| ALARA Coordinator | ${approverALARA || "________________"} | ____________ |`);
    L.push(`| Facility Manager | ${approverFM || "________________"} | ____________ |`);
    L.push(``);
    L.push(`## §10 · Worker Acknowledgement`);
    L.push(``);
    L.push(`I have read this RWP, attended the pre-job briefing, and understand the radiological conditions, PPE requirements, dosimetry assignments, and dose limits. I am qualified to perform the authorized work scope.`);
    L.push(``);
    L.push(`| Worker | Signature | Date |`);
    L.push(`|:---|:---|:---|`);
    workers.forEach(w => L.push(`| ${w.name || "—"} | ________________ | ____________ |`));
    L.push(``);
    L.push(`## §11 · Code Basis`);
    L.push(``);
    L.push(`- 10 CFR 835.501 — radiological work planning (DOE)`);
    L.push(`- 10 CFR 835.502 — work permits (RWP requirement)`);
    L.push(`- 10 CFR 835.503 — entry control program`);
    L.push(`- 10 CFR 20.1601 — NRC access controls for High Radiation Areas`);
    L.push(`- 10 CFR 20.1602 — NRC access controls for VHRAs`);
    L.push(`- 10 CFR 20.1701 / .1702 / 835.1101 — respiratory protection program`);
    L.push(`- 10 CFR 835 Subpart E / 20.1502 — monitoring of individuals (TLD/EPD)`);
    L.push(`- 10 CFR 20.1101(b) / 835.1002 — ALARA program`);
    L.push(`- DOE-STD-1098-2008 §3.7 — RWP requirements & content`);
    L.push(`- NRC IP 83822 — inspection procedure for occupational exposure`);
    L.push(`- ANSI/HPS N13.6 — practice for occupational radiation exposure records`);
    L.push(``);
    L.push(`---`);
    L.push(`*Generated by kojie.works · Verified AI Systems · Powered by Guardian Posse · Russellville, AR 72802*`);
    return L.join("\n");
  };
  const downloadReport = async () => {
    const md = await buildReport();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `RWP-${rwpId}-rev${revisionNo}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', sans-serif" }}>
      <SiteMeta
        title="Radiation Work Permit (RWP) Builder — 10 CFR 835.502 + DOE-STD-1098 §3.7 | Kojie.works"
        description="Generate a defensible RWP with all eight DOE-STD-1098-2008 §3.7 elements: scope, location, conditions, dose budget, worker qualifications, dosimetry, PPE, special requirements. Auto-flags consistency violations. sha256-receipted Markdown."
        path="/rwp-builder"
      />
      <main style={{ maxWidth: 1400, margin: "0 auto", padding: "44px 32px 80px" }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 14px", border: `1px solid ${border}`, background: cardDeep, borderRadius: 999, marginBottom: 18 }}>
            <Shield style={{ width: 13, height: 13, color: violet }} />
            <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.18em", textTransform: "uppercase" }}>RWP · 10 CFR 835.502 · DOE-STD-1098-2008 §3.7</span>
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 44, fontWeight: 600, margin: "0 0 10px", lineHeight: 1.15, letterSpacing: "-0.01em" }}>
            Radiation Work Permit Builder
          </h1>
          <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.55, margin: 0, maxWidth: 940 }}>
            All eight DOE-STD-1098-2008 §3.7 RWP elements in one form: scope, location, radiological conditions, dose budget, worker qualifications, dosimetry assignments, PPE, special requirements. Auto-flags inconsistencies (airborne area without respirator, VHRA without supplied-air, missing TLD) and emits a sha256-receipted Markdown RWP ready for RP / ALARA / Facility Manager signature.
          </p>
        </div>

        {/* Header */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 18px" }}>RWP Header</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 14 }}>
            <Field label="RWP ID"><input value={rwpId} onChange={e => setRwpId(e.target.value)} style={inputStyle} data-testid="rwp-id" /></Field>
            <Field label="Type">
              <select value={rwpType} onChange={e => setRwpType(e.target.value as RwpType)} style={selectStyle}>
                <option value="GENERAL">GENERAL — routine, blanket coverage</option>
                <option value="SPECIFIC">SPECIFIC — non-routine, single scope</option>
                <option value="HOT_PARTICLE">HOT-PARTICLE / RESPIRATOR — special controls</option>
              </select>
            </Field>
            <Field label="Revision"><input type="number" value={revisionNo} onChange={e => setRevisionNo(+e.target.value || 0)} style={inputStyle} /></Field>
            <Field label="Effective start"><input type="date" value={effectiveStart} onChange={e => setEffectiveStart(e.target.value)} style={inputStyle} /></Field>
            <Field label="Effective end"><input type="date" value={effectiveEnd} onChange={e => setEffectiveEnd(e.target.value)} style={inputStyle} /></Field>
            <Field label="Location"><input value={location} onChange={e => setLocation(e.target.value)} style={inputStyle} /></Field>
          </div>
        </div>

        {/* §1 Scope */}
        <Section title="§1 · Authorized Work Scope">
          <textarea value={workScope} onChange={e => setWorkScope(e.target.value)} rows={4} style={{ ...inputStyle, fontFamily: "'Raleway', sans-serif", lineHeight: 1.6 }} data-testid="work-scope" />
        </Section>

        {/* §2 Radiological conditions */}
        <Section title="§2 · Radiological Conditions">
          <Field label="Dose rates (general / work-face / unshielded)"><input value={doseRateGen} onChange={e => setDoseRateGen(e.target.value)} style={inputStyle} /></Field>
          <Field label="Surface contamination"><input value={contamination} onChange={e => setContamination(e.target.value)} style={inputStyle} /></Field>
          <Field label="Airborne (DAC)"><input value={airborne} onChange={e => setAirborne(e.target.value)} style={inputStyle} /></Field>
          <Field label="Area posting (drives compliance flags)"><input value={areaPosting} onChange={e => setAreaPosting(e.target.value)} style={inputStyle} /></Field>
        </Section>

        {/* §3 Dose budget */}
        <Section title="§3 · Dose Budget & Administrative Limits">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 14 }}>
            <Field label="Job ALARA budget (collective person-mrem)"><input type="number" value={alaraBudgetMrem} onChange={e => setAlaraBudgetMrem(+e.target.value || 0)} style={inputStyle} /></Field>
            <Field label="Per-worker daily admin limit (mrem)"><input type="number" value={adminLimitDaily} onChange={e => setAdminLimitDaily(+e.target.value || 0)} style={inputStyle} /></Field>
            <Field label="Per-worker RWP-total admin limit (mrem)"><input type="number" value={adminLimitTotal} onChange={e => setAdminLimitTotal(+e.target.value || 0)} style={inputStyle} /></Field>
          </div>
          <p style={{ fontSize: 12.5, color: muted, marginTop: 10, fontFamily: "'JetBrains Mono', monospace" }}>
            Pair with <span style={{ color: primary }}>/alara-dose-budget</span> for live accrual tracking against the collective budget.
          </p>
        </Section>

        {/* §4 Workers */}
        <Section title="§4 · Workers & TLD Assignments">
          <button onClick={addWorker} style={{ ...btnSecondary, marginBottom: 12 }} data-testid="add-worker"><Plus style={{ width: 14, height: 14 }} /> Add worker</button>
          {workers.map(w => (
            <div key={w.id} style={{ display: "grid", gridTemplateColumns: "minmax(140px, 1fr) 160px 140px 40px", gap: 8, marginBottom: 8 }}>
              <input value={w.name} onChange={e => updateWorker(w.id, { name: e.target.value })} placeholder="Worker name" style={cellInput} />
              <select value={w.qual} onChange={e => updateWorker(w.id, { qual: e.target.value })} style={cellInput}>
                <option>Rad Worker I</option>
                <option>Rad Worker II</option>
                <option>Rad Worker II + Respirator</option>
                <option>RCT (qualified observer)</option>
              </select>
              <input value={w.tldId} onChange={e => updateWorker(w.id, { tldId: e.target.value })} placeholder="TLD ID" style={cellInput} />
              <button onClick={() => removeWorker(w.id)} style={{ background: "transparent", border: "none", color: danger, cursor: "pointer", padding: 4 }}><Trash2 style={{ width: 14, height: 14 }} /></button>
            </div>
          ))}
        </Section>

        {/* §5 PPE */}
        <Section title="§5 · Required PPE">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 6 }}>
            {PPE_OPTIONS.map(opt => (
              <label key={opt} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", background: ppe.includes(opt) ? "rgba(0,200,160,0.08)" : cardDeep, border: `1px solid ${ppe.includes(opt) ? primary : border}`, borderRadius: 6, cursor: "pointer", fontSize: 13, color: ppe.includes(opt) ? primary : mutedHi }}>
                <input type="checkbox" checked={ppe.includes(opt)} onChange={() => togglePpe(opt)} style={{ accentColor: primary }} />
                {opt}
              </label>
            ))}
          </div>
        </Section>

        {/* §6 Dosimetry */}
        <Section title="§6 · Required Dosimetry">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 6, marginBottom: 14 }}>
            {DOSIMETRY_OPTIONS.map(opt => (
              <label key={opt} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", background: dosimetry.includes(opt) ? "rgba(0,200,160,0.08)" : cardDeep, border: `1px solid ${dosimetry.includes(opt) ? primary : border}`, borderRadius: 6, cursor: "pointer", fontSize: 13, color: dosimetry.includes(opt) ? primary : mutedHi }}>
                <input type="checkbox" checked={dosimetry.includes(opt)} onChange={() => toggleDose(opt)} style={{ accentColor: primary }} />
                {opt}
              </label>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <Field label="EPD alarm — integrated dose (mrem)"><input type="number" value={epdAlarmDose} onChange={e => setEpdAlarmDose(+e.target.value || 0)} style={inputStyle} /></Field>
            <Field label="EPD alarm — dose rate (mrem/h)"><input type="number" value={epdAlarmRate} onChange={e => setEpdAlarmRate(+e.target.value || 0)} style={inputStyle} /></Field>
          </div>
        </Section>

        {/* §7 Hazards */}
        <Section title="§7 · Special Requirements & Hazard Controls">
          <button onClick={addHazard} style={{ ...btnSecondary, marginBottom: 12 }} data-testid="add-hazard"><Plus style={{ width: 14, height: 14 }} /> Add control</button>
          {hazards.map(h => (
            <div key={h.id} style={{ display: "grid", gridTemplateColumns: "200px 1fr 40px", gap: 8, marginBottom: 8 }}>
              <input value={h.tag} onChange={e => updateHazard(h.id, { tag: e.target.value })} placeholder="Control type" style={cellInput} />
              <input value={h.value} onChange={e => updateHazard(h.id, { value: e.target.value })} placeholder="Specification" style={cellInput} />
              <button onClick={() => removeHazard(h.id)} style={{ background: "transparent", border: "none", color: danger, cursor: "pointer", padding: 4 }}><Trash2 style={{ width: 14, height: 14 }} /></button>
            </div>
          ))}
        </Section>

        {/* §8 Auto compliance flags */}
        <div style={{ background: cardDeep, border: `1px solid ${flags.length > 0 ? gold : primary}`, borderRadius: 14, padding: "20px 24px", marginBottom: 22 }}>
          <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 12px", color: flags.length > 0 ? gold : primary }}>§8 · Compliance Flags</h3>
          {flags.length === 0 ? (
            <p style={{ fontSize: 13, color: primary, fontFamily: "'JetBrains Mono', monospace", margin: 0 }}>✓ No flags — RWP appears complete and consistent.</p>
          ) : (
            flags.map((f, i) => (
              <div key={i} style={{ display: "flex", gap: 10, padding: "8px 12px", background: card, border: `1px solid ${f.tone}`, borderRadius: 6, marginBottom: 6 }}>
                <span style={{ color: f.tone, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, fontWeight: 700, flexShrink: 0 }}>!</span>
                <span style={{ fontSize: 13, color: mutedHi, lineHeight: 1.5 }}>{f.msg}</span>
              </div>
            ))
          )}
        </div>

        {/* §9 Approvals */}
        <Section title="§9 · Approvals (issue once all signed)">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 14 }}>
            <Field label="RP Supervisor"><input value={approverRP} onChange={e => setApproverRP(e.target.value)} placeholder="Name" style={inputStyle} /></Field>
            <Field label="ALARA Coordinator"><input value={approverALARA} onChange={e => setApproverALARA(e.target.value)} placeholder="Name" style={inputStyle} /></Field>
            <Field label="Facility Manager"><input value={approverFM} onChange={e => setApproverFM(e.target.value)} placeholder="Name" style={inputStyle} /></Field>
          </div>
        </Section>

        {/* Export */}
        <div style={{ background: cardDeep, border: `1px solid ${gold}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 6px", color: gold }}>Export Math-Receipted RWP</h3>
            <p style={{ fontSize: 13, color: mutedHi, margin: 0, lineHeight: 1.55 }}>
              Markdown deliverable with all 11 RWP sections (scope, conditions, dose budget, workers, PPE, dosimetry, hazards, compliance flags, approvals, worker acknowledgement, code basis) — sha256-fingerprinted on full inputs. Print, sign, post at the work area boundary.
            </p>
          </div>
          <button onClick={downloadReport} style={btnPrimary} data-testid="download-rwp"><Download style={{ width: 16, height: 16 }} /> Download RWP .md</button>
        </div>

        {/* Code basis */}
        <div style={{ padding: "20px 24px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12 }}>
          <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.14em", marginBottom: 12, fontWeight: 700 }}>CODE BASIS · MATH-RECEIPTED</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 10, fontSize: 12.5, color: mutedHi, lineHeight: 1.55 }}>
            <Cite code="10 CFR 835.501" what="Radiological work planning (DOE)" />
            <Cite code="10 CFR 835.502" what="Work permits — RWP requirement" />
            <Cite code="10 CFR 835.503" what="Entry control program" />
            <Cite code="10 CFR 20.1601" what="NRC HRA access controls" />
            <Cite code="10 CFR 20.1602" what="NRC VHRA access controls" />
            <Cite code="10 CFR 20.1701/.1702 · 835.1101" what="Respiratory protection program" />
            <Cite code="10 CFR 835 Subpart E · 20.1502" what="Personnel monitoring (TLD/EPD)" />
            <Cite code="10 CFR 20.1101(b) · 835.1002" what="ALARA program requirement" />
            <Cite code="DOE-STD-1098-2008 §3.7" what="RWP requirements & content (eight elements)" />
            <Cite code="NRC IP 83822" what="Inspection procedure for occupational exposure" />
            <Cite code="ANSI/HPS N13.6" what="Occupational radiation exposure records" />
          </div>
          <div style={{ marginTop: 14, padding: "10px 12px", background: card, border: `1px solid ${border}`, borderRadius: 8, display: "flex", alignItems: "flex-start", gap: 10 }}>
            <Info style={{ width: 14, height: 14, color: violet, flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.55, margin: 0 }}>
              <span style={{ color: violet, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em" }}>NOTE · </span>
              Compliance flags are heuristics on the area-posting text — they catch the most common gaps (airborne entry without respirator, VHRA without supplied-air, no TLD) but do not substitute for a trained RP supervisor's review. Pair with <span style={{ color: primary }}>/contamination-mapper</span> to characterize the area, <span style={{ color: primary }}>/alara-dose-budget</span> for collective dose tracking, <span style={{ color: primary }}>/smear-rollup</span> for closeout-survey documentation. The combination is one defensible regulatory record per work scope.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
      <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 16px" }}>{title}</h3>
      {children}
    </div>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: "block", fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}
function Cite({ code, what }: { code: string; what: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, fontWeight: 600 }}>{code}</span>
      <span style={{ fontSize: 12.5, color: mutedHi }}>{what}</span>
    </div>
  );
}
const inputStyle: React.CSSProperties = { width: "100%", padding: "9px 12px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, color: fg, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", outline: "none" };
const selectStyle: React.CSSProperties = { ...inputStyle, appearance: "none", cursor: "pointer" };
const cellInput: React.CSSProperties = { width: "100%", padding: "7px 10px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 6, color: fg, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", outline: "none" };
const btnPrimary: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 22px", background: gold, color: "#000", border: "none", borderRadius: 10, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", cursor: "pointer" };
const btnSecondary: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", background: cardDeep, color: primary, border: `1px solid ${primary}`, borderRadius: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, fontWeight: 700, letterSpacing: "0.08em", cursor: "pointer" };
