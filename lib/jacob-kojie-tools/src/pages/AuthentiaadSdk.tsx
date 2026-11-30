import { useState } from "react";
import { Copy, Check, Terminal, BookOpen, Zap, ShieldCheck, Link2, ChevronRight, AlertCircle, CheckCircle2, Package } from "lucide-react";

const SDK_VERSION = "1.0.0";
const BASE_URL = "https://api.kojie.works";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="absolute top-3 right-3 flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function CodeBlock({ code, lang = "js" }: { code: string; lang?: string }) {
  return (
    <div className="relative rounded-lg bg-slate-950 border border-slate-800 overflow-x-auto">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-800 bg-slate-900/60">
        <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">{lang}</span>
      </div>
      <CopyButton text={code} />
      <pre className="px-5 py-4 text-sm text-slate-200 font-mono leading-relaxed overflow-x-auto whitespace-pre">{code}</pre>
    </div>
  );
}

function SectionAnchor({ id, label }: { id: string; label: string }) {
  return (
    <a href={`#${id}`} className="text-xs font-mono text-slate-500 hover:text-cyan-400 transition-colors flex items-center gap-1 mt-1">
      <Link2 className="w-3 h-3" /> #{id}
    </a>
  );
}

function Badge({ children, color = "violet" }: { children: React.ReactNode; color?: string }) {
  const colors: Record<string, string> = {
    violet: "bg-violet-950/70 border-violet-700 text-violet-300",
    cyan:   "bg-cyan-950/70 border-cyan-700 text-cyan-300",
    emerald:"bg-emerald-950/70 border-emerald-700 text-emerald-300",
    amber:  "bg-amber-950/70 border-amber-700 text-amber-300",
    slate:  "bg-slate-800/70 border-slate-600 text-slate-300",
  };
  return (
    <span className={`inline-block border rounded px-2 py-0.5 text-[11px] font-mono ${colors[color]}`}>
      {children}
    </span>
  );
}

function H2({ id, icon: Icon, children }: { id: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div id={id} className="scroll-mt-24 flex items-center gap-3 mb-1 pt-10 border-t border-slate-800">
      <div className="w-8 h-8 rounded-md bg-cyan-950/60 border border-cyan-800 flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4 text-cyan-400" />
      </div>
      <h2 className="text-xl font-serif font-semibold text-white">{children}</h2>
    </div>
  );
}

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="text-base font-semibold text-slate-200 mt-6 mb-3">{children}</h3>;
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-slate-400 text-sm leading-relaxed mb-3">{children}</p>;
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-lg border border-amber-800/60 bg-amber-950/30 px-4 py-3 mb-4">
      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
      <p className="text-amber-200/80 text-xs leading-relaxed">{children}</p>
    </div>
  );
}

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-lg border border-emerald-800/60 bg-emerald-950/30 px-4 py-3 mb-4">
      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
      <p className="text-emerald-200/80 text-xs leading-relaxed">{children}</p>
    </div>
  );
}

const NAV_ITEMS = [
  { id: "prerequisites",  label: "Prerequisites" },
  { id: "install",        label: "Installation" },
  { id: "session-init",   label: "1 · Init Session" },
  { id: "doc-process",    label: "2 · Process Document" },
  { id: "chain-validate", label: "3 · Validate Chain" },
  { id: "doc-types",      label: "Document Types" },
  { id: "frameworks",     label: "Frameworks" },
  { id: "schema",         label: "Response Schema" },
  { id: "errors",         label: "Error Codes" },
  { id: "checklist",      label: "Production Checklist" },
];

const DOC_TYPES = [
  { value: "training-completion",    label: "Training Completion Record",           frameworks: "CMMC AT, DoD 8140, HIPAA" },
  { value: "course-curriculum",      label: "Course Curriculum & Lesson Content",   frameworks: "Title IV, FERPA, Section 508" },
  { value: "instructor-credential",  label: "Instructor Credential & Qualification",frameworks: "DoD 8140, CMMC AT" },
  { value: "assessment-result",      label: "Student / Trainee Assessment Result",  frameworks: "FERPA, Title IV, CMMC AT" },
  { value: "accreditation-doc",      label: "Accreditation & Regulatory Submission",frameworks: "FERPA, Title IV, Section 508" },
  { value: "ai-course-material",     label: "AI-Generated Course Material",         frameworks: "All (pre-publish governance)" },
];

const FRAMEWORKS = [
  { value: "cmmc-at",        label: "CMMC AT",            desc: "Awareness & Training — AT.L1-3.2.1, AT.L2-3.2.2",    clients: "Defense contractors" },
  { value: "dod-8140",       label: "DoD 8140",           desc: "Cyberspace Workforce Framework — role-based certs",   clients: "DoD / Gov agencies" },
  { value: "ferpa",          label: "FERPA",              desc: "Student record privacy — 34 CFR Part 99",             clients: "K-12 / Higher Ed" },
  { value: "hipaa-training", label: "HIPAA Training",     desc: "Workforce training — 45 CFR § 164.530(b)",           clients: "Healthcare orgs" },
  { value: "title-iv",       label: "Title IV / HEA",     desc: "Federal financial aid — SAP, disbursement rules",    clients: "Higher Ed / Title IV" },
  { value: "section-508",    label: "Section 508",        desc: "Accessible content — WCAG 2.1 AA for federal delivery",clients: "Gov / Ed tech" },
];

const INSTALL_NPM   = `npm install @authentiaad/sdk`;
const INSTALL_YARN  = `yarn add @authentiaad/sdk`;
const INSTALL_PNPM  = `pnpm add @authentiaad/sdk`;
const INSTALL_CURL  = `# No package required for REST-only integration
# Set your base URL once:
export AUTHENTIAAD_API="${BASE_URL}/api/sdk"`;

const ENV_SETUP = `# .env
AUTHENTIAAD_API_BASE="${BASE_URL}/api/sdk"
AUTHENTIAAD_OPERATOR_ID="your-org-id"      # Your AuthentiaAD org identifier`;

const STEP1_JS = `import { AuthentiaadSdk } from "@authentiaad/sdk";

const sdk = new AuthentiaadSdk({
  apiBase: process.env.AUTHENTIAAD_API_BASE,
  operatorId: process.env.AUTHENTIAAD_OPERATOR_ID,
});

// 1. Initialize a governed audit session
const session = await sdk.initSession({
  framework: "cmmc-at",           // Compliance framework to audit against
  documentType: "training-completion",  // Type of document being audited
});

console.log(session.sessionId);          // "8940332f-1c59-4c64-b426-..."
console.log(session.chainRootReceipt);   // { receiptId: "CHAIN_ROOT_CR", mac: "...", ... }`;

const STEP1_CURL = `curl -X POST ${BASE_URL}/api/sdk/session/init \\
  -H "Content-Type: application/json" \\
  -d '{
    "operatorId": "your-org-id",
    "framework": "cmmc-at",
    "documentType": "training-completion"
  }'`;

const STEP1_RESPONSE = `{
  "sessionId": "8940332f-1c59-4c64-b426-1ce41dcdc90a",
  "chainRootReceipt": {
    "receiptId": "CHAIN_ROOT_CR",
    "mac": "99eecad4512bd1f67552275988b25209...",
    "issuedAt": "2026-07-17T09:00:00.000Z",
    "payload": {
      "operatorId": "your-org-id",
      "framework": "cmmc-at",
      "frameworkLabel": "CMMC AT Domain — Awareness & Training",
      "documentType": "training-completion",
      "documentTypeLabel": "Training Completion Record & Certificate",
      "sdkVersion": "1.0.0"
    }
  },
  "frameworkLabel": "CMMC AT Domain — Awareness & Training (AT.L1-3.2.1, AT.L2-3.2.2)",
  "documentTypeLabel": "Training Completion Record & Certificate"
}`;

const STEP2_JS = `// 2. Submit a document for AI-governed compliance audit
const result = await sdk.processDocument({
  sessionId: session.sessionId,
  documentText: yourDocumentContent,   // Raw text content of the document
  documentType: "training-completion",
  framework: "cmmc-at",
});

const { audit, receipts, meta } = result;

// Audit findings
console.log(audit.overallRisk);       // "medium"
console.log(audit.maturityLevel);    // "L2"
console.log(audit.boardSummary);     // Executive summary paragraph
console.log(audit.findings);         // Array of { risk, title, body, remediation }
console.log(audit.controlMappings);  // Array of { controlId, status, evidence }
console.log(audit.gaps);             // Array of { controlId, gapDescription, remediationPriority }

// PCM receipt chain — store these for later validation
console.log(receipts.docCompReceipt);    // DOC-COMP-CR (input binding)
console.log(receipts.docSealReceipt);    // DOC-SEAL-CR (AI output binding)
console.log(receipts.complianceReceipt); // COMPLIANCE-CR (final posture)`;

const STEP2_CURL = `curl -X POST ${BASE_URL}/api/sdk/document/process \\
  -H "Content-Type: application/json" \\
  -d '{
    "sessionId": "8940332f-1c59-4c64-b426-1ce41dcdc90a",
    "documentType": "training-completion",
    "framework": "cmmc-at",
    "documentText": "Employee Name: Jane Smith\\nTraining: CUI Handling & Awareness\\nCompletion Date: 2026-07-10\\nScore: 94%\\nCertificate ID: CMMC-2026-0042..."
  }'`;

const STEP2_RESPONSE = `{
  "sessionId": "8940332f-1c59-4c64-b426-1ce41dcdc90a",
  "audit": {
    "overallRisk": "low",
    "maturityLevel": "L2",
    "boardSummary": "The training completion record demonstrates...",
    "controlMappings": [
      {
        "controlId": "AT.L1-3.2.1",
        "controlTitle": "Role-based security awareness training",
        "status": "satisfied",
        "evidence": "Record shows completion of CUI awareness module with 94% score."
      }
    ],
    "findings": [
      {
        "risk": "info",
        "title": "Training completion verified",
        "body": "AT.L1-3.2.1 — Employee completed required awareness training...",
        "remediation": "No action required. Schedule next annual cycle."
      }
    ],
    "gaps": []
  },
  "receipts": {
    "docCompReceipt":    { "receiptId": "DOC-COMP-CR",    "mac": "a1b2c3...", "issuedAt": "..." },
    "docSealReceipt":    { "receiptId": "DOC-SEAL-CR",    "mac": "d4e5f6...", "prevMac": "a1b2c3...", "issuedAt": "..." },
    "complianceReceipt": { "receiptId": "COMPLIANCE-CR",  "mac": "g7h8i9...", "prevMac": "d4e5f6...", "issuedAt": "..." }
  },
  "meta": {
    "inputHash": "sha256:7f4e3b...",
    "outputHash": "sha256:2c9d1a...",
    "modelLabel": "gpt-4o",
    "framework": "cmmc-at",
    "processedAt": "2026-07-17T09:00:01.234Z"
  }
}`;

const STEP3_JS = `// 3. Validate the PCM receipt chain at any time
const validation = await sdk.validateChain({
  sessionId: session.sessionId,
  receipts: result.receipts,
});

console.log(validation.valid);   // true — all 3 receipts verified
console.log(validation.chain);   // [{ receiptId, valid, issuedAt }, ...]`;

const STEP3_CURL = `curl -X POST ${BASE_URL}/api/sdk/chain/validate \\
  -H "Content-Type: application/json" \\
  -d '{
    "sessionId": "8940332f-1c59-4c64-b426-1ce41dcdc90a",
    "receipts": {
      "docCompReceipt":    { "receiptId": "DOC-COMP-CR",   "mac": "a1b2c3...", "issuedAt": "..." },
      "docSealReceipt":    { "receiptId": "DOC-SEAL-CR",   "mac": "d4e5f6...", "prevMac": "a1b2c3...", "issuedAt": "..." },
      "complianceReceipt": { "receiptId": "COMPLIANCE-CR", "mac": "g7h8i9...", "prevMac": "d4e5f6...", "issuedAt": "..." }
    }
  }'`;

const STEP3_RESPONSE = `{
  "valid": true,
  "chain": [
    { "receiptId": "DOC-COMP-CR",    "valid": true, "issuedAt": "2026-07-17T09:00:01.100Z" },
    { "receiptId": "DOC-SEAL-CR",    "valid": true, "issuedAt": "2026-07-17T09:00:01.200Z" },
    { "receiptId": "COMPLIANCE-CR",  "valid": true, "issuedAt": "2026-07-17T09:00:01.234Z" }
  ]
}`;

const FULL_EXAMPLE = `// Complete end-to-end integration example

import { AuthentiaadSdk } from "@authentiaad/sdk";
import fs from "node:fs";

const sdk = new AuthentiaadSdk({
  apiBase: process.env.AUTHENTIAAD_API_BASE,
  operatorId: process.env.AUTHENTIAAD_OPERATOR_ID,
});

async function auditDocument(filePath: string) {
  const documentText = fs.readFileSync(filePath, "utf-8");

  // Step 1 — init
  const session = await sdk.initSession({
    framework: "ferpa",
    documentType: "accreditation-doc",
  });

  // Step 2 — audit
  const result = await sdk.processDocument({
    sessionId: session.sessionId,
    documentText,
    documentType: "accreditation-doc",
    framework: "ferpa",
  });

  // Step 3 — validate chain integrity
  const { valid } = await sdk.validateChain({
    sessionId: session.sessionId,
    receipts: result.receipts,
  });

  if (!valid) throw new Error("Receipt chain integrity check failed");

  // Persist receipts alongside your document record
  await db.auditRuns.create({
    documentPath: filePath,
    sessionId:    session.sessionId,
    overallRisk:  result.audit.overallRisk,
    maturityLevel:result.audit.maturityLevel,
    receipts:     JSON.stringify(result.receipts),
    processedAt:  result.meta.processedAt,
  });

  return result.audit;
}`;

const ERROR_TABLE = [
  { code: "400", name: "Bad Request",         when: "Missing or invalid framework / documentType / sessionId" },
  { code: "400", name: "documentText too short", when: "documentText < 20 characters" },
  { code: "502", name: "AI Pipeline Failed",  when: "Both AI providers (OpenAI → Grok) failed or timed out" },
  { code: "503", name: "Service Unavailable", when: "SDK service is temporarily down — retry with backoff" },
];

const CHECKLIST = [
  { done: true,  label: "Set AUTHENTIAAD_OPERATOR_ID to your org identifier" },
  { done: true,  label: "Persist receipts (DOC-COMP-CR / DOC-SEAL-CR / COMPLIANCE-CR) alongside every document record" },
  { done: true,  label: "Call /chain/validate before accepting any audit result as authoritative" },
  { done: true,  label: "Truncate documents > 8,000 characters on your side before submission" },
  { done: false, label: "Store AUDIT_SIGNING_KEY as a secure environment secret (contact AuthentiaAD)" },
  { done: false, label: "Wire up webhook alerts when overallRisk = 'critical' or immediateGaps > 0" },
  { done: false, label: "Schedule quarterly re-audits — re-submit same document; compare receipt chains" },
  { done: false, label: "Enable chain anchoring (contact AuthentiaAD for WORM anchor provisioning)" },
];

export default function AuthentiaadSdk() {
  const [tab, setTab] = useState<"js" | "curl">("js");

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Hero */}
      <div className="border-b border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950">
        <div className="max-w-6xl mx-auto px-6 py-14 flex flex-col md:flex-row items-start md:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Badge color="cyan">SDK v{SDK_VERSION}</Badge>
              <Badge color="violet">PCM-Verified</Badge>
              <Badge color="emerald">REST + Node.js</Badge>
            </div>
            <h1 className="font-serif text-4xl font-bold text-white mb-2">AuthentiaAD SDK</h1>
            <p className="text-slate-400 text-base max-w-xl">
              Install the Guardian Posse Nucleus Codec SDK on AuthentiaAD.com and start issuing tamper-evident compliance receipts for every education document you process.
            </p>
          </div>
          <div className="text-right text-xs text-slate-500 font-mono shrink-0">
            <div>Base URL</div>
            <div className="text-cyan-400">{BASE_URL}/api/sdk</div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-10 flex gap-10">
        {/* Sidebar nav */}
        <aside className="hidden xl:block w-52 shrink-0">
          <div className="sticky top-24 space-y-1">
            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold mb-3">On this page</p>
            {NAV_ITEMS.map(n => (
              <a key={n.id} href={`#${n.id}`} className="flex items-center gap-2 text-xs text-slate-400 hover:text-cyan-400 py-1 transition-colors">
                <ChevronRight className="w-3 h-3 shrink-0" />
                {n.label}
              </a>
            ))}
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 min-w-0 space-y-2">

          {/* Tab bar */}
          <div className="flex gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800 w-fit mb-6">
            {(["js", "curl"] as const).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  tab === t
                    ? "bg-cyan-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {t === "js" ? "Node.js / TypeScript" : "cURL (REST)"}
              </button>
            ))}
          </div>

          {/* Prerequisites */}
          <H2 id="prerequisites" icon={Terminal}>Prerequisites</H2>
          <SectionAnchor id="prerequisites" label="prerequisites" />
          <P>
            The AuthentiaAD SDK runs on Node.js 18+ or any modern JavaScript runtime. For REST-only integration, no SDK package is required — you can call the endpoints directly with any HTTP client.
          </P>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 mb-6">
            {[
              { label: "Node.js", version: "≥ 18.0",      note: "ESM + async/await" },
              { label: "TypeScript", version: "≥ 5.0",    note: "Optional but recommended" },
              { label: "REST clients", version: "Any",     note: "fetch, axios, curl, httpx" },
            ].map(p => (
              <div key={p.label} className="rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3">
                <div className="text-sm font-semibold text-slate-200">{p.label}</div>
                <div className="text-xs text-cyan-400 font-mono mt-0.5">{p.version}</div>
                <div className="text-xs text-slate-500 mt-1">{p.note}</div>
              </div>
            ))}
          </div>

          {/* Install */}
          <H2 id="install" icon={Package}>Installation</H2>
          <SectionAnchor id="install" label="install" />
          <H3>Install the package</H3>
          {tab === "js" ? (
            <div className="space-y-2">
              <CodeBlock code={INSTALL_NPM}  lang="npm" />
              <CodeBlock code={INSTALL_YARN} lang="yarn" />
              <CodeBlock code={INSTALL_PNPM} lang="pnpm" />
            </div>
          ) : (
            <CodeBlock code={INSTALL_CURL} lang="bash" />
          )}

          <H3>Configure your environment</H3>
          <CodeBlock code={ENV_SETUP} lang=".env" />
          <Note>
            The <code className="text-amber-300 font-mono text-xs">AUDIT_SIGNING_KEY</code> environment variable is provisioned by AuthentiaAD on your production tenant. In development the SDK uses an ephemeral key — receipts are valid within a session but will not persist across restarts.
          </Note>

          {/* Step 1 */}
          <H2 id="session-init" icon={Zap}>Step 1 — Initialize a Session</H2>
          <SectionAnchor id="session-init" label="session-init" />
          <P>
            Every audit run starts with a session. The session binds a <strong className="text-slate-200">framework</strong> and <strong className="text-slate-200">document type</strong> to a server-derived HMAC key and issues the first PCM receipt — <Badge color="violet">CHAIN_ROOT_CR</Badge>.
          </P>
          <CodeBlock code={tab === "js" ? STEP1_JS : STEP1_CURL} lang={tab === "js" ? "typescript" : "bash"} />
          <H3>Response</H3>
          <CodeBlock code={STEP1_RESPONSE} lang="json" />
          <Tip>Store the <code className="text-emerald-300 font-mono text-xs">sessionId</code> — you'll pass it to every subsequent call in the same audit run.</Tip>

          {/* Step 2 */}
          <H2 id="doc-process" icon={BookOpen}>Step 2 — Process a Document</H2>
          <SectionAnchor id="doc-process" label="doc-process" />
          <P>
            Submit the document text for AI-governed compliance analysis. The engine maps every identifiable element to the framework's control set, rates risk, identifies gaps, and issues two more chained receipts: <Badge color="violet">DOC-COMP-CR</Badge> (input binding) and <Badge color="violet">DOC-SEAL-CR</Badge> (AI output binding).
          </P>
          <CodeBlock code={tab === "js" ? STEP2_JS : STEP2_CURL} lang={tab === "js" ? "typescript" : "bash"} />
          <Note>
            Documents are truncated to 8,000 characters before being sent to the AI pipeline. Truncate on your side first if you need to control which portion of a long document gets audited.
          </Note>
          <H3>Response</H3>
          <CodeBlock code={STEP2_RESPONSE} lang="json" />

          {/* Step 3 */}
          <H2 id="chain-validate" icon={ShieldCheck}>Step 3 — Validate the Chain</H2>
          <SectionAnchor id="chain-validate" label="chain-validate" />
          <P>
            At any point — immediately after processing, or weeks later from stored receipts — you can re-verify the HMAC chain. A <code className="text-slate-300 font-mono text-xs">valid: true</code> response proves the three receipts are authentic, unmodified, and were issued by the same server key.
          </P>
          <CodeBlock code={tab === "js" ? STEP3_JS : STEP3_CURL} lang={tab === "js" ? "typescript" : "bash"} />
          <H3>Response</H3>
          <CodeBlock code={STEP3_RESPONSE} lang="json" />
          <Tip>Chain validation is server-side — it requires the session key on the server. For offline / portable verification, contact AuthentiaAD to enable the audit pack export feature.</Tip>

          {/* Full Example */}
          <H2 id="schema" icon={Terminal}>Complete Integration Example</H2>
          <P>End-to-end example including database persistence and integrity guard.</P>
          <CodeBlock code={FULL_EXAMPLE} lang="typescript" />

          {/* Document Types */}
          <H2 id="doc-types" icon={BookOpen}>Supported Document Types</H2>
          <SectionAnchor id="doc-types" label="doc-types" />
          <div className="rounded-lg border border-slate-800 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-900/80 border-b border-slate-800">
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold">documentType value</th>
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold hidden sm:table-cell">Label</th>
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold hidden md:table-cell">Recommended frameworks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {DOC_TYPES.map(d => (
                  <tr key={d.value} className="hover:bg-slate-900/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-violet-300">{d.value}</td>
                    <td className="px-4 py-3 text-slate-300 text-xs hidden sm:table-cell">{d.label}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs hidden md:table-cell">{d.frameworks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Frameworks */}
          <H2 id="frameworks" icon={ShieldCheck}>Supported Compliance Frameworks</H2>
          <SectionAnchor id="frameworks" label="frameworks" />
          <div className="rounded-lg border border-slate-800 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-900/80 border-b border-slate-800">
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold">framework value</th>
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold hidden sm:table-cell">Description</th>
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold hidden lg:table-cell">Client type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {FRAMEWORKS.map(f => (
                  <tr key={f.value} className="hover:bg-slate-900/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-cyan-300">{f.value}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs hidden sm:table-cell">{f.desc}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs hidden lg:table-cell">{f.clients}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Errors */}
          <H2 id="errors" icon={AlertCircle}>Error Codes</H2>
          <SectionAnchor id="errors" label="errors" />
          <div className="rounded-lg border border-slate-800 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-900/80 border-b border-slate-800">
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold">HTTP</th>
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold">Name</th>
                  <th className="text-left px-4 py-3 text-xs uppercase tracking-widest text-slate-400 font-semibold hidden sm:table-cell">When it occurs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {ERROR_TABLE.map((e, i) => (
                  <tr key={i} className="hover:bg-slate-900/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-amber-300">{e.code}</td>
                    <td className="px-4 py-3 text-slate-300 text-xs">{e.name}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs hidden sm:table-cell">{e.when}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <P>All error responses include a JSON body: <code className="text-slate-300 font-mono text-xs">{`{ "error": "message", "detail": "optional detail" }`}</code></P>

          {/* Production Checklist */}
          <H2 id="checklist" icon={CheckCircle2}>Production Checklist</H2>
          <SectionAnchor id="checklist" label="checklist" />
          <div className="rounded-lg border border-slate-800 bg-slate-900/30 divide-y divide-slate-800/60">
            {CHECKLIST.map((item, i) => (
              <div key={i} className="flex items-start gap-3 px-5 py-3.5">
                <div className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                  item.done
                    ? "bg-emerald-500/20 border-emerald-600"
                    : "bg-slate-800 border-slate-600"
                }`}>
                  {item.done && <Check className="w-2.5 h-2.5 text-emerald-400" />}
                </div>
                <p className={`text-sm ${item.done ? "text-slate-300" : "text-slate-400"}`}>{item.label}</p>
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="mt-16 pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-16">
            <div>
              <p className="text-xs text-slate-500">Guardian Posse Nucleus Codec SDK · v{SDK_VERSION}</p>
              <p className="text-xs text-slate-600 mt-0.5">PCM-I through PCM-XII · CRTA chain · VeriGate-anchored</p>
            </div>
            <div className="flex gap-4">
              <a href="/authentiaad-audit" className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors">→ Live Audit Tool</a>
              <a href="https://guardianposse.com" className="text-xs text-slate-500 hover:text-slate-300 transition-colors">Guardian Posse™</a>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
