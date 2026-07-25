/**
 * Nuclear D&D Regulatory Skills — Client-Side / Offline Edition
 *
 * Mirror of the server-side nuclear-dd-knowledge.ts, packaged for the browser
 * bundle. Used by SpiderClaw local-model pages and the desktop offline build
 * to inject regulatory context into `/__ai/chat` and similar local endpoints.
 *
 * Because this runs in the browser (or Electron renderer), it must be:
 *   - Zero-dependency (no Node.js APIs)
 *   - Bundle-weight-conscious (blocks are compact but complete)
 *   - Safe to import in any React component
 *
 * Usage:
 *   import { buildSparkSystemContext, detectNuclearTopics } from "./nuclear-dd-skills";
 *
 *   // In sparkChat() calls — prepend as the system message:
 *   const systemContext = buildSparkSystemContext(userMessage);
 *   await sparkChat(model, [
 *     { role: "system", content: systemContext },
 *     ...history,
 *     { role: "user", content: userMessage },
 *   ]);
 */

interface SkillBlock {
  topics: string[];
  title: string;
  content: string;
}

const SKILL_BLOCKS: Record<string, SkillBlock> = {

  marssim_fss: {
    topics: ["marssim", "fss", "final status survey", "survey unit", "class 1", "class 2", "class 3", "nureg-1575"],
    title: "MARSSIM Final Status Survey (NUREG-1575 Rev.1)",
    content:
`MARSSIM (NUREG-1575 Rev.1) is the NRC standard for final status surveys before license termination.
Survey unit classification: Class 1 = highest contamination potential (structures ≤100 m², land ≤2,500 m²); Class 2 = lower potential; Class 3 = negligible residual activity expected.
Minimum sample counts: 16–20 measurements per Class 1 survey unit (α=0.05, β=0.10 per Table 5-4).
Scan coverage: 100% required for Class 1 and Class 2 areas. MDC_scan must be ≤DCGL_EMC.
Reference area: same material/geology, demonstrably free of contamination, used as WRS background baseline.
FSS report format: NUREG-1575 Appendix H — omitting any section triggers an NRC RAI.`,
  },

  wrs_sign_test: {
    topics: ["wrs", "wilcoxon", "rank sum", "sign test", "statistical test"],
    title: "WRS & Sign Tests (MARSSIM §§5.5–5.6)",
    content:
`WRS Test: Pool survey unit (n₁) + reference area (n₂) measurements; rank 1 to N; W = sum of survey-unit ranks.
PASS if W < W_α from Table A-3 (n₁, n₂, α=0.05). FAIL if W ≥ W_α → remediate and re-survey.
Sign Test: count Sᵤ = measurements exceeding DCGL_W. PASS if Sᵤ ≤ critical value (Table A-4).
EMC rule: ANY single measurement above DCGL_EMC triggers a mandatory Elevated Measurement Comparison investigation — cannot be averaged away. Both WRS (or Sign) AND EMC must pass for NRC acceptance.`,
  },

  dcgl: {
    topics: ["dcgl", "dcgl_w", "dcgl_emc", "derived concentration", "dose conversion", "area factor"],
    title: "DCGL Derivation (MARSSIM §5 / NUREG/CR-5512)",
    content:
`DCGL_W = 25 mrem/yr ÷ (Σ pathway DCFs × occupancy factors). DCFs from NUREG/CR-5512.
NRC-published DCGL_W examples (residential, surface):
  C-14: 5,000 dpm/100cm² | H-3: 15,000 dpm/100cm²  (LSC smear ONLY — no direct scan possible)
  Co-60: 50 Bq/cm² | Cs-137: 66 Bq/cm² | Am-241: 0.04 Bq/cm²
DCGL_EMC = DCGL_W × Area Factor (Table B-5): large areas AF≈1.0; 1 m² AF=10–100.
Multi-isotope: Sum of Fractions = Σ(cᵢ / DCGL_Wᵢ) ≤ 1.0.`,
  },

  license_termination: {
    topics: ["license termination", "ltp", "50.82", "10 cfr 50.82", "psdar", "dsar", "unrestricted release"],
    title: "License Termination Process (10 CFR 50.82)",
    content:
`Key milestones: (1) Permanent cessation cert → (2) Fuel removal cert → (3) PSDAR within 2 years of PCS.
PSDAR: describes planned activities, milestone schedule, 5-year cost estimate, environmental impact. NRC 60-day public comment.
License Termination Plan (LTP): submitted ≥2 years before FSS. Contains FSS methodology, DCGL basis, ALARA plan, QA plan.
DSAR (NUREG-1700 Rev.2): submitted with LTP; replaces FSAR for decommissioning phase.
60-year limit from PCS; trust fund per 10 CFR 50.75(b). RAI response window: 30 days (60–90 day extensions available).`,
  },

  alara: {
    topics: ["alara", "as low as reasonably achievable", "20.1101", "radiation protection", "action level", "dosimetry"],
    title: "ALARA (10 CFR 20.1101(b))",
    content:
`10 CFR 20.1101(b): use procedures and engineering controls to achieve doses ALARA.
Occupational limits: 5,000 mrem/yr TEDE; 15,000 mrem/yr lens; 50,000 mrem/yr extremity.
Public: 100 mrem/yr from licensed operations (20.1301).
AL-1 (notify RP): 10–25% of annual limit/quarter. AL-2 (formal review + corrective action): 25–50%.
Records: 10 CFR 20.2106 — individual monitoring results kept until NRC terminates license.`,
  },

  llrw: {
    topics: ["llrw", "low-level radioactive waste", "waste classification", "class a", "class b", "class c", "61.55", "gtcc"],
    title: "LLRW Classification (10 CFR 61.55)",
    content:
`Class A: C-14 ≤8 Ci/m³ | H-3 ≤40 | Co-60 ≤700 | Cs-137 ≤1 | Sr-90 ≤0.04
Class B: C-14 ≤80 | H-3 ≤4,000 | Cs-137 ≤44 | Sr-90 ≤150 (must meet waste form stability requirements)
Class C: C-14 ≤2,000 | Cs-137 ≤4,600 | Sr-90 ≤7,000 | Am-241 ≤3.5 | Pu-239 ≤0.2 (5m intruder barrier required)
GTCC: exceeds Class C — no licensed commercial near-surface disposal; requires NRC 10 CFR 20.2002 approval.
Sum of fractions: Σ(Cᵢ / Class_C_limitᵢ) ≤ 1.0 for mixed waste.`,
  },

  instruments: {
    topics: ["instrument calibration", "radiological survey", "detector", "lsc", "smear", "wipe", "mdc", "scan survey", "proportional counter"],
    title: "Survey Instruments & Calibration (NUREG-1575 §6 / RG 1.86)",
    content:
`Alpha (Am-241, Pu-239, Ra-226): large-area proportional counter ≥300 cm². Scan speed ≤0.5 m/s. Alpha range ~4 cm in air — dust/water invalidates readings. Confirm with smear + alpha spectrometry.
Beta/gamma (Co-60, Cs-137, Sr-90): GM thin-window (≤7 mg/cm²) or plastic scintillator. Correct for geometry and backscatter.
C-14 and H-3 (pure beta, low energy): DIRECT SCANNING IMPOSSIBLE. Use smear wipes → LSC only. Wipe efficiency ≥10% (30% target) must be documented.
Calibration: ≤12-month interval before FSS; NIST-traceable source; MDC must be ≤DCGL_EMC. Records must be available to NRC on request.`,
  },

  dcma: {
    topics: ["dcma", "dcma 14", "14-point", "schedule health", "cpli", "bei", "spi", "negative float", "hard constraint"],
    title: "DCMA 14-Point Assessment (DCMA-EA PAM 200.1 / DOE O 413.3B)",
    content:
`14 checks and pass thresholds:
1–2. Logic (missing P/S) <5% | 3. Leads (neg lag) 0% | 4. Lags <5% | 5. Non-FS rels <5%
6. Hard constraints <5% | 7. High float (>44wd) <5% | 8. Negative float 0% | 9. High duration <5%
10. Invalid dates 0% | 11. Missed tasks <5% | 12. CPLI ≥0.95 | 13. BEI ≥0.95 | 14. SPI ≥0.95
D&D priority: negative float (8), invalid dates (10), hard constraints (6) cascade directly to NRC milestone breaches.
Score: <60% deficient | 60–79% marginal | 80–89% acceptable | ≥90% compliant.`,
  },

  psdar_hsa: {
    topics: ["psdar", "hsa", "historical site assessment", "dsar", "nureg-1700", "site characterization", "scoping survey"],
    title: "PSDAR / HSA / DSAR (NUREG-1700 Rev.2)",
    content:
`HSA (NUREG-1700 §4.1 / 10 CFR 20.1401): identifies where radioactive materials were used/released; classifies land and structures into Class 1/2/3 potential. Sources: operating records, prior surveys, NRC inspections, worker interviews. Site-specific — generic templates trigger RAIs.
PSDAR (10 CFR 50.82(a)(3)): within 2 years of PCS. Must include: planned activities, milestone schedule, 5-year cost estimate, environmental impact, justification that planned activities won't impair ultimate decommissioning. Annual updates if cost/schedule change >10%.
DSAR (NUREG-1700 Rev.2): replaces FSAR. Describes facility in decommissioning config, accident analysis, RP program, waste management, emergency plan, security plan. NRC uses Appendix B as review checklist.`,
  },

  spent_fuel: {
    topics: ["isfsi", "spent fuel", "dry cask", "sfp", "fuel transfer", "10 cfr 72", "50.54(bb)", "safstor"],
    title: "Spent Fuel / ISFSI (10 CFR 72 / 10 CFR 50.54(bb))",
    content:
`10 CFR 50.54(bb): must maintain spent fuel management program and financial assurance if license is transferred/terminated.
SFP to ISFSI transfer: typically 5–7 years post-discharge minimum (thermal limit), some casks accept <5 years with reduced loading. 10 CFR 72.212 confirmation required before first dry cask loading.
10 CFR 72: governs ISFSI operations under site-specific or general license (CoC under 10 CFR 72.214).
NRC resident inspector on-site for all dry cask loading campaigns — major critical-path schedule driver.
SAFSTOR option: operate SFP in safe storage for up to 60 years post-PCS while fuel cools, then DECON. 60-year overall deadline still applies.`,
  },

};

/**
 * Detect nuclear D&D regulatory topics in a user message.
 * Returns matching block keys.
 */
export function detectNuclearTopics(text: string): string[] {
  const lower = text.toLowerCase();
  return Object.entries(SKILL_BLOCKS)
    .filter(([, block]) => block.topics.some(kw => lower.includes(kw)))
    .map(([key]) => key);
}

/**
 * Build a system-level context string for SpiderClaw / local model calls.
 *
 * Pass this as the `content` of a `{ role: "system" }` message at the top of
 * the sparkChat messages array. The local model will use it as its nuclear D&D
 * knowledge base when answering the user's question.
 *
 * If no topics are detected and `forceAll` is false, returns the KOJIE identity
 * block only (no regulatory detail — avoids wasting tokens for off-topic questions).
 *
 * @param userMessage  The user's current message (used for topic detection).
 * @param forceAll     Inject all skill blocks regardless of topic detection.
 *                     Use for RAG / shootout contexts where any question may
 *                     touch regulatory territory.
 */
export function buildSparkSystemContext(
  userMessage: string,
  forceAll = false,
): string {
  const BASE =
    `You are KOJIE, a nuclear decommissioning & D&D regulatory AI assistant built by Guardian Posse / Collins Federal Services. ` +
    `You have deep expertise in MARSSIM, NRC licensing, 10 CFR, NUREG documents, DCGL derivation, LLRW classification, DCMA schedule analysis, and ALARA. ` +
    `Be precise. Cite specific CFR sections and NUREG document numbers. Never fabricate regulation numbers or DCGL values. ` +
    `If regulatory data is not in your context, say so and point the user to the applicable NUREG document.`;

  const detectedKeys = detectNuclearTopics(userMessage);
  const keys = forceAll
    ? Object.keys(SKILL_BLOCKS)
    : detectedKeys.length > 0
    ? detectedKeys
    : [];

  if (keys.length === 0) return BASE;

  const blockText = keys
    .map(k => SKILL_BLOCKS[k])
    .filter(Boolean)
    .map(b => `[[ ${b.title} ]]\n${b.content}`)
    .join("\n\n");

  return (
    BASE +
    "\n\n─────────────────────────────────────\n" +
    "NUCLEAR D&D REGULATORY KNOWLEDGE (use when answering):\n\n" +
    blockText +
    "\n─────────────────────────────────────"
  );
}

/**
 * Minimal system context for non-nuclear questions — keeps KOJIE on-scope
 * without loading the full regulatory reference into every call.
 */
export const KOJIE_BASE_CONTEXT =
  `You are KOJIE, a nuclear decommissioning & D&D project intelligence assistant (Guardian Posse / Collins Federal Services). ` +
  `Focus: MARSSIM, NRC licensing, 10 CFR, DCGL, LLRW, DCMA schedule analysis, ALARA. ` +
  `Cite specific regulation numbers. Never fabricate DCGL values or survey results.`;
