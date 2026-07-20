import { Router } from "express";
import { pool } from "@workspace/db";
import { isAdmin } from "../middleware/security.js";

const router = Router();

function verifiedEmail(req: any): string | null {
  return (req as any).verifiedEmail ?? null;
}

function inherentRisk(l: number, i: number) { return l * i; }
function residualRisk(rl: number, ri: number) { return rl * ri; }

const STARTER_RISKS = [
  {
    category: "Bias & Discrimination",
    description: "AI model produces outputs that are systematically biased against protected classes, resulting in discriminatory decisions in hiring, credit, or service delivery.",
    businessImpact: "Regulatory fines, reputational damage, litigation under ECOA, Title VII, or EU AI Act Article 9.",
    likelihood: 3, impact: 4,
    existingControls: "Fairness metrics tracked in model card; bias testing suite run at model release.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "AI Ethics Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Model card v1.2; Fairness audit report Q2-2026",
  },
  {
    category: "Hallucination",
    description: "AI system generates factually incorrect, fabricated, or misleading outputs presented as authoritative information.",
    businessImpact: "Incorrect decisions, legal liability, loss of user trust, potential harm in high-stakes use cases (medical, legal, financial).",
    likelihood: 4, impact: 4,
    existingControls: "Human-in-the-loop review for critical outputs; confidence thresholds enforced; retrieval-augmented generation (RAG) in use.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "ML Engineering Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "HITL process SOP-AI-003; RAG pipeline documentation",
  },
  {
    category: "Prompt Injection",
    description: "Malicious actors craft inputs that override or bypass system instructions, causing the AI to perform unauthorized actions or leak sensitive data.",
    businessImpact: "Data exfiltration, unauthorized system access, reputational damage, regulatory violation.",
    likelihood: 3, impact: 5,
    existingControls: "Input sanitization layer; prompt boundary enforcement; red-team exercises conducted quarterly.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 4,
    riskOwner: "CISO / AI Security",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "Red Team Report 2026-Q2; Input Validation SOP-SEC-017",
  },
  {
    category: "Sensitive Data Leakage",
    description: "AI model memorizes, retrieves, or outputs PII, PHI, trade secrets, or other sensitive data from training or context windows.",
    businessImpact: "GDPR/HIPAA fines, breach notification obligations, competitive harm, litigation.",
    likelihood: 3, impact: 5,
    existingControls: "Data minimization at training time; PII scrubbing pipeline; output filtering for known sensitive patterns.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 4,
    riskOwner: "Data Protection Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "DPIA Report 2026-01; Output Filter Logs",
  },
  {
    category: "Model Drift",
    description: "AI model performance degrades over time as the distribution of real-world data diverges from training data, leading to inaccurate or unreliable outputs.",
    businessImpact: "Degraded service quality, incorrect decisions, undetected failures in production.",
    likelihood: 4, impact: 3,
    existingControls: "Monthly performance monitoring dashboards; drift detection alerts configured; retraining pipeline documented.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 2,
    riskOwner: "ML Operations Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "MLOps Monitoring Dashboard; Drift Alert Runbook",
  },
  {
    category: "Lack of Explainability",
    description: "AI decisions cannot be explained or justified to affected individuals, regulators, or auditors, creating compliance gaps and undermining trust.",
    businessImpact: "Regulatory non-compliance (EU AI Act Art. 13, GDPR Art. 22), failed audits, inability to contest incorrect decisions.",
    likelihood: 3, impact: 4,
    existingControls: "SHAP/LIME explanations generated for high-stakes decisions; explainability report template in use.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "AI Governance Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "XAI Implementation Guide v2.0; Sample Explanation Reports",
  },
  {
    category: "Unauthorized AI Access",
    description: "Unauthorized users gain access to AI systems, models, APIs, or training data through compromised credentials or misconfigured access controls.",
    businessImpact: "IP theft, model inversion attacks, data breach, regulatory violation.",
    likelihood: 2, impact: 5,
    existingControls: "RBAC enforced on all AI APIs; MFA required; API key rotation policy; access logs monitored.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 4,
    riskOwner: "CISO",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Access Control Matrix; IAM Policy AI-IAM-001",
  },
  {
    category: "Third-Party AI Risk",
    description: "Third-party AI models, APIs, or data providers introduce risks (reliability, bias, data privacy, IP) outside the organization's direct control.",
    businessImpact: "Service disruption, downstream bias propagation, IP/data liability, vendor lock-in.",
    likelihood: 3, impact: 4,
    existingControls: "Vendor AI risk assessment questionnaire completed at onboarding; contractual data processing agreements; fallback providers identified.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "Procurement / Legal",
    riskTreatment: "Transfer",
    reviewFrequency: "Annually",
    supportingEvidence: "Third-Party AI Risk Questionnaire; DPA Register 2026",
  },
  {
    category: "Regulatory Non-Compliance",
    description: "Organization fails to comply with applicable AI regulations (EU AI Act, NIST AI RMF, ISO 42001, CCPA) due to gaps in governance, documentation, or controls.",
    businessImpact: "Fines up to €35M or 7% of global turnover (EU AI Act); operational restrictions; mandatory remediation.",
    likelihood: 3, impact: 5,
    existingControls: "Regulatory watch process active; quarterly compliance reviews scheduled; AI system inventory maintained.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 4,
    riskOwner: "Chief Compliance Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "AI Regulatory Inventory; Compliance Calendar 2026",
  },
  {
    category: "AI Incident Response",
    description: "Organization lacks a tested AI-specific incident response plan, resulting in slow or ineffective response to AI failures, misuse, or harmful outputs.",
    businessImpact: "Prolonged harm, delayed breach notifications, regulatory penalty, reputational damage.",
    likelihood: 3, impact: 4,
    existingControls: "General IR plan exists; AI-specific annex drafted; tabletop exercise scheduled Q3-2026.",
    controlEffectiveness: "Low",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "CISO / AI Risk Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "IR Plan v3.1 (AI Annex draft); Tabletop Exercise Schedule",
  },
];

// ── GET /api/ai-risk-register ─────────────────────────────────────────────────
router.get("/api/ai-risk-register", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  try {
    const { rows } = await pool.query<any>(
      `SELECT * FROM ai_risk_register WHERE owner_email = $1 ORDER BY created_at ASC`,
      [email],
    );
    const enriched = rows.map((r: any) => ({
      ...r,
      inherentRisk: inherentRisk(r.likelihood, r.impact),
      residualRisk: residualRisk(r.residual_likelihood, r.residual_impact),
    }));
    res.json(enriched);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/ai-risk-register/seed ──────────────────────────────────────────
router.post("/api/ai-risk-register/seed", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  try {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM ai_risk_register WHERE owner_email = $1 LIMIT 1`,
      [email],
    );
    if ((rowCount ?? 0) > 0) {
      return res.status(409).json({ error: "Register already has entries. Clear it first or add risks individually." });
    }
    let seq = 1;
    for (const r of STARTER_RISKS) {
      const riskId = `AIR-${String(seq).padStart(3, "0")}`;
      await pool.query(
        `INSERT INTO ai_risk_register
          (risk_id, category, description, business_impact, likelihood, impact,
           existing_controls, control_effectiveness, residual_likelihood, residual_impact,
           risk_owner, risk_treatment, review_frequency, supporting_evidence,
           status, owner_email)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'Open',$15)`,
        [riskId, r.category, r.description, r.businessImpact, r.likelihood, r.impact,
          r.existingControls, r.controlEffectiveness, r.residualLikelihood, r.residualImpact,
          r.riskOwner, r.riskTreatment, r.reviewFrequency, r.supportingEvidence, email],
      );
      seq++;
    }
    res.json({ seeded: STARTER_RISKS.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/ai-risk-register ────────────────────────────────────────────────
router.post("/api/ai-risk-register", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  const b = req.body as any;
  try {
    const { rows: existing } = await pool.query<{ risk_id: string }>(
      `SELECT risk_id FROM ai_risk_register WHERE owner_email = $1 ORDER BY created_at DESC LIMIT 1`,
      [email],
    );
    let nextSeq = 1;
    if (existing.length > 0) {
      const last = existing[0].risk_id;
      const n = parseInt(last.replace(/[^0-9]/g, ""), 10);
      if (!isNaN(n)) nextSeq = n + 1;
    }
    const riskId = b.riskId || `AIR-${String(nextSeq).padStart(3, "0")}`;
    const { rows } = await pool.query<any>(
      `INSERT INTO ai_risk_register
        (risk_id, category, description, business_impact, likelihood, impact,
         existing_controls, control_effectiveness, residual_likelihood, residual_impact,
         risk_owner, risk_treatment, review_frequency, supporting_evidence,
         status, last_reviewed_at, owner_email)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING *`,
      [riskId, b.category, b.description, b.businessImpact ?? null,
        b.likelihood ?? 3, b.impact ?? 3,
        b.existingControls ?? null, b.controlEffectiveness ?? "Medium",
        b.residualLikelihood ?? 2, b.residualImpact ?? 2,
        b.riskOwner ?? null, b.riskTreatment ?? "Mitigate",
        b.reviewFrequency ?? "Quarterly", b.supportingEvidence ?? null,
        b.status ?? "Open", b.lastReviewedAt ?? null, email],
    );
    const r = rows[0];
    res.status(201).json({ ...r, inherentRisk: inherentRisk(r.likelihood, r.impact), residualRisk: residualRisk(r.residual_likelihood, r.residual_impact) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── PUT /api/ai-risk-register/:id ────────────────────────────────────────────
router.put("/api/ai-risk-register/:id", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id, 10);
  const b = req.body as any;
  try {
    const { rows } = await pool.query<any>(
      `UPDATE ai_risk_register SET
        category = $1, description = $2, business_impact = $3,
        likelihood = $4, impact = $5, existing_controls = $6,
        control_effectiveness = $7, residual_likelihood = $8, residual_impact = $9,
        risk_owner = $10, risk_treatment = $11, review_frequency = $12,
        supporting_evidence = $13, status = $14, last_reviewed_at = $15,
        updated_at = NOW()
       WHERE id = $16 AND owner_email = $17
       RETURNING *`,
      [b.category, b.description, b.businessImpact ?? null,
        b.likelihood, b.impact, b.existingControls ?? null,
        b.controlEffectiveness, b.residualLikelihood, b.residualImpact,
        b.riskOwner ?? null, b.riskTreatment, b.reviewFrequency,
        b.supportingEvidence ?? null, b.status, b.lastReviewedAt ?? null,
        id, email],
    );
    if (!rows[0]) return res.status(404).json({ error: "Not found" });
    const r = rows[0];
    res.json({ ...r, inherentRisk: inherentRisk(r.likelihood, r.impact), residualRisk: residualRisk(r.residual_likelihood, r.residual_impact) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/ai-risk-register/:id ─────────────────────────────────────────
router.delete("/api/ai-risk-register/:id", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id, 10);
  try {
    await pool.query(`DELETE FROM ai_risk_register WHERE id = $1 AND owner_email = $2`, [id, email]);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
