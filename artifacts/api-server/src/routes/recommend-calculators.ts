/**
 * POST /api/projects/:id/recommend-calculators
 *
 * Analyses project context (BOQ descriptions, risk register, measurements,
 * saved calc history, photos, notes) and returns 5-8 AI-curated calculator
 * recommendations from the full Kojie Tools catalog, each with:
 *   - slug / label
 *   - one-sentence reason it's relevant
 *   - confidence  (high | medium | low)
 *   - preFill — key/value pairs ready to pass as URL query params
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  projectsTable, boqItemsTable, riskRegisterTable,
  measurementsTable, calcSessionsTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";

const router = Router();

// ── Full 124-tool catalog (condensed for prompt) ──────────────────────────────
const CALC_CATALOG = `
NUCLEAR DECOMMISSIONING
dcgl-calculator | DCGL Calculator | NUREG-1757 residual activity clearance per 10 CFR 20.1402
wrs-calculator | WRS / Sign Test | MARSSIM Wilcoxon Rank Sum & Sign Test — FSS pass/fail
sample-size-calculator | Sample Size Calculator | MARSSIM-compliant minimum sample count
alara-calculator | ALARA Dose Estimator | Annual dose per worker — 10 CFR 20 regulatory check
smear-converter | Smear Converter | dpm → µCi/Bq/pCi and removable contamination fraction
radioactive-decay-calculator | Radioactive Decay Calc | Activity at time T, half-life lookup for 40+ nuclides
mda-calculator | MDA / MDC Calculator | Minimum detectable activity — Currie method, ANSI N13.30
dac-calculator | DAC Calculator | Airborne concentration & inhalation dose per 10 CFR 20 App. B
sum-of-fractions | Sum of Fractions | Multi-isotope release criterion for complex contamination
waste-classification | Waste Classification (10 CFR 61) | LLW Class A/B/C by nuclide concentration
radiation-unit-converter | Radiation Unit Converter | Sv ↔ rem ↔ R ↔ Gy, Bq ↔ Ci ↔ dpm
specific-activity-calculator | Specific Activity Calc | µCi/g, Bq/g, dpm/g from nuclide and mass
shielding-calculator | Shielding Calculator | Lead/concrete/steel HVL/TVL for Co-60, Cs-137, Ir-192
hotspot-evaluator | Hot Spot Evaluator | MARSSIM EMC elevated measurement comparison Z-score
scan-planner | Scan Grid Planner | Survey scan spacing from scan sensitivity and coverage
decay-storage | Radioactive Storage | Decay-in-storage date for 10 half-lives — NRC exempt
data-normalizer | Data Normalizer | Gross counts → net dpm, MDC-subtract, background-corrected
radiation-shielding-calculator | Radiation Shielding | Buildup factor — point source, slab geometry

ELECTRICAL & INSTRUMENTATION
arc-flash-calculator | Arc Flash Calculator | NFPA 70E incident energy, PPE category (cal/cm²)
fault-current-calculator | Fault Current Calculator | Available short-circuit kA — NEC 110.9
wire-sizing-calculator | Wire Sizing (NEC 310) | Minimum AWG/kcmil with temp/conduit derating
voltage-drop-calculator | Voltage Drop Calc | Branch circuit and feeder VD — NEC 3% and 5% rule
conduit-fill-calculator | Conduit Fill (NEC Ch. 9) | EMT/RMC/IMC fill % — NEC 40% rule
loop-power-budget | 4-20 mA Loop Budget | Transmitter compliance voltage, max cable distance by AWG
rtd-calculator | RTD Calculator | PT100/PT1000 resistance ↔ temperature — Callendar-Van Dusen
thermocouple-calculator | Thermocouple Calculator | mV ↔ °C for J, K, T, E, N, R, S, B thermocouples
loop-scaling-calculator | Loop Scaling Calculator | 4-20 mA → engineering units with LRV/URV
dp-flow-calculator | DP Flow Calculator | DP → volumetric flow, density correction, orifice sizing
decon-method-selector | Decon Method Selector | Surface decon technique by contamination type/substrate
volume-estimator | Volume Estimator | BOQ volume from drawing dimensions — concrete, soil, steel
motor-circuit-calculator | Motor Circuit Calculator | NEC 430 FLA, 125% conductor, 250% breaker
power-factor-correction | Power Factor Correction | kVAR to reach target PF, capacitor bank µF
transformer-sizing | Transformer Sizing (NEC 450) | Standard kVA, primary/secondary OCP

EVM & PROJECT CONTROLS
evm-calculator | EVM Calculator | SPI, CPI, EAC, ETC, TCPI — full earned value with RAG
tcpi-calculator | TCPI Calculator | To-Complete Performance Index — BAC and EAC achievability
eac-calculator | EAC Method Selector | All four EAC forecasting methods compared
float-burn-rate | Float Burn Rate Calc | Schedule float consumption rate, projected float at completion
schedule-compression | Schedule Compression | Crashing cost vs fast-tracking trade-off
s-curve-generator | S-Curve Generator | Project spend curve from BAC and distribution
labor-rate-calculator | Labor Rate / Burden Calc | Fully burdened rate: FICA, benefits, overhead
timeline-estimator | Timeline Estimator | Phase duration from scope, crew size, productivity

OIL, GAS & PROCESS
pipeline-pressure-drop | Pipeline Pressure Drop | Darcy-Weisbach ΔP for liquids/gases/crude/steam
pump-calculator | Pump BHP / Motor HP | Centrifugal pump BHP, motor HP, shaft kW
compressor-calculator | Compressor Power Calc | Adiabatic compression BHP, discharge temperature
pipe-wall-thickness | ASME B31.3 Wall Thickness | Minimum wall thickness with CA and mill tolerance
h2s-safety-calculator | H₂S Safety Zones | OSHA PEL, ACGIH TLV, IDLH — dilution ventilation CFM
psv-sizing | PSV Sizing — API 520 | Required orifice area for gas/vapor/liquid relief
api-gravity-converter | API Gravity & Density | °API ↔ SG ↔ lb/gal ↔ kg/m³
gas-z-factor | Gas Z-Factor (Hall-Y) | Real gas compressibility, Wichert-Aziz correction

CIVIL & STRUCTURAL
concrete-mix-design | Concrete Mix Design | ACI 211.1 mix proportions — Abrams' law 28-day f'c
beam-calculator | Beam Load & Deflection | Reactions, M_max, V_max, δ — simple/cantilever/fixed
retaining-wall | Retaining Wall Stability | Rankine Ka — overturning, sliding, bearing FS
soil-bearing-capacity | Soil Bearing Capacity | Terzaghi ultimate/allowable bearing capacity
earthwork-volume | Earthwork Cut & Fill | Average-end-area — bank, loose, compacted volumes
mannings-equation | Manning's Flow Equation | Q, V, slope for trapezoidal and circular channels
hazen-williams | Hazen-Williams Pipe Sizing | hf, Q, D for water distribution — velocity and pressure
steel-section-properties | Steel Section Properties | Ix, Sx, rx — AISC W-shapes + custom HSS

MECHANICAL ENGINEERING
gear-drive-calculator | Gear & Belt Drive | Speed ratio, output RPM, input/output torque
bearing-life-calculator | Bearing Life (L10) | ISO 281 L10 life hours for ball and roller bearings
shaft-key-calculator | Shaft Torsion & Key Sizing | Minimum shaft diameter from torsional shear stress
hydraulic-cylinder-calculator | Hydraulic Cylinder | Extension/retraction force, flow rate, system power
spring-design-calculator | Compression Spring Design | Spring rate k, solid height, Wahl-corrected shear
thermal-expansion-calculator | Thermal Expansion | Linear expansion ΔL and constrained thermal stress
heat-exchanger-lmtd | LMTD Heat Exchanger | Log mean temperature difference, required area
fastener-torque-calculator | Fastener Torque & Preload | Tightening torque for SAE and ISO bolts
psychrometric-calculator | Psychrometric Calculator | Moist air: humidity ratio, enthalpy, density

DATA CENTER
pue-calculator | PUE Calculator | Power usage effectiveness, annual waste energy cost
dc-cooling-calculator | Cooling Load Calculator | BTU/hr and tons of cooling from kW IT load
ups-runtime-calculator | UPS Runtime Calculator | Battery runtime from load kW, Ah, voltage, efficiency
generator-sizing-calculator | Generator Sizing Calc | Standby kVA with starting surge, fuel consumption
rack-capacity-planner | Rack Capacity Planner | U space, power draw vs NEC 80% circuit limit
data-center-tco | Data Center TCO Calc | 5-year total cost: energy, maintenance, staffing

INDUSTRIAL ENGINEERING
oee-calculator | OEE Calculator | OEE = Availability × Performance × Quality
takt-time-calculator | Takt Time & Cycle Time | Takt time = available time ÷ demand
process-capability | Process Capability | Cp, Cpk, Ppk, sigma level and DPMO
niosh-lifting-equation | NIOSH Lifting Equation | 1994 NIOSH RWL and Lifting Index
mtbf-calculator | MTBF / MTTR / Availability | Mean time between failures and mission reliability
eoq-calculator | EOQ / Reorder Point | Wilson EOQ formula — optimal order quantity, safety stock
queuing-calculator | Queuing Theory (M/M/1) | Erlang C — Lq, L, Wq, W, server utilization
line-balancing | Line Balancing | Assembly line efficiency and minimum workstations

SCADA & CONTROL SYSTEMS
pid-tuning | PID Tuning Calculator | Kp, Ki, Kd from FOPDT — Ziegler-Nichols, IMC-PID
modbus-rtu-timing | Modbus RTU Timing | Baud rate + registers → message time and max polling
rs485-bus-design | RS-485 Bus Design | Termination, max length vs. baud, 32-node limit
fiber-link-budget | Fiber Optic Link Budget | Tx power + losses → dB margin, max distance
poe-budget | PoE Switch Budget | IEEE 802.3af/at/bt Class 1-8 mix → PSU headroom
control-loop-response | Control Loop Step Response | Rise time, % overshoot, settling time from ζ and ωn
scada-tag-bandwidth | SCADA Tag Bandwidth | OPC-UA, Modbus TCP, DNP3 — tag count × rate → Mbps
industrial-ethernet | Industrial Ethernet Calc | EtherNet/IP, PROFINET, EtherCAT cycle time

INDUSTRIAL AUTOMATION
plc-io-sizing | PLC I/O Sizing & BOM | Rack count, card BOM, 24 VDC power budget from I/O list

SOFTWARE & DEVOPS
sla-uptime | SLA & Uptime Calculator | Convert SLA% to downtime per day/week/month/year
cron-builder | Cron Expression Builder | Human-readable cron + next 10 runs + presets
k8s-resource-planner | K8s Resource Planner | CPU/memory requests → node count, OOMKill risk
load-test-calculator | Load Test Calculator | Little's Law: RPS ↔ concurrent users ↔ response time
sprint-planner | Sprint Velocity Planner | Historical velocity + team capacity → sprint commitment
dora-metrics | DORA Metrics Calculator | Deployment frequency, lead time, MTTR, CFR tier

ELECTRONICS
subnet-calculator | IP Subnet / CIDR Calculator | Network address, broadcast, host range from CIDR
resistor-color-code | Resistor Color Code | 4-band and 5-band color code decoder
rc-time-constant | RC Time Constant | τ = RC, charging curve, -3dB cutoff frequency
op-amp-gain | Op-Amp Gain Calculator | Gain, bandwidth, output voltage for various configs
voltage-divider | Voltage Divider | Solve for Vout, R2, or Vin with load effect
timer-555-calculator | 555 Timer Calculator | Astable freq + duty cycle, monostable pulse width
rlc-resonance | RLC Resonance Calculator | Series/parallel f₀, Q, bandwidth, impedance sweep
pcb-trace-width | PCB Trace Width (IPC-2221A) | Min trace width for DC current — internal/external
`.trim();

// ── Types ─────────────────────────────────────────────────────────────────────
interface Recommendation {
  slug:       string;
  label:      string;
  reason:     string;
  confidence: "high" | "medium" | "low";
  preFill:    Record<string, string>;
}

// ── Fallback when no AI key ───────────────────────────────────────────────────
function nuclearFallback(isNuclear: boolean, bac: number): Recommendation[] {
  const base: Recommendation[] = [
    { slug: "evm-calculator", label: "EVM Calculator", confidence: "high",
      reason: "Track earned value, SPI, CPI and forecast EAC for this project.",
      preFill: bac > 0 ? { bac: String(Math.round(bac)) } : {} },
    { slug: "s-curve-generator", label: "S-Curve Generator", confidence: "high",
      reason: "Generate a spend curve baseline from the project budget.",
      preFill: bac > 0 ? { bac: String(Math.round(bac)) } : {} },
    { slug: "labor-rate-calculator", label: "Labor Rate / Burden Calc", confidence: "medium",
      reason: "Compute fully burdened rates for project cost estimating.",
      preFill: {} },
    { slug: "timeline-estimator", label: "Timeline Estimator", confidence: "medium",
      reason: "Estimate project duration from scope and crew size.",
      preFill: {} },
  ];
  if (isNuclear) {
    return [
      { slug: "dcgl-calculator", label: "DCGL Calculator", confidence: "high",
        reason: "Verify residual activity clearance criteria per NUREG-1757.", preFill: {} },
      { slug: "alara-calculator", label: "ALARA Dose Estimator", confidence: "high",
        reason: "Validate annual worker dose against 10 CFR 20 limits.", preFill: {} },
      { slug: "wrs-calculator", label: "WRS / Sign Test", confidence: "high",
        reason: "Run MARSSIM statistical tests for final status surveys.", preFill: {} },
      ...base,
    ];
  }
  return base;
}

// ── Route ─────────────────────────────────────────────────────────────────────
router.post("/projects/:projectId/recommend-calculators", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);

    // ── Collect project context ────────────────────────────────────────────
    const [project] = await db.select().from(projectsTable)
      .where(eq(projectsTable.id, projectId)).limit(1);
    if (!project) return res.status(404).json({ error: "project_not_found" });

    const boqItems = await db.select().from(boqItemsTable)
      .where(eq(boqItemsTable.projectId, projectId)).limit(50);
    const risks = await db.select().from(riskRegisterTable)
      .where(eq(riskRegisterTable.projectId, projectId)).limit(30);
    const measurements = await db.select({
      category: measurementsTable.category,
      itemType: measurementsTable.itemType,
    })
      .from(measurementsTable)
      .where(eq(measurementsTable.projectId, projectId))
      .limit(50);
    const savedCalcs = await db.select({
      tool: calcSessionsTable.tool,
      toolLabel: calcSessionsTable.toolLabel,
      inputs: calcSessionsTable.inputs,
      outputs: calcSessionsTable.outputs,
    })
      .from(calcSessionsTable)
      .where(eq(calcSessionsTable.projectId, Number(projectId)))
      .orderBy(desc(calcSessionsTable.createdAt))
      .limit(10);

    const bac = boqItems.reduce((s, b) => s + b.plannedQuantity * (b.unitRate ?? 0), 0);
    const ev  = boqItems.reduce((s, b) => s + (b.completionPct / 100) * b.plannedQuantity * (b.unitRate ?? 0), 0);

    const isNuclear = [project.name, project.address ?? ""].join(" ")
      .toLowerCase().match(/nuclear|decom|rad|marssim|nrc|llw|waste|radiation|tritium|c-14|h-3|isotope|contamination|health.?physic|rso|fss|dcgl|license.?term/i) != null
      || measurements.length > 0
      || boqItems.some(b => b.description?.toLowerCase().match(/rad|nuclear|decon|marssim|radiation|tritium|isotope|contamination|smear|wipe|survey.?unit|dcgl|alara|fss/));

    // ── No AI key — return smart fallback ─────────────────────────────────
    const endpoint = resolveOpenAICompatEndpoint();
    if (!endpoint.apiKey && !endpoint.isLocal) {
      return res.json({
        recommendations: nuclearFallback(!!isNuclear, bac),
        source: "fallback",
      });
    }

    // ── Build context summary for the AI ──────────────────────────────────
    const boqSummary = boqItems.slice(0, 20).map(b =>
      `${b.description} (qty: ${b.plannedQuantity} ${b.unit ?? ""}, ${b.completionPct}% done)`
    ).join("; ");

    const riskSummary = risks.slice(0, 10).map(r =>
      `${r.title} (prob:${r.probability}, impact:${r.impact})`
    ).join("; ");

    const measureSummary = [...new Set(
      measurements.map(m => `${m.category ?? "survey"} — ${m.itemType ?? ""}`.trim())
    )].slice(0, 10).join("; ");

    const savedSlugs = savedCalcs.map(c => c.tool).join(", ");

    const preFillHints: Record<string, string> = {};
    if (bac > 0) { preFillHints.bac = String(Math.round(bac)); preFillHints.ev = String(Math.round(ev)); }
    if (project.overallCompletion) preFillHints.pct = String(project.overallCompletion);

    // ── Prompt ────────────────────────────────────────────────────────────
    const systemPrompt = `You are an engineering project intelligence assistant embedded in a nuclear D&D and industrial project management system called Guardian QS (by Guardian Posse / Kojie.works).

Your task: Analyse the project context below and select 5 to 8 calculators from the CATALOG that are MOST RELEVANT to this specific project right now. Prioritise tools that:
1. Match the project's current phase and discipline (nuclear = nuclear tools first)
2. Can be pre-populated with data already available (BAC, EV, worker counts, etc.)
3. Address active risks or gaps in the project's saved calculation history
4. Avoid tools already heavily used (unless they need repeating for a new phase)

Return ONLY a JSON object with this exact shape:
{
  "recommendations": [
    {
      "slug": "<exact slug from catalog>",
      "label": "<calculator label>",
      "reason": "<one concise sentence: why this tool matters for THIS project right now>",
      "confidence": "high" | "medium" | "low",
      "preFill": { "<paramKey>": "<value>", ... }
    }
  ]
}

preFill values must use the calculator's known URL param names. Use these known param names:
- EVM: bac, ev, pv, ac
- DCGL: nuclide, surveyUnit, dcgl
- ALARA: annualDose, workersOnSite
- WRS: sampleSize
- S-Curve: bac, projectDuration
- Arc Flash: voltage, distance
- Fault Current: kva, voltage, impedance
- Wire Sizing: amps, voltage, length
- Timeline Estimator: totalCost, crewSize
- MTBF: uptime
- OEE: availability, performance, quality

CALCULATOR CATALOG:
${CALC_CATALOG}`;

    const userMessage = `PROJECT CONTEXT:
Name: ${project.name}
Address: ${project.address ?? "not set"}
Client: ${project.clientName ?? "not set"}
Status: ${project.status} | Completion: ${project.overallCompletion}%
Photo count: ${(project as any).photoCount ?? 0}
Nuclear / radiological project: ${isNuclear ? "YES" : "NO"}
BAC (from BOQ): $${Math.round(bac).toLocaleString()}
Earned Value: $${Math.round(ev).toLocaleString()}

BOQ Descriptions (top 20): ${boqSummary || "none"}
Active Risks: ${riskSummary || "none"}
Measurement Types: ${measureSummary || "none"}
Previously Run Calculators: ${savedSlugs || "none (no saved sessions yet)"}
Notes from requester: ${req.body?.notes ?? ""}`;

    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 30_000;
    const body = adaptChatBodyForEndpoint({
      model: endpoint.model,
      max_completion_tokens: 1200,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user",   content: userMessage },
      ],
    }, endpoint);

    let response = await fetch(requestUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    // Some local OpenAI-compat servers reject response_format: json_object.
    // Retry once without JSON mode and recover JSON from raw text.
    if (!response.ok && endpoint.isLocal && body.response_format) {
      const firstErr = await response.text();
      const looksLikeJsonModeRejection = response.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
      if (looksLikeJsonModeRejection) {
        console.warn("[RecommendCalc] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
        response = await fetch(requestUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(withoutJsonMode(body)),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } else {
        console.error("[RecommendCalc] OpenAI error:", firstErr);
        return res.json({ recommendations: nuclearFallback(!!isNuclear, bac), source: "fallback" });
      }
    }

    if (!response.ok) {
      const errText = await response.text();
      console.error("[RecommendCalc] OpenAI error:", errText);
      return res.json({ recommendations: nuclearFallback(!!isNuclear, bac), source: "fallback" });
    }

    const json = await response.json() as any;
    const raw  = json?.choices?.[0]?.message?.content ?? "{}";
    let parsed: { recommendations: Recommendation[] };
    try {
      parsed = extractJsonObject(raw) as { recommendations: Recommendation[] };
    } catch {
      return res.json({ recommendations: nuclearFallback(!!isNuclear, bac), source: "fallback" });
    }

    // Merge AI pre-fill with server-side known values, then dedup by slug
    const seenSlugs = new Set<string>();
    const recs = (parsed.recommendations ?? [])
      .map((r: Recommendation) => ({
        ...r,
        preFill: { ...preFillHints, ...(r.preFill ?? {}) },
      }))
      .filter((r: Recommendation) => {
        if (seenSlugs.has(r.slug)) return false;
        seenSlugs.add(r.slug);
        return true;
      });

    res.json({ recommendations: recs, source: "ai" });
  } catch (err: any) {
    console.error("[RecommendCalc]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
