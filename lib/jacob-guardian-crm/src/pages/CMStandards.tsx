// CMStandards.tsx — CMII-Aligned Software Configuration Management Standards
// GP-#1747 CMII-CR · ICM CMII principles applied to GP software + compliance artifacts
// Documentation standards, baseline management, records retention, release gates

import { Link } from "wouter";
import {
  GitBranch, FileText, Shield, Archive, ChevronRight, Database,
  Layers, GitCommit, Package, ClipboardCheck, Clock, Lock,
  AlertTriangle, CheckCircle2, BookOpen, Hash,
} from "lucide-react";

// ── Shared components ─────────────────────────────────────────────────────────

function Section({ id, title, icon: Icon, badge, children }: {
  id: string; title: string; icon: React.ElementType; badge?: string; children: React.ReactNode;
}) {
  return (
    <section id={id} className="border border-border/50 bg-card/20 p-6 space-y-4 scroll-mt-6">
      <div className="flex items-center justify-between border-b border-border/30 pb-3">
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-bold font-mono uppercase tracking-wider">{title}</h2>
        </div>
        {badge && <span className="text-[9px] font-mono border border-primary/30 text-primary px-2 py-0.5">{badge}</span>}
      </div>
      {children}
    </section>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground leading-relaxed">{children}</p>;
}

function Principle({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-l-2 border-primary/30 pl-4 space-y-1">
      <div className="text-xs font-bold font-mono text-primary uppercase tracking-wide">{title}</div>
      <div className="text-xs text-muted-foreground leading-relaxed">{children}</div>
    </div>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-3 py-2 border-b border-border/20 last:border-0">
      <div className="text-xs font-mono text-primary uppercase tracking-wide col-span-1">{label}</div>
      <div className={`text-xs text-muted-foreground leading-relaxed col-span-2 ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className={`text-[9px] font-mono border px-1.5 py-0.5 uppercase ${color}`}>{children}</span>
  );
}

// ── GP Software CI Taxonomy ───────────────────────────────────────────────────

const CI_TAXONOMY = [
  {
    category: "Software Code",
    color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    items: [
      { ci: "API Server", id: "CI-SW-001", spec: "artifacts/api-server — Node.js/Express service" },
      { ci: "Guardian CRM", id: "CI-SW-002", spec: "artifacts/guardian-crm — React/Vite SPA" },
      { ci: "Guardian QS", id: "CI-SW-003", spec: "artifacts/guardian-qs — React/Vite SPA" },
      { ci: "Verified Legal AI", id: "CI-SW-004", spec: "artifacts/verified-legal-ai — React/Vite SPA" },
      { ci: "Kojie Tools", id: "CI-SW-005", spec: "artifacts/kojie-tools — React/Vite SPA" },
      { ci: "Shared DB Package", id: "CI-SW-006", spec: "lib/db — Drizzle ORM schema + migrations" },
      { ci: "API Client Library", id: "CI-SW-007", spec: "lib/api-client-react — OpenAPI generated client" },
    ],
  },
  {
    category: "Compliance Artifacts",
    color: "text-violet-400", border: "border-violet-400/30", bg: "bg-violet-400/5",
    items: [
      { ci: "OSCAL SSP", id: "CI-CA-001", spec: "System Security Plan — NIST 800-53 aligned" },
      { ci: "POAM", id: "CI-CA-002", spec: "Plan of Action & Milestones — active remediation tracking" },
      { ci: "ATO Package", id: "CI-CA-003", spec: "Authority to Operate — per-system evidence bundle" },
      { ci: "CMMC Evidence Bundle", id: "CI-CA-004", spec: "110-practice evidence set — guardian-qs generated" },
      { ci: "VeriGate CRTA Chain", id: "CI-CA-005", spec: "Immutable cryptographic audit chain — every receipt" },
    ],
  },
  {
    category: "Infrastructure Config",
    color: "text-cyan-400", border: "border-cyan-400/30", bg: "bg-cyan-400/5",
    items: [
      { ci: "Artifact Manifest", id: "CI-INF-001", spec: "artifact.toml — service routing, preview paths, ports" },
      { ci: "Deployment Config", id: "CI-INF-002", spec: "Replit workflow definitions + environment secrets" },
      { ci: "GP Relay Config", id: "CI-INF-003", spec: "GP_RELAY_ID + JWT_SECRET — relay endpoint binding" },
      { ci: "Database Schema", id: "CI-INF-004", spec: "Drizzle migrations — lib/db/src/schema.ts" },
    ],
  },
  {
    category: "Documentation",
    color: "text-emerald-400", border: "border-emerald-400/30", bg: "bg-emerald-400/5",
    items: [
      { ci: "CM Plan (this doc)", id: "CI-DOC-001", spec: "GP-CM-PLAN-001 — CMII-aligned software CM plan" },
      { ci: "WO/CO SOP", id: "CI-DOC-002", spec: "GP-CM-SOP-001 — Work Order & Change Order procedure" },
      { ci: "Release SOP", id: "CI-DOC-003", spec: "GP-CM-SOP-003 — Software Baseline Release Gate" },
      { ci: "Architecture Doc", id: "CI-DOC-004", spec: "ARCHITECTURE.md — GP-ARCH-001 derived document" },
      { ci: "Patent Filings", id: "CI-DOC-005", spec: "GP-NP-001–NP-62+ — GP invention patent family" },
    ],
  },
];

// ── Baselines ─────────────────────────────────────────────────────────────────

const BASELINES = [
  {
    code: "FBL", name: "Functional Baseline", icon: BookOpen,
    color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    desc: "Established at contract/project inception. Documents what the system shall do — functional requirements, compliance obligations (CMMC level, OSCAL controls, regulatory citations), and interface requirements.",
    gp: "Captured in Work Order scope + CMMC L1/L2 requirements mapping. Frozen at WO creation — any change requires a CO.",
    artifacts: ["Work Order baseline (WOCO-CR hash)", "CMMC control mapping", "Functional test criteria"],
    when: "At Work Order creation (WOCO-CR minted)",
  },
  {
    code: "ABL", name: "Allocated Baseline", icon: Layers,
    color: "text-violet-400", border: "border-violet-400/30", bg: "bg-violet-400/5",
    desc: "Established at architecture/design approval. Allocates functional requirements to specific software components, APIs, and infrastructure elements. Defines interfaces between CIs.",
    gp: "ARCHITECTURE.md (GP-ARCH-001) + OpenAPI specification. Interface Control Documents (ICDs) define how api-server ↔ frontend artifacts ↔ lib/db interact.",
    artifacts: ["ARCHITECTURE.md GP-ARCH-001", "OpenAPI spec (api.yaml)", "lib/db schema baseline"],
    when: "At architecture review gate",
  },
  {
    code: "PBL", name: "Product Baseline", icon: Package,
    color: "text-cyan-400", border: "border-cyan-400/30", bg: "bg-cyan-400/5",
    desc: "Established at successful build and test. The exact set of compiled artifacts, dependency versions, and configuration values that passed all gate criteria. This is what gets deployed.",
    gp: "pnpm-lock.yaml + verifier hash chain (gen:verifier-assets + gen:verifier-signature). Every PBL entry is signed and published at /legal-verify/verifier-hashes.",
    artifacts: ["pnpm-lock.yaml (pinned versions)", "Signed verifier hash bundle", "test:ci PASS record"],
    when: "After CI gate passes (all tests, typecheck, enclave egress, CRTA chain intact)",
  },
  {
    code: "OBL", name: "Operational Baseline", icon: GitCommit,
    color: "text-emerald-400", border: "border-emerald-400/30", bg: "bg-emerald-400/5",
    desc: "The deployed state — what is actually running in production at any given moment. Differences between OBL and PBL indicate an undeployed build or a manual production change (which must be documented as a CO).",
    gp: "Replit deployment snapshot. Any drift between OBL and PBL must be remediated via a formal Change Order before next audit.",
    artifacts: ["Deployment timestamp + build hash", "ALLOWED_ORIGINS config", "Runtime environment secrets map"],
    when: "At each production deployment",
  },
];

// ── Document numbering ─────────────────────────────────────────────────────────

const DOC_TYPES = [
  { code: "PLAN", desc: "Configuration management plans, security plans", example: "GP-CM-PLAN-001" },
  { code: "SOP",  desc: "Standard operating procedures", example: "GP-CM-SOP-001" },
  { code: "SPEC", desc: "Technical specifications, interface control documents", example: "GP-DEV-SPEC-001" },
  { code: "GUIDE",desc: "Reference guides, how-to documents", example: "GP-SEC-GUIDE-001" },
  { code: "REPORT",desc: "Assessment reports, audit findings", example: "GP-CMMC-REPORT-001" },
  { code: "RECORD",desc: "Formal records: WO, CO, communication logs", example: "GP-CM-RECORD-047" },
  { code: "RECEIPT",desc: "Cryptographic receipts: CRTA, WOCO-CR, CHOR-CR", example: "GP-CM-RECEIPT-WOCO-001" },
];

const DOMAINS = [
  { code: "CM",   desc: "Configuration Management" },
  { code: "SEC",  desc: "Security / Cybersecurity" },
  { code: "CMMC", desc: "CMMC compliance artifacts" },
  { code: "REG",  desc: "Regulatory (NRC, DOE, NERC)" },
  { code: "OPS",  desc: "Operations / Deployment" },
  { code: "DEV",  desc: "Software Development" },
  { code: "LEGAL",desc: "Legal / Patent" },
];

// ── Records Retention ─────────────────────────────────────────────────────────

const RETENTION = [
  { type: "CM Plans & SOPs",          period: "10 years", driver: "CMII best practice",    custody: "CM Office" },
  { type: "Work Orders",              period: "7 years",  driver: "CMMC SC + NIST 800-171",custody: "CM Office" },
  { type: "Change Orders (ECOs)",     period: "7 years",  driver: "CMMC SC.L2-3.13.x",    custody: "CM Office" },
  { type: "Communication Records",    period: "7 years",  driver: "CMMC AU.L2-3.3.x",     custody: "CM Office" },
  { type: "Audit Trail / CRTA Chain", period: "7 years",  driver: "CMMC AU.L2-3.3.1",     custody: "Audit System" },
  { type: "Compliance Artifacts (OSCAL/ATO)", period: "Life of program + 7 yrs", driver: "DOD/DOE requirement", custody: "Compliance Office" },
  { type: "POAM Records",             period: "Life of program + 3 yrs", driver: "FedRAMP / CMMC", custody: "Compliance Office" },
  { type: "Patent Filings",           period: "Permanent", driver: "USPTO requirement",    custody: "Legal / GP-NP archive" },
  { type: "Software Release Manifests",period: "7 years", driver: "CMII PBL integrity",   custody: "Engineering" },
  { type: "Employee Records (CM role)",period: "7 years post-separation", driver: "Labor law", custody: "HR" },
];

// ── Release Gate ──────────────────────────────────────────────────────────────

const RELEASE_GATES = [
  { gate: "G1", name: "Build Integrity",      cmd: "pnpm run build",             pass: "Zero build errors across all artifacts", receipt: "None — prerequisite only" },
  { gate: "G2", name: "Type Safety",          cmd: "tsc --noEmit",               pass: "Zero TypeScript errors in all packages", receipt: "None — prerequisite only" },
  { gate: "G3", name: "Automated Tests",      cmd: "pnpm run test:ci",            pass: "All test suites PASS",                   receipt: "test:ci PASS record" },
  { gate: "G4", name: "Enclave Egress Guard", cmd: "pnpm enclave-egress",         pass: "No unauthorized data flows detected",    receipt: "Enclave PASS record" },
  { gate: "G5", name: "CRTA Chain Integrity", cmd: "pnpm enclave-typecheck",      pass: "Chain head intact, no broken links",     receipt: "CRTA chain verification" },
  { gate: "G6", name: "Verifier Hash Sign",   cmd: "pnpm gen:verifier-signature", pass: "Hash bundle signed + published",         receipt: "Signed verifier hash" },
  { gate: "G7", name: "Security Audit",       cmd: "pnpm run security:audit",     pass: "No critical/high findings unmitigated",  receipt: "Security audit record" },
  { gate: "G8", name: "Baseline Promotion",   cmd: "Manual CM review",            pass: "CM professional approves PBL",           receipt: "BSLN-CR minted" },
];

// ── FCA / PCA ─────────────────────────────────────────────────────────────────

// ── Main Export ───────────────────────────────────────────────────────────────

export default function CMStandards() {
  return (
    <div className="space-y-6 h-full flex flex-col overflow-y-auto pb-8">
      {/* Header */}
      <div className="flex-shrink-0 space-y-3">
        <div className="border border-primary/30 bg-primary/5 p-5">
          <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2 flex flex-wrap gap-4">
            <span>Guardian Posse · CM Office</span>
            <span className="border border-primary/20 px-1.5 py-0.5 text-primary">CMII-ALIGNED</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Software Configuration Management Standards
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            CMII-aligned CM plan covering software CI identification, baseline management,
            documentation standards, records retention, and release gate criteria.
          </p>
          <div className="mt-3 flex flex-wrap gap-4 text-[10px] font-mono text-muted-foreground">
            <span>DOC ID: GP-CM-PLAN-001</span>
            <span>Version: 1.0</span>
            <span>Effective: 2026-08-01</span>
            <span>Owner: CM Office</span>
            <span>Receipt: CMII-CR GP-#1747</span>
            <span>Classification: Internal — Client Shareable</span>
          </div>
        </div>
      </div>

      {/* TOC */}
      <div className="flex-shrink-0 border border-border/40 bg-card/20 p-4">
        <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-3">Contents</div>
        <div className="grid sm:grid-cols-2 gap-1">
          {[
            ["#cmii", "1. CMII Principles"],
            ["#ci-id", "2. Configuration Item Identification"],
            ["#baselines", "3. Baseline Types & Management"],
            ["#doc-standards", "4. Documentation Numbering Standards"],
            ["#change-control", "5. Change Control (ECO Process)"],
            ["#csa", "6. Configuration Status Accounting"],
            ["#records", "7. Records Management & Retention"],
            ["#release", "8. Software Release Gate"],
            ["#audit", "9. Configuration Verification & Audit"],
          ].map(([href, label]) => (
            <a key={href} href={href} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors py-0.5">
              <ChevronRight className="w-3 h-3 text-primary/40 shrink-0" /> {label}
            </a>
          ))}
        </div>
      </div>

      {/* § 1 CMII Principles */}
      <Section id="cmii" title="1. CMII Principles (ICM)" icon={BookOpen} badge="ICM Standard">
        <P>
          CMII — the Configuration Management II standard from the Institute of Configuration Management
          (ICM) — treats configuration management as a business process discipline, not a clerical
          function. Its core principle: the right information reaches the right people at the right time,
          so that every authorized change propagates correctly and every unauthorized change is detected
          and blocked.
        </P>
        <div className="grid sm:grid-cols-2 gap-4 pt-1">
          <Principle title="Product Definition Integrity">
            Every product (software artifact, document, compliance item) has a precise, authorized
            definition. No change to the definition occurs without a formal change event that updates
            all downstream consumers simultaneously.
          </Principle>
          <Principle title="Process Dependency">
            CM is the upstream process that all other processes depend on. Engineering, compliance,
            operations, and legal cannot function correctly if the product definition is unstable.
            CM gates protect every other function.
          </Principle>
          <Principle title="Change Propagation">
            When a CI is changed, every document, dependency, and downstream system that references
            it must be updated in the same change event. Partial propagation is a defect.
          </Principle>
          <Principle title="Verification Closes the Loop">
            A change is not complete until it is verified — tested, reviewed, and confirmed to match
            the new authorized definition. Verification receipts (CRTA, CHOR-CR, BSLN-CR) are the
            evidence that the loop is closed.
          </Principle>
        </div>
        <div className="border-l-2 border-primary/40 pl-3 text-sm font-medium mt-2">
          GP Application: VeriGate CRTA receipt chains serve as the primary CMII verification mechanism.
          Every authorized change mints a receipt. A missing receipt is evidence of an unauthorized change.
        </div>
      </Section>

      {/* § 2 CI Identification */}
      <Section id="ci-id" title="2. Configuration Item Identification" icon={Hash}>
        <P>
          A Configuration Item (CI) is any artifact that is placed under formal CM control.
          CIs must be uniquely identified, versioned, and tracked. Changes to CIs require
          a formal change event (ECO). The following taxonomy defines all GP CIs by category.
        </P>
        <div className="space-y-4">
          {CI_TAXONOMY.map(cat => (
            <div key={cat.category} className={`border ${cat.border} ${cat.bg} p-4 space-y-3`}>
              <div className={`text-[10px] font-mono uppercase tracking-widest font-bold ${cat.color}`}>{cat.category}</div>
              <div className="space-y-1.5">
                {cat.items.map(item => (
                  <div key={item.id} className="grid grid-cols-12 gap-2 text-xs items-start">
                    <div className="col-span-2 font-mono text-muted-foreground/60">{item.id}</div>
                    <div className="col-span-3 font-medium">{item.ci}</div>
                    <div className="col-span-7 text-muted-foreground">{item.spec}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <P>
          All CIs carry a unique identifier (CI-[CATEGORY]-[SEQ]). New CIs are registered by the CM
          Office before work begins. Unregistered CIs are treated as defects in the CM process.
        </P>
      </Section>

      {/* § 3 Baselines */}
      <Section id="baselines" title="3. Baseline Types & Management" icon={GitBranch}>
        <P>
          GP maintains four baseline types following the standard DOD/CMII model.
          Each baseline is established at a specific gate and requires a formal change event to modify.
          Baselines are immutable once established — changes create a new baseline, they do not alter the old one.
        </P>
        <div className="space-y-4">
          {BASELINES.map(b => {
            const { icon: Icon } = b;
            return (
              <div key={b.code} className={`border ${b.border} ${b.bg} p-5 space-y-3`}>
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${b.color}`} />
                  <div>
                    <span className={`text-[10px] font-mono font-bold ${b.color}`}>{b.code}</span>
                    <span className="text-sm font-semibold ml-2">{b.name}</span>
                  </div>
                  <Tag color={`${b.color} border-current border-opacity-30`}>{b.when}</Tag>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
                <div className="text-xs text-muted-foreground/70 italic leading-relaxed border-l border-border/30 pl-3">
                  GP: {b.gp}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {b.artifacts.map(a => (
                    <span key={a} className="text-[9px] font-mono border border-border/40 px-2 py-0.5 text-muted-foreground">{a}</span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      {/* § 4 Documentation Standards */}
      <Section id="doc-standards" title="4. Documentation Numbering Standards" icon={FileText}>
        <P>
          All GP documents under CM control carry a structured identifier: <span className="font-mono text-primary">GP-[TYPE]-[DOMAIN]-[SEQ]</span>.
          This scheme ensures every document is uniquely traceable, sortable by type and domain, and
          unambiguous in cross-references.
        </P>

        <div className="space-y-4">
          <div>
            <div className="text-[10px] font-mono uppercase text-muted-foreground/60 mb-2">Document Types</div>
            <div className="space-y-1">
              {DOC_TYPES.map(t => (
                <div key={t.code} className="grid grid-cols-12 gap-2 text-xs py-1.5 border-b border-border/20 last:border-0 items-baseline">
                  <div className="col-span-2 font-mono font-bold text-primary">{t.code}</div>
                  <div className="col-span-6 text-muted-foreground">{t.desc}</div>
                  <div className="col-span-4 font-mono text-muted-foreground/60">{t.example}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono uppercase text-muted-foreground/60 mb-2">Domain Codes</div>
            <div className="flex flex-wrap gap-2">
              {DOMAINS.map(d => (
                <div key={d.code} className="border border-border/40 px-3 py-2 space-y-0.5">
                  <div className="text-[10px] font-mono font-bold text-primary">{d.code}</div>
                  <div className="text-[10px] text-muted-foreground">{d.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-border/30 bg-card/10 p-4 space-y-2">
            <div className="text-[10px] font-mono uppercase text-muted-foreground/60">Revision Control Rules</div>
            {[
              "Initial approved document: v1.0. Substantive changes increment the major version (v2.0). Minor corrections increment the minor version (v1.1).",
              "Draft documents are suffixed -DRAFT until formally approved by the CM Office.",
              "Superseded documents are archived — never deleted — with a SUPERSEDED annotation and pointer to the current version.",
              "All revisions are logged in the document revision table (Date · Author · Change Summary · Version).",
              "Cross-references between documents use the full GP document ID, not the title, to survive renames.",
            ].map((r, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                <ChevronRight className="w-3 h-3 text-primary/40 shrink-0 mt-0.5" /> {r}
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* § 5 Change Control */}
      <Section id="change-control" title="5. Change Control — ECO Process" icon={GitCommit}>
        <P>
          CMII calls the formal change event an Engineering Change Order (ECO). In GP's context,
          the ECO is implemented as the Change Order (CO) in the CRM, with the receipt chain
          (CHOR-CR → BSLN-CR) serving as the CMII verification record. The ECO gate applies to
          ALL CI types — software code, compliance artifacts, documentation, and infrastructure config.
        </P>
        <div className="grid sm:grid-cols-3 gap-4">
          {[
            { type: "Software ECO", trigger: "Any commit to a production-bound branch that changes a registered CI", gate: "PR review + G1–G7 release gates", receipt: "BSLN-CR at deployment" },
            { type: "Compliance ECO", trigger: "Change to OSCAL, POAM, ATO package, or CMMC evidence", gate: "CM Office + Compliance Officer dual approval", receipt: "CHOR-CR + BSLN-CR" },
            { type: "Documentation ECO", trigger: "Substantive change to any GP-[TYPE]-[DOMAIN]-[SEQ] document", gate: "Author + CM Office review", receipt: "Revision log entry + CRTA receipt" },
          ].map(e => (
            <div key={e.type} className="border border-border/40 bg-card/20 p-4 space-y-2">
              <div className="text-xs font-bold font-mono text-primary uppercase">{e.type}</div>
              <div className="space-y-1 text-xs text-muted-foreground">
                <div><span className="text-muted-foreground/50">Trigger: </span>{e.trigger}</div>
                <div><span className="text-muted-foreground/50">Gate: </span>{e.gate}</div>
                <div><span className="text-muted-foreground/50">Receipt: </span>{e.receipt}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="border-l-2 border-amber-400/40 pl-3 text-xs text-amber-300/80 leading-relaxed">
          Unauthorized changes — changes without an approved ECO and receipt — are defects. They must be
          documented retroactively as an emergency CO, reviewed, and the CM record corrected. Repeated
          unauthorized changes indicate a process failure requiring corrective action.
        </div>
        <div className="flex gap-3 pt-1 flex-wrap">
          <Link href="/cm-process" className="flex items-center gap-1 text-xs font-mono border border-primary/30 px-3 py-1.5 text-primary hover:bg-primary/5 transition-colors">
            WO/CO SOP (GP-CM-SOP-001) →
          </Link>
          <Link href="/work-orders" className="flex items-center gap-1 text-xs font-mono border border-border/40 px-3 py-1.5 text-muted-foreground hover:text-primary transition-colors">
            Change Order Register →
          </Link>
        </div>
      </Section>

      {/* § 6 CSA */}
      <Section id="csa" title="6. Configuration Status Accounting" icon={Database}>
        <P>
          Configuration Status Accounting (CSA) is the continuous record of what each CI is at,
          what changes are in flight, and what was approved and when. In GP's implementation,
          the CRTA receipt chain serves as the primary CSA record — every state change mints an
          immutable receipt that cannot be altered or deleted.
        </P>
        <div className="space-y-2">
          {[
            { label: "Current CI State", system: "CRTA chain HEAD + verifier hash bundle", query: "GET /legal-verify/verifier-hashes" },
            { label: "Change History", system: "CRM Work Order + Change Order register", query: "CRM /work-orders + /deals" },
            { label: "Pending Changes", system: "CRM Change Orders in Proposed / Under Review status", query: "CRM /work-orders filter: CO status" },
            { label: "Communication Log", system: "CRM Communication Register (CRTA-receipted)", query: "CRM /communications" },
            { label: "Audit Trail", system: "CRM Audit Trail (HMAC-keyed, tamper-detectable)", query: "CRM /audit" },
            { label: "Release Manifests", system: "Signed verifier hash + pnpm-lock.yaml snapshot", query: "Deployment artifact store" },
          ].map(({ label, system, query }) => (
            <div key={label} className="grid grid-cols-12 gap-3 py-2 border-b border-border/20 last:border-0 text-xs items-start">
              <div className="col-span-3 font-mono text-primary uppercase">{label}</div>
              <div className="col-span-5 text-muted-foreground">{system}</div>
              <div className="col-span-4 font-mono text-muted-foreground/50">{query}</div>
            </div>
          ))}
        </div>
        <P>
          Monthly CSA reports must be generated by the CM Office, verifying that all active CIs have
          an intact CRTA chain, all open Change Orders have been progressed, and no CI has an
          unauthorized state change since the prior report.
        </P>
      </Section>

      {/* § 7 Records Management */}
      <Section id="records" title="7. Records Management & Retention" icon={Archive}>
        <P>
          GP records are managed under a formal retention schedule aligned to CMMC AU requirements,
          CMII best practice, and applicable regulatory obligations (DOD, DOE, NRC, labor law).
          All records are stored in the GP CRM and object storage — no records may be maintained
          exclusively in personal email or local drives.
        </P>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border/40">
                <th className="text-left font-mono uppercase text-muted-foreground/60 pb-2 pr-4">Record Type</th>
                <th className="text-left font-mono uppercase text-muted-foreground/60 pb-2 pr-4">Retention</th>
                <th className="text-left font-mono uppercase text-muted-foreground/60 pb-2 pr-4">Driver</th>
                <th className="text-left font-mono uppercase text-muted-foreground/60 pb-2">Custody</th>
              </tr>
            </thead>
            <tbody>
              {RETENTION.map((r, i) => (
                <tr key={i} className="border-b border-border/20 last:border-0">
                  <td className="py-2 pr-4 text-foreground/80">{r.type}</td>
                  <td className="py-2 pr-4 font-mono text-primary">{r.period}</td>
                  <td className="py-2 pr-4 text-muted-foreground">{r.driver}</td>
                  <td className="py-2 text-muted-foreground/70">{r.custody}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 pt-2">
          {[
            { title: "Access Control", icon: Lock, items: ["CM records: CM Office + authorized personnel only", "Compliance artifacts: Compliance Officer + CM Office", "Audit trail: read-only for all staff; no delete for anyone", "External access: client records on formal request only, with audit log entry"] },
            { title: "Custody Transfer", icon: Archive, items: ["Departing CM professional: CM Office must transfer custody before last day", "Records transferred to successor or archived in CM Office directory", "No records may leave GP custody without CM Office authorization", "All transfers logged as a formal CM event (CO required)"] },
            { title: "Disposition", icon: AlertTriangle, items: ["Records at end of retention period: destruction requires CM Office + Legal approval", "Destruction is documented — a destruction record is retained permanently", "Digital records: secure wipe + destruction certificate", "No records destroyed while active litigation, audit, or investigation is pending"] },
          ].map(({ title, icon: Icon, items }) => (
            <div key={title} className="border border-border/40 bg-card/20 p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Icon className="w-3.5 h-3.5 text-primary" />
                <div className="text-xs font-bold font-mono text-primary uppercase">{title}</div>
              </div>
              {items.map((item, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                  <ChevronRight className="w-3 h-3 text-primary/40 shrink-0 mt-0.5" /> {item}
                </div>
              ))}
            </div>
          ))}
        </div>
      </Section>

      {/* § 8 Release Gate */}
      <Section id="release" title="8. Software Release Gate" icon={ClipboardCheck} badge="GP-CM-SOP-003">
        <P>
          No software CI may be promoted to the Product Baseline (PBL) without satisfying all eight
          gates in sequence. The CM Office verifies gate completion before signing the BSLN-CR receipt.
          Gates G1–G7 are automated; G8 requires human CM review.
        </P>
        <div className="space-y-2">
          {RELEASE_GATES.map(g => (
            <div key={g.gate} className="border border-border/40 bg-card/20 p-4 grid grid-cols-12 gap-3 items-start">
              <div className="col-span-1 font-mono font-bold text-primary text-xs pt-0.5">{g.gate}</div>
              <div className="col-span-3 font-medium text-xs">{g.name}</div>
              <div className="col-span-4 font-mono text-xs text-muted-foreground/70">{g.cmd}</div>
              <div className="col-span-4 text-xs text-muted-foreground">{g.pass}</div>
            </div>
          ))}
        </div>
        <div className="border-l-2 border-primary/40 pl-3 text-sm font-medium">
          A build that fails any gate is not a PBL candidate. The gate failure is documented,
          root cause identified, and a new build initiated. Gate failures are not exceptions.
        </div>
      </Section>

      {/* § 9 FCA / PCA */}
      <Section id="audit" title="9. Configuration Verification & Audit" icon={Shield}>
        <P>
          CMII requires two formal audit types at key lifecycle gates. GP conducts these as part of
          the CM Office's quarterly review and at major milestone gates (contract award, deployment, audit readiness).
        </P>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="border border-violet-400/30 bg-violet-400/5 p-5 space-y-3">
            <div className="text-xs font-bold font-mono text-violet-400 uppercase">Functional Configuration Audit (FCA)</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Verifies that the delivered software CI satisfies the Functional Baseline requirements.
              The FCA confirms: every functional requirement has a corresponding test, every compliance
              obligation has a corresponding evidence record, and no requirement is orphaned.
            </p>
            <div className="space-y-1 text-xs text-muted-foreground">
              <div><span className="font-mono text-muted-foreground/50">When: </span>Before PBL promotion</div>
              <div><span className="font-mono text-muted-foreground/50">Evidence: </span>Test results + CMMC mapping + CRTA chain</div>
              <div><span className="font-mono text-muted-foreground/50">Record: </span>FCA report filed as GP-CM-REPORT-[SEQ]</div>
            </div>
          </div>
          <div className="border border-cyan-400/30 bg-cyan-400/5 p-5 space-y-3">
            <div className="text-xs font-bold font-mono text-cyan-400 uppercase">Physical Configuration Audit (PCA)</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Verifies that the deployed OBL matches the approved PBL exactly. The PCA confirms:
              the deployed artifact hashes match the signed verifier bundle, pnpm-lock.yaml matches
              the PBL snapshot, and no unregistered CI is present in the production environment.
            </p>
            <div className="space-y-1 text-xs text-muted-foreground">
              <div><span className="font-mono text-muted-foreground/50">When: </span>After each production deployment</div>
              <div><span className="font-mono text-muted-foreground/50">Evidence: </span>Verifier hash comparison + deployment log</div>
              <div><span className="font-mono text-muted-foreground/50">Record: </span>PCA report filed as GP-CM-REPORT-[SEQ]</div>
            </div>
          </div>
        </div>
        <P>
          Any discrepancy found during FCA or PCA is classified as a Configuration Discrepancy Report (CDR)
          and processed as an emergency ECO. The CDR is not closed until the discrepancy is resolved,
          documented, and the corrected baseline verified.
        </P>
      </Section>

      {/* CMII-CR Receipt */}
      <div className="flex-shrink-0 border border-primary/30 bg-primary/5 p-5 space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-widest text-primary flex items-center gap-2">
          <Shield className="w-3 h-3" /> GP Invention Receipt · CMII-CR · GP-#1747
        </div>
        <div className="text-sm font-semibold">CMII Software CM Standards Receipt</div>
        <div className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
          Formal GP-CM-PLAN-001 document establishing CMII-aligned configuration management standards
          for GP software artifacts, compliance CIs, and documentation — covering CI identification,
          baseline management, ECO process, CSA, records retention, release gates, and FCA/PCA.
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 text-[10px] font-mono">
          <div><span className="text-muted-foreground/60">GP#: </span><span>GP-#1747</span></div>
          <div><span className="text-muted-foreground/60">Stage: </span><span className="text-emerald-400">submitted</span></div>
          <div><span className="text-muted-foreground/60">Filed: </span><span>2026-08-01</span></div>
          <div><span className="text-muted-foreground/60">Standard: </span><span>CMII / ICM</span></div>
          <div><span className="text-muted-foreground/60">Next free: </span><span>GP-#1748</span></div>
        </div>
      </div>

      {/* Footer cross-links */}
      <div className="flex-shrink-0 border border-border/20 p-4 text-[10px] font-mono text-muted-foreground/50 space-y-1">
        <div>GP-CM-PLAN-001 v1.0 | Owner: CM Office | Guardian Posse | Effective 2026-08-01 | CMII-CR GP-#1747</div>
        <div className="flex flex-wrap gap-4 pt-1">
          <Link href="/cm-process" className="hover:text-primary transition-colors">WO/CO SOP →</Link>
          <Link href="/doc-intelligence" className="hover:text-primary transition-colors">Doc Intelligence Bridge →</Link>
          <Link href="/work-orders" className="hover:text-primary transition-colors">Work Orders →</Link>
          <Link href="/audit" className="hover:text-primary transition-colors">Audit Trail →</Link>
          <Link href="/secure-comms" className="hover:text-primary transition-colors">Secure Comms →</Link>
        </div>
      </div>
    </div>
  );
}
