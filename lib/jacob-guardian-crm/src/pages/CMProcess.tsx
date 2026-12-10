import { Link } from "wouter";
import { FileText, Users, GitBranch, Mail, Shield, Archive, ChevronRight, ArrowLeft, Brain, BookOpen } from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

function Section({ id, title, icon: Icon, children }: {
  id: string; title: string; icon: React.ElementType; children: React.ReactNode;
}) {
  return (
    <section id={id} className="border border-border/50 bg-card/20 p-6 space-y-4 scroll-mt-6">
      <div className="flex items-center gap-2 border-b border-border/30 pb-3">
        <Icon className="w-4 h-4 text-primary" />
        <h2 className="text-sm font-bold font-mono uppercase tracking-wider">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground leading-relaxed">{children}</p>;
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <div className="w-8 h-8 rounded-full border border-primary/40 bg-primary/5 flex items-center justify-center text-xs font-mono text-primary shrink-0 mt-0.5">
        {n}
      </div>
      <div className="flex-1 space-y-1 pt-0.5">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-xs text-muted-foreground leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

function DefItem({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3 py-2 border-b border-border/20 last:border-0">
      <div className="text-xs font-mono text-primary uppercase tracking-wide col-span-1">{term}</div>
      <div className="text-xs text-muted-foreground leading-relaxed sm:col-span-2">{children}</div>
    </div>
  );
}

function RoleCard({ title, responsibilities }: { title: string; responsibilities: string[] }) {
  return (
    <div className="border border-border/40 bg-background/30 p-4 space-y-2">
      <div className="text-xs font-bold font-mono uppercase text-primary">{title}</div>
      <ul className="space-y-1">
        {responsibilities.map((r, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
            <ChevronRight className="w-3 h-3 shrink-0 mt-0.5 text-primary/40" />
            {r}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function CMProcess() {
  return (
    <div className="space-y-6 h-full flex flex-col overflow-y-auto pb-8">
      {/* Header */}
      <div className="flex-shrink-0 space-y-3">
        <Link href="/communications" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-primary transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" /> COMMUNICATION REGISTER
        </Link>

        <div className="border border-primary/30 bg-primary/5 p-5">
          <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
            Guardian Posse · Configuration Management Office
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Work Order & Change Order Process Guide
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Standard Operating Procedure — HR / Configuration Management Professional Reference
          </p>
          <div className="mt-3 flex flex-wrap gap-4 text-[10px] font-mono text-muted-foreground">
            <span>DOC ID: GP-CM-SOP-001</span>
            <span>Version: 1.0</span>
            <span>Effective: July 31, 2026</span>
            <span>Owner: HR / CM Office</span>
            <span>Classification: Internal — Client Shareable</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/cm-standards"
              className="flex items-center gap-1.5 text-[10px] font-mono border border-primary/30 text-primary bg-primary/5 px-3 py-1.5 hover:bg-primary/10 transition-colors">
              <BookOpen className="w-3 h-3" /> CMII Standards & Baselines →
            </Link>
            <Link href="/doc-intelligence"
              className="flex items-center gap-1.5 text-[10px] font-mono border border-cyan-400/30 text-cyan-400 bg-cyan-400/5 px-3 py-1.5 hover:bg-cyan-400/10 transition-colors">
              <Brain className="w-3 h-3" /> Doc Intelligence Bridge →
            </Link>
          </div>
        </div>
      </div>

      {/* Table of contents */}
      <div className="flex-shrink-0 border border-border/40 bg-card/20 p-4">
        <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-3">Contents</div>
        <div className="grid sm:grid-cols-2 gap-1">
          {[
            ["#purpose", "1. Purpose & Scope"],
            ["#definitions", "2. Key Definitions"],
            ["#roles", "3. Roles & Responsibilities"],
            ["#wo-process", "4. Work Order Process"],
            ["#co-process", "5. Change Order Process"],
            ["#communications", "6. Client Communication Standards"],
            ["#recordkeeping", "7. Record Keeping & Audit"],
            ["#faq", "8. Common Questions (HR Reference)"],
          ].map(([href, label]) => (
            <a key={href} href={href} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors py-0.5">
              <ChevronRight className="w-3 h-3 text-primary/40 shrink-0" />
              {label}
            </a>
          ))}
        </div>
      </div>

      {/* § 1 Purpose */}
      <Section id="purpose" title="1. Purpose & Scope" icon={FileText}>
        <P>
          This Standard Operating Procedure establishes the formal process for initiating, managing, approving,
          and communicating Work Orders and Change Orders within the Guardian Posse client engagement framework.
          It is designed to serve the HR/Configuration Management professional who is responsible for maintaining
          an accurate, auditable record of all authorized changes to client service baselines.
        </P>
        <P>
          This procedure applies to all client-facing service agreements, implementation engagements, compliance
          assessments, and ongoing support relationships managed through the Guardian Posse CRM. It covers the
          full lifecycle from initial scope establishment through final closeout, including all client communications
          required at each gate.
        </P>
        <div className="border-l-2 border-primary/40 pl-3 text-sm font-medium">
          The CM professional's primary obligation is to ensure that no change to an agreed client baseline
          occurs without a documented, approved Change Order — and that the client is formally notified
          within one business day of any approved change.
        </div>
      </Section>

      {/* § 2 Definitions */}
      <Section id="definitions" title="2. Key Definitions" icon={Archive}>
        <div>
          <DefItem term="Work Order (WO)">
            A formal, numbered agreement that establishes the baseline scope, schedule, and deliverables
            for a specific engagement with a client. The Work Order is the single source of truth for
            what was originally agreed. Each WO receives a cryptographic WOCO-CR receipt at creation.
          </DefItem>
          <DefItem term="Baseline">
            The approved, documented state of a Work Order at a point in time. The baseline includes
            all scope items, estimated hours, assigned personnel, and compliance requirements originally
            agreed. Changes to the baseline require a Change Order.
          </DefItem>
          <DefItem term="Change Order (CO)">
            A formal modification to an existing Work Order baseline. Change Orders must describe
            what is changing, why it is changing, and the impact on schedule, budget, or compliance
            posture. COs progress through: Proposed → Under Review → Approved → Implemented.
          </DefItem>
          <DefItem term="WOCO-CR">
            Work Order Creation Receipt. A cryptographic hash minted when a Work Order is created,
            recording the exact baseline scope for permanent reference. Cannot be altered retroactively.
          </DefItem>
          <DefItem term="CHOR-CR">
            Change Order Receipt. Minted when a Change Order is approved, binding the approver's
            name, the effective date, and the prior baseline hash into a permanent chain record.
          </DefItem>
          <DefItem term="BSLN-CR">
            Baseline Propagation Receipt. Minted when an approved Change Order is implemented,
            updating the Work Order's current hash to reflect the new agreed state. This is the
            moment the baseline officially changes.
          </DefItem>
          <DefItem term="Baseline Drift">
            The measurable difference between the original Work Order baseline and the current state,
            expressed as the count of implemented Change Orders. Zero drift means the engagement
            is proceeding exactly as originally scoped.
          </DefItem>
          <DefItem term="Communication Record">
            Any formal client communication — notification, confirmation, status update, formal notice,
            or call record — logged in the GP CRM Communication Register. All records are permanent
            and carry a CRTA receipt for authenticity.
          </DefItem>
        </div>
      </Section>

      {/* § 3 Roles */}
      <Section id="roles" title="3. Roles & Responsibilities" icon={Users}>
        <P>
          The following roles share responsibility for maintaining an accurate change management record.
          In organizations where HR serves as the Configuration Management professional, these responsibilities
          are consolidated under that function.
        </P>
        <div className="grid sm:grid-cols-2 gap-3">
          <RoleCard title="HR / CM Professional" responsibilities={[
            "Maintain the Work Order and Change Order register in the GP CRM",
            "Issue formal client notifications within 1 business day of CO approval",
            "Log all client communications in the Communication Register",
            "Verify acknowledgment receipt from client for all formal notices",
            "Generate and file WOCO-CR, CHOR-CR, and BSLN-CR receipts",
            "Answer client questions about what changed, when, and who approved it",
            "Escalate unapproved scope changes to management immediately",
            "Maintain the baseline integrity dashboard — flag any un-acknowledged changes",
          ]} />
          <RoleCard title="Project / Account Lead" responsibilities={[
            "Initiate Work Orders for new client engagements",
            "Propose Change Orders when scope, schedule, or budget must change",
            "Provide justification and impact assessment for each proposed CO",
            "Obtain verbal or written client agreement before formal CO submission",
            "Sign off on implemented Change Orders confirming delivery",
          ]} />
          <RoleCard title="Approving Authority" responsibilities={[
            "Review and approve or reject proposed Change Orders",
            "Ensure all approved COs are compliant with the original service agreement",
            "Confirm the client has been informed before implementation begins",
            "Record approval in the GP CRM system (name is bound to the CHOR-CR receipt)",
          ]} />
          <RoleCard title="Client Representative" responsibilities={[
            "Review Change Order notifications within 5 business days",
            "Acknowledge receipt of formal change notifications",
            "Raise concerns or disputes through the formal change dispute process",
            "Maintain their own copy of approved Change Orders for their records",
          ]} />
        </div>
      </Section>

      {/* § 4 WO Process */}
      <Section id="wo-process" title="4. Work Order Process" icon={GitBranch}>
        <P>
          A Work Order establishes the contractual baseline for a client engagement. The following steps
          must be completed in sequence. No work should commence before a Work Order reaches Open status.
        </P>
        <div className="space-y-4">
          <Step n="1" title="Initiation — Contact Record Verification">
            Confirm the client exists in the Contact Registry with accurate company, title, email, and
            CMMC posture information. If the contact is not registered, use "Initialize Contact" before
            creating the Work Order. The Work Order must be linked to a verified contact record.
          </Step>
          <Step n="2" title="Work Order Creation — Baseline Establishment">
            Create the Work Order in the GP CRM, specifying title, type (Implementation / Assessment /
            Integration / Audit / Remediation), priority, assignee, estimated hours, and due date.
            Include a clear description of scope, deliverables, and success criteria in the description field.
            Upon saving, the system mints a WOCO-CR receipt binding the baseline.
          </Step>
          <Step n="3" title="Client Notification — Work Order Confirmation">
            Generate a formal Work Order Confirmation communication from the Work Order detail page.
            This document must be sent to the client (or their designated representative) before
            work commences. Log the communication in the register and track acknowledgment.
          </Step>
          <Step n="4" title="Execution — Status Updates">
            Update Work Order status as the engagement progresses: Draft → Open → In Progress → Review → Closed.
            Generate formal Status Update communications at agreed milestones or at minimum every 30 days.
            All status updates must be logged.
          </Step>
          <Step n="5" title="Closure — Final Documentation">
            Upon completion, update status to Closed. Generate a formal Closure Confirmation communication.
            The closure communication must reference the final baseline hash (BSLN-CR), confirming what
            was delivered versus what was originally scoped, including any approved Change Orders.
          </Step>
        </div>
      </Section>

      {/* § 5 CO Process */}
      <Section id="co-process" title="5. Change Order Process" icon={GitBranch}>
        <P>
          Any modification to an agreed Work Order baseline — scope, schedule, budget, compliance requirements,
          or personnel — requires a formal Change Order. The following gate-based process must be followed.
          Verbal approvals are not sufficient; all changes must be documented in the GP CRM.
        </P>
        <div className="space-y-4">
          <Step n="1" title="Change Identification">
            When a need to modify the baseline is identified, the Project Lead documents the proposed change
            in the GP CRM Change Order form. Required fields: change type, title, description of what is
            changing, justification (business or regulatory reason), and impact assessment (schedule, cost,
            compliance posture effect). The CO is created in Proposed status.
          </Step>
          <Step n="2" title="HR/CM Review">
            The CM professional reviews the proposed Change Order for completeness. A CO with insufficient
            justification or impact assessment is returned to the proposer. A complete CO is updated to
            Under Review status and submitted to the Approving Authority.
          </Step>
          <Step n="3" title="Client Pre-Notification (if required)">
            For changes that affect scope, cost, or timeline, the CM professional must notify the client
            of the proposed change before approval, using the Formal Notice communication type.
            This creates an auditable record that the client was informed.
          </Step>
          <Step n="4" title="Approval Gate — CHOR-CR Minting">
            The Approving Authority reviews the CO and approves or rejects it in the GP CRM. Upon approval,
            the system mints a CHOR-CR receipt binding the approver's name, the effective date, and the
            previous baseline hash. Rejection must include a reason, which is logged permanently.
          </Step>
          <Step n="5" title="Client Change Notification">
            Within one business day of approval, the CM professional generates a formal Change Order
            Notification document and delivers it to the client. The notification must reference the CO
            number, the CHOR-CR receipt, what is changing, who approved it, and the effective date.
            Log this communication and track acknowledgment.
          </Step>
          <Step n="6" title="Implementation — BSLN-CR Propagation">
            Once approved, the CO is implemented per the agreed plan. Upon implementation, the Project Lead
            marks the CO as Implemented in the GP CRM. The system mints a BSLN-CR receipt and updates
            the Work Order's current hash. The baseline is now officially changed.
          </Step>
          <Step n="7" title="Implementation Confirmation">
            The CM professional generates an Implementation Confirmation communication, notifying the client
            that the change has been completed and confirming the new baseline state. This is the final
            audit record for the change cycle.
          </Step>
        </div>
      </Section>

      {/* § 6 Communication Standards */}
      <Section id="communications" title="6. Client Communication Standards" icon={Mail}>
        <P>
          All formal client communications are logged in the GP CRM Communication Register. The following
          standards apply to all outbound communications. These standards ensure that if a client, auditor,
          or regulator asks "what changed and when," there is a complete, dated, authenticated record.
        </P>
        <div className="space-y-3">
          {[
            {
              type: "Change Order Notification",
              when: "Within 1 business day of CO approval",
              must: "Reference: WO number, CO number, CHOR-CR hash, what changed, who approved, effective date",
              tone: "Formal memorandum. State facts. No ambiguity about what changed.",
            },
            {
              type: "Implementation Confirmation",
              when: "Within 1 business day of CO marked Implemented",
              must: "Reference: CO number, BSLN-CR hash, new baseline state, implementation date",
              tone: "Confirmatory. Past tense. Acknowledge the change is now in effect.",
            },
            {
              type: "Work Order Status Update",
              when: "At agreed milestones or every 30 days",
              must: "Current status, work completed to date, open items, next milestone, baseline drift count",
              tone: "Informative. Professional. Factual — no promises beyond scope.",
            },
            {
              type: "Formal Notice",
              when: "Before any change affecting client cost or timeline",
              must: "Proposed change description, rationale, expected impact, required client response",
              tone: "Advisory. Allow client reasonable review time (minimum 5 business days).",
            },
          ].map(({ type, when, must, tone }) => (
            <div key={type} className="border border-border/40 bg-background/30 p-4 space-y-2">
              <div className="text-xs font-bold font-mono text-primary uppercase">{type}</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div><span className="font-mono text-muted-foreground/60">WHEN: </span>{when}</div>
                <div className="sm:col-span-2"><span className="font-mono text-muted-foreground/60">MUST INCLUDE: </span>{must}</div>
                <div className="sm:col-span-3"><span className="font-mono text-muted-foreground/60">TONE: </span>{tone}</div>
              </div>
            </div>
          ))}
        </div>
        <P>
          All communications generated via the AI-assisted drafting feature are clearly labeled
          "AI-Assisted (Human Reviewed)" and must be reviewed by the CM professional before delivery.
          The CM professional is responsible for the accuracy and appropriateness of all communications,
          regardless of how they were drafted.
        </P>
      </Section>

      {/* § 7 Record Keeping */}
      <Section id="recordkeeping" title="7. Record Keeping & Audit" icon={Shield}>
        <P>
          The GP CRM maintains a permanent, tamper-evident audit trail of all Work Order, Change Order,
          and Communication records. Records are cryptographically chained — each entry's hash includes
          the hash of the prior entry — so any modification of the historical record would be detectable.
        </P>
        <div className="space-y-2 text-xs text-muted-foreground">
          {[
            "All Work Orders are permanently retained with their original WOCO-CR baseline hash.",
            "All Change Orders are retained with full history: proposed, reviewed, approved/rejected, implemented.",
            "All Communication Records are immutable after creation — only acknowledgment status can be updated.",
            "The Audit Trail page shows the full chronological chain with SHA-256 verification.",
            "Records must be retained for a minimum of 7 years for compliance purposes.",
            "Clients may request a full change history report at any time; this is generated from the baseline endpoint.",
            "Any discrepancy between the CRM record and a client's records must be escalated immediately.",
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-2">
              <ChevronRight className="w-3 h-3 text-primary/40 shrink-0 mt-0.5" />
              {item}
            </div>
          ))}
        </div>
      </Section>

      {/* § 8 FAQ */}
      <Section id="faq" title="8. Common Questions — HR Reference" icon={Users}>
        <P>
          The following questions represent the most common inquiries received from clients, auditors,
          and internal stakeholders. These answers are provided for the HR/CM professional's reference
          and may be adapted for client communication.
        </P>
        <div className="space-y-4">
          {[
            {
              q: "A client asks: 'What exactly changed from our original agreement, and when?'",
              a: "Navigate to the Work Order detail page and select 'View Baseline.' The Baseline Integrity view shows the full chain: the original WOCO-CR hash (what was agreed), every implemented Change Order with BSLN-CR receipts, and the current hash (what is now agreed). Each entry shows the exact date, approver, and change type. This is the authoritative answer.",
            },
            {
              q: "A client asks: 'Who authorized this change?'",
              a: "Every approved Change Order records the approver's name at the moment of approval, bound into the CHOR-CR receipt. The approver's name cannot be altered retroactively. Navigate to the specific Change Order and expand the detail view to see the Approved By field and the CHOR-CR hash.",
            },
            {
              q: "An auditor asks: 'Can you prove that the client was notified of this change?'",
              a: "Navigate to the Communication Register and filter by the relevant Work Order. Every formal communication is permanently logged with a CRTA receipt, timestamp, recipient, and document type. If the client acknowledged receipt, the acknowledgment timestamp is also recorded.",
            },
            {
              q: "A client disputes a change, claiming they were never notified.",
              a: "Retrieve the Communication Register for the relevant Work Order. Present the Change Order Notification record, including the date logged, the CRTA receipt hash, and — if applicable — the acknowledgment record. Escalate to the Account Lead and legal counsel if the dispute persists. Do not modify or delete any records.",
            },
            {
              q: "A manager asks: 'How many changes have we made to this client's scope this year?'",
              a: "The Work Order detail page shows the Change Order count and the baseline drift summary. The Baseline view shows every CO chronologically. For a cross-account view, the Communication Register can be filtered by date range to show all notifications issued in a given period.",
            },
            {
              q: "A client asks: 'Are you tracking all our communications in one place?'",
              a: "Yes. The Guardian Posse Communication Register logs every formal interaction: notifications, confirmations, status updates, formal notices, call records, and email records. All records are timestamped, receipted, and immutable. You may request a full communication history export at any time.",
            },
          ].map(({ q, a }, i) => (
            <div key={i} className="space-y-2">
              <div className="text-sm font-medium border-l-2 border-primary/40 pl-3">{q}</div>
              <div className="text-xs text-muted-foreground leading-relaxed pl-5">{a}</div>
            </div>
          ))}
        </div>
      </Section>

      {/* Footer */}
      <div className="flex-shrink-0 border border-border/20 p-4 text-[10px] font-mono text-muted-foreground/50 space-y-1">
        <div>GP-CM-SOP-001 v1.0 | Owner: HR/CM Office | Guardian Posse | Effective July 31, 2026</div>
        <div>This document is maintained in the GP CRM and updated as processes evolve. Supersedes all prior informal guidance.</div>
        <div className="flex gap-4 pt-1">
          <Link href="/work-orders" className="hover:text-primary transition-colors">Work Orders →</Link>
          <Link href="/communications" className="hover:text-primary transition-colors">Communication Register →</Link>
          <Link href="/audit" className="hover:text-primary transition-colors">Audit Trail →</Link>
        </div>
      </div>
    </div>
  );
}
