/**
 * NDA Isotope-ID Assist — Grok-Heavy reasoning over gamma-spec peak lists
 *
 * POST /api/nda-isotope-id
 * Body: { peaks: Array<{ energyKev: number; netCounts: number; fwhmKev?: number }>, sampleContext?: string }
 *
 * Returns candidate-isotope identifications keyed to the principal photopeaks
 * the analyst entered. Pure assist — the deterministic NDA report math is
 * unchanged. The analyst confirms / overrides every result.
 *
 * Provider: Grok-4 by default (long context + chain-of-reasoning across many
 * peaks). Falls back to OpenAI if Grok is unavailable.
 *
 * The output schema is:
 *   {
 *     candidates: [{ isotope, halfLife, principalPeaksKev, matchedPeaksKev,
 *                    confidence, branchingNotes, regulatoryNotes }],
 *     interferences: string[],
 *     recommendations: string[],
 *     provider: string
 *   }
 */
import { Router } from "express";
import { chatWithFallback } from "../lib/aiClient.js";
import { sanitizeAiInput, PromptInjectionError } from "../lib/promptSanitizer.js";

const router = Router();

interface PeakIn { energyKev?: unknown; netCounts?: unknown; fwhmKev?: unknown; }

interface IsotopeCandidate {
  isotope: string;
  halfLife: string;
  principalPeaksKev: number[];
  matchedPeaksKev: number[];
  confidence: "high" | "medium" | "low";
  branchingNotes: string;
  regulatoryNotes: string;
}
interface AssistResult {
  candidates: IsotopeCandidate[];
  interferences: string[];
  recommendations: string[];
}

const SYSTEM_PROMPT = `
You are a senior gamma spectroscopist with 25+ years of experience in radiological characterization for D&D, waste characterization (10 CFR 61.55), and Type B/A1/A2 transport (49 CFR 173.435). You identify isotopes from peak lists produced by HPGe and NaI(Tl) detectors.

Given a list of photopeaks (energy in keV + net counts, optionally FWHM), identify the most likely candidate radionuclides. Use principal photopeak energies, branching ratios, and known interferences. Consider:

- Common nuclear-decommissioning isotopes: Cs-137 (661.7), Co-60 (1173.2/1332.5), Eu-152 (121.8/344.3/778.9/964.1/1408), Eu-154 (123.1/723.3/1004/1274.4), Am-241 (59.5), Na-22 (511/1274.5), Mn-54 (834.8), Zn-65 (1115.5), Ag-110m (657.8/884.7/937.5/1384.3), Sb-125 (427.9/600.6/635.9), Ru-106/Rh-106 (511.9/621.9), Ce-144/Pr-144 (133.5/696.5/2185.7), Sr-90/Y-90 (no gamma — note pure beta), Ni-63 (no gamma — note pure beta), C-14/H-3 (no gamma).
- 511 keV annihilation indicates positron emitter or pair-production from a >1.022 MeV emitter — note both possibilities.
- True coincidence summing in Co-60 (sum peak at 2505 keV) and Eu-152.
- Common interferences: U-235 (185.7) vs Ra-226 (186.2); K-40 (1460.8) is universal background.
- Background line typical at 609.3 (Bi-214, U-238 series) and 1764.5 (Bi-214).

Confidence levels:
- "high": ≥2 principal peaks matched within 1 keV with branching ratios consistent
- "medium": 1 principal + ≥1 secondary peak, or 2+ peaks with one having interference question
- "low": 1 peak only, or peak energy borderline match with significant alternative candidate

Return ONLY this JSON structure:
{
  "candidates": [
    {
      "isotope": "Cs-137",
      "halfLife": "30.05 yr",
      "principalPeaksKev": [661.7],
      "matchedPeaksKev": [661.5],
      "confidence": "high",
      "branchingNotes": "85.1% intensity; only principal photopeak. No competing isotopes at this energy in typical decom inventory.",
      "regulatoryNotes": "10 CFR 61.55 Class A/B/C indicator nuclide; A2 = 0.6 TBq for Type A package per 49 CFR 173.435."
    }
  ],
  "interferences": ["short notes about any peaks with multiple plausible identifications"],
  "recommendations": ["next-step suggestions: efficiency calibration verification, longer count, region-of-interest refinement, etc."]
}

Maximum 8 candidates. Maximum 6 interference notes. Maximum 5 recommendations. Be precise with peak energies (1 decimal). Where the analyst has not provided FWHM, do not infer detector type.
`.trim();

router.post("/nda-isotope-id", async (req, res) => {
  const rawPeaks = req.body?.peaks;
  const rawCtx = req.body?.sampleContext;
  if (!Array.isArray(rawPeaks) || rawPeaks.length === 0) {
    return res.status(400).json({ error: "peaks (non-empty array) is required" });
  }
  if (rawPeaks.length > 50) {
    return res.status(400).json({ error: "peaks limited to 50 per request" });
  }

  const peaks = (rawPeaks as PeakIn[]).map(p => ({
    energyKev: typeof p.energyKev === "number" ? p.energyKev : Number(p.energyKev),
    netCounts: typeof p.netCounts === "number" ? p.netCounts : Number(p.netCounts),
    fwhmKev:   typeof p.fwhmKev   === "number" ? p.fwhmKev   : (p.fwhmKev != null ? Number(p.fwhmKev) : undefined),
  })).filter(p => Number.isFinite(p.energyKev) && p.energyKev > 0);

  if (peaks.length === 0) {
    return res.status(400).json({ error: "no valid peaks (energyKev required, must be > 0)" });
  }

  let sampleContext = "";
  if (typeof rawCtx === "string" && rawCtx.trim()) {
    try {
      sampleContext = sanitizeAiInput(rawCtx, "sampleContext", 600);
    } catch (e) {
      if (e instanceof PromptInjectionError) {
        return res.status(400).json({ error: `Rejected sampleContext (${e.attackType}). Use plain descriptive text only.` });
      }
      throw e;
    }
  }

  const peakTable = peaks
    .sort((a, b) => a.energyKev - b.energyKev)
    .map(p => `${p.energyKev.toFixed(1)} keV · ${Number.isFinite(p.netCounts) ? p.netCounts.toFixed(0) : "—"} net counts${p.fwhmKev ? ` · FWHM ${p.fwhmKev.toFixed(2)}` : ""}`)
    .join("\n");

  const userMsg = `
${sampleContext ? `SAMPLE CONTEXT:\n${sampleContext}\n\n` : ""}PEAK LIST (${peaks.length} peaks):
${peakTable}

Identify the most likely radionuclides present. List candidates ordered by confidence (high first). Note any interferences and recommend next steps.
`.trim();

  try {
    const result = await chatWithFallback<AssistResult>(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: userMsg },
      ],
      // Use grok-fast (x-ai/grok-4-fast) — full grok-4 hangs upstream at
      // OpenRouter and pushes us past the edge-proxy timeout. GPT-4o
      // remains the fallback so any provider outage degrades gracefully.
      "grok-fast",
      "openai",
      // Same split-budget pattern as lead-on-pipe-ai: cap primary so the
      // fallback always gets to run before the edge proxy returns HTML.
      { jsonMode: true, temperature: 0.1, maxTokens: 1400, timeoutMs: 50_000, primaryTimeoutMs: 22_000 },
    );

    if (!result.json) {
      return res.status(502).json({ error: "AI returned non-JSON response", raw: result.content.slice(0, 240) });
    }
    // Minimal schema coercion — guarantee arrays exist and trim sizes so a
    // malformed model response cannot break the client renderer.
    const j = result.json as Partial<AssistResult>;
    const safe: AssistResult = {
      candidates: Array.isArray(j.candidates)
        ? j.candidates.slice(0, 8).map(c => ({
            isotope:           String(c?.isotope ?? "").slice(0, 24) || "Unknown",
            halfLife:          String(c?.halfLife ?? "").slice(0, 32),
            principalPeaksKev: Array.isArray(c?.principalPeaksKev) ? c.principalPeaksKev.filter(n => Number.isFinite(n)).slice(0, 6) : [],
            matchedPeaksKev:   Array.isArray(c?.matchedPeaksKev)   ? c.matchedPeaksKev.filter(n => Number.isFinite(n)).slice(0, 6)   : [],
            confidence:        c?.confidence === "high" || c?.confidence === "medium" || c?.confidence === "low" ? c.confidence : "low",
            branchingNotes:    String(c?.branchingNotes ?? "").slice(0, 600),
            regulatoryNotes:   String(c?.regulatoryNotes ?? "").slice(0, 600),
          }))
        : [],
      interferences:   Array.isArray(j.interferences)   ? j.interferences.filter(s => typeof s === "string").slice(0, 6).map(s => s.slice(0, 400)) : [],
      recommendations: Array.isArray(j.recommendations) ? j.recommendations.filter(s => typeof s === "string").slice(0, 5).map(s => s.slice(0, 400)) : [],
    };
    return res.json({ ...safe, provider: result.provider, model: result.model });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[NDA Isotope ID]", msg);
    if (msg.includes("timed out")) return res.status(504).json({ error: "AI request timed out — try fewer peaks or retry" });
    if (msg.includes("no API key")) return res.status(503).json({ error: "AI provider not configured" });
    return res.status(500).json({ error: "Internal AI error" });
  }
});

export default router;
