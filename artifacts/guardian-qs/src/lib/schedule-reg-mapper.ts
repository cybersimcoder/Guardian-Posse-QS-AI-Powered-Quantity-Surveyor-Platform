/**
 * Nuclear D&D Regulatory Activity Mapper
 *
 * Scans parsed schedule activities for nuclear decommissioning &
 * decontamination keywords and maps them to specific NRC regulations,
 * NUREG documents, and risk descriptions.
 *
 * Runs entirely client-side — no API call required.
 * Compatible with the Primavera P6 XER and Deltek Cobra CSV output shapes
 * produced by the Guardian QS upload pipeline.
 */

export type RegSeverity = "critical" | "high" | "medium" | "low";
export type RegStatus   = "late" | "at-risk" | "on-track" | "complete";

export interface RegRiskItem {
  activityCode?: string;
  activityName:  string;
  regulation:    string;
  cfr:           string;
  risk:          string;
  severity:      RegSeverity;
  status:        RegStatus;
  isCritical:    boolean;
  daysLate:      number;
  pct:           number;
}

export interface RegComplianceResult {
  items:          RegRiskItem[];
  criticalCount:  number;
  highCount:      number;
  regulations:    string[];
  summary:        string;
}

interface RegPattern {
  regex:        RegExp;
  regulation:   string;
  cfr:          string;
  risk:         string;
  baseSeverity: RegSeverity;
}

const PATTERNS: RegPattern[] = [
  {
    regex: /\b(marssim|fss\b|final[\s-]?status[\s-]?surv|class[\s-]?[123][\s-]?(surv|scan|unit)|final[\s-]?status[\s-]?survey)\b/i,
    regulation: "NUREG-1575",
    cfr: "10 CFR 20.1402",
    risk: "Final Status Survey delays directly impact the license termination timeline and NRC unrestricted-release approval",
    baseSeverity: "critical",
  },
  {
    regex: /\b(licen[cs]e[\s-]?termin|lt[\s-]?plan\b|ltp[\s-]|decommission[\s-]?complet|unrestricted[\s-]?release)\b/i,
    regulation: "10 CFR 50.82(a)",
    cfr: "10 CFR 50.82",
    risk: "License termination schedule slip requires NRC notification and may trigger a revised PSDAR submittal",
    baseSeverity: "critical",
  },
  {
    regex: /\bpsdar\b|post[\s-]shutdown[\s-]decommission/i,
    regulation: "10 CFR 50.82(a)(3)",
    cfr: "10 CFR 50.82(a)(3)",
    risk: "PSDAR updates must be submitted 2 years before major D&D activities; schedule slips may force NRC resubmittal",
    baseSeverity: "high",
  },
  {
    regex: /\balara\b|radiation[\s-]?protection[\s-]?(program|review|audit|plan|training)|rp[\s-]?(program|review|training|audit)\b/i,
    regulation: "10 CFR 20.1101(b)",
    cfr: "10 CFR 20.1101",
    risk: "ALARA program deficiencies may trigger NRC inspection and enforcement action under 10 CFR 20.1701",
    baseSeverity: "high",
  },
  {
    regex: /\b(hsa\b|historical[\s-]?site[\s-]?assess)/i,
    regulation: "NUREG-1700 Rev.2 §4.1",
    cfr: "10 CFR 20.1401",
    risk: "Incomplete Historical Site Assessment delays regulatory approval of the FSS design and DCGL derivation",
    baseSeverity: "high",
  },
  {
    regex: /\b(dcgl\b|derived[\s-]?concentration[\s-]?guideline|radiolog\w*[\s-]?charact|rad[\s-]?charact)\b/i,
    regulation: "MARSSIM §5 / NUREG-1757 Vol.2",
    cfr: "10 CFR 20.1402",
    risk: "DCGL derivation is a prerequisite to FSS planning; delays cascade directly to unrestricted-release approval",
    baseSeverity: "high",
  },
  {
    regex: /\b(waste[\s-]?char|waste[\s-]?class|llrw\b|low[\s-]?level[\s-]?rad|rad[\s-]?waste[\s-]?mani)\b/i,
    regulation: "10 CFR 61.55 / 61.56",
    cfr: "10 CFR 61",
    risk: "Waste classification delays affect LLRW manifesting compliance and licensed disposal-site requirements",
    baseSeverity: "high",
  },
  {
    regex: /\b(nrc[\s-]?submit|nrc[\s-]?filing|nrc[\s-]?report|license[\s-]?amend|10[\s-]cfr[\s-]?50\b)\b/i,
    regulation: "10 CFR 50.4 / 50.9",
    cfr: "10 CFR 50",
    risk: "NRC submission deadlines are calendar-fixed; schedule delays may constitute violations requiring formal NRC notification",
    baseSeverity: "critical",
  },
  {
    regex: /\b(groundwater[\s-]?monitor|environ\w*[\s-]?monitor|soil[\s-]?sampl|rad[\s-]?sampl)\b/i,
    regulation: "10 CFR 50.75(g)",
    cfr: "10 CFR 50.75(g)",
    risk: "Environmental monitoring data gaps complicate radiological characterization and NRC license-termination closeout",
    baseSeverity: "medium",
  },
  {
    regex: /\b(spent[\s-]?fuel|dry[\s-]?cask|isfsi\b|wet[\s-]?storage|sfsf\b)\b/i,
    regulation: "10 CFR 72 / 50.54(bb)",
    cfr: "10 CFR 72",
    risk: "Spent fuel transfer delays affect ISFSI license coordination and the overall decommissioning critical path",
    baseSeverity: "critical",
  },
  {
    regex: /\b(rad[\s-]?survey\b|radiolog\w*[\s-]?surv|scan[\s-]?survey\b|background[\s-]?surv|reference[\s-]?area[\s-]?surv)\b/i,
    regulation: "NUREG-1575 Rev.1 Ch.6",
    cfr: "10 CFR 20.1501",
    risk: "Radiological survey delays directly impact FSS schedule integrity and DCGL verification completeness",
    baseSeverity: "high",
  },
  {
    regex: /\b(instrument[\s-]?calib|detector[\s-]?calib|calib\w*[\s-]?cert|rad[\s-]?instrument[\s-]?calib)\b/i,
    regulation: "NUREG-1575 §6.5 / NRC RG 1.86",
    cfr: "10 CFR 20.1501",
    risk: "NRC requires calibration ≤12 months before FSS — expired certificates invalidate all survey data collected",
    baseSeverity: "high",
  },
  {
    regex: /\b(dsar\b|decom\w*[\s-]?safety[\s-]?anal|final[\s-]?decom\w*[\s-]?report|license[\s-]?terminat\w*[\s-]?report)\b/i,
    regulation: "NUREG-1700 Rev.2",
    cfr: "10 CFR 50.82(a)(9)",
    risk: "DSAR submittal is required before the NRC can formally terminate the operating license",
    baseSeverity: "critical",
  },
  {
    regex: /\b(safeguard|physical[\s-]?security|securi\w*[\s-]?terminat|fitness[\s-]?for[\s-]?duty)\b/i,
    regulation: "10 CFR 73 / 73.57",
    cfr: "10 CFR 73",
    risk: "Security program termination requires formal NRC approval; premature reductions constitute regulatory violations",
    baseSeverity: "high",
  },
  {
    regex: /\b(dose[\s-]?rate[\s-]?survey|dosimetry\b|tld\b|thermo\w*[\s-]?lumin|personnel[\s-]?dosim)\b/i,
    regulation: "10 CFR 20.1502 / NRC RG 8.13",
    cfr: "10 CFR 20.1502",
    risk: "Dosimetry gaps affect ALARA demonstration and occupational exposure records required at license termination",
    baseSeverity: "medium",
  },
  {
    regex: /\b(effluent[\s-]?monitor|stack[\s-]?monitor|release[\s-]?source[\s-]?term|liquid[\s-]?effluent)\b/i,
    regulation: "10 CFR 50.36a / Appendix I",
    cfr: "10 CFR 50.36a",
    risk: "Effluent monitoring gaps may trigger Appendix I compliance findings and delay NRC decommissioning approval",
    baseSeverity: "medium",
  },
  {
    regex: /\b(10\s*cfr\s*61|low.level\s+waste\s+class|class\s+[ab]\s+waste|class\s+c\s+waste)\b/i,
    regulation: "10 CFR 61 (LLW Classification)",
    cfr: "10 CFR 61",
    risk: "LLW classification must be verified before shipment; misclassification constitutes an NRC/DOT violation",
    baseSeverity: "high",
  },
  {
    regex: /\b(survey\s+unit|survey\s+design|class\s+1\s+area|class\s+2\s+area|class\s+3\s+area|scan\s+coverage)\b/i,
    regulation: "MARSSIM Rev.1 Chapter 4",
    cfr: "10 CFR 20.1402",
    risk: "Survey unit boundary and class assignment drive scan coverage requirements and FSS statistical sample size",
    baseSeverity: "medium",
  },
  {
    regex: /\b(wrs\s+test|wilcoxon|sign\s+test\s+stat|statistical\s+test|hypothesis\s+test)\b/i,
    regulation: "MARSSIM Rev.1 §5 / NUREG-1575",
    cfr: "10 CFR 20.1402",
    risk: "WRS / Sign Test delays hold up FSS final status determination and NRC release package submission",
    baseSeverity: "high",
  },
  {
    regex: /\b(decommission\s+trust|decom\s+fund|trust\s+fund\s+certif)\b/i,
    regulation: "10 CFR 50.75(b)",
    cfr: "10 CFR 50.75",
    risk: "Trust fund certification must be maintained; shortfalls trigger NRC enforcement and can halt decommissioning work",
    baseSeverity: "high",
  },
];

function daysPast(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 0;
  return Math.max(0, Math.round((Date.now() - d.getTime()) / 86_400_000));
}

function resolveStatus(act: any, daysLate: number): RegStatus {
  const s = String(act.status ?? "");
  if (s === "TK_Complete" || Number(act.pct ?? act.completion ?? 0) >= 100) return "complete";
  if (daysLate > 0) return "late";
  const endDate = act.end ?? act.earlyFinish;
  if (endDate) {
    const daysToEnd = (new Date(endDate).getTime() - Date.now()) / 86_400_000;
    if (daysToEnd >= 0 && daysToEnd <= 60) return "at-risk";
  }
  return "on-track";
}

function resolveSeverity(
  base:        RegSeverity,
  status:      RegStatus,
  isCritical:  boolean,
): RegSeverity {
  if (status === "complete")                         return "low";
  if (status === "late" && isCritical)               return "critical";
  if (status === "late")                             return base === "low" ? "medium" : base;
  if (status === "at-risk" && base === "critical")   return "high";
  if (status === "at-risk")                          return base === "critical" ? "high" : base;
  return base === "critical" ? "medium" : "low";
}

export function mapScheduleRegCompliance(activities: any[]): RegComplianceResult {
  const items: RegRiskItem[] = [];
  const seen = new Set<string>();

  for (const act of activities) {
    const name = String(act.name ?? act.activityName ?? act.taskName ?? "");
    if (!name.trim()) continue;

    for (const pat of PATTERNS) {
      if (!pat.regex.test(name)) continue;

      const key = `${name.trim().toLowerCase()}|${pat.cfr}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const endDate  = act.end ?? act.earlyFinish ?? act.endDate ?? act.actualEnd;
      const pct      = Math.round(Math.min(100, Math.max(0, Number(act.pct ?? act.completion ?? act.pctComplete ?? 0))));
      const isCrit   = Boolean(act.isCritical);
      const daysLate = daysPast(endDate);

      const status   = resolveStatus(act, daysLate);
      const severity = resolveSeverity(pat.baseSeverity, status, isCrit);

      items.push({
        activityCode: act.code ?? act.taskCode,
        activityName: name,
        regulation:   pat.regulation,
        cfr:          pat.cfr,
        risk:         pat.risk,
        severity,
        status,
        isCritical:   isCrit,
        daysLate,
        pct,
      });
    }
  }

  const ORDER: Record<RegSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  items.sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.daysLate - a.daysLate);

  const criticalCount = items.filter(i => i.severity === "critical").length;
  const highCount     = items.filter(i => i.severity === "high").length;
  const regulations   = [...new Set(items.map(i => i.regulation))];

  const lateCount    = items.filter(i => i.status === "late").length;
  const atRiskCount  = items.filter(i => i.status === "at-risk").length;

  let summary = `${items.length} regulatory touchpoint${items.length !== 1 ? "s" : ""} across ${regulations.length} citation${regulations.length !== 1 ? "s" : ""}`;
  if (lateCount)   summary += ` · ${lateCount} late`;
  if (atRiskCount) summary += ` · ${atRiskCount} at-risk`;
  if (!items.length) summary = "No nuclear D&D regulatory keywords detected in activity names";

  return { items, criticalCount, highCount, regulations, summary };
}
