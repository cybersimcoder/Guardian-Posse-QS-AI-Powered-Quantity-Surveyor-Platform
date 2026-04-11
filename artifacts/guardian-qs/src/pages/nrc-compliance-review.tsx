/**
 * NRC Document Compliance Scoring & RAI Predictor
 *
 * Scores any of the 23 decommissioning document types against actual
 * NUREG-1757 Staff Review Plan (SRP) criteria, predicts likely NRC RAIs,
 * and surfaces critical deficiencies before submission.
 *
 * This is what separates the platform from document templates —
 * it thinks like an NRC reviewer.
 */

import { useState } from "react";
import {
  Shield, Zap, AlertTriangle, CheckCircle2, XCircle, MinusCircle,
  ChevronDown, ChevronUp, FileText, AlertCircle, BarChart3,
  BookOpen, Printer, Info, Sparkles, Clock,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

// ─── Document Types ─────────────────────────────────────────────────────────
const DOC_GROUPS = [
  {
    label: "Core NRC Submittals",
    docs: [
      { value: "psdar",     label: "PSDAR — 10 CFR 50.82(a)(4)" },
      { value: "ltp",       label: "License Termination Plan — 10 CFR 50.82(a)(9)" },
      { value: "ltr",       label: "License Termination Report — 10 CFR 50.82(a)(8)" },
      { value: "annual-update", label: "PSDAR/LTP Annual Update Letter — 10 CFR 50.82(a)(7)" },
      { value: "lar",       label: "License Amendment Request — 10 CFR 50.90" },
      { value: "certifications", label: "50.82(a)(1)/(a)(2) Certifications" },
    ],
  },
  {
    label: "Radiological Survey Documents",
    docs: [
      { value: "hsa",              label: "Historical Site Assessment (HSA) — MARSSIM §4" },
      { value: "char-survey",      label: "Characterization Survey Report — MARSSIM §5–6" },
      { value: "survey-plan",      label: "Survey Plan & DQO — MARSSIM §3" },
      { value: "remediation-verify", label: "Remediation Verification Report — NUREG-1757 §5.3" },
      { value: "fssr",             label: "Final Status Survey Report (FSSR) — NUREG-1757 Vol. 2" },
    ],
  },
  {
    label: "Waste & Compliance",
    docs: [
      { value: "waste-char",        label: "Waste Characterization Report — 10 CFR 61.55" },
      { value: "llrw-manifest",     label: "LLRW Shipping Manifest — NRC Form 541/542/543" },
      { value: "restricted-release", label: "Restricted Release Agreement — 10 CFR 20.1403" },
    ],
  },
  {
    label: "Safety & Operations",
    docs: [
      { value: "dwp",              label: "D&D Work Plan (DWP) — 10 CFR 50 App. B" },
      { value: "contingency-plan", label: "Radiological Contingency Plan — 10 CFR 50.47(c)(1)" },
      { value: "rp-annual-report", label: "RP Annual Report — 10 CFR 20.2206" },
      { value: "funding-plan",     label: "Decommissioning Funding Plan — 10 CFR 50.75(f)(1)" },
    ],
  },
];

// ─── Result Types ────────────────────────────────────────────────────────────
interface SRPCriterion {
  criterion: string;
  status: "pass" | "partial" | "fail" | "na";
  explanation: string;
  nrcBasis: string;
}

interface RAIPrediction {
  likelihood: "high" | "medium" | "low";
  topic: string;
  predictedQuestion: string;
  regulatoryBasis: string;
  recommendedResponse: string;
}

interface CriticalDeficiency {
  title: string;
  description: string;
  regulatoryBasis: string;
  fix: string;
}

interface Recommendation {
  priority: "high" | "medium" | "low";
  section: string;
  recommendation: string;
}

interface ReviewResult {
  overallScore: number;
  submissionReadiness: "Ready" | "Minor Gaps" | "Major Gaps" | "Not Ready";
  executiveSummary: string;
  srpCriteria: SRPCriterion[];
  raiPredictions: RAIPrediction[];
  criticalDeficiencies: CriticalDeficiency[];
  recommendations: Recommendation[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function scoreColor(score: number) {
  if (score >= 85) return "text-green-400";
  if (score >= 65) return "text-yellow-400";
  if (score >= 40) return "text-orange-400";
  return "text-red-400";
}

function readinessColor(r: string) {
  switch (r) {
    case "Ready":       return "bg-green-900/50 border-green-600 text-green-300";
    case "Minor Gaps":  return "bg-yellow-900/50 border-yellow-600 text-yellow-300";
    case "Major Gaps":  return "bg-orange-900/50 border-orange-600 text-orange-300";
    case "Not Ready":   return "bg-red-900/50 border-red-700 text-red-300";
    default:            return "bg-slate-800 border-slate-600 text-slate-300";
  }
}

function likelihoodColor(l: string) {
  switch (l) {
    case "high":   return "border-red-600 text-red-300 bg-red-950/40";
    case "medium": return "border-yellow-600 text-yellow-300 bg-yellow-950/40";
    case "low":    return "border-slate-600 text-slate-400 bg-slate-800/40";
    default:       return "";
  }
}

function statusIcon(s: string) {
  switch (s) {
    case "pass":    return <CheckCircle2 className="h-4 w-4 text-green-400 shrink-0 mt-0.5" />;
    case "partial": return <MinusCircle className="h-4 w-4 text-yellow-400 shrink-0 mt-0.5" />;
    case "fail":    return <XCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />;
    case "na":      return <MinusCircle className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />;
    default:        return null;
  }
}

function statusLabel(s: string) {
  switch (s) {
    case "pass":    return <Badge className="bg-green-900/50 text-green-300 border-green-700 text-xs">Pass</Badge>;
    case "partial": return <Badge className="bg-yellow-900/50 text-yellow-300 border-yellow-700 text-xs">Partial</Badge>;
    case "fail":    return <Badge className="bg-red-900/50 text-red-300 border-red-700 text-xs">Fail</Badge>;
    case "na":      return <Badge className="bg-slate-800 text-slate-500 border-slate-600 text-xs">N/A</Badge>;
    default:        return null;
  }
}

const PLACEHOLDER = `Paste the text content of your document here — or summarize each section.

Example for an FSSR:
- Survey unit classification: 42 Class 1 units, 38 Class 2 units, 12 Class 3 units
- Background reference measurements: 3 reference areas (REF-01 through REF-03), 40 measurements each, mean 250 dpm/100cm²
- Statistical test: Wilcoxon Rank Sum (WRS) for Class 1, Sign Test for Class 2/3
- All 92 survey units passed applicable statistical tests at α = 0.05
- No measurements exceeded DCGL_EMC of 25,000 dpm/100cm² (Cs-137)
- MDC achieved: ≤ 450 dpm/100cm² for all survey units (< 5% of DCGL_EW)
- Dose assessment: resident farmer scenario, calculated dose < 1 mrem/yr
- Certification: all decommissioning criteria met per 10 CFR 20.1402

The more detail you provide, the more precise the review.`;

export default function NRCComplianceReview() {
  const { toast } = useToast();
  const [docType, setDocType]     = useState("");
  const [content, setContent]     = useState("");
  const [loading, setLoading]     = useState(false);
  const [result, setResult]       = useState<ReviewResult | null>(null);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    srp: true, rai: true, deficiencies: true, recs: false,
  });

  const toggleSection = (k: string) => setOpenSections(p => ({ ...p, [k]: !p[k] }));

  const analyze = async () => {
    if (!docType) { toast({ title: "Select a document type", variant: "destructive" }); return; }
    if (!content.trim()) { toast({ title: "Paste your document content", variant: "destructive" }); return; }

    setLoading(true);
    setResult(null);
    try {
      const res = await fetch(`${BASE}/api-server/api/compliance-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentType: docType, documentContent: content }),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        throw new Error(err.error || "Review failed");
      }
      const data = await res.json() as ReviewResult;
      setResult(data);
      setOpenSections({ srp: true, rai: true, deficiencies: true, recs: true });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Review failed";
      toast({ title: "Review failed", description: msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const passCount    = result?.srpCriteria.filter(c => c.status === "pass").length    ?? 0;
  const partialCount = result?.srpCriteria.filter(c => c.status === "partial").length ?? 0;
  const failCount    = result?.srpCriteria.filter(c => c.status === "fail").length    ?? 0;
  const highRAIs     = result?.raiPredictions.filter(r => r.likelihood === "high").length ?? 0;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">

      {/* Header */}
      <div className="print:hidden">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">NRC Compliance Review</h1>
            </div>
            <p className="text-slate-400 text-sm">AI-powered scoring against NUREG-1757 SRP criteria · RAI Prediction · Pre-Submittal Analysis</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">NUREG-1757 SRP</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">RAI Predictor</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Pre-Submittal</Badge>
            </div>
          </div>
          {result && (
            <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
              <Printer className="h-4 w-4 mr-2" /> Print Review
            </Button>
          )}
        </div>

        <Card className="mt-3 bg-blue-950/40 border border-blue-800/50">
          <CardContent className="p-3 text-blue-300 text-xs flex gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>This tool scores your document against the actual NUREG-1757 Staff Review Plan criteria NRC staff use to evaluate decommissioning submittals. It identifies critical deficiencies and predicts likely RAIs <strong>before</strong> you submit to NRC — giving you the chance to address reviewer questions proactively and reduce the review cycle time.</span>
          </CardContent>
        </Card>
      </div>

      {/* Input Form */}
      <Card className="bg-slate-900/60 border-slate-700 print:hidden">
        <CardContent className="p-5 space-y-4">
          <div>
            <Label className="text-sm font-medium text-slate-300">Document Type</Label>
            <Select value={docType} onValueChange={setDocType}>
              <SelectTrigger className="bg-slate-800 border-slate-600 mt-1.5 text-white">
                <SelectValue placeholder="Select the document type to score..." />
              </SelectTrigger>
              <SelectContent>
                {DOC_GROUPS.map(g => (
                  <div key={g.label}>
                    <p className="text-xs text-slate-500 px-2 py-1 font-semibold uppercase tracking-wide">{g.label}</p>
                    {g.docs.map(d => (
                      <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                    ))}
                  </div>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-sm font-medium text-slate-300">Document Content</Label>
            <p className="text-xs text-slate-500 mt-0.5 mb-1.5">Paste your document text, section summaries, or key data points. The more detail you provide, the more precise the scoring.</p>
            <Textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder={PLACEHOLDER}
              rows={12}
              className="bg-slate-800 border-slate-600 mt-1 font-mono text-xs text-slate-200 resize-none leading-relaxed"
            />
            <p className="text-xs text-slate-600 mt-1">{content.length.toLocaleString()} characters</p>
          </div>
          <Button
            onClick={analyze}
            disabled={loading || !docType || !content.trim()}
            className="w-full bg-orange-600 hover:bg-orange-700 text-white font-semibold py-2.5"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 animate-spin" />
                Analyzing against NUREG-1757 SRP criteria…
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" />
                Score Against NRC Criteria
              </span>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Results */}
      {result && (
        <div className="space-y-4">

          {/* Score Dashboard */}
          <div className="print:hidden">
            <Card className="bg-slate-900 border-slate-700">
              <CardContent className="p-5">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">NUREG-1757 SRP Compliance Score</p>
                    <div className="flex items-end gap-2">
                      <span className={`text-6xl font-black ${scoreColor(result.overallScore)}`}>{result.overallScore}</span>
                      <span className="text-slate-500 text-xl mb-1">/100</span>
                    </div>
                    <Progress value={result.overallScore} className="h-2 mt-2 w-48" />
                  </div>
                  <div className={`px-4 py-3 rounded-lg border text-center min-w-[140px] ${readinessColor(result.submissionReadiness)}`}>
                    <p className="text-xs font-semibold uppercase tracking-wide opacity-70 mb-1">Submission Readiness</p>
                    <p className="font-bold text-lg">{result.submissionReadiness}</p>
                  </div>
                </div>

                {/* Criterion Summary */}
                <div className="grid grid-cols-3 gap-3 mb-4">
                  {[
                    { label: "Pass", count: passCount,    color: "text-green-400",  bg: "bg-green-950/40 border-green-800" },
                    { label: "Partial", count: partialCount, color: "text-yellow-400", bg: "bg-yellow-950/40 border-yellow-800" },
                    { label: "Fail", count: failCount,   color: "text-red-400",    bg: "bg-red-950/40 border-red-800" },
                  ].map(s => (
                    <div key={s.label} className={`rounded-lg border p-3 text-center ${s.bg}`}>
                      <p className={`text-2xl font-bold ${s.color}`}>{s.count}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{s.label}</p>
                    </div>
                  ))}
                </div>

                {/* RAI Alert */}
                {highRAIs > 0 && (
                  <div className="p-3 bg-red-950/40 border border-red-700/50 rounded-lg flex gap-2 mb-4">
                    <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                    <p className="text-red-300 text-xs"><strong>{highRAIs} high-likelihood RAI{highRAIs > 1 ? "s" : ""}</strong> predicted — NRC staff are very likely to raise these. Address them before submitting.</p>
                  </div>
                )}

                {/* Executive Summary */}
                <div className="p-3 bg-slate-800 rounded-lg border border-slate-700">
                  <p className="text-xs text-slate-400 uppercase tracking-wide mb-1 font-semibold">AI Assessment</p>
                  <p className="text-slate-200 text-sm leading-relaxed">{result.executiveSummary}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Print header */}
          <div className="hidden print:block">
            <h2 className="text-lg font-bold">NRC COMPLIANCE REVIEW REPORT</h2>
            <p className="text-sm">Score: {result.overallScore}/100 · Readiness: {result.submissionReadiness}</p>
            <p className="text-sm">{result.executiveSummary}</p>
            <hr className="my-2" />
          </div>

          {/* SRP Criteria */}
          <Card className="bg-slate-900/60 border-slate-700">
            <CardHeader
              className="p-4 cursor-pointer flex flex-row items-center justify-between"
              onClick={() => toggleSection("srp")}
            >
              <div className="flex items-center gap-3">
                <BarChart3 className="h-5 w-5 text-orange-400" />
                <div>
                  <p className="font-semibold text-white">NUREG-1757 SRP Criteria Checklist</p>
                  <p className="text-xs text-slate-500">Staff Review Plan — criterion-by-criterion assessment</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">{result.srpCriteria.length} criteria</Badge>
                {openSections.srp ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
              </div>
            </CardHeader>
            {openSections.srp && (
              <CardContent className="px-4 pb-4 pt-0 space-y-2">
                {result.srpCriteria.map((c, i) => (
                  <div key={i} className={`p-3 rounded-lg border ${
                    c.status === "pass" ? "bg-green-950/20 border-green-800/40" :
                    c.status === "partial" ? "bg-yellow-950/20 border-yellow-800/40" :
                    c.status === "fail" ? "bg-red-950/20 border-red-800/40" :
                    "bg-slate-800/30 border-slate-700/40"
                  }`}>
                    <div className="flex items-start gap-2 justify-between">
                      <div className="flex items-start gap-2 flex-1">
                        {statusIcon(c.status)}
                        <div className="flex-1">
                          <p className="text-sm font-medium text-white">{c.criterion}</p>
                          <p className="text-xs text-slate-400 mt-0.5">{c.explanation}</p>
                          <p className="text-xs text-slate-600 mt-1 italic">{c.nrcBasis}</p>
                        </div>
                      </div>
                      <div className="shrink-0 ml-2">{statusLabel(c.status)}</div>
                    </div>
                  </div>
                ))}
              </CardContent>
            )}
          </Card>

          {/* RAI Predictions */}
          {result.raiPredictions.length > 0 && (
            <Card className="bg-slate-900/60 border-slate-700">
              <CardHeader
                className="p-4 cursor-pointer flex flex-row items-center justify-between"
                onClick={() => toggleSection("rai")}
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 text-yellow-400" />
                  <div>
                    <p className="font-semibold text-white">Predicted NRC RAIs</p>
                    <p className="text-xs text-slate-500">Requests for Additional Information likely to be sent by NRC reviewers</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {highRAIs > 0 && <Badge className="bg-red-900/50 text-red-300 border-red-700 text-xs">{highRAIs} High</Badge>}
                  <Badge variant="outline" className="text-xs">{result.raiPredictions.length} total</Badge>
                  {openSections.rai ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                </div>
              </CardHeader>
              {openSections.rai && (
                <CardContent className="px-4 pb-4 pt-0 space-y-3">
                  {result.raiPredictions.map((r, i) => (
                    <div key={i} className={`p-4 rounded-lg border ${likelihoodColor(r.likelihood)}`}>
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <Zap className="h-4 w-4 shrink-0" />
                          <span className="font-semibold text-sm">{r.topic}</span>
                        </div>
                        <Badge variant="outline" className={`text-xs capitalize ${likelihoodColor(r.likelihood)}`}>
                          {r.likelihood} likelihood
                        </Badge>
                      </div>
                      <div className="space-y-2">
                        <div className="p-2 bg-slate-900/60 rounded border border-slate-700">
                          <p className="text-xs text-slate-500 mb-1 font-semibold uppercase tracking-wide">Predicted NRC Question:</p>
                          <p className="text-sm text-slate-200 italic">"{r.predictedQuestion}"</p>
                        </div>
                        <p className="text-xs text-slate-400"><span className="text-slate-500">Regulatory basis:</span> {r.regulatoryBasis}</p>
                        <div className="p-2 bg-green-950/20 rounded border border-green-800/30">
                          <p className="text-xs text-green-400 font-semibold mb-1">Recommended pre-submittal action:</p>
                          <p className="text-xs text-slate-300">{r.recommendedResponse}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              )}
            </Card>
          )}

          {/* Critical Deficiencies */}
          {result.criticalDeficiencies.length > 0 && (
            <Card className="bg-slate-900/60 border-red-800/40">
              <CardHeader
                className="p-4 cursor-pointer flex flex-row items-center justify-between"
                onClick={() => toggleSection("deficiencies")}
              >
                <div className="flex items-center gap-3">
                  <XCircle className="h-5 w-5 text-red-400" />
                  <div>
                    <p className="font-semibold text-white">Critical Deficiencies</p>
                    <p className="text-xs text-slate-500">Items that will result in NRC rejection or mandatory revision</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className="bg-red-900/50 text-red-300 border-red-700 text-xs">{result.criticalDeficiencies.length} found</Badge>
                  {openSections.deficiencies ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                </div>
              </CardHeader>
              {openSections.deficiencies && (
                <CardContent className="px-4 pb-4 pt-0 space-y-3">
                  {result.criticalDeficiencies.map((d, i) => (
                    <div key={i} className="p-4 rounded-lg border border-red-800/40 bg-red-950/20">
                      <div className="flex items-center gap-2 mb-2">
                        <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                        <span className="font-semibold text-red-300 text-sm">{d.title}</span>
                      </div>
                      <p className="text-xs text-slate-300 mb-2">{d.description}</p>
                      <p className="text-xs text-slate-500 mb-2 italic">{d.regulatoryBasis}</p>
                      <div className="p-2 bg-slate-900/60 rounded border border-slate-700">
                        <p className="text-xs text-orange-300 font-semibold mb-1">Required fix:</p>
                        <p className="text-xs text-slate-300">{d.fix}</p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              )}
            </Card>
          )}

          {/* Recommendations */}
          {result.recommendations.length > 0 && (
            <Card className="bg-slate-900/60 border-slate-700">
              <CardHeader
                className="p-4 cursor-pointer flex flex-row items-center justify-between"
                onClick={() => toggleSection("recs")}
              >
                <div className="flex items-center gap-3">
                  <BookOpen className="h-5 w-5 text-teal-400" />
                  <div>
                    <p className="font-semibold text-white">Recommendations</p>
                    <p className="text-xs text-slate-500">Quality improvements to strengthen the submittal</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">{result.recommendations.length} items</Badge>
                  {openSections.recs ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                </div>
              </CardHeader>
              {openSections.recs && (
                <CardContent className="px-4 pb-4 pt-0 space-y-2">
                  {result.recommendations.map((r, i) => (
                    <div key={i} className={`p-3 rounded-lg border ${
                      r.priority === "high" ? "border-orange-700/40 bg-orange-950/20" :
                      r.priority === "medium" ? "border-yellow-700/30 bg-yellow-950/10" :
                      "border-slate-700 bg-slate-800/30"
                    }`}>
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-xs font-semibold text-slate-300">{r.section}</span>
                            <Badge variant="outline" className={`text-xs capitalize ${r.priority === "high" ? "border-orange-600 text-orange-300" : r.priority === "medium" ? "border-yellow-600 text-yellow-300" : "border-slate-600 text-slate-400"}`}>
                              {r.priority}
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-400">{r.recommendation}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              )}
            </Card>
          )}

          {/* Re-analyze */}
          <div className="flex justify-center print:hidden">
            <Button
              onClick={() => { setResult(null); setContent(""); }}
              variant="outline"
              className="border-slate-600 text-slate-400"
            >
              <FileText className="h-4 w-4 mr-2" /> Review Another Document
            </Button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!result && !loading && (
        <div className="text-center py-12 text-slate-500 print:hidden">
          <Shield className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="text-lg font-medium text-slate-400">NRC Reviewer AI</p>
          <p className="text-sm mt-1">Select a document type, paste your content, and get a full compliance score</p>
          <p className="text-xs mt-2 opacity-70">Powered by actual NUREG-1757 Staff Review Plan criteria</p>
        </div>
      )}
    </div>
  );
}
