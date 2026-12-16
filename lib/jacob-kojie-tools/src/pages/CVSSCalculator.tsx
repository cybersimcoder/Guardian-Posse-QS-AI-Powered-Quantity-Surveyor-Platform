import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Shield, Copy, Check, Info } from "lucide-react";

type AV = "N"|"A"|"L"|"P";
type AC = "L"|"H";
type PR = "N"|"L"|"H";
type UI = "N"|"R";
type S  = "U"|"C";
type CI = "N"|"L"|"H";

const AV_MAP: Record<AV,  number> = { N:0.85, A:0.62, L:0.55, P:0.20 };
const AC_MAP: Record<AC,  number> = { L:0.77, H:0.44 };
const PR_US:  Record<PR,  number> = { N:0.85, L:0.62, H:0.27 };
const PR_SC:  Record<PR,  number> = { N:0.85, L:0.68, H:0.50 };
const UI_MAP: Record<UI,  number> = { N:0.85, R:0.62 };
const CI_MAP: Record<CI,  number> = { N:0, L:0.22, H:0.56 };

function roundup(x: number) { return Math.ceil(x * 10) / 10; }

function cvss(av: AV, ac: AC, pr: PR, ui: UI, s: S, c: CI, i: CI, a: CI) {
  const prN = s === "U" ? PR_US[pr] : PR_SC[pr];
  const iss = 1 - (1 - CI_MAP[c]) * (1 - CI_MAP[i]) * (1 - CI_MAP[a]);
  let impact = 0;
  if (s === "U") impact = 6.42 * iss;
  else impact = 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  if (iss <= 0) return 0;
  const exploitability = 8.22 * AV_MAP[av] * AC_MAP[ac] * prN * UI_MAP[ui];
  if (s === "U") return roundup(Math.min(impact + exploitability, 10));
  return roundup(Math.min(1.08 * (impact + exploitability), 10));
}

function severity(score: number) {
  if (score === 0) return { label: "None",     color: "text-muted-foreground", bg: "bg-muted",          bar: "bg-border" };
  if (score < 4)  return { label: "Low",       color: "text-green-400",        bg: "bg-green-500/10",    bar: "bg-green-500" };
  if (score < 7)  return { label: "Medium",    color: "text-yellow-400",       bg: "bg-yellow-500/10",   bar: "bg-yellow-500" };
  if (score < 9)  return { label: "High",      color: "text-orange-400",       bg: "bg-orange-500/10",   bar: "bg-orange-500" };
  return                 { label: "Critical",  color: "text-red-400",           bg: "bg-red-500/10",      bar: "bg-red-500" };
}

type Btn = { label: string; value: string; sub?: string }[];
function MetricRow({ title, val, set, opts, tip }: { title: string; val: string; set: (v: string) => void; opts: Btn; tip: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{title}</span>
        <span className="text-[13px] text-muted-foreground/60 ml-1">({tip})</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {opts.map(o => (
          <button key={o.value} onClick={() => set(o.value)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition-colors ${val === o.value ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 font-bold" : "bg-background border-border text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"}`}>
            <span className="font-bold">{o.label}</span>
            {o.sub && <span className="text-[13px] opacity-60 block">{o.sub}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function CVSSCalculator() {
  const [av, setAv] = useState<AV>("N");
  const [ac, setAc] = useState<AC>("L");
  const [pr, setPr] = useState<PR>("N");
  const [ui, setUi] = useState<UI>("N");
  const [s,  setS]  = useState<S>("U");
  const [c,  setC]  = useState<CI>("N");
  const [i,  setI]  = useState<CI>("N");
  const [a,  setA]  = useState<CI>("N");
  const [copied, setCopied] = useState(false);

  const score = useMemo(() => cvss(av, ac, pr, ui, s, c, i, a), [av, ac, pr, ui, s, c, i, a]);
  const sev   = severity(score);
  const vector = `CVSS:3.1/AV:${av}/AC:${ac}/PR:${pr}/UI:${ui}/S:${s}/C:${c}/I:${i}/A:${a}`;

  const copy = () => { navigator.clipboard.writeText(vector); setCopied(true); setTimeout(() => setCopied(false), 2000); };

  const QUICK = [
    { label: "Log4Shell (CVE-2021-44228)", v: { av:"N",ac:"L",pr:"N",ui:"N",s:"C",c:"H",i:"H",a:"H" }, score:10.0 },
    { label: "Heartbleed (CVE-2014-0160)",  v: { av:"N",ac:"L",pr:"N",ui:"N",s:"U",c:"H",i:"N",a:"N" }, score:7.5 },
    { label: "PrintNightmare (CVE-2021-1675)", v: { av:"L",ac:"L",pr:"L",ui:"N",s:"C",c:"H",i:"H",a:"H" }, score:8.8 },
    { label: "ShellShock (CVE-2014-6271)", v: { av:"N",ac:"L",pr:"N",ui:"N",s:"C",c:"H",i:"H",a:"H" }, score:10.0 },
  ];

  const applyQuick = (v: typeof QUICK[0]["v"]) => {
    setAv(v.av as AV); setAc(v.ac as AC); setPr(v.pr as PR);
    setUi(v.ui as UI); setS(v.s as S); setC(v.c as CI); setI(v.i as CI); setA(v.a as CI);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="CVSS v3.1 Score Calculator — Vulnerability Severity Scoring | Kojie Tools"
        description="Calculate CVSS v3.1 base scores with all 8 metrics: Attack Vector, Complexity, Privileges, User Interaction, Scope, and CIA impact. Generates CVSS vector string. Part of the commercially licensed calculator bundle."
        keywords="cvss calculator, cvss 3.1 score calculator, vulnerability scoring cvss, cvss base score, cvss vector string, nist nvd cvss, cybersecurity vulnerability assessment"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <Shield className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">CVSS v3.1 Score Calculator</h1>
              <p className="text-sm text-muted-foreground">Common Vulnerability Scoring System — NVD / FIRST base score engine</p>
            </div>
          </div>
          <div className="bg-card border border-emerald-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>CVSS v3.1 base score quantifies vulnerability characteristics that are constant over time. Scores range 0.0–10.0: None, Low (0.1–3.9), Medium (4.0–6.9), High (7.0–8.9), Critical (9.0–10.0). Used by NVD, Tenable, Qualys, Rapid7, and all major SIEM/vulnerability management platforms.</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-muted-foreground self-center">Quick load:</span>
          {QUICK.map(q => (
            <button key={q.label} onClick={() => applyQuick(q.v)}
              className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/5 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/15 font-mono transition-colors">
              {q.label} <span className="opacity-60">({q.score})</span>
            </button>
          ))}
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Exploitability Metrics</p>
          <MetricRow title="Attack Vector (AV)" val={av} set={v => setAv(v as AV)} tip="How is the vulnerability exploited?"
            opts={[{ label:"Network", value:"N", sub:"AV:N" },{ label:"Adjacent", value:"A", sub:"AV:A" },{ label:"Local", value:"L", sub:"AV:L" },{ label:"Physical", value:"P", sub:"AV:P" }]} />
          <MetricRow title="Attack Complexity (AC)" val={ac} set={v => setAc(v as AC)} tip="Are conditions beyond the attacker's control needed?"
            opts={[{ label:"Low", value:"L", sub:"AC:L" },{ label:"High", value:"H", sub:"AC:H" }]} />
          <MetricRow title="Privileges Required (PR)" val={pr} set={v => setPr(v as PR)} tip="What privileges must attacker have before exploiting?"
            opts={[{ label:"None", value:"N", sub:"PR:N" },{ label:"Low", value:"L", sub:"PR:L" },{ label:"High", value:"H", sub:"PR:H" }]} />
          <MetricRow title="User Interaction (UI)" val={ui} set={v => setUi(v as UI)} tip="Does the attack require a user to take an action?"
            opts={[{ label:"None", value:"N", sub:"UI:N" },{ label:"Required", value:"R", sub:"UI:R" }]} />

          <div className="border-t border-border/50 pt-4">
            <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-4">Scope & Impact</p>
            <MetricRow title="Scope (S)" val={s} set={v => setS(v as S)} tip="Can the vulnerability affect resources beyond its authorization scope?"
              opts={[{ label:"Unchanged", value:"U", sub:"S:U" },{ label:"Changed", value:"C", sub:"S:C" }]} />
          </div>
          <MetricRow title="Confidentiality Impact (C)" val={c} set={v => setC(v as CI)} tip="Impact on confidentiality of data"
            opts={[{ label:"None", value:"N", sub:"C:N" },{ label:"Low", value:"L", sub:"C:L" },{ label:"High", value:"H", sub:"C:H" }]} />
          <MetricRow title="Integrity Impact (I)" val={i} set={v => setI(v as CI)} tip="Impact on integrity of data"
            opts={[{ label:"None", value:"N", sub:"I:N" },{ label:"Low", value:"L", sub:"I:L" },{ label:"High", value:"H", sub:"I:H" }]} />
          <MetricRow title="Availability Impact (A)" val={a} set={v => setA(v as CI)} tip="Impact on availability of the affected component"
            opts={[{ label:"None", value:"N", sub:"A:N" },{ label:"Low", value:"L", sub:"A:L" },{ label:"High", value:"H", sub:"A:H" }]} />
        </div>

        <div className={`rounded-xl border p-5 ${sev.bg} border-border`}>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">CVSS v3.1 Base Score</p>
              <div className="flex items-baseline gap-3">
                <span className={`text-6xl font-mono font-black ${sev.color}`}>{score.toFixed(1)}</span>
                <span className={`text-2xl font-bold ${sev.color}`}>{sev.label}</span>
              </div>
            </div>
            <div className="flex-1 min-w-[200px]">
              <div className="h-3 bg-border rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-500 ${sev.bar}`} style={{ width: `${score * 10}%` }} />
              </div>
              <div className="flex justify-between text-[13px] text-muted-foreground mt-1 font-mono">
                <span>0 None</span><span>4 Medium</span><span>7 High</span><span>10 Critical</span>
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 bg-black/30 rounded-lg px-3 py-2">
            <code className="text-xs font-mono text-emerald-300 flex-1 break-all">{vector}</code>
            <button onClick={copy} className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-1">
          <p className="font-semibold text-foreground/80 text-sm">Sovereign144 Compliance Note</p>
          <p>CVSS scores feed directly into NIST 800-53 RA-5 (Vulnerability Scanning) and RA-3 (Risk Assessment). A Critical (9.0+) finding requires immediate remediation action per NIST 800-53 Rev 5 SI-2 (Flaw Remediation) — typical SLA: 15 days for federal systems, 30 days for commercial. High (7.0–8.9): 30/60 days. This calculator outputs the CVSS vector string accepted by Tenable.sc, Qualys, Rapid7 InsightVM, and NVD submissions.</p>
        </div>
      </div>
    </div>
  );
}
