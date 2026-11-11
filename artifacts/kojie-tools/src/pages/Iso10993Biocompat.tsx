import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { FlaskConical, Info, CheckCircle2 } from "lucide-react";

type ContactType = "surface-skin" | "surface-mucosal" | "surface-breached"
                 | "external-blood-indirect" | "external-tissue-bone" | "external-circulating-blood"
                 | "implant-tissue-bone" | "implant-blood";

type Duration = "limited" | "prolonged" | "long-term";

const CONTACT_TYPES: { v: ContactType; label: string; desc: string }[] = [
  { v: "surface-skin",                label: "Surface — Intact Skin",            desc: "Devices contacting only intact skin (e.g., electrodes, monitors, support garments)" },
  { v: "surface-mucosal",             label: "Surface — Mucosal Membrane",       desc: "Contact lenses, urinary catheters, intravaginal/intrarectal devices, dental impressions" },
  { v: "surface-breached",            label: "Surface — Breached / Compromised", desc: "Wound dressings, healing devices, occlusive patches on broken skin" },
  { v: "external-blood-indirect",     label: "External — Blood Path, Indirect",  desc: "IV administration sets, extension sets, transfer sets" },
  { v: "external-tissue-bone",        label: "External — Tissue / Bone / Dentin",desc: "Laparoscopes, arthroscopes, dental cement, restorative materials" },
  { v: "external-circulating-blood",  label: "External — Circulating Blood",     desc: "Hemodialyzers, blood oxygenators, cell separators, IV catheters" },
  { v: "implant-tissue-bone",         label: "Implant — Tissue / Bone",          desc: "Orthopedic implants, dental implants, tissue scaffolds, neurostimulators" },
  { v: "implant-blood",               label: "Implant — Blood",                  desc: "Vascular grafts, heart valves, stents, ventricular assist devices, pacemaker leads" },
];

const DURATIONS: { v: Duration; label: string; desc: string }[] = [
  { v: "limited",    label: "Limited (A)",    desc: "≤ 24 hours" },
  { v: "prolonged",  label: "Prolonged (B)",  desc: "> 24 hours and ≤ 30 days" },
  { v: "long-term",  label: "Long-Term (C)",  desc: "> 30 days" },
];

// ISO 10993-1:2018 Table A.1 — Endpoints to be addressed in a biological evaluation
// Endpoints listed below are auto-flagged by the standard's contact × duration matrix.
// Reproductive/Developmental Toxicity and Degradation are NOT in Table A.1's tick-box matrix —
// they are addressed case-by-case per ISO 10993-1:2018 §6.2.6 and called out in the footer.
const TESTS = [
  "Cytotoxicity",
  "Sensitization",
  "Irritation / Intracutaneous Reactivity",
  "Acute Systemic Toxicity",
  "Material-Mediated Pyrogenicity",
  "Subacute / Subchronic Toxicity",
  "Genotoxicity",
  "Implantation",
  "Hemocompatibility",
  "Chronic Toxicity",
  "Carcinogenicity",
] as const;
type Test = typeof TESTS[number];

// Returns "E" for evaluate, "" for not required by Table A.1 default matrix
type Matrix = Record<ContactType, Record<Duration, Test[]>>;
const MATRIX: Matrix = {
  "surface-skin": {
    limited:    ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity"],
    prolonged:  ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity"],
    "long-term":["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity"],
  },
  "surface-mucosal": {
    limited:    ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity"],
    prolonged:  ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Subacute / Subchronic Toxicity", "Material-Mediated Pyrogenicity"],
    "long-term":["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Implantation", "Chronic Toxicity"],
  },
  "surface-breached": {
    limited:    ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Material-Mediated Pyrogenicity"],
    prolonged:  ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Subacute / Subchronic Toxicity"],
    "long-term":["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Implantation", "Chronic Toxicity"],
  },
  "external-blood-indirect": {
    limited:    ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Hemocompatibility"],
    prolonged:  ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Hemocompatibility", "Subacute / Subchronic Toxicity"],
    "long-term":["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Hemocompatibility", "Chronic Toxicity"],
  },
  "external-tissue-bone": {
    limited:    ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity"],
    prolonged:  ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Implantation"],
    "long-term":["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Implantation", "Chronic Toxicity", "Carcinogenicity"],
  },
  "external-circulating-blood": {
    limited:    ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Hemocompatibility"],
    prolonged:  ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Hemocompatibility", "Subacute / Subchronic Toxicity", "Genotoxicity", "Implantation"],
    "long-term":["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Hemocompatibility", "Implantation", "Chronic Toxicity", "Carcinogenicity"],
  },
  "implant-tissue-bone": {
    limited:    ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Implantation"],
    prolonged:  ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Implantation"],
    "long-term":["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Implantation", "Chronic Toxicity", "Carcinogenicity"],
  },
  "implant-blood": {
    limited:    ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Hemocompatibility", "Implantation"],
    prolonged:  ["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Acute Systemic Toxicity", "Material-Mediated Pyrogenicity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Hemocompatibility", "Implantation"],
    "long-term":["Cytotoxicity", "Sensitization", "Irritation / Intracutaneous Reactivity", "Subacute / Subchronic Toxicity", "Genotoxicity", "Hemocompatibility", "Implantation", "Chronic Toxicity", "Carcinogenicity"],
  },
};

const TEST_REFS: Record<Test, string> = {
  "Cytotoxicity":                          "ISO 10993-5",
  "Sensitization":                         "ISO 10993-10",
  "Irritation / Intracutaneous Reactivity":"ISO 10993-23",
  "Acute Systemic Toxicity":               "ISO 10993-11",
  "Material-Mediated Pyrogenicity":        "ISO 10993-11 §G",
  "Subacute / Subchronic Toxicity":        "ISO 10993-11",
  "Genotoxicity":                          "ISO 10993-3",
  "Implantation":                          "ISO 10993-6",
  "Hemocompatibility":                     "ISO 10993-4",
  "Chronic Toxicity":                      "ISO 10993-11",
  "Carcinogenicity":                       "ISO 10993-3",
};

export default function Iso10993Biocompat() {
  const [contact, setContact]   = useState<ContactType>("implant-tissue-bone");
  const [duration, setDuration] = useState<Duration>("long-term");

  const required = useMemo(() => MATRIX[contact][duration], [contact, duration]);
  const set = new Set(required);

  const ct = CONTACT_TYPES.find(c => c.v === contact)!;
  const du = DURATIONS.find(d => d.v === duration)!;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="ISO 10993-1 Biocompatibility Test Matrix"
        description="Licensed ISO 10993-1:2018 biocompatibility evaluation matrix. Determine required biological tests by device contact category and duration per Annex A Table A.1."
        path="/iso-10993-biocompat"
      />

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-6 h-6 text-emerald-400" />
            <h1 className="text-2xl md:text-3xl font-bold">ISO 10993-1 Biocompatibility Matrix</h1>
          </div>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Biological evaluation endpoints per <span className="font-mono text-foreground">ISO 10993-1:2018</span> Annex A
            Table A.1 — required tests as a function of device contact category and contact duration.
          </p>
        </header>

        <div className="grid md:grid-cols-2 gap-4">
          {/* CONTACT */}
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Nature of Body Contact</div>
            <div className="space-y-1.5">
              {CONTACT_TYPES.map(o => (
                <button
                  key={o.v}
                  onClick={() => setContact(o.v)}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                    contact === o.v
                      ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                      : "bg-background border-border text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"
                  }`}
                >
                  <div className="font-bold">{o.label}</div>
                  <div className="text-[13px] opacity-70 mt-0.5">{o.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* DURATION */}
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Contact Duration</div>
            <div className="space-y-1.5">
              {DURATIONS.map(o => (
                <button
                  key={o.v}
                  onClick={() => setDuration(o.v)}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                    duration === o.v
                      ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                      : "bg-background border-border text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"
                  }`}
                >
                  <div className="font-bold">{o.label}</div>
                  <div className="text-[13px] opacity-70 mt-0.5">{o.desc}</div>
                </button>
              ))}
            </div>

            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2 mt-2">
              <div className="text-[13px] font-mono uppercase tracking-wider text-emerald-300/70">Required Endpoints</div>
              <div className="text-2xl font-mono font-bold text-emerald-300">{required.length}<span className="text-base opacity-60"> / {TESTS.length}</span></div>
              <div className="text-[13px] text-emerald-300/60 mt-0.5">{ct.label} · {du.label}</div>
            </div>
          </div>
        </div>

        {/* RESULT TABLE */}
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-3">
            Biological Endpoints to Evaluate
          </div>
          <div className="space-y-1.5">
            {TESTS.map(t => {
              const req = set.has(t);
              return (
                <div
                  key={t}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border ${
                    req ? "bg-emerald-500/10 border-emerald-500/30" : "bg-background/40 border-border opacity-50"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {req
                      ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      : <span className="w-4 h-4 inline-block shrink-0" />}
                    <span className={`text-sm ${req ? "text-foreground font-medium" : "text-muted-foreground"}`}>{t}</span>
                  </div>
                  <span className="text-[13px] font-mono text-muted-foreground">{TEST_REFS[t]}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-amber-500/5 border border-amber-500/30 rounded-xl p-4 text-xs">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
            <div className="text-amber-200/90">
              <span className="text-amber-300 font-semibold">Case-by-case endpoints (not auto-flagged):</span>{" "}
              <span className="font-medium">Reproductive / Developmental Toxicity</span> (ISO 10993-3) and{" "}
              <span className="font-medium">Degradation Assessment</span> (ISO 10993-9, -13, -14, -15) are not part of
              Table A.1's tick-box matrix. Per ISO 10993-1:2018 §6.2.6 they require a risk-based justification —
              evaluate when the device contacts reproductive tissue, is intended for pregnant/pediatric populations,
              or contains absorbable/degradable materials.
            </div>
          </div>
        </div>

        <div className="bg-card/50 border border-border rounded-xl p-4 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-foreground font-semibold">Reference:</span> ISO 10993-1:2018 — Biological
              evaluation of medical devices — Part 1: Evaluation and testing within a risk management process.
              Table A.1 provides &quot;endpoints to be addressed&quot; — the actual test selection requires a documented
              biological evaluation plan (BEP) that considers materials, manufacturing residuals, and risk-based
              justification per ISO 14971. FDA accepts ISO 10993-1 with FDA-specific modifications per
              <span className="font-mono"> Guidance for Industry &quot;Use of ISO 10993-1&quot; (Sept 2020).</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
