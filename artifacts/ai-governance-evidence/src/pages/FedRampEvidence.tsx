import { FrameworkEvidencePage, FrameworkMeta } from '@/components/FrameworkEvidencePage';
import { Link } from 'wouter';

export const FW: FrameworkMeta = {
  id: 'fedramp',
  name: 'FedRAMP Moderate Evidence',
  version: 'Rev 5 · NIST SP 800-53',
  badgeLabel: 'FedRAMP Moderate',
  accentColor: '#38BDF8',
  asOfDate: 'November 3, 2026 (mapping review)',
  hubId: 'fedramp-hub',
  referenceOnly: true,
  description:
    'Design-reference mappings for FedRAMP Moderate authorization preparation, not a live assessment or authorization. Static status labels do not establish control satisfaction. Each family identifies proposed or applicable receipt primitives and the target-specific artifacts an assessor would need to examine.',
  families: [
    {
      abbrev: 'AC',
      name: 'Access Control',
      controls: [
        {
          id: 'AC-2',
          title: 'Account Management',
          status: 'MET',
          mechanism: 'Clerk RBAC + VeriGate gate enforce role-based access. Every account provisioning event issues a CRTA receipt binding the requestor, role, and approval chain.',
          gpReceipt: 'CRTA-CR',
          artifact: 'Clerk user record + CRTA-CR provisioning receipt',
        },
        {
          id: 'AC-3',
          title: 'Access Enforcement',
          status: 'MET',
          mechanism: 'ACL-CR enforces access control decisions at the API boundary. VeriGate Gate A structurally validates every access request before processing.',
          gpReceipt: 'ACL-CR',
          artifact: 'VeriGate Gate A structural validation log + ACL-CR receipt',
        },
        {
          id: 'AC-4',
          title: 'Information Flow Enforcement',
          status: 'MET',
          mechanism: 'SpiderClaw relay enforces information flow policy. VGA-CR validates direction and classification on every packet transit.',
          gpReceipt: 'VGA-CR',
          artifact: 'SpiderClaw relay log + VGA-CR transit receipt',
        },
        {
          id: 'AC-6',
          title: 'Least Privilege',
          status: 'MET',
          mechanism: 'Guardian Posse RBAC enforces least privilege. Admin actions require per-action OTP gate (requireActionToken middleware). ACL-CR receipt on every privilege exercise.',
          gpReceipt: 'ACL-CR',
          artifact: 'Admin OTP gate audit log + ACL-CR privilege receipt',
        },
        {
          id: 'AC-17',
          title: 'Remote Access',
          status: 'MET',
          mechanism: 'SpiderClaw V2 mTLS relay is the sole remote access path. SC2VG-CR receipt binds relay session, user identity, and connection metadata.',
          gpReceipt: 'SC2VG-CR',
          artifact: 'SpiderClaw V2 relay chain receipt + mTLS session log',
        },
        {
          id: 'AC-22',
          title: 'Publicly Accessible Content',
          status: 'PARTIAL',
          mechanism: 'MIA-CR monitors AI-generated content before publication. Manual review process not yet formalized in a written procedure document.',
          gpReceipt: 'MIA-CR',
          artifact: 'MIA-CR content monitor receipt — procedure doc POAM open',
          poamId: 'POAM-AC-22',
        },
      ],
    },
    {
      abbrev: 'AU',
      name: 'Audit and Accountability',
      controls: [
        {
          id: 'AU-2',
          title: 'Event Logging',
          status: 'MET',
          mechanism: 'Evidence Collection chain (FAM-EVC) logs all security-relevant events. EVCC-CR issues per-event with SHA-256 hash of the event body.',
          gpReceipt: 'EVCC-CR',
          artifact: 'Evidence Collection chain log + EVCC-CR per-event receipt',
        },
        {
          id: 'AU-3',
          title: 'Content of Audit Records',
          status: 'MET',
          mechanism: 'Each EVCC-CR record includes: who, what, when, where, outcome, and originating request ID — meeting AU-3 content requirements in full.',
          gpReceipt: 'EVCC-CR',
          artifact: 'EVCC-CR record schema — all AU-3 fields present and bound',
        },
        {
          id: 'AU-6',
          title: 'Audit Record Review',
          status: 'MET',
          mechanism: 'OTComply Intelligence Hub (OICDB-CR) runs automated audit record review on every posture cycle. Findings fed into the living POA&M.',
          gpReceipt: 'OICDB-CR',
          artifact: 'OTComply posture cycle report + OICDB-CR receipt',
        },
        {
          id: 'AU-12',
          title: 'Audit Record Generation',
          status: 'MET',
          mechanism: 'All API-server endpoints emit structured JSON audit logs. HMAC-keyed with AUDIT_HMAC_ALG. EVCC-CR binds the log batch to the chain.',
          gpReceipt: 'EVCC-CR',
          artifact: 'api-server structured audit log + HMAC key-ring rotation record',
        },
      ],
    },
    {
      abbrev: 'CA',
      name: 'Assessment, Authorization & Monitoring',
      controls: [
        {
          id: 'CA-2',
          title: 'Security Assessments',
          status: 'MET',
          mechanism: 'Continuous ATO package (FAM-ATO) implements CA-2. ATOA-CR is the full security assessment package receipt, refreshed on each posture cycle.',
          gpReceipt: 'ATOA-CR',
          artifact: 'FAM-ATO assessment package + ATOA-CR receipt',
        },
        {
          id: 'CA-7',
          title: 'Continuous Monitoring',
          status: 'MET',
          mechanism: 'ATOM-CR drives the continuous monitoring plan. SpiderClaw scans on every deployment. KEV ingest auto-creates POA&M items for new CVEs.',
          gpReceipt: 'ATOM-CR',
          artifact: 'SpiderClaw ConMon scan log + ATOM-CR cycle receipt',
        },
        {
          id: 'CA-8',
          title: 'Penetration Testing',
          status: 'MET',
          mechanism: 'GPCybersecurity runs the 8-gate AI escape simulation monthly. ATOI-CR documents assessor independence. Latest run: 7 PASS / 1 WARN.',
          gpReceipt: 'ATOI-CR',
          artifact: 'AI escape simulation report + ATOI-CR independence receipt',
        },
      ],
    },
    {
      abbrev: 'CM',
      name: 'Configuration Management',
      controls: [
        {
          id: 'CM-6',
          title: 'Configuration Settings',
          status: 'MET',
          mechanism: 'Configuration baselines are CM-Vault tracked (CMII-aligned, EIA-649C). ACL-CR binds every baseline change to the authorized change order.',
          gpReceipt: 'ACL-CR',
          artifact: 'CM-Vault baseline change log + ACL-CR change-order receipt',
        },
        {
          id: 'CM-7',
          title: 'Least Functionality',
          status: 'MET',
          mechanism: 'VeriGate Gate B semantic check enforces minimum functionality policy. Services declare their function surface at deploy; VGB-CR validates against policy.',
          gpReceipt: 'VGB-CR',
          artifact: 'Service function-surface declaration + VGB-CR semantic validation receipt',
        },
        {
          id: 'CM-8',
          title: 'System Component Inventory',
          status: 'MET',
          mechanism: 'SBOM is maintained in the Pi bundle build process. CRTA-CR closes the inventory hash. Every Pi node reports its component list on heartbeat.',
          gpReceipt: 'CRTA-CR',
          artifact: 'Pi bundle SBOM + CRTA-CR inventory seal receipt',
        },
      ],
    },
    {
      abbrev: 'IA',
      name: 'Identification and Authentication',
      controls: [
        {
          id: 'IA-2',
          title: 'Identification and Authentication (Org Users)',
          status: 'MET',
          mechanism: 'Clerk RBAC with MFA enforcement for admin roles. Every authenticated session produces a CRTA-CR binding identity token to session metadata.',
          gpReceipt: 'CRTA-CR',
          artifact: 'Clerk session record + CRTA-CR session-identity receipt',
        },
        {
          id: 'IA-5',
          title: 'Authenticator Management',
          status: 'MET',
          mechanism: 'Session tokens are HMAC-signed JWTs with configurable expiry. Key rotation is admin-initiated via OTP gate. CRTA-CR on every token issuance.',
          gpReceipt: 'CRTA-CR',
          artifact: 'JWT issuance log + admin OTP gate audit record',
        },
        {
          id: 'IA-8',
          title: 'Identification (Non-Org Users)',
          status: 'PARTIAL',
          mechanism: 'Whop paywall integration identifies external users. ACL-CR on access grant. External identity federation not yet formalized in a written policy.',
          gpReceipt: 'ACL-CR',
          artifact: 'Whop membership record + ACL-CR access grant — federation policy POAM open',
          poamId: 'POAM-IA-8',
        },
      ],
    },
    {
      abbrev: 'IR',
      name: 'Incident Response',
      controls: [
        {
          id: 'IR-4',
          title: 'Incident Handling',
          status: 'MET',
          mechanism: 'Pen test incident handling chain (PTSC-CR) documents detection → containment → eradication → recovery. GPCybersecurity is the designated CIRT.',
          gpReceipt: 'PTSC-CR',
          artifact: 'GPCybersecurity CIRT designation + PTSC-CR incident chain receipt',
        },
        {
          id: 'IR-5',
          title: 'Incident Monitoring',
          status: 'MET',
          mechanism: 'Evidence Collection chain continuously monitors for incidents. EVCC-CR fires on any anomalous event pattern. Fed into OTComply posture dashboard.',
          gpReceipt: 'EVCC-CR',
          artifact: 'Anomaly detection log + EVCC-CR incident monitoring receipt',
        },
        {
          id: 'IR-6',
          title: 'Incident Reporting',
          status: 'MET',
          mechanism: 'ATOR-CR (Assessment Report receipt) includes the incident reporting chain. Reports generated within NIST-required timeframe windows.',
          gpReceipt: 'ATOR-CR',
          artifact: 'ATOR-CR incident report receipt + reporting timeline record',
        },
      ],
    },
    {
      abbrev: 'SC',
      name: 'System & Communications Protection',
      controls: [
        {
          id: 'SC-7',
          title: 'Boundary Protection',
          status: 'PARTIAL',
          mechanism: 'VeriGate Gate A can provide application-layer structural verification on supported paths. It is not a network firewall and does not prove that every ingress packet is inspected. Boundary protection requires target-specific network configuration and observed enforcement evidence.',
          gpReceipt: 'VGA-CR',
          artifact: 'VeriGate Gate A boundary check log + VGA-CR receipt',
        },
        {
          id: 'SC-8',
          title: 'Transmission Confidentiality & Integrity',
          status: 'PARTIAL',
          mechanism: 'Supported SpiderClaw mTLS paths require independently verified peer identity, installed transport configuration and observed session evidence. A SC2VG-CR label alone does not establish encryption, coverage of every transit path, or control satisfaction.',
          gpReceipt: 'SC2VG-CR',
          artifact: 'SpiderClaw V2 mTLS session log + SC2VG-CR transit receipt',
        },
        {
          id: 'SC-28',
          title: 'Protection of Information at Rest',
          status: 'PARTIAL',
          mechanism: 'Nucleus compression is workload-dependent and is not encryption. Authenticated integrity receipts do not establish confidentiality at rest. SC-28 requires separately configured storage encryption, key management and target-specific evidence; an NFSC-CR receipt alone is insufficient.',
          gpReceipt: 'NFSC-CR',
          artifact: 'Nucleus codec lock receipt + HMAC key-ring audit record',
        },
      ],
    },
    {
      abbrev: 'SI',
      name: 'System & Information Integrity',
      controls: [
        {
          id: 'SI-3',
          title: 'Malicious Code Protection',
          status: 'MET',
          mechanism: 'VeriGate Gate B (VGB-CR) semantic layer includes adversarial pattern detection. MIA-CR monitors AI output for malicious content injection attempts.',
          gpReceipt: 'VGB-CR',
          artifact: 'VeriGate Gate B adversarial pattern detection log + VGB-CR receipt',
        },
        {
          id: 'SI-10',
          title: 'Information Input Validation',
          status: 'MET',
          mechanism: 'VeriGate Gate A performs 7-layer input validation on all API inputs: schema, type, range, dependency, version, signature, and temporal ordering.',
          gpReceipt: 'VGA-CR',
          artifact: 'VeriGate Gate A 7-layer input validation log + VGA-CR receipt',
        },
        {
          id: 'SI-12',
          title: 'Information Management & Retention',
          status: 'MET',
          mechanism: 'Evidence Collection chain manages retention policy. EVCC-CR records are immutable once sealed. Retention schedule enforced by the vault and auditable on demand.',
          gpReceipt: 'EVCC-CR',
          artifact: 'Evidence vault retention policy + immutable EVCC-CR sealed records',
        },
      ],
    },
  ],
};

export default function FedRampEvidence() {
  return <main className="min-h-screen bg-background pt-24 pb-12">
    <div className="mx-auto max-w-5xl space-y-6 px-4 sm:px-6">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-primary">Jacob Evidence · FedRAMP</p>
        <h1 className="mt-3 text-3xl font-semibold">Prepare evidence for your cloud offering.</h1>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">Confirm the offering boundary, Rev5 or 20x pathway, stakeholder responsibilities and applicable rules before collecting. A CMMC finding, template status or file hash is not a FedRAMP program decision.</p>
      </header>
      <section aria-label="FedRAMP source transition" className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 text-sm leading-relaxed">
        <h2 className="font-semibold">Current rules and retained legacy work are separate</h2>
        <p className="mt-2 text-muted-foreground">Checked November 30, 2026: the publisher labels the old templates as legacy reference material and directs readers to the 2026 Consolidated Rules. Confirm pathway-specific applicability and dates; no existing mapping, artifact or package has been converted or deleted.</p>
        <div className="mt-3 flex flex-wrap gap-4 text-primary underline"><a href="https://www.fedramp.gov/2026/" target="_blank" rel="noreferrer">2026 rules</a><a href="https://www.fedramp.gov/2026/timeline/" target="_blank" rel="noreferrer">Transition dates</a><a href="https://www.fedramp.gov/legacy/" target="_blank" rel="noreferrer">Legacy documentation</a></div>
      </section>
      <section aria-label="FedRAMP collection workflow" className="grid gap-3 sm:grid-cols-2">
        {[
          ["/dashboard", "1. Select your authorized project", "Use the existing project and assessment boundary; selection is not permission to collect."],
          ["/jacob?track=fedramp&topic=fedramp", "2. Prepare with Jacob", "Build a source-linked evidence request and understand independent-assessor responsibilities."],
          ["/evidence-collection-center", "3. Gather and retain evidence", "Use existing intake and saved documents. Keep original source, owner, project and time context."],
          ["/nuclear-compliance", "4. Review and package", "Use the existing qualification/review workbench. Confirm supported framework and exact objectives; it does not automatically implement 2026 FedRAMP rules."],
        ].map(([href, title, text]) => <Link key={href} href={href} className="rounded-xl border border-border bg-card p-5 hover:border-primary/60"><h2 className="font-semibold text-primary">{title}</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p></Link>)}
      </section>
      <details className="rounded-xl border border-border bg-card">
        <summary className="cursor-pointer p-5 font-semibold">Retained Rev5 reference mappings and exports</summary>
        <p className="px-5 text-sm leading-relaxed text-amber-200" role="note">Historical mapping labels below, including recorded MET, remain visible for traceability. They are not accepted customer evidence, a current assessment, or a complete 2026 rule set. Reference exports must be reviewed before reuse.</p>
        <FrameworkEvidencePage fw={FW} />
      </details>
    </div>
  </main>;
}
