import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useLocation } from "wouter";
import { Clock, AlertTriangle, ArrowRight, Info } from "lucide-react";

type Jurisdiction = "agreementFast" | "agreementAvg" | "nrcDirect";
type Contamination = "light" | "moderate" | "heavy";
type Records = "complete" | "partial" | "poor";

const PHASES = [
  {
    name: "Phase 1: Planning & Historical Site Assessment",
    desc: "HSA completion, scoping survey, contractor procurement, pre-decommissioning notification",
    base: { min: 12, max: 20 },
    add: {
      records: { complete: 0, partial: 4, poor: 12 },
      contamination: { light: 0, moderate: 2, heavy: 4 },
      jurisdiction: { agreementFast: 0, agreementAvg: 2, nrcDirect: 4 },
    },
    risks: [
      "Incomplete RSO records requiring archival research",
      "Multiple predecessor licensees",
      "Slow institutional contract procurement process",
    ],
  },
  {
    name: "Phase 2: Characterisation Survey",
    desc: "Scoping measurements, characterisation smear/scan survey, laboratory analysis, classification report",
    base: { min: 8, max: 14 },
    add: {
      records: { complete: 0, partial: 2, poor: 4 },
      contamination: { light: 0, moderate: 4, heavy: 10 },
      jurisdiction: { agreementFast: 0, agreementAvg: 0, nrcDirect: 0 },
    },
    risks: [
      "LSC laboratory backlog extending turnaround beyond 10 business days",
      "Unexpected contamination requiring additional characterisation areas",
      "Concrete coring required for H-3 depth profiling",
    ],
  },
  {
    name: "Phase 3: Decontamination",
    desc: "Surface decontamination, structural remediation, confirmatory measurements",
    base: { min: 6, max: 16 },
    add: {
      records: { complete: 0, partial: 0, poor: 2 },
      contamination: { light: 0, moderate: 8, heavy: 40 },
      jurisdiction: { agreementFast: 0, agreementAvg: 0, nrcDirect: 0 },
    },
    risks: [
      "Deep concrete contamination requiring structural removal",
      "HVAC-redistributed H-3 found in unexpected areas",
      "Worker dose rate constraints limiting daily decon hours (ALARA)",
      "Decontamination method escalation after first-pass failure",
    ],
  },
  {
    name: "Phase 4: Final Status Survey",
    desc: "FSS plan submission, regulatory approval, field survey, LSC analysis, report preparation",
    base: { min: 14, max: 22 },
    add: {
      records: { complete: 0, partial: 2, poor: 4 },
      contamination: { light: 0, moderate: 2, heavy: 6 },
      jurisdiction: { agreementFast: -4, agreementAvg: 0, nrcDirect: 8 },
    },
    risks: [
      "FSS plan NRC review delay (30–90 days typical)",
      "Survey unit measurement failures requiring resurvey",
      "FSS report revisions required before submission",
    ],
  },
  {
    name: "Phase 5: Regulatory Review & License Termination",
    desc: "Regulator review of FSS report, RAI response if required, license termination letter",
    base: { min: 24, max: 52 },
    add: {
      records: { complete: 0, partial: 4, poor: 16 },
      contamination: { light: 0, moderate: 4, heavy: 12 },
      jurisdiction: { agreementFast: -16, agreementAvg: 0, nrcDirect: 52 },
    },
    risks: [
      "RAI round adds 6–18 months per round — most common delay cause",
      "NRC staff workload fluctuations",
      "Disputed reference area validity or missing ALARA documentation",
      "Structurally incomplete FSS report triggering additional review",
    ],
  },
];

function toDisplay(weeks: number): string {
  if (weeks < 6) return `${weeks} weeks`;
  const months = Math.round(weeks / 4.33);
  return `${months} month${months !== 1 ? "s" : ""}`;
}

export default function TimelineEstimator() {
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction | "">("");
  const [contamination, setContamination] = useState<Contamination | "">("");
  const [records, setRecords] = useState<Records | "">("");
  const [result, setResult] = useState<{ phases: { name: string; desc: string; min: number; max: number; risks: string[] }[]; totalMin: number; totalMax: number } | null>(null);
  const [, navigate] = useLocation();

  function calculate() {
    if (!jurisdiction || !contamination || !records) return;
    const phases = PHASES.map(p => {
      const extra =
        (p.add.records[records] ?? 0) +
        (p.add.contamination[contamination] ?? 0) +
        (p.add.jurisdiction[jurisdiction] ?? 0);
      return {
        name: p.name,
        desc: p.desc,
        min: Math.max(1, p.base.min + Math.round(extra * 0.5)),
        max: Math.max(2, p.base.max + extra),
        risks: p.risks,
      };
    });
    const totalMin = phases.reduce((s, p) => s + p.min, 0);
    const totalMax = phases.reduce((s, p) => s + p.max, 0);
    setResult({ phases, totalMin, totalMax });
  }

  const canCalculate = !!jurisdiction && !!contamination && !!records;

  return (
    <>
      <SiteMeta
        title="Nuclear Decommissioning Timeline Estimator — Phase-by-Phase Schedule | Kojie"
        description="Licensed nuclear decommissioning timeline estimator. Enter your regulatory jurisdiction, contamination profile, and records quality to get a phase-by-phase project schedule from HSA through NRC license termination."
        keywords="nuclear decommissioning timeline, NRC license termination timeline, decommissioning schedule estimate, MARSSIM phases duration, FSS timeline, nuclear D&D project schedule"
        canonical="https://kojie.works/kojie-tools/timeline-estimator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Nuclear Decommissioning Timeline Estimator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering / Project Management",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Free nuclear decommissioning project timeline estimator providing phase-by-phase schedule estimates from Historical Site Assessment through NRC license termination, based on regulatory jurisdiction, contamination profile, and records quality.",
            "url": "https://kojie.works/kojie-tools/timeline-estimator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Timeline Estimator", "item": "https://kojie.works/kojie-tools/timeline-estimator" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "How long does nuclear decommissioning take for a research laboratory?",
                "acceptedAnswer": { "@type": "Answer", "text": "For a research laboratory or medical facility, the typical timeline is 18–36 months for a simple facility in an efficient Agreement State, and 5–8 years for a complex facility under NRC direct review with RAI rounds. The median for a moderately complex research lab (C-14 and H-3, 20,000–40,000 sqft) in an Agreement State is approximately 3 years from project initiation to license termination letter." }
              },
              {
                "@type": "Question",
                "name": "What is the biggest cause of decommissioning schedule delays?",
                "acceptedAnswer": { "@type": "Answer", "text": "Requests for Additional Information (RAIs) from the NRC or Agreement State during FSS report review are the single most common delay. Each RAI round adds 6–18 months. RAIs are most commonly triggered by missing ALARA documentation, inadequate reference area justification, data tables that cannot be cross-referenced, and WRS test datasets that are not properly ranked. A complete, well-structured FSS report is the highest-leverage action for compressing total project timeline." }
              },
              {
                "@type": "Question",
                "name": "How does NRC direct review compare to Agreement State review timelines?",
                "acceptedAnswer": { "@type": "Answer", "text": "Agreement State review is typically faster. Efficient Agreement States like Kansas KDHE average 6–12 months for research laboratory FSS report review. NRC direct review averages 18–36 months, and RAI rounds can extend this to 4–6 years. The regulatory jurisdiction is one of the largest controllable variables in the overall project timeline." }
              }
            ]
          }
        ]}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Clock className="w-3.5 h-3.5" /> Licensed Calculator Bundle
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Decommissioning<br />
            <span className="text-primary">Timeline Estimator</span>
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl text-sm">
            Phase-by-phase schedule from Historical Site Assessment to license termination. Duration ranges are based on published NRC and Agreement State review data.
          </p>
        </div>

        <div className="space-y-6 p-6 rounded-xl border border-border bg-card">
          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">Regulatory Jurisdiction</Label>
            <Select value={jurisdiction} onValueChange={v => setJurisdiction(v as Jurisdiction)}>
              <SelectTrigger className="bg-background border-border">
                <SelectValue placeholder="Select jurisdiction…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="agreementFast">Agreement State — Efficient (e.g., Kansas KDHE, Texas)</SelectItem>
                <SelectItem value="agreementAvg">Agreement State — Average review time</SelectItem>
                <SelectItem value="nrcDirect">NRC Direct License</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-semibold text-foreground">Contamination Profile</Label>
            <RadioGroup value={contamination} onValueChange={v => setContamination(v as Contamination)} className="space-y-2">
              <div className="flex items-start gap-3">
                <RadioGroupItem value="light" id="cont-light" className="mt-0.5" />
                <Label htmlFor="cont-light" className="text-sm font-normal text-muted-foreground cursor-pointer leading-snug">
                  <span className="font-medium text-foreground">Light</span> — Surface contamination only; responds to standard wet wiping. No structural remediation expected.
                </Label>
              </div>
              <div className="flex items-start gap-3">
                <RadioGroupItem value="moderate" id="cont-moderate" className="mt-0.5" />
                <Label htmlFor="cont-moderate" className="text-sm font-normal text-muted-foreground cursor-pointer leading-snug">
                  <span className="font-medium text-foreground">Moderate</span> — Some areas need chemical decon or paint stripping. Limited structural remediation possible.
                </Label>
              </div>
              <div className="flex items-start gap-3">
                <RadioGroupItem value="heavy" id="cont-heavy" className="mt-0.5" />
                <Label htmlFor="cont-heavy" className="text-sm font-normal text-muted-foreground cursor-pointer leading-snug">
                  <span className="font-medium text-foreground">Heavy</span> — Confirmed or suspected concrete penetration; scabbling, hydroblasting, or structural removal anticipated.
                </Label>
              </div>
            </RadioGroup>
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-semibold text-foreground">Operational Records Quality</Label>
            <RadioGroup value={records} onValueChange={v => setRecords(v as Records)} className="space-y-2">
              <div className="flex items-start gap-3">
                <RadioGroupItem value="complete" id="rec-complete" className="mt-0.5" />
                <Label htmlFor="rec-complete" className="text-sm font-normal text-muted-foreground cursor-pointer leading-snug">
                  <span className="font-medium text-foreground">Complete</span> — RSO records, isotope logs, waste manifests, and floor plans are all available.
                </Label>
              </div>
              <div className="flex items-start gap-3">
                <RadioGroupItem value="partial" id="rec-partial" className="mt-0.5" />
                <Label htmlFor="rec-partial" className="text-sm font-normal text-muted-foreground cursor-pointer leading-snug">
                  <span className="font-medium text-foreground">Partial</span> — Some records missing; early years or specific isotopes poorly documented.
                </Label>
              </div>
              <div className="flex items-start gap-3">
                <RadioGroupItem value="poor" id="rec-poor" className="mt-0.5" />
                <Label htmlFor="rec-poor" className="text-sm font-normal text-muted-foreground cursor-pointer leading-snug">
                  <span className="font-medium text-foreground">Poor</span> — Significant gaps; multiple licensees, facility changes, or records lost/destroyed.
                </Label>
              </div>
            </RadioGroup>
          </div>

          <Button onClick={calculate} disabled={!canCalculate} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            Estimate Timeline <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {result && (
          <div className="space-y-5">
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-primary uppercase tracking-widest">Estimated Total Project Duration</p>
                <p className="text-2xl font-display font-bold text-foreground mt-1">
                  {toDisplay(result.totalMin)} – {toDisplay(result.totalMax)}
                </p>
              </div>
              <p className="text-xs text-muted-foreground max-w-[180px] text-right leading-relaxed">Phase 5 regulatory review is the least controllable phase</p>
            </div>

            <div className="rounded-xl border border-border overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="text-left px-4 py-2.5 text-xs font-mono text-muted-foreground uppercase tracking-wider">Phase</th>
                    <th className="text-right px-4 py-2.5 text-xs font-mono text-muted-foreground uppercase tracking-wider w-24">Min</th>
                    <th className="text-right px-4 py-2.5 text-xs font-mono text-muted-foreground uppercase tracking-wider w-24">Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.phases.map((p, i) => (
                    <tr key={i} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground text-xs leading-snug">{p.name}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{p.desc}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-foreground whitespace-nowrap">{toDisplay(p.min)}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-foreground whitespace-nowrap">{toDisplay(p.max)}</td>
                    </tr>
                  ))}
                  <tr className="bg-primary/5 border-t-2 border-primary/20">
                    <td className="px-4 py-3 font-bold text-sm text-foreground">Total</td>
                    <td className="px-4 py-3 text-right font-bold font-mono text-sm text-primary whitespace-nowrap">{toDisplay(result.totalMin)}</td>
                    <td className="px-4 py-3 text-right font-bold font-mono text-sm text-primary whitespace-nowrap">{toDisplay(result.totalMax)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Key Schedule Risk Factors</p>
              <div className="space-y-4">
                {result.phases.map((p, i) => (
                  <div key={i}>
                    <p className="text-xs font-semibold text-foreground mb-1">{p.name.split(":")[0]}</p>
                    <ul className="space-y-1">
                      {p.risks.map((r, j) => (
                        <li key={j} className="flex items-start gap-2 text-xs text-muted-foreground">
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-yellow-500/70" /> {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2 text-xs text-muted-foreground bg-muted/30 border border-border rounded-lg p-3">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
              <span>Durations are typical ranges based on published NRC and Agreement State data. A structurally complete FSS report submitted without deficiencies is the single most effective action for compressing Phase 5.</span>
            </div>

            <div className="bg-primary/5 border border-primary/20 rounded-xl p-5 space-y-2">
              <p className="text-sm font-semibold text-foreground">Read the complete decommissioning timeline guide</p>
              <p className="text-xs text-muted-foreground">Phase-by-phase breakdown, NRC vs. Agreement State comparison, the KUMC Smith-East Lab schedule, and the single most effective schedule lever.</p>
              <button
                onClick={() => navigate("/blog/nuclear-decommissioning-timeline-phases")}
                className="text-sm text-primary font-medium hover:underline"
              >
                Nuclear Decommissioning Timeline Guide →
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
