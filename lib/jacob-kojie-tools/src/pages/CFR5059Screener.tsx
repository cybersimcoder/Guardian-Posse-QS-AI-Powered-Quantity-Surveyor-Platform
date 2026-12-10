/**
 * 10 CFR 50.59 Change Evaluation Screening Tool
 *
 * Guides the user through the NRC's 10 CFR 50.59 process — the regulatory
 * mechanism that determines whether a proposed change to a nuclear facility,
 * procedure, or test/experiment requires a License Amendment Request (LAR)
 * or may be implemented without prior NRC approval.
 *
 * Regulatory basis:
 *   • 10 CFR 50.59 — Changes, tests, and experiments
 *   • RG 1.187 — Guidance for implementation of 10 CFR 50.59
 *   • NEI 96-07 Rev. 1 — Guidelines for 10 CFR 50.59 implementation
 *   • NUREG-1764 — Guidance for the review of changes, tests, and experiments
 *
 * The 8 criteria of 50.59(c)(2):
 *   (i)   More than minimal increase in frequency of previously evaluated accident
 *   (ii)  More than minimal increase in likelihood of SSC malfunction
 *   (iii) More than minimal increase in consequences of previously evaluated accident
 *   (iv)  More than minimal increase in consequences of SSC malfunction
 *   (v)   Create possibility of a different type of accident
 *   (vi)  Create possibility of SSC malfunction with a different result
 *   (vii) Exceed/alter a design basis limit for a fission product barrier
 *   (viii)Depart from a method of evaluation in the UFSAR
 */

import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  FileText, CheckCircle2, XCircle, AlertTriangle, ChevronDown, ChevronUp,
  Shield, Printer, RotateCcw, ClipboardList, Info, BookOpen,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// ─── Types ────────────────────────────────────────────────────────────────────

type Answer = "yes" | "no" | "uncertain" | null;

interface Criterion {
  id: string;
  ref: string;
  label: string;
  question: string;
  guidance: string;
  neiRef: string;
}

interface ChangeInfo {
  facility: string;
  changeNumber: string;
  preparedBy: string;
  date: string;
  changeType: string;
  description: string;
  sscAffected: string;
  safetyFunctionAffected: string;
  ufsarSection: string;
}

// ─── 10 CFR 50.59(c)(2) Eight Criteria ───────────────────────────────────────

const CRITERIA: Criterion[] = [
  {
    id: "c2i",
    ref: "50.59(c)(2)(i)",
    label: "Accident Frequency",
    question: "Does the proposed activity result in more than a minimal increase in the frequency of occurrence of an accident previously evaluated in the UFSAR?",
    guidance: "Consider whether the change affects initiating event frequency, system/component reliability, or human factors that could increase accident initiation probability. 'More than minimal' is generally interpreted as a factor of ~2× or more increase in frequency per NEI 96-07.",
    neiRef: "NEI 96-07 §4.3.1",
  },
  {
    id: "c2ii",
    ref: "50.59(c)(2)(ii)",
    label: "SSC Malfunction Likelihood",
    question: "Does the proposed activity result in more than a minimal increase in the likelihood of occurrence of a malfunction of a structure, system, or component (SSC) important to safety previously evaluated in the UFSAR?",
    guidance: "Evaluate whether the change increases failure probability of safety-related or important-to-safety SSCs. Consider direct effects (increased stress, reduced margin) and indirect effects (increased demand). A minimal increase is generally less than a factor of 2 in probability.",
    neiRef: "NEI 96-07 §4.3.2",
  },
  {
    id: "c2iii",
    ref: "50.59(c)(2)(iii)",
    label: "Accident Consequences",
    question: "Does the proposed activity result in more than a minimal increase in the consequences of an accident previously evaluated in the UFSAR?",
    guidance: "Assess whether source term, release pathway, timing, or dose receptor assumptions change adversely. Dose consequences must remain within regulatory limits (10 CFR 50.67, GDC, site-specific limits). 'More than minimal' generally means the change moves consequences closer to the acceptance criterion.",
    neiRef: "NEI 96-07 §4.3.3",
  },
  {
    id: "c2iv",
    ref: "50.59(c)(2)(iv)",
    label: "SSC Malfunction Consequences",
    question: "Does the proposed activity result in more than a minimal increase in the consequences of a malfunction of a structure, system, or component important to safety previously evaluated in the UFSAR?",
    guidance: "If a safety system fails during the proposed change, are the consequences worse than already analyzed? Evaluate effects on mitigating function, fission product barrier integrity, and dose limits. Consider single-failure criterion if applicable.",
    neiRef: "NEI 96-07 §4.3.4",
  },
  {
    id: "c2v",
    ref: "50.59(c)(2)(v)",
    label: "New Accident Type",
    question: "Does the proposed activity create a possibility for an accident of a different type than any previously evaluated in the UFSAR?",
    guidance: "Determine whether a new initiating event or failure mode could arise that is not bounded by the existing accident analysis. This is a qualitative assessment — if a new failure mechanism is plausible and not covered by current analyses, this criterion is met regardless of frequency or consequences.",
    neiRef: "NEI 96-07 §4.3.5",
  },
  {
    id: "c2vi",
    ref: "50.59(c)(2)(vi)",
    label: "New SSC Malfunction Result",
    question: "Does the proposed activity create a possibility for a malfunction of an SSC important to safety with a different result than any previously evaluated in the UFSAR?",
    guidance: "Would a malfunction of the affected SSC — under the new configuration — produce an outcome not previously analyzed? Focus on whether the failure mode or its consequences fall outside the existing analysis envelope. New failure modes (e.g., new failure mechanisms, new dependencies) typically satisfy this criterion.",
    neiRef: "NEI 96-07 §4.3.6",
  },
  {
    id: "c2vii",
    ref: "50.59(c)(2)(vii)",
    label: "Fission Product Barrier Limit",
    question: "Does the proposed activity result in a design basis limit for a fission product barrier as specified in the UFSAR being exceeded or altered?",
    guidance: "Fission product barriers are the fuel cladding, reactor coolant pressure boundary, and containment. Evaluate whether the change exceeds or alters any design limit (peak clad temp, pressure limits, leakage rate) for these barriers. 'Altered' means changed — not necessarily worsened — in the licensing basis.",
    neiRef: "NEI 96-07 §4.3.7",
  },
  {
    id: "c2viii",
    ref: "50.59(c)(2)(viii)",
    label: "Evaluation Methodology",
    question: "Does the proposed activity result in a departure from a method of evaluation described in the UFSAR used in establishing the design bases or in the safety analyses?",
    guidance: "This applies when the change uses a calculation method, computer code, or analytical methodology different from or outside the approved validation envelope of the method described in the UFSAR. NRC approval of an alternate method is typically required if the answer is yes.",
    neiRef: "NEI 96-07 §4.3.8",
  },
];

// ─── Applicability Screen questions ──────────────────────────────────────────

interface AppScreen {
  id: string;
  question: string;
  note: string;
  yesImplication: string;
}

const APP_SCREENS: AppScreen[] = [
  {
    id: "a1",
    question: "Is the proposed change to the facility, procedures, or tests/experiments as described in the current UFSAR?",
    note: "If the change is not described in the UFSAR, it may not be subject to 50.59. However, if the change brings a new item into the UFSAR scope, further evaluation is needed.",
    yesImplication: "Subject to 50.59 evaluation",
  },
  {
    id: "a2",
    question: "Is the proposed change covered by 10 CFR 50.54(a) (administrative/procedural), 50.54(p) (emergency plan), 50.54(q) (emergency procedures), or another more-specific rule?",
    note: "Changes governed by other specific regulations are generally exempt from 50.59 for those aspects. However, 50.59 may still apply to the underlying facility change.",
    yesImplication: "May be exempt — confirm with applicable rule",
  },
  {
    id: "a3",
    question: "Is this change a test or experiment not described in the UFSAR that could affect SSCs important to safety?",
    note: "Tests or experiments that affect safety-related or important-to-safety SSCs and are not already bounded by the UFSAR must be evaluated under 50.59.",
    yesImplication: "Subject to 50.59 evaluation",
  },
  {
    id: "a4",
    question: "Has a 50.59 Screening been performed and documented showing this change is clearly bounded by existing UFSAR analyses with no change to design function, method, or assumed values?",
    note: "A documented screening can conclude 'No Evaluation Required' if the change has no effect on nuclear safety. This must be recorded and available for NRC inspection.",
    yesImplication: "Screening may conclude no evaluation required — document basis",
  },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const CHANGE_TYPES = [
  "Procedure Change (OP/AP/EP/RP/MP)",
  "Design Change / Modification",
  "Test or Experiment",
  "Temporary Configuration Change",
  "Software / I&C Modification",
  "Administrative Change",
  "Facility Change (physical plant)",
  "Other",
];

function AnswerButton({ value, current, onSelect, color }: {
  value: Answer; current: Answer; onSelect: (v: Answer) => void; color: string;
}) {
  const labels: Record<string, string> = { yes: "YES", no: "NO", uncertain: "UNCERTAIN" };
  const base = "text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer select-none";
  const active = color;
  const inactive = "border-border text-muted-foreground hover:bg-foreground/5";
  return (
    <button className={`${base} ${current === value ? active : inactive}`}
      onClick={() => onSelect(value === current ? null : value)}>
      {labels[value!]}
    </button>
  );
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function CFR5059Screener() {
  const [step, setStep] = useState<"info" | "app" | "eval" | "result">("info");
  const [showRef, setShowRef] = useState(false);

  const [info, setInfo] = useState<ChangeInfo>({
    facility: "", changeNumber: "", preparedBy: "", date: "",
    changeType: "", description: "", sscAffected: "", safetyFunctionAffected: "", ufsarSection: "",
  });

  const [appAnswers, setAppAnswers] = useState<Record<string, Answer>>({});
  const [criteriaAnswers, setCriteriaAnswers] = useState<Record<string, Answer>>({});
  const [criterionBasis, setCriterionBasis] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // ── Derived result ─────────────────────────────────────────────────────────

  const result = useMemo(() => {
    const anyYes = CRITERIA.some(c => criteriaAnswers[c.id] === "yes");
    const anyUncertain = CRITERIA.some(c => criteriaAnswers[c.id] === "uncertain");
    const allAnswered = CRITERIA.every(c => criteriaAnswers[c.id] !== null && criteriaAnswers[c.id] !== undefined);
    if (!allAnswered) return null;
    if (anyYes) return "LAR";
    if (anyUncertain) return "UNCERTAIN";
    return "NLAR";
  }, [criteriaAnswers]);

  const yesCount = CRITERIA.filter(c => criteriaAnswers[c.id] === "yes").length;
  const noCount = CRITERIA.filter(c => criteriaAnswers[c.id] === "no").length;
  const uncertainCount = CRITERIA.filter(c => criteriaAnswers[c.id] === "uncertain").length;
  const answered = yesCount + noCount + uncertainCount;

  // ── Print ──────────────────────────────────────────────────────────────────
  const handlePrint = () => {
    const lines: string[] = [
      "10 CFR 50.59 CHANGE EVALUATION SCREENING",
      "=" .repeat(60),
      `Facility:            ${info.facility || "N/A"}`,
      `Change Number:       ${info.changeNumber || "N/A"}`,
      `Prepared By:         ${info.preparedBy || "N/A"}`,
      `Date:                ${info.date || "N/A"}`,
      `Change Type:         ${info.changeType || "N/A"}`,
      "",
      "DESCRIPTION OF CHANGE",
      "-".repeat(40),
      info.description || "N/A",
      "",
      `SSC(s) Affected:           ${info.sscAffected || "N/A"}`,
      `Safety Function Affected:  ${info.safetyFunctionAffected || "N/A"}`,
      `UFSAR Section:             ${info.ufsarSection || "N/A"}`,
      "",
      "EVALUATION — 10 CFR 50.59(c)(2) CRITERIA",
      "=" .repeat(60),
    ];
    CRITERIA.forEach((c, i) => {
      const ans = criteriaAnswers[c.id] ?? "Not answered";
      const basis = criterionBasis[c.id] || "";
      lines.push(`\n${i + 1}. [${c.ref}] ${c.label}`);
      lines.push(`   Answer: ${ans.toUpperCase()}`);
      if (basis) lines.push(`   Basis: ${basis}`);
    });
    lines.push("");
    lines.push("DETERMINATION");
    lines.push("-".repeat(40));
    if (result === "LAR") lines.push("RESULT: LICENSE AMENDMENT REQUIRED — One or more criteria answered YES.");
    else if (result === "NLAR") lines.push("RESULT: NO LICENSE AMENDMENT REQUIRED — All criteria answered NO.");
    else if (result === "UNCERTAIN") lines.push("RESULT: UNCERTAIN — Resolve uncertain criteria before proceeding.");
    else lines.push("RESULT: Incomplete — not all criteria answered.");
    lines.push("");
    lines.push("Regulatory Basis: 10 CFR 50.59 | RG 1.187 | NEI 96-07 Rev. 1 | NUREG-1764");
    lines.push("This document is for internal screening purposes only. Consult a licensed nuclear engineer before proceeding.");

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<pre style="font-family:monospace;font-size:13px;padding:24px;white-space:pre-wrap">${lines.join("\n")}</pre>`);
    w.document.close();
    w.print();
  };

  // ── Reset ──────────────────────────────────────────────────────────────────
  const handleReset = () => {
    setStep("info");
    setInfo({ facility: "", changeNumber: "", preparedBy: "", date: "", changeType: "", description: "", sscAffected: "", safetyFunctionAffected: "", ufsarSection: "" });
    setAppAnswers({});
    setCriteriaAnswers({});
    setCriterionBasis({});
    setExpanded({});
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <>
      <SiteMeta
        title="10 CFR 50.59 Screening Tool — License Amendment Decision · Kojie Tools"
        description="Licensed 10 CFR 50.59 change-evaluation screening tool. Walks through the 8 criteria of 50.59(c)(2) to determine whether a proposed change to a nuclear facility, procedure, or test/experiment requires an NRC License Amendment Request. Aligned with NEI 96-07 Rev. 1, RG 1.187, and NUREG-1764."
        keywords="10 CFR 50.59, 50.59 screening, license amendment request LAR, NEI 96-07, RG 1.187, NUREG-1764, nuclear change evaluation, UFSAR change"
        path="/cfr-5059-screener"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "10 CFR 50.59 Screening Tool",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web",
          "isAccessibleForFree": true,
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />
    <div className="max-w-3xl mx-auto px-4 py-10">

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="w-5 h-5 text-orange-400" />
          <span className="text-xs font-bold tracking-widest uppercase text-orange-400">Nuclear Licensing</span>
        </div>
        <h1 className="text-2xl font-black text-foreground tracking-tight mb-1">10 CFR 50.59 Screening</h1>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          Structured change evaluation to determine whether a proposed facility change, procedure revision, or test/experiment requires a License Amendment Request (LAR) or may be implemented under 50.59 provisions without prior NRC approval.
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          {["10 CFR 50.59", "RG 1.187", "NEI 96-07 Rev. 1", "NUREG-1764"].map(r => (
            <span key={r} className="text-[13px] font-mono font-bold px-2 py-0.5 rounded border border-orange-400/30 bg-orange-400/5 text-orange-300">{r}</span>
          ))}
        </div>
      </div>

      {/* Step Tabs */}
      <div className="flex gap-1 mb-6 bg-muted rounded-xl p-1">
        {([
          { id: "info",   label: "1 · Change Info" },
          { id: "app",    label: "2 · Applicability" },
          { id: "eval",   label: "3 · Evaluation" },
          { id: "result", label: "4 · Determination" },
        ] as const).map(s => (
          <button key={s.id} onClick={() => setStep(s.id)}
            className={`flex-1 text-xs font-bold py-2 px-2 rounded-lg transition-colors ${step === s.id ? "bg-card text-foreground shadow-sm border border-border" : "text-muted-foreground hover:text-foreground"}`}>
            {s.label}
          </button>
        ))}
      </div>

      {/* ── STEP 1: Change Info ─────────────────────────────────────────── */}
      {step === "info" && (
        <div className="space-y-5">
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-orange-400" /> Change Identification
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Facility / Plant Name</Label>
                <Input className="text-sm" placeholder="e.g. Arkansas Nuclear One Unit 1"
                  value={info.facility} onChange={e => setInfo(v => ({ ...v, facility: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Change / DCN Number</Label>
                <Input className="text-sm" placeholder="e.g. DCN-2024-0142"
                  value={info.changeNumber} onChange={e => setInfo(v => ({ ...v, changeNumber: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Prepared By</Label>
                <Input className="text-sm" placeholder="Name / employee ID"
                  value={info.preparedBy} onChange={e => setInfo(v => ({ ...v, preparedBy: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Date</Label>
                <Input type="date" className="text-sm"
                  value={info.date} onChange={e => setInfo(v => ({ ...v, date: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Change Type</Label>
              <Select value={info.changeType} onValueChange={val => setInfo(v => ({ ...v, changeType: val }))}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Select change type…" /></SelectTrigger>
                <SelectContent>
                  {CHANGE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <FileText className="w-4 h-4 text-orange-400" /> Description of Change
            </h2>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Full description of the proposed change, test, or experiment</Label>
              <Textarea rows={4} className="text-sm resize-none"
                placeholder="Describe what is being changed, replaced, added, or removed, and why."
                value={info.description} onChange={e => setInfo(v => ({ ...v, description: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">SSC(s) Affected</Label>
                <Input className="text-sm" placeholder="e.g. ECCS High-Pressure Injection"
                  value={info.sscAffected} onChange={e => setInfo(v => ({ ...v, sscAffected: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Safety Function Affected</Label>
                <Input className="text-sm" placeholder="e.g. Emergency Core Cooling"
                  value={info.safetyFunctionAffected} onChange={e => setInfo(v => ({ ...v, safetyFunctionAffected: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">UFSAR Section(s) Involved</Label>
              <Input className="text-sm" placeholder="e.g. Section 6.3.2, Table 6.3-1"
                value={info.ufsarSection} onChange={e => setInfo(v => ({ ...v, ufsarSection: e.target.value }))} />
            </div>
          </div>

          <Button className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold"
            onClick={() => setStep("app")}>
            Continue to Applicability Screen →
          </Button>
        </div>
      )}

      {/* ── STEP 2: Applicability Screen ────────────────────────────────── */}
      {step === "app" && (
        <div className="space-y-4">
          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 flex gap-3">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-300 leading-relaxed">
              The applicability screen confirms whether 10 CFR 50.59 governs this change and identifies any exemptions.
              A "Yes" to question 1 or 3, with no applicable exemption, triggers the full 8-criterion evaluation.
            </p>
          </div>

          {APP_SCREENS.map((q, i) => {
            const ans = appAnswers[q.id];
            return (
              <div key={q.id} className="bg-card border border-border rounded-xl p-5">
                <div className="flex items-start gap-3 mb-3">
                  <span className="text-[13px] font-mono font-bold text-muted-foreground bg-muted rounded px-1.5 py-0.5 shrink-0 mt-0.5">A{i + 1}</span>
                  <p className="text-sm font-semibold text-foreground leading-snug">{q.question}</p>
                </div>
                <div className="flex gap-2 mb-3">
                  <AnswerButton value="yes" current={ans} onSelect={v => setAppAnswers(p => ({ ...p, [q.id]: v }))}
                    color="bg-orange-500/15 border-orange-400/50 text-orange-300" />
                  <AnswerButton value="no" current={ans} onSelect={v => setAppAnswers(p => ({ ...p, [q.id]: v }))}
                    color="bg-green-500/15 border-green-400/50 text-green-300" />
                </div>
                {ans && (
                  <div className="text-xs text-muted-foreground bg-muted rounded-lg p-3 leading-relaxed">
                    <span className="font-semibold text-foreground">Implication: </span>
                    {ans === "yes" ? q.yesImplication : "No action required for this criterion."}<br />
                    <span className="mt-1 block">{q.note}</span>
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setStep("info")}>← Back</Button>
            <Button className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold"
              onClick={() => setStep("eval")}>
              Continue to Evaluation →
            </Button>
          </div>
        </div>
      )}

      {/* ── STEP 3: 8-Criterion Evaluation ──────────────────────────────── */}
      {step === "eval" && (
        <div className="space-y-4">
          {/* Progress */}
          <div className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
            <div className="flex-1">
              <div className="flex justify-between text-xs text-muted-foreground mb-1">
                <span>Criteria answered</span>
                <span className="font-mono">{answered} / {CRITERIA.length}</span>
              </div>
              <div className="h-2 bg-border rounded-full overflow-hidden">
                <div className="h-full bg-orange-500 rounded-full transition-all" style={{ width: `${(answered / CRITERIA.length) * 100}%` }} />
              </div>
            </div>
            <div className="flex gap-3 text-xs shrink-0">
              {yesCount > 0 && <span className="text-orange-300 font-mono font-bold">{yesCount} YES</span>}
              {noCount > 0 && <span className="text-green-400 font-mono font-bold">{noCount} NO</span>}
              {uncertainCount > 0 && <span className="text-yellow-400 font-mono font-bold">{uncertainCount} UNCERTAIN</span>}
            </div>
          </div>

          {yesCount > 0 && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 flex gap-2">
              <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <p className="text-xs text-red-300 leading-relaxed font-semibold">
                One or more criteria answered YES — a License Amendment Request will be required regardless of remaining answers.
              </p>
            </div>
          )}

          {CRITERIA.map((c, i) => {
            const ans = criteriaAnswers[c.id];
            const basis = criterionBasis[c.id] ?? "";
            const isExpanded = expanded[c.id];
            const ansColor = ans === "yes" ? "border-red-500/40 bg-red-500/5"
              : ans === "no" ? "border-green-500/30 bg-green-500/5"
              : ans === "uncertain" ? "border-yellow-500/30 bg-yellow-500/5"
              : "border-border";

            return (
              <div key={c.id} className={`bg-card border rounded-xl overflow-hidden transition-colors ${ansColor}`}>
                <div className="p-5">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="flex flex-col items-center gap-1 shrink-0">
                      <span className="text-[13px] font-mono font-bold text-muted-foreground bg-muted rounded px-1.5 py-0.5">{i + 1}</span>
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                        <span className="text-[13px] font-mono font-bold text-orange-400">{c.ref}</span>
                        <span className="text-xs font-bold text-foreground">{c.label}</span>
                        {ans === "yes" && <Badge className="bg-red-500/20 text-red-300 border-red-500/30 text-[13px] font-bold">LAR REQUIRED</Badge>}
                        {ans === "no" && <Badge className="bg-green-500/20 text-green-300 border-green-500/30 text-[13px] font-bold">CLEARED</Badge>}
                        {ans === "uncertain" && <Badge className="bg-yellow-500/20 text-yellow-300 border-yellow-500/30 text-[13px] font-bold">RESOLVE</Badge>}
                      </div>
                      <p className="text-sm text-foreground leading-snug">{c.question}</p>
                    </div>
                  </div>

                  {/* Answer buttons */}
                  <div className="flex gap-2 mb-3 ml-8">
                    <AnswerButton value="yes" current={ans} onSelect={v => setCriteriaAnswers(p => ({ ...p, [c.id]: v }))}
                      color="bg-red-500/20 border-red-400/60 text-red-300" />
                    <AnswerButton value="no" current={ans} onSelect={v => setCriteriaAnswers(p => ({ ...p, [c.id]: v }))}
                      color="bg-green-500/20 border-green-400/60 text-green-300" />
                    <AnswerButton value="uncertain" current={ans} onSelect={v => setCriteriaAnswers(p => ({ ...p, [c.id]: v }))}
                      color="bg-yellow-500/20 border-yellow-400/60 text-yellow-300" />
                  </div>

                  {/* Basis text */}
                  {ans && (
                    <div className="ml-8">
                      <label className="text-[13px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">Basis / Justification</label>
                      <Textarea rows={2} className="text-xs resize-none"
                        placeholder="Document the technical basis for this answer (required for NRC-inspectable record)…"
                        value={basis}
                        onChange={e => setCriterionBasis(p => ({ ...p, [c.id]: e.target.value }))} />
                    </div>
                  )}
                </div>

                {/* Guidance expander */}
                <button onClick={() => setExpanded(p => ({ ...p, [c.id]: !isExpanded }))}
                  className="w-full flex items-center justify-between px-5 py-3 text-xs font-semibold text-muted-foreground hover:bg-foreground/5 transition-colors border-t border-border">
                  <span className="flex items-center gap-1.5"><BookOpen className="w-3 h-3" /> Guidance ({c.neiRef})</span>
                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                {isExpanded && (
                  <div className="px-5 pb-4 pt-0 border-t border-border bg-muted/30">
                    <p className="text-xs text-muted-foreground leading-relaxed pt-3">{c.guidance}</p>
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setStep("app")}>← Back</Button>
            <Button className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold"
              onClick={() => setStep("result")} disabled={answered < CRITERIA.length}>
              {answered < CRITERIA.length ? `Answer all ${CRITERIA.length - answered} remaining…` : "View Determination →"}
            </Button>
          </div>
        </div>
      )}

      {/* ── STEP 4: Determination ────────────────────────────────────────── */}
      {step === "result" && (
        <div className="space-y-5">
          {/* Verdict card */}
          {result === "LAR" && (
            <div className="bg-red-500/10 border-2 border-red-500/40 rounded-2xl p-6 text-center">
              <XCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
              <h2 className="text-xl font-black text-red-300 mb-1">License Amendment Required</h2>
              <p className="text-sm text-red-300/80 leading-relaxed max-w-md mx-auto">
                One or more 50.59(c)(2) criteria were answered YES. This change <strong>cannot</strong> be implemented under 10 CFR 50.59 provisions. A License Amendment Request (LAR) must be submitted to and approved by the NRC before implementation.
              </p>
              <div className="mt-4 text-xs font-mono text-red-400 bg-red-500/10 rounded-lg px-4 py-2 inline-block border border-red-500/20">
                10 CFR 50.90 — Submit LAR to NRC before implementing this change
              </div>
            </div>
          )}
          {result === "NLAR" && (
            <div className="bg-green-500/10 border-2 border-green-500/30 rounded-2xl p-6 text-center">
              <CheckCircle2 className="w-10 h-10 text-green-400 mx-auto mb-3" />
              <h2 className="text-xl font-black text-green-300 mb-1">No License Amendment Required</h2>
              <p className="text-sm text-green-300/80 leading-relaxed max-w-md mx-auto">
                All 50.59(c)(2) criteria are answered NO. This change may be implemented under 10 CFR 50.59 without prior NRC approval, provided the 50.59 evaluation is documented and retained per 50.59(d).
              </p>
              <div className="mt-4 text-xs font-mono text-green-400 bg-green-500/10 rounded-lg px-4 py-2 inline-block border border-green-500/20">
                10 CFR 50.59(d) — Retain evaluation; submit summary in next annual report
              </div>
            </div>
          )}
          {result === "UNCERTAIN" && (
            <div className="bg-yellow-500/10 border-2 border-yellow-500/30 rounded-2xl p-6 text-center">
              <AlertTriangle className="w-10 h-10 text-yellow-400 mx-auto mb-3" />
              <h2 className="text-xl font-black text-yellow-300 mb-1">Resolution Required</h2>
              <p className="text-sm text-yellow-300/80 leading-relaxed max-w-md mx-auto">
                One or more criteria remain uncertain. Resolve each uncertain finding with additional engineering analysis, operating experience review, or conservative bounding argument before proceeding.
              </p>
              <div className="mt-4 text-xs font-mono text-yellow-400 bg-yellow-500/10 rounded-lg px-4 py-2 inline-block border border-yellow-500/20">
                NEI 96-07 §4.4 — If uncertain, treat as YES (conservative) or resolve with analysis
              </div>
            </div>
          )}

          {/* Summary table */}
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-muted/30">
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">Evaluation Summary</h3>
            </div>
            {CRITERIA.map((c, i) => {
              const ans = criteriaAnswers[c.id];
              const basis = criterionBasis[c.id];
              return (
                <div key={c.id} className={`px-5 py-3 flex items-start gap-3 text-sm border-b border-border last:border-0 ${i % 2 === 0 ? "" : "bg-muted/20"}`}>
                  <span className="text-[13px] font-mono text-muted-foreground bg-muted rounded px-1 shrink-0 mt-0.5">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <span className="text-[13px] font-mono text-orange-400">{c.ref}</span>
                      <span className="text-xs font-semibold text-foreground">{c.label}</span>
                    </div>
                    {basis && <p className="text-xs text-muted-foreground truncate">{basis}</p>}
                  </div>
                  <span className={`text-xs font-bold shrink-0 ${ans === "yes" ? "text-red-400" : ans === "no" ? "text-green-400" : "text-yellow-400"}`}>
                    {ans?.toUpperCase()}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Change info recap */}
          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wider mb-3">Change Record</h3>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              {[
                ["Facility", info.facility],
                ["Change Number", info.changeNumber],
                ["Prepared By", info.preparedBy],
                ["Date", info.date],
                ["Change Type", info.changeType],
                ["UFSAR Section", info.ufsarSection],
                ["SSC(s) Affected", info.sscAffected],
                ["Safety Function", info.safetyFunctionAffected],
              ].map(([k, v]) => (
                <div key={k}>
                  <span className="text-muted-foreground">{k}: </span>
                  <span className="text-foreground font-semibold">{v || "—"}</span>
                </div>
              ))}
            </div>
            {info.description && (
              <div className="mt-3 pt-3 border-t border-border">
                <p className="text-[13px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Description</p>
                <p className="text-xs text-foreground leading-relaxed">{info.description}</p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setStep("eval")}>← Back to Evaluation</Button>
            <Button variant="outline" onClick={handlePrint} className="flex items-center gap-2">
              <Printer className="w-4 h-4" /> Print
            </Button>
            <Button variant="outline" onClick={handleReset} className="flex items-center gap-2 text-muted-foreground">
              <RotateCcw className="w-4 h-4" /> New Screening
            </Button>
          </div>
        </div>
      )}

      {/* ── Regulatory Reference (collapsible) ──────────────────────────── */}
      <div className="mt-8 bg-card border border-border rounded-xl overflow-hidden">
        <button onClick={() => setShowRef(!showRef)}
          className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-foreground/5 transition-colors">
          <span className="flex items-center gap-2"><BookOpen className="w-4 h-4 text-orange-400" /> Regulatory Reference</span>
          {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showRef && (
          <div className="px-5 pb-5 pt-0 border-t border-border">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 text-xs">
              {[
                { reg: "10 CFR 50.59", desc: "Changes, tests, and experiments — the primary rule governing this screening" },
                { reg: "10 CFR 50.59(c)(1)", desc: "Requires a written evaluation before implementing a change that meets screening criteria" },
                { reg: "10 CFR 50.59(c)(2)", desc: "The 8 criteria — any YES answer requires a License Amendment" },
                { reg: "10 CFR 50.59(d)", desc: "Record-keeping: retain evaluation; submit summary in annual FSAR update" },
                { reg: "10 CFR 50.90", desc: "License amendment process — required if any 50.59(c)(2) criterion is met" },
                { reg: "RG 1.187", desc: "NRC Regulatory Guide: Guidance for implementation of 10 CFR 50.59" },
                { reg: "NEI 96-07 Rev. 1", desc: "Industry guidelines for 10 CFR 50.59 — the primary implementation standard" },
                { reg: "NUREG-1764 Rev. 1", desc: "NRC guidance for reviewing 10 CFR 50.59 evaluations" },
              ].map(({ reg, desc }) => (
                <div key={reg} className="bg-muted rounded-lg p-3">
                  <p className="font-mono font-bold text-orange-400 mb-0.5">{reg}</p>
                  <p className="text-muted-foreground">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-8 p-4 rounded-xl border border-border bg-muted/30 text-xs text-muted-foreground text-center leading-relaxed">
        <Shield className="w-4 h-4 mx-auto mb-1.5 text-orange-400/50" />
        This tool guides the structured 10 CFR 50.59 screening process. Determinations must be made by qualified nuclear engineers with plant-specific knowledge.
        This screening does not replace a formal 50.59 evaluation package or legal review. Always verify against the current UFSAR revision and applicable licensing basis documents.
      </div>
    </div>
    </>
  );
}
