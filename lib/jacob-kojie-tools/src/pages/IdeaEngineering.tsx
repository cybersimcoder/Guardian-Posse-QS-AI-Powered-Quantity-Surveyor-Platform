import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import {
  Lock, Eye, EyeOff, Shield, Download, RotateCcw, ChevronRight,
  ChevronLeft, CheckCircle, Atom, Building2, Cog, Server,
  TrendingUp, Droplets, Code2, FactoryIcon, Gauge, Cpu,
  Rocket, Zap, Network, Copy, AlertTriangle, Fingerprint,
  ClipboardList, Radiation,
} from "lucide-react";

// ─── Secure Storage (AES-256-GCM via Web Crypto API) ────────────────────────

const DEVICE_KEY_ID = "kjie_forge_dk_v1";
const SESSION_ID_KEY = "kjie_forge_sid_v1";
const CANVAS_STORE  = "kjie_forge_canvas_v1";
const PROFILER_STORE = "kjie_forge_profiler_v1";

async function getOrCreateKey(): Promise<CryptoKey | null> {
  try {
    const raw = localStorage.getItem(DEVICE_KEY_ID);
    if (raw) {
      const buf = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
      return await crypto.subtle.importKey("raw", buf, "AES-GCM", false, ["encrypt", "decrypt"]);
    }
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
    const exported = await crypto.subtle.exportKey("raw", key);
    localStorage.setItem(DEVICE_KEY_ID, btoa(String.fromCharCode(...new Uint8Array(exported))));
    return key;
  } catch { return null; }
}

async function encryptJSON(key: CryptoKey, data: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
  const combined = new Uint8Array([...iv, ...new Uint8Array(cipher)]);
  return btoa(String.fromCharCode(...combined));
}

async function decryptJSON<T>(key: CryptoKey, b64: string): Promise<T | null> {
  try {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const iv = bytes.slice(0, 12);
    const cipher = bytes.slice(12);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch { return null; }
}

function getOrCreateSessionId(): string {
  let sid = localStorage.getItem(SESSION_ID_KEY);
  if (!sid) { sid = crypto.randomUUID(); localStorage.setItem(SESSION_ID_KEY, sid); }
  return sid;
}

// ─── Audit Logger ────────────────────────────────────────────────────────────

const API_BASE = `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

async function logForge(eventType: string, meta: Record<string, unknown> = {}) {
  try {
    fetch(`${API_BASE}/audit/forge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: getOrCreateSessionId(), eventType, ...meta }),
    }).catch(() => {});
  } catch { /* fire and forget — never blocks UX */ }
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface CanvasData {
  problem: string; affected: string; constraints: string;
  regulations: string; resources: string; budget: string;
  timeline: string; success: string;
}

interface ProfilerData {
  discipline: string; challenge: string; approach: string;
  constraint: string; boldTry: string; misunderstood: string;
  unbuiltIdea: string; vision: string;
}

type ArchetypeKey = "pioneer" | "optimizer" | "builder" | "orchestrator" | "architect";

// ─── Archetype Definitions ───────────────────────────────────────────────────

const ARCHETYPES: Record<ArchetypeKey, {
  name: string; tagline: string; description: string;
  color: string; accent: string; badge: string;
  tools: { label: string; path: string }[];
  challenge: string;
}> = {
  pioneer: {
    name: "The Regulatory Pioneer",
    tagline: "You find the innovation nobody else looks for — inside the constraint.",
    description: "Where most engineers see a regulation as a wall, you see it as a coordinate system. You know the exact boundary of what's allowed — and you build right up to it with precision that earns NRC sign-offs others can't get. Your innovation isn't about breaking rules. It's about knowing the rules better than the rulemakers.",
    color: "#f97316", accent: "rgba(0,204,160,0.12)", badge: "🔬",
    tools: [
      { label: "DCGL Calculator", path: "/dcgl-calculator" },
      { label: "Compliance Checker", path: "/compliance-checker" },
      { label: "NIST 800-171 Tracker", path: "/nist-800-171" },
      { label: "Scan Grid Planner", path: "/scan-planner" },
      { label: "MDA / MDC Calculator", path: "/mda-calculator" },
    ],
    challenge: "Map every NUREG or NFPA standard that touches your top 3 active projects. Build one master compliance reference card your whole team uses before any calculation — not after.",
  },
  optimizer: {
    name: "The Field Optimizer",
    tagline: "You don't chase moonshots. You make what exists 30% better — at scale.",
    description: "Your power is pattern recognition. You look at a process that works 'well enough' and see exactly what 'well enough' is costing. You build incremental improvements that compound. Other engineers build things. You build systems that make things run reliably. The difference shows up in KPIs and client renewal rates.",
    color: "var(--clr-gold)", accent: "var(--clr-gold-bg)", badge: "⚡",
    tools: [
      { label: "EVM Dashboard", path: "/evm-dashboard" },
      { label: "Unit Rate & Productivity", path: "/unit-rate-calculator" },
      { label: "OEE Calculator", path: "/oee-calculator" },
      { label: "Process Capability", path: "/process-capability" },
      { label: "Float Burn Rate", path: "/float-burn-rate" },
    ],
    challenge: "Pick one calculation your team runs weekly. Log the actual inputs for 30 days. Find the pattern that eliminates 60% of the data collection step. Ship the template.",
  },
  builder: {
    name: "The First Principles Builder",
    tagline: "You question the assumption behind the assumption — and rebuild from the ground up.",
    description: "You've taken a textbook formula and asked: 'Why this?' That question is your superpower. You don't accept 'this is how it's done' as an answer — you need the physics, the chemistry, the underlying logic. And when you find an assumption that doesn't hold for your specific case, you build a better model. Slower sometimes. More right, always.",
    color: "#818cf8", accent: "rgba(129,140,248,0.12)", badge: "⚙️",
    tools: [
      { label: "Sum of Fractions", path: "/sum-of-fractions" },
      { label: "ALARA Dose Estimator", path: "/alara-calculator" },
      { label: "ASME VIII Pressure Vessel", path: "/pressure-vessel-design" },
      { label: "Bearing Life (L10)", path: "/bearing-life-calculator" },
      { label: "RLC Resonance Calculator", path: "/rlc-resonance" },
    ],
    challenge: "Take one formula your team uses from memory. Derive it from first principles. Document every assumption baked in that nobody discusses in briefings. Present it at the next project review.",
  },
  orchestrator: {
    name: "The Systems Orchestrator",
    tagline: "You see what happens at the intersection — where others see two separate problems.",
    description: "You have a rare gift: you see systems, not components. A nuclear survey unit connects to an EVM schedule connects to a SCADA system connects to a data center cooling load — you see the chain. You've solved problems by borrowing solutions from disciplines most engineers in your field don't read. That cross-pollination is where your best ideas live.",
    color: "#38bdf8", accent: "rgba(56,189,248,0.12)", badge: "🔗",
    tools: [
      { label: "SCADA Tag Bandwidth", path: "/scada-tag-bandwidth" },
      { label: "Data Center TCO", path: "/data-center-tco" },
      { label: "Industrial Ethernet Calc", path: "/industrial-ethernet" },
      { label: "EVM Dashboard", path: "/evm-dashboard" },
      { label: "PID Tuning Calculator", path: "/pid-tuning" },
    ],
    challenge: "Find one problem in your discipline that was already solved in a completely different industry. Document the mapping. Formalize it into a transferable pattern your team can apply next quarter.",
  },
  architect: {
    name: "The Safety Architect",
    tagline: "You don't compromise on safety. You find the elegant path that doesn't require it.",
    description: "Safety is not a constraint for you — it's a design requirement. The best solutions you've built are where the safest path and the most efficient path converge, and you had to engineer your way to that intersection. You don't settle for 'safe but slow.' You build until you find 'safe and fast' — and you can prove why it works.",
    color: "#f97316", accent: "rgba(249,115,22,0.12)", badge: "🛡️",
    tools: [
      { label: "Arc Flash Calculator", path: "/arc-flash-calculator" },
      { label: "PSV Sizing — API 520", path: "/psv-sizing" },
      { label: "H₂S Safety Zones", path: "/h2s-safety-calculator" },
      { label: "NIOSH Lifting Equation", path: "/niosh-lifting-equation" },
      { label: "Fault Current Calc", path: "/fault-current-calculator" },
    ],
    challenge: "Audit one process your team considers 'safe enough.' Apply an FMEA-style analysis to surface the one failure mode nobody has named yet. Document it before the next project closeout review.",
  },
};

// ─── Archetype Scoring ───────────────────────────────────────────────────────

function scoreArchetype(data: ProfilerData): ArchetypeKey {
  const scores: Record<ArchetypeKey, number> = { pioneer: 0, optimizer: 0, builder: 0, orchestrator: 0, architect: 0 };

  const approachMap: Record<string, Partial<Record<ArchetypeKey, number>>> = {
    research:  { builder: 2, pioneer: 1 },
    calculate: { pioneer: 2, architect: 1 },
    prototype: { optimizer: 2, builder: 1 },
    consult:   { orchestrator: 2, optimizer: 1 },
  };
  const constraintMap: Record<string, Partial<Record<ArchetypeKey, number>>> = {
    regulatory: { pioneer: 3, architect: 1 },
    budget:     { optimizer: 3 },
    team:       { orchestrator: 3, optimizer: 1 },
    tooling:    { builder: 3, pioneer: 1 },
    safety:     { architect: 3, pioneer: 1 },
    time:       { optimizer: 2, builder: 1 },
  };
  const disciplineMap: Record<string, Partial<Record<ArchetypeKey, number>>> = {
    nuclear:           { architect: 2, pioneer: 1 },
    electrical:        { pioneer: 2, builder: 1 },
    datacenter:        { builder: 2, orchestrator: 1 },
    "project-controls":{ optimizer: 2, orchestrator: 1 },
    ogp:               { pioneer: 2, builder: 1 },
    civil:             { architect: 2, pioneer: 1 },
    mechanical:        { builder: 2, optimizer: 1 },
    computer:          { builder: 3 },
    software:          { builder: 2, orchestrator: 1 },
    "industrial-eng":  { optimizer: 3 },
    "scada-ctrl":      { orchestrator: 2, builder: 1 },
    automation:        { optimizer: 2, orchestrator: 1 },
    cybersecurity:     { architect: 2, pioneer: 1 },
    "innovation-forge":{ builder: 2, orchestrator: 1 },
  };

  for (const [k, v] of Object.entries(approachMap[data.approach] ?? {})) scores[k as ArchetypeKey] += v;
  for (const [k, v] of Object.entries(constraintMap[data.constraint] ?? {})) scores[k as ArchetypeKey] += v;
  for (const [k, v] of Object.entries(disciplineMap[data.discipline] ?? {})) scores[k as ArchetypeKey] += v;

  return (Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0]) as ArchetypeKey;
}

// ─── Security Banner ─────────────────────────────────────────────────────────

function SecurityBanner({ keyReady }: { keyReady: boolean }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xl border mb-6" style={{ borderColor: "rgba(0,204,160,0.25)", background: "rgba(0,204,160,0.04)" }}>
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-md flex items-center justify-center" style={{ background: keyReady ? "rgba(0,204,160,0.15)" : "rgba(255,100,100,0.15)" }}>
            {keyReady ? <Lock className="w-3.5 h-3.5" style={{ color: "#f97316" }} /> : <AlertTriangle className="w-3.5 h-3.5 text-red-400" />}
          </div>
          <span className="text-xs font-mono font-semibold" style={{ color: "#f97316" }}>
            {keyReady ? "AES-256-GCM ENCRYPTED · DEVICE-LOCAL ONLY" : "INITIALISING ENCRYPTION…"}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Fingerprint className="w-3.5 h-3.5" />
          {expanded ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 border-t space-y-3" style={{ borderColor: "rgba(0,204,160,0.15)" }}>
          <div className="grid sm:grid-cols-2 gap-3 pt-3">
            <div className="rounded-lg p-3 space-y-1" style={{ background: "rgba(0,204,160,0.06)" }}>
              <p className="text-[13px] font-mono font-bold uppercase tracking-wider" style={{ color: "#f97316" }}>What stays on this device</p>
              {["Your canvas answers", "Your profiler responses", "Sensitive IP and ideas", "Personal challenge narratives"].map(t => (
                <div key={t} className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                  <Lock className="w-2.5 h-2.5 shrink-0" style={{ color: "#f97316" }} /> {t}
                </div>
              ))}
            </div>
            <div className="rounded-lg p-3 space-y-1" style={{ background: "var(--clr-gold-bg)", borderColor: "var(--clr-gold-border)" }}>
              <p className="text-[13px] font-mono font-bold uppercase tracking-wider" style={{ color: "var(--clr-gold)" }}>What is audit-logged (no PII)</p>
              {["Anonymous session ID (UUID, not linked to you)", "Event type (page opened, assessment completed)", "Your archetype result (public category only)", "Timestamp + browser agent string"].map(t => (
                <div key={t} className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                  <Eye className="w-2.5 h-2.5 shrink-0" style={{ color: "var(--clr-gold)" }} /> {t}
                </div>
              ))}
            </div>
          </div>
          <p className="text-[13px] text-muted-foreground leading-relaxed">
            Your answers are encrypted with AES-256-GCM before being written to localStorage. The encryption key is generated on this device and never transmitted. Audit logs record that you used the tool — not what you said. Session IDs are random UUIDs with no linkage to your identity unless you choose to share your result.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Canvas Tab ───────────────────────────────────────────────────────────────

const BLANK_CANVAS: CanvasData = { problem: "", affected: "", constraints: "", regulations: "", resources: "", budget: "", timeline: "", success: "" };

const PII_FIELDS = new Set(["problem", "affected", "success"]);

function CanvasTab({ cryptoKey }: { cryptoKey: CryptoKey | null }) {
  const [form, setForm] = useState<CanvasData>(BLANK_CANVAS);
  const [brief, setBrief] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!cryptoKey || loaded) return;
    const raw = localStorage.getItem(CANVAS_STORE);
    if (!raw) { setLoaded(true); return; }
    decryptJSON<CanvasData>(cryptoKey, raw).then(d => {
      if (d) setForm(d);
      setLoaded(true);
    });
  }, [cryptoKey, loaded]);

  const save = useCallback(async (data: CanvasData) => {
    if (!cryptoKey) return;
    setSaving(true);
    const enc = await encryptJSON(cryptoKey, data);
    localStorage.setItem(CANVAS_STORE, enc);
    setSaving(false);
  }, [cryptoKey]);

  const update = (field: keyof CanvasData, value: string) => {
    const next = { ...form, [field]: value };
    setForm(next);
    save(next);
  };

  const generateBrief = () => {
    const b = `IDEA ENGINEERING BRIEF
═══════════════════════════════════════════════════════
Generated: ${new Date().toLocaleString()}
Session: ${getOrCreateSessionId().slice(0, 8)}…

PROBLEM STATEMENT
${form.problem || "(not specified)"}

WHO IS AFFECTED
${form.affected || "(not specified)"}

TECHNICAL CONSTRAINTS
${form.constraints || "(not specified)"}

APPLICABLE REGULATIONS / STANDARDS
${form.regulations || "(not specified)"}

RESOURCES & TEAM
${form.resources ? `Team size: ${form.resources}` : "Not specified"}${form.budget ? ` | Budget tier: ${form.budget}` : ""}

TIMELINE
${form.timeline || "(not specified)"}

DEFINITION OF SUCCESS
${form.success || "(not specified)"}

═══════════════════════════════════════════════════════
Generated by Kojie.works Idea Engineering Canvas
Encrypted on device · Not transmitted to any server
`;
    setBrief(b);
    logForge("canvas_complete");
  };

  const copyBrief = () => {
    if (!brief) return;
    navigator.clipboard.writeText(brief).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const clearAll = async () => {
    setForm(BLANK_CANVAS); setBrief(null);
    if (cryptoKey) {
      const enc = await encryptJSON(cryptoKey, BLANK_CANVAS);
      localStorage.setItem(CANVAS_STORE, enc);
    }
    logForge("canvas_cleared");
  };

  const fields: { key: keyof CanvasData; label: string; placeholder?: string; type: "textarea" | "text" | "select"; options?: string[]; rows?: number }[] = [
    { key: "problem",      label: "What problem are you solving?",               type: "textarea", rows: 3, placeholder: "Describe the core engineering problem — be specific about what currently fails, costs too much, or doesn't exist yet." },
    { key: "affected",     label: "Who or what is affected?",                    type: "textarea", rows: 2, placeholder: "Identify the people, systems, or processes impacted — who experiences the problem most acutely?" },
    { key: "constraints",  label: "Technical constraints",                        type: "textarea", rows: 2, placeholder: "Physics, material limits, site conditions, existing infrastructure, interoperability requirements…" },
    { key: "regulations",  label: "Applicable regulations & standards",           type: "text",            placeholder: "e.g. NUREG-1757, NFPA 70E, ASME VIII, NEC, 10 CFR 20, API 520, NIST 800-171…" },
    { key: "resources",    label: "Team & resources available",                   type: "select",          options: ["Solo engineer", "Small team (2–5)", "Full team (6–20)", "Multi-discipline team (20+)", "Enterprise / programme level"] },
    { key: "budget",       label: "Budget tier",                                  type: "select",          options: ["Unfunded / exploratory", "< $50K", "$50K – $250K", "$250K – $1M", "> $1M"] },
    { key: "timeline",     label: "Project timeline",                             type: "select",          options: ["Days (proof of concept)", "Weeks (prototype / pilot)", "1–6 months", "6–18 months", "Multi-year programme"] },
    { key: "success",      label: "What does success look like?",                 type: "textarea", rows: 2, placeholder: "Define the measurable outcome — what changes in the real world if this works?" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-display font-black text-foreground mb-1">Idea Engineering Canvas</h2>
        <p className="text-xs text-muted-foreground">Structure a raw engineering idea into a complete brief — ready for scoping, team alignment, or client presentation.</p>
      </div>

      <div className="space-y-4">
        {fields.map(f => (
          <div key={f.key} className="space-y-1.5">
            <div className="flex items-center gap-2">
              <label className="text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wider">{f.label}</label>
              {PII_FIELDS.has(f.key) && (
                <span className="flex items-center gap-1 text-[13px] font-mono px-1.5 py-0.5 rounded" style={{ background: "var(--clr-gold-bg)", color: "var(--clr-gold)", border: "1px solid rgba(212,168,67,0.25)" }}>
                  <Lock className="w-2 h-2" /> Encrypted on device
                </span>
              )}
            </div>
            {f.type === "textarea" ? (
              <textarea rows={f.rows ?? 2} value={form[f.key]} onChange={e => update(f.key, e.target.value)} placeholder={f.placeholder}
                className="w-full px-3 py-2.5 rounded-lg bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/60 transition-colors resize-none leading-relaxed" />
            ) : f.type === "select" ? (
              <select value={form[f.key]} onChange={e => update(f.key, e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-card border border-border text-sm text-foreground focus:outline-none focus:border-primary/60 transition-colors">
                <option value="">Select…</option>
                {f.options!.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input type="text" value={form[f.key]} onChange={e => update(f.key, e.target.value)} placeholder={f.placeholder}
                className="w-full px-3 py-2.5 rounded-lg bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/60 transition-colors" />
            )}
          </div>
        ))}
      </div>

      <div className="flex gap-3">
        <button onClick={generateBrief}
          className="flex-1 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-opacity hover:opacity-90"
          style={{ background: "#f97316", color: "#0d0d0d" }}>
          <ClipboardList className="w-4 h-4" /> Generate Engineering Brief
        </button>
        <button onClick={clearAll} className="px-4 py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-colors">
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {saving && <p className="text-[13px] text-muted-foreground font-mono">Encrypting…</p>}

      {brief && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Your Engineering Brief</p>
            <button onClick={copyBrief} className="flex items-center gap-1.5 text-xs text-primary hover:underline font-mono">
              {copied ? <><CheckCircle className="w-3 h-3" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
            </button>
          </div>
          <pre className="rounded-xl p-4 text-[13px] leading-relaxed text-muted-foreground whitespace-pre-wrap font-mono overflow-auto max-h-80 border border-border bg-card">
            {brief}
          </pre>
        </div>
      )}
    </div>
  );
}

// ─── Profiler Tab ─────────────────────────────────────────────────────────────

const BLANK_PROFILER: ProfilerData = { discipline: "", challenge: "", approach: "", constraint: "", boldTry: "", misunderstood: "", unbuiltIdea: "", vision: "" };

const DISCIPLINE_OPTIONS = [
  { value: "nuclear",           label: "Nuclear Decommissioning & Radiation Protection" },
  { value: "electrical",        label: "Electrical & Instrumentation" },
  { value: "civil",             label: "Civil & Structural Engineering" },
  { value: "mechanical",        label: "Mechanical Engineering" },
  { value: "datacenter",        label: "Data Center & Critical Facilities" },
  { value: "project-controls",  label: "Project Controls & EVM" },
  { value: "ogp",               label: "Oil, Gas & Process Engineering" },
  { value: "scada-ctrl",        label: "SCADA, Control Systems & Networks" },
  { value: "automation",        label: "Industrial Automation & Drives" },
  { value: "industrial-eng",    label: "Industrial Engineering & Manufacturing" },
  { value: "computer",          label: "Computer & Electronics Engineering" },
  { value: "software",          label: "Software Engineering & DevOps" },
  { value: "cybersecurity",     label: "Cybersecurity & Compliance" },
  { value: "innovation-forge",  label: "Cross-Discipline / Innovation" },
];

const PROFILER_QUESTIONS: {
  key: keyof ProfilerData; label: string; sublabel: string;
  type: "textarea" | "radio4" | "radio6" | "discipline";
  options?: { value: string; label: string; sub: string }[];
  pii?: boolean; sensitive?: boolean;
}[] = [
  {
    key: "discipline", label: "What is your primary engineering discipline?",
    sublabel: "This anchors your archetype profile to the domain where you do your best work.",
    type: "discipline",
  },
  {
    key: "challenge", label: "What is the biggest recurring challenge in your projects?",
    sublabel: "Not the one-off crisis — the one that comes back every engagement, every site, every client.",
    type: "textarea", pii: true,
  },
  {
    key: "approach", label: "When you face a new engineering problem, what do you reach for first?",
    sublabel: "Your instinctive first move. Not what you should do — what you actually do.",
    type: "radio4",
    options: [
      { value: "research",  label: "Research first",   sub: "I deep-dive into what others have done — papers, standards, prior art, case studies" },
      { value: "calculate", label: "Calculate first",  sub: "I build a model or run the numbers before I touch anything physical or architectural" },
      { value: "prototype", label: "Prototype first",  sub: "I build a rough version, break it, and learn faster than any document could tell me" },
      { value: "consult",   label: "Find who's done it",sub: "I look across industries — the answer almost always exists somewhere adjacent to my field" },
    ],
  },
  {
    key: "constraint", label: "What is your biggest constraint on innovation?",
    sublabel: "The real friction — not the one you'd say in a meeting, the one that actually slows you down.",
    type: "radio6",
    options: [
      { value: "regulatory", label: "Regulatory environment", sub: "Standards, compliance, approval cycles, documentation burden" },
      { value: "budget",     label: "Budget & resources",     sub: "Funding doesn't match the ambition; ROI timelines kill ideas before they start" },
      { value: "team",       label: "Team capacity",          sub: "Not enough people or expertise on hand to execute at the pace ideas arrive" },
      { value: "tooling",    label: "Tools & data access",    sub: "The right information exists — I just can't get to it fast enough" },
      { value: "safety",     label: "Safety requirements",    sub: "Innovation surface is narrowed by the non-negotiable safety envelope I operate in" },
      { value: "time",       label: "Time pressure",          sub: "Project deadlines compress exploration; delivery crowds out development" },
    ],
  },
  {
    key: "boldTry", label: "What is the boldest engineering thing you have tried?",
    sublabel: "The attempt that stretched you — whether it worked or not. Especially if it didn't.",
    type: "textarea", pii: true,
  },
  {
    key: "misunderstood", label: "What do you wish other engineers understood about your field?",
    sublabel: "The thing you have to explain at every kickoff meeting. The assumption that keeps costing everyone time.",
    type: "textarea",
  },
  {
    key: "unbuiltIdea", label: "What is one idea you have that nobody has built yet?",
    sublabel: "It can be rough. Speculative. Half-formed. That's the point. This is confidential — it stays on your device.",
    type: "textarea", sensitive: true,
  },
  {
    key: "vision", label: "Where do you want your engineering to be in 3 years?",
    sublabel: "Not a career goal. An engineering capability — something you want to be able to do, prove, or build.",
    type: "textarea",
  },
];

function ArchetypeCard({ archetypeKey, discipline, onNavigate }: { archetypeKey: ArchetypeKey; discipline: string; onNavigate: (path: string) => void }) {
  const a = ARCHETYPES[archetypeKey];
  const discLabel = DISCIPLINE_OPTIONS.find(d => d.value === discipline)?.label ?? discipline;

  return (
    <div className="rounded-2xl overflow-hidden border" style={{ borderColor: a.color + "40", boxShadow: `0 0 40px ${a.color}12` }}>
      <div className="px-6 py-5 space-y-3" style={{ background: `linear-gradient(135deg, ${a.accent}, transparent)` }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Engineering DNA · Kojie.works</p>
            <div className="text-3xl mb-1">{a.badge}</div>
            <h3 className="text-2xl font-display font-black text-foreground leading-tight">{a.name}</h3>
            <p className="text-sm mt-1 font-medium leading-snug" style={{ color: a.color }}>{a.tagline}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[13px] font-mono text-muted-foreground uppercase">Primary discipline</p>
            <p className="text-xs font-semibold text-foreground mt-0.5 max-w-[140px] text-right leading-tight">{discLabel}</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">{a.description}</p>
      </div>

      <div className="px-6 py-5 border-t space-y-5" style={{ borderColor: a.color + "25" }}>
        <div>
          <p className="text-[13px] font-mono uppercase tracking-wider text-muted-foreground mb-3">Your Kojie Tool Stack</p>
          <div className="flex flex-wrap gap-2">
            {a.tools.map(t => (
              <button key={t.path} onClick={() => onNavigate(t.path)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all hover:opacity-80"
                style={{ background: a.accent, color: a.color, border: `1px solid ${a.color}30` }}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl p-4" style={{ background: a.accent, border: `1px solid ${a.color}25` }}>
          <p className="text-[13px] font-mono font-bold uppercase tracking-wider mb-2" style={{ color: a.color }}>Your 90-Day Innovation Challenge</p>
          <p className="text-sm text-foreground leading-relaxed">{a.challenge}</p>
        </div>

        <div className="flex items-center gap-2 text-[13px] text-muted-foreground font-mono">
          <Lock className="w-3 h-3" style={{ color: "#f97316" }} />
          Your responses are encrypted on this device. Only your archetype result was audit-logged.
        </div>
      </div>
    </div>
  );
}

function ProfilerTab({ cryptoKey }: { cryptoKey: CryptoKey | null }) {
  const [, navigate] = useLocation();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ProfilerData>(BLANK_PROFILER);
  const [archetype, setArchetype] = useState<ArchetypeKey | null>(null);
  const [loaded, setLoaded] = useState(false);
  const totalSteps = PROFILER_QUESTIONS.length;

  useEffect(() => {
    if (!cryptoKey || loaded) return;
    const raw = localStorage.getItem(PROFILER_STORE);
    if (!raw) { setLoaded(true); return; }
    decryptJSON<{ form: ProfilerData; archetype: ArchetypeKey | null }>(cryptoKey, raw).then(d => {
      if (d) { setForm(d.form); setArchetype(d.archetype); }
      setLoaded(true);
    });
  }, [cryptoKey, loaded]);

  const persist = useCallback(async (f: ProfilerData, a: ArchetypeKey | null) => {
    if (!cryptoKey) return;
    const enc = await encryptJSON(cryptoKey, { form: f, archetype: a });
    localStorage.setItem(PROFILER_STORE, enc);
  }, [cryptoKey]);

  const updateField = (key: keyof ProfilerData, value: string) => {
    const next = { ...form, [key]: value };
    setForm(next);
    persist(next, archetype);
  };

  const goNext = () => {
    const q = PROFILER_QUESTIONS[step];
    if (!form[q.key]) return;
    logForge(`profiler_q${step + 1}_done`);
    if (step === totalSteps - 1) {
      const result = scoreArchetype(form);
      setArchetype(result);
      persist(form, result);
      logForge("archetype_generated", { archetype: result, discipline: form.discipline });
    } else {
      setStep(s => s + 1);
    }
  };

  const goPrev = () => setStep(s => Math.max(0, s - 1));

  const reset = () => {
    setForm(BLANK_PROFILER); setArchetype(null); setStep(0);
    if (cryptoKey) encryptJSON(cryptoKey, { form: BLANK_PROFILER, archetype: null }).then(enc => localStorage.setItem(PROFILER_STORE, enc));
    logForge("profiler_reset");
  };

  if (archetype) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-display font-black text-foreground mb-0.5">Engineering DNA Profile</h2>
            <p className="text-xs text-muted-foreground">Your archetype based on {totalSteps} engineering signal questions</p>
          </div>
          <button onClick={reset} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground border border-border rounded-lg px-3 py-2 transition-colors">
            <RotateCcw className="w-3.5 h-3.5" /> Retake
          </button>
        </div>
        <ArchetypeCard archetypeKey={archetype} discipline={form.discipline} onNavigate={navigate} />
      </div>
    );
  }

  const q = PROFILER_QUESTIONS[step];
  const currentValue = form[q.key];
  const canProceed = !!currentValue;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-display font-black text-foreground">Engineering DNA Profiler</h2>
          <span className="text-xs font-mono text-muted-foreground">{step + 1} / {totalSteps}</span>
        </div>
        <div className="w-full h-1 rounded-full bg-border overflow-hidden">
          <div className="h-full rounded-full transition-all duration-300" style={{ width: `${((step + 1) / totalSteps) * 100}%`, background: "#f97316" }} />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-start gap-2">
          <h3 className="text-base font-semibold text-foreground leading-snug flex-1">{q.label}</h3>
          {q.pii && (
            <span className="flex items-center gap-1 text-[13px] font-mono px-1.5 py-0.5 rounded shrink-0 mt-0.5" style={{ background: "var(--clr-gold-bg)", color: "var(--clr-gold)", border: "1px solid rgba(212,168,67,0.25)" }}>
              <Lock className="w-2 h-2" /> Encrypted
            </span>
          )}
          {q.sensitive && (
            <span className="flex items-center gap-1 text-[13px] font-mono px-1.5 py-0.5 rounded shrink-0 mt-0.5" style={{ background: "rgba(129,140,248,0.12)", color: "#818cf8", border: "1px solid rgba(129,140,248,0.25)" }}>
              <Shield className="w-2 h-2" /> Sensitive IP
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">{q.sublabel}</p>
      </div>

      {q.type === "discipline" && (
        <select value={currentValue} onChange={e => updateField(q.key, e.target.value)}
          className="w-full px-3 py-3 rounded-xl bg-card border border-border text-sm text-foreground focus:outline-none focus:border-primary/60 transition-colors">
          <option value="">Select your primary discipline…</option>
          {DISCIPLINE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}

      {q.type === "textarea" && (
        <textarea rows={4} value={currentValue} onChange={e => updateField(q.key, e.target.value)}
          placeholder="Share as much or as little as you're comfortable with — this stays on your device."
          className="w-full px-3 py-3 rounded-xl bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/60 transition-colors resize-none leading-relaxed" />
      )}

      {(q.type === "radio4" || q.type === "radio6") && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {q.options!.map(opt => (
            <button key={opt.value} onClick={() => updateField(q.key, opt.value)}
              className={`p-4 rounded-xl border text-left transition-all ${currentValue === opt.value ? "border-primary bg-primary/10" : "border-border hover:border-primary/40 bg-card"}`}>
              <p className={`text-sm font-semibold mb-1 ${currentValue === opt.value ? "text-primary" : "text-foreground"}`}>{opt.label}</p>
              <p className="text-xs text-muted-foreground leading-snug">{opt.sub}</p>
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3">
        {step > 0 && (
          <button onClick={goPrev} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronLeft className="w-4 h-4" /> Back
          </button>
        )}
        <button onClick={goNext} disabled={!canProceed}
          className="flex-1 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-40"
          style={{ background: canProceed ? "#f97316" : undefined, color: canProceed ? "#0d0d0d" : undefined, border: canProceed ? "none" : "1px solid rgba(255,255,255,0.15)" }}>
          {step === totalSteps - 1 ? <><Rocket className="w-4 h-4" /> Generate My Engineering DNA</> : <>{step === 0 && !canProceed ? "Select a discipline to continue" : "Continue"} <ChevronRight className="w-4 h-4" /></>}
        </button>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function IdeaEngineering() {
  const [tab, setTab] = useState<"canvas" | "profiler">("canvas");
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);
  const [keyReady, setKeyReady] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    getOrCreateKey().then(k => { setCryptoKey(k); setKeyReady(!!k); });
    logForge("forge_page_open");
  }, []);

  const switchTab = (t: "canvas" | "profiler") => {
    setTab(t);
    logForge(t === "profiler" ? "profiler_tab_open" : "canvas_tab_open");
  };

  return (
    <>
      <SiteMeta
        title="Idea Engineering Canvas & DNA Profiler — Innovation Forge | Kojie.works"
        description="Transform raw engineering ideas into structured briefs with the Idea Engineering Canvas. Discover your Engineering DNA archetype through the confidential profiler — encrypted, device-local, audit-logged without PII."
        keywords="idea engineering, engineering innovation, engineering DNA profiler, innovation canvas, engineering archetype, first principles engineering, nuclear innovation"
        path="/idea-engineering"
      />

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">

        {/* Header */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "rgba(129,140,248,0.15)", border: "1px solid rgba(129,140,248,0.3)" }}>
              <Rocket className="w-4 h-4" style={{ color: "#818cf8" }} />
            </div>
            <div>
              <p className="text-[13px] font-mono font-bold uppercase tracking-widest" style={{ color: "rgba(129,140,248,0.7)" }}>Innovation Forge · Idea Engineering</p>
            </div>
          </div>
          <h1 className="text-3xl font-display font-black text-foreground leading-tight mb-2">
            Idea Engineering
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">
            Two tools. One starts with the idea — structures it into a brief that can survive a scoping meeting. The other starts with you — maps how you think to an engineering archetype and tells you what to do with it.
          </p>
        </div>

        {/* Security Banner */}
        <SecurityBanner keyReady={keyReady} />

        {/* Tab switcher */}
        <div className="flex gap-1 p-1 rounded-xl bg-card border border-border">
          <button onClick={() => switchTab("canvas")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all ${tab === "canvas" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Idea Engineering Canvas
          </button>
          <button onClick={() => switchTab("profiler")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all ${tab === "profiler" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Engineering DNA Profiler
          </button>
        </div>

        {/* Tab content */}
        {tab === "canvas"   && <CanvasTab cryptoKey={cryptoKey} />}
        {tab === "profiler" && <ProfilerTab cryptoKey={cryptoKey} />}

      </div>
    </>
  );
}
