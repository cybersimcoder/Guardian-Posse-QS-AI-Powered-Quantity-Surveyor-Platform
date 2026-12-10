import { useState, useMemo, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { FileSearch, Info, ArrowRight } from "lucide-react";
import { bridgeFdaPathway } from "@/lib/calcDataBridge";

type DeviceClass = "I" | "II" | "III";
type Predicate = "yes" | "no" | "unsure";
type Novel = "yes" | "no";
type LifeSupport = "yes" | "no";

interface PathwayResult {
  pathway: "Class I Exempt" | "510(k)" | "De Novo" | "PMA" | "Pre-Submission Recommended";
  cfr: string;
  fee: string;
  reviewDays: string;
  desc: string;
  reqs: string[];
  color: "emerald" | "amber" | "rose" | "violet" | "sky";
  flags?: string[];
}

function decide(
  cls: DeviceClass,
  predicate: Predicate,
  novel: Novel,
  lifeSupport: LifeSupport,
  exempt: boolean,
): PathwayResult {
  // Collect risk flags surfaced regardless of primary route
  const flags: string[] = [];
  if (lifeSupport === "yes" && cls !== "III") {
    flags.push("Life-supporting / life-sustaining use is a strong signal of Class III status under 21 CFR 860.3(c)(3) — confirm classification with FDA Product Classification database before relying on a non-PMA route.");
  }

  // Class III → PMA (life-support alone does NOT auto-route to PMA;
  // device class is the controlling regulatory question, not function)
  if (cls === "III") {
    return {
      pathway: "PMA",
      cfr: "21 CFR 814",
      fee: "$540,783 (FY 2025 standard)",
      reviewDays: "180 day FDA review goal (often 12–18 months actual)",
      desc: "Premarket Approval — required for Class III devices. Most rigorous FDA pathway: requires valid scientific evidence of safety and effectiveness, typically including pivotal clinical trials.",
      reqs: [
        "Pivotal clinical trial(s) — typically multi-center, randomized",
        "Complete preclinical bench & animal testing",
        "Full manufacturing information (QSR per 21 CFR 820)",
        "Labeling, indications for use, contraindications",
        "Post-approval studies (PAS) often required as condition of approval",
        "FDA advisory committee review possible",
      ],
      color: "rose",
      flags,
    };
  }

  if (cls === "I" && exempt) {
    return {
      pathway: "Class I Exempt",
      cfr: "21 CFR 807.85",
      fee: "$8,465 (FY 2025 annual establishment registration)",
      reviewDays: "No premarket submission required",
      desc: "Most Class I devices are exempt from 510(k). Manufacturer must still register the establishment, list the device, comply with QSR (with limited exceptions), labeling (21 CFR 801), and MDR reporting (21 CFR 803).",
      reqs: [
        "Establishment registration & device listing (annual)",
        "General controls compliance — QSR, labeling, MDR",
        "Premarket notification only if exemption limitations exceeded (21 CFR 807.81(a)(2))",
      ],
      color: "emerald",
      flags,
    };
  }

  // Ambiguous predicate → triage to Pre-Submission rather than guessing.
  // 510(k) requires identification of a legally marketed predicate;
  // "unsure" must not silently default to 510(k).
  if (predicate === "unsure") {
    return {
      pathway: "Pre-Submission Recommended",
      cfr: "FDA Guidance — Q-Submission Program (2023)",
      fee: "No fee (Pre-Sub meeting request)",
      reviewDays: "FDA targets 70–75 days to written feedback / meeting",
      desc: "Predicate availability is the controlling question between 510(k) and De Novo. When predicate status is uncertain, the appropriate next step is a Pre-Submission (Q-Sub) meeting with the FDA review division to confirm classification, predicate, and submission type before committing to a pathway.",
      reqs: [
        "Search FDA 510(k) Premarket Notification database and Product Classification database",
        "Prepare Pre-Submission package per FDA Q-Sub Program guidance (device description, intended use, proposed predicate analysis, specific questions for FDA)",
        "Request written feedback or teleconference with the assigned review division",
        "Re-evaluate pathway after FDA feedback — may resolve to 510(k), De Novo, or PMA",
      ],
      color: "sky",
      flags,
    };
  }

  // No predicate at all → De Novo (only applicable for low-to-moderate risk;
  // novelty alone does NOT override a valid predicate per FDA De Novo guidance)
  if (predicate === "no") {
    return {
      pathway: "De Novo",
      cfr: "21 CFR 860 Subpart D",
      fee: "$162,235 (FY 2025 standard)",
      reviewDays: "150 day FDA review goal",
      desc: "De Novo Classification — for novel low-to-moderate risk devices with no legally marketed predicate. Successful De Novo creates a new classification regulation; subsequent similar devices may then use 510(k).",
      reqs: [
        "Description of device and proposed classification (Class I or II)",
        "Special controls necessary to provide reasonable assurance of safety and effectiveness",
        "Bench, animal, and (often) clinical performance data",
        "Risk-benefit analysis with proposed mitigations",
        "Labeling and proposed indications for use",
      ],
      color: "violet",
      flags,
    };
  }

  // Predicate exists. If novel technology / new intended use, surface the
  // substantial-equivalence risk but do not auto-reroute — sponsor must
  // demonstrate SE or convert to De Novo after a Not-Substantially-Equivalent finding.
  if (novel === "yes") {
    flags.push("Novel technology or new intended use — substantial equivalence to the predicate may be challenging to demonstrate. Consider a Pre-Submission to confirm 510(k) viability before submitting; an NSE determination would convert the program to De Novo.");
  }

  return {
    pathway: "510(k)",
    cfr: "21 CFR 807 Subpart E",
    fee: "$24,335 (FY 2025 standard)",
    reviewDays: "90 day FDA review goal",
    desc: "Premarket Notification — demonstrates substantial equivalence to a legally marketed predicate device. Most common FDA medical device submission pathway.",
    reqs: [
      "Identification of one or more legally marketed predicate device(s)",
      "Side-by-side comparison: indications, technology, performance",
      "Bench testing demonstrating substantial equivalence",
      "Software documentation if applicable (per FDA Software Guidance 2023)",
      "Biocompatibility per ISO 10993-1 (patient-contacting devices)",
      "Labeling per 21 CFR 801",
    ],
    color: "amber",
    flags,
  };
}

const COLOR_STYLES = {
  emerald: { bg: "bg-emerald-500/15", border: "border-emerald-500/40", text: "text-emerald-300" },
  amber:   { bg: "bg-amber-500/15",   border: "border-amber-500/40",   text: "text-amber-300" },
  rose:    { bg: "bg-rose-500/15",    border: "border-rose-500/40",    text: "text-rose-300" },
  violet:  { bg: "bg-violet-500/15",  border: "border-violet-500/40",  text: "text-violet-300" },
  sky:     { bg: "bg-sky-500/15",     border: "border-sky-500/40",     text: "text-sky-300" },
};

export default function FdaPathwaySelector() {
  const [cls, setCls]                 = useState<DeviceClass>("II");
  const [predicate, setPredicate]     = useState<Predicate>("yes");
  const [novel, setNovel]             = useState<Novel>("no");
  const [lifeSupport, setLifeSupport] = useState<LifeSupport>("no");
  const [exempt, setExempt]           = useState<boolean>(false);

  const result = useMemo(
    () => decide(cls, predicate, novel, lifeSupport, exempt),
    [cls, predicate, novel, lifeSupport, exempt],
  );
  const style = COLOR_STYLES[result.color];

  // ── Bridge → 21 CFR Part 11 Assessor (intra-Kojie) and Guardian QS ────────
  // The pathway choice gates how strict the Part 11 inspection threshold
  // should be (PMA → 95 %, 510(k)/De Novo → 90 %, Class I Exempt → 80 %).
  // Save the four user inputs that drive decide() so the consumer can
  // recompute the recommendation if its threshold logic ever changes.
  useEffect(() => {
    bridgeFdaPathway.save({
      pathway:     result.pathway,
      deviceClass: cls,
      predicate,
      novel:       novel === "yes",
      lifeSupport: lifeSupport === "yes",
      exempt,
    });
  }, [result.pathway, cls, predicate, novel, lifeSupport, exempt]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="FDA Submission Pathway Selector — 510(k) / De Novo / PMA"
        description="Licensed FDA medical device pathway selector. Determine 510(k), De Novo, PMA, or Class I Exempt route based on device class, predicate availability, and risk profile."
        path="/fda-pathway-selector"
      />

      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <FileSearch className="w-6 h-6 text-emerald-400" />
            <h1 className="text-2xl md:text-3xl font-bold">FDA Submission Pathway Selector</h1>
          </div>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Determine the appropriate FDA premarket submission pathway for your medical device:
            <span className="font-mono text-foreground"> 510(k), De Novo, PMA,</span> or
            <span className="font-mono text-foreground"> Class I Exempt</span> — per 21 CFR Parts 807, 814, and 860.
          </p>
        </header>

        {/* QUESTIONNAIRE */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <Question label="1. Device classification per 21 CFR 862–892">
            <Choice options={[
              { v: "I",   l: "Class I",   sub: "Low risk · general controls" },
              { v: "II",  l: "Class II",  sub: "Moderate risk · special controls" },
              { v: "III", l: "Class III", sub: "High risk · life-sustaining or implantable" },
            ]} value={cls} onChange={v => setCls(v as DeviceClass)} />
          </Question>

          <Question label="2. Is the device life-supporting, life-sustaining, or for a use of substantial importance in preventing impairment of human health?">
            <Choice options={[
              { v: "yes", l: "Yes" },
              { v: "no",  l: "No"  },
            ]} value={lifeSupport} onChange={v => setLifeSupport(v as LifeSupport)} />
          </Question>

          <Question label="3. Is there a legally marketed predicate device with the same intended use and similar technological characteristics?">
            <Choice options={[
              { v: "yes",    l: "Yes" },
              { v: "no",     l: "No"  },
              { v: "unsure", l: "Unsure" },
            ]} value={predicate} onChange={v => setPredicate(v as Predicate)} />
          </Question>

          <Question label="4. Does the device use novel technology, a new intended use, or address an unmet clinical need?">
            <Choice options={[
              { v: "yes", l: "Yes" },
              { v: "no",  l: "No"  },
            ]} value={novel} onChange={v => setNovel(v as Novel)} />
          </Question>

          {cls === "I" && (
            <Question label="5. Is your device specifically listed as 510(k)-exempt in 21 CFR 862–892?">
              <Choice options={[
                { v: "yes", l: "Yes — exempt" },
                { v: "no",  l: "No / unsure" },
              ]} value={exempt ? "yes" : "no"} onChange={v => setExempt(v === "yes")} />
            </Question>
          )}
        </div>

        {/* RESULT */}
        <div className={`rounded-xl border-2 p-5 ${style.bg} ${style.border}`}>
          <div className="flex items-center gap-2">
            <ArrowRight className={`w-5 h-5 ${style.text}`} />
            <div className="text-xs font-mono uppercase tracking-wider opacity-70">Recommended Pathway</div>
          </div>
          <div className={`text-3xl font-bold mt-1 ${style.text}`}>{result.pathway}</div>

          <div className="grid sm:grid-cols-3 gap-3 mt-4 text-xs">
            <Metric label="Regulation"    value={result.cfr} />
            <Metric label="User fee"      value={result.fee} />
            <Metric label="FDA timeline"  value={result.reviewDays} />
          </div>

          <p className={`text-sm mt-4 ${style.text} opacity-90`}>{result.desc}</p>

          <div className="mt-4">
            <div className="text-xs font-mono uppercase tracking-wider opacity-70 mb-2">Submission Requirements</div>
            <ul className="space-y-1.5">
              {result.reqs.map((r, i) => (
                <li key={i} className={`flex items-start gap-2 text-xs ${style.text} opacity-90`}>
                  <span className="font-mono opacity-60 shrink-0">[{i + 1}]</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>

          {result.flags && result.flags.length > 0 && (
            <div className="mt-4 pt-4 border-t border-white/10">
              <div className="text-xs font-mono uppercase tracking-wider text-amber-300 mb-2">⚠ Risk Flags</div>
              <ul className="space-y-1.5">
                {result.flags.map((f, i) => (
                  <li key={i} className="text-xs text-amber-200/90 flex items-start gap-2">
                    <span className="font-mono opacity-60 shrink-0">!</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="bg-card/50 border border-border rounded-xl p-4 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-foreground font-semibold">Reference:</span> 21 CFR Parts 807, 814, 860, and the
              FDA Center for Devices and Radiological Health (CDRH). FY 2025 user fees per
              <span className="font-mono"> Federal Register Notice 89 FR 60556</span> (July 2024). This tool provides
              general guidance only — every submission requires sponsor-specific regulatory analysis. Consider a
              Pre-Submission (Q-Sub) meeting per FDA Guidance &quot;Requests for Feedback and Meetings for Medical
              Device Submissions&quot; (2023).
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Question({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{label}</div>
      {children}
    </div>
  );
}

function Choice({
  options, value, onChange,
}: {
  options: { v: string; l: string; sub?: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(o => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={`px-3 py-2 rounded-lg border text-xs transition-colors ${
            value === o.v
              ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
              : "bg-background border-border text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"
          }`}
        >
          <div className="font-bold">{o.l}</div>
          {o.sub && <div className="text-[13px] opacity-60 mt-0.5">{o.sub}</div>}
        </button>
      ))}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-background/40 rounded-lg px-3 py-2 border border-white/5">
      <div className="text-[13px] font-mono uppercase tracking-wider opacity-60">{label}</div>
      <div className="text-xs font-mono mt-0.5">{value}</div>
    </div>
  );
}
