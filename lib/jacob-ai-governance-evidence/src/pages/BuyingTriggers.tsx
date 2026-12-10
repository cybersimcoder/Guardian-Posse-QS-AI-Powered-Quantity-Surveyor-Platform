/**
 * BuyingTriggers.tsx
 * Documents the specific regulatory events, deadlines, and OIG/inspection
 * findings that drive customers to Guardian Posse — our buying-trigger map.
 *
 * Every entry is tied to a concrete compliance requirement so the page
 * doubles as a process-mapping document: "what we track" = "what we act on."
 */
import { motion } from 'framer-motion';
import {
  AlertTriangle, Clock, FileCheck2, Shield, Radiation,
  BookOpen, Building2, Gavel, TrendingUp, CheckCircle2,
  ChevronRight, ExternalLink,
} from 'lucide-react';

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

// ── Data ──────────────────────────────────────────────────────────────────────

interface Trigger {
  id: string;
  event: string;
  urgency: 'Critical' | 'High' | 'Medium';
  deadline?: string;
  requirement: string;
  gpCapability: string;
  receipt: string;
}

interface TriggerGroup {
  id: string;
  label: string;
  framework: string;
  icon: React.ElementType;
  accentColor: string;
  bgColor: string;
  description: string;
  triggers: Trigger[];
}

const TRIGGER_GROUPS: TriggerGroup[] = [
  {
    id: 'cmmc',
    label: 'CMMC 2.0',
    framework: 'CMMC Level 2 · DFARS 252.204-7021',
    icon: Shield,
    accentColor: '#38BDF8',
    bgColor: 'rgba(56,189,248,0.08)',
    description:
      'DoD contractors handling CUI must achieve CMMC L2 certification. C3PAO assessments book 12–18 months out. Every day without documented evidence increases assessment risk.',
    triggers: [
      {
        id: 'cmmc-1',
        event: 'DoD contract award with CUI clause',
        urgency: 'Critical',
        deadline: 'Assessment required before contract performance',
        requirement: 'DFARS 252.204-7021 mandates CMMC L2 for all CUI contracts',
        gpCapability: 'OTComply Intelligence Layer auto-maps 110 NIST SP 800-171 practices to live evidence',
        receipt: 'OICDB-CR',
      },
      {
        id: 'cmmc-2',
        event: 'C3PAO assessment scheduled — evidence gap discovered',
        urgency: 'Critical',
        deadline: '30–90 days to assessment start',
        requirement: '110 practices must be MET or have documented POA&M with milestones',
        gpCapability: 'CMMC L2 Evidence Registry shows per-control MET / PARTIAL / OPEN-POAM status with cryptographic receipt per control',
        receipt: 'EVCC-CR',
      },
      {
        id: 'cmmc-3',
        event: 'DCSA inspection finding on cybersecurity plan',
        urgency: 'High',
        deadline: 'Corrective action due within 30–60 days of finding',
        requirement: 'Documented evidence that controls are continuously satisfied (not point-in-time)',
        gpCapability: 'cATO 9-receipt chain (FAM-ATO) proves continuous monitoring between assessments',
        receipt: 'ATOM-CR',
      },
      {
        id: 'cmmc-4',
        event: 'Self-assessment SPRS score below 110',
        urgency: 'High',
        deadline: 'Score must be posted and improving; under DoD scrutiny',
        requirement: 'SPRS score must reflect actual control posture; misrepresentation = False Claims Act exposure',
        gpCapability: 'SPRS score endpoint derives from live control data — score is never manually entered',
        receipt: 'OICDB-CR',
      },
      {
        id: 'cmmc-5',
        event: 'OTA solicitation includes CMMC L2 as mandatory requirement',
        urgency: 'High',
        deadline: 'Proposal submission deadline',
        requirement: 'Offerors must demonstrate or commit to CMMC L2 posture in technical volume',
        gpCapability: 'Evidence packages (signed JSON / OSCAL) are submission-ready artifacts for technical volumes',
        receipt: 'EPKG-CR',
      },
    ],
  },
  {
    id: 'nrc',
    label: '10 CFR 73.54',
    framework: 'NRC Cyber Security Plan · Critical Digital Assets',
    icon: Radiation,
    accentColor: '#F59E0B',
    bgColor: 'rgba(245,158,11,0.08)',
    description:
      'Nuclear licensees must maintain and implement a Cyber Security Plan governing all Critical Digital Assets. AI-assisted decisions in safety systems are now in-scope. NRC inspection findings trigger mandatory corrective actions.',
    triggers: [
      {
        id: 'nrc-1',
        event: 'NRC inspection finding — inadequate CDA governance for AI systems',
        urgency: 'Critical',
        deadline: 'CAL (Corrective Action Letter) response typically 30 days; NCV 60–90 days',
        requirement: '10 CFR 73.54(c): Protect from cyber attacks to CDAs; AI decisions must have provenance',
        gpCapability: 'CRTA-CR seals every AI inference with model ID, inputs hash, authorization chain — NRC-auditor-ready',
        receipt: 'CRTA-CR',
      },
      {
        id: 'nrc-2',
        event: 'Annual NRC physical security / cyber inspection scheduled (30–90 days out)',
        urgency: 'High',
        deadline: 'Inspection window published on NRC public calendar',
        requirement: 'Inspectors examine Cyber Security Plan implementation evidence, not just the plan document',
        gpCapability: 'Pi³ Telemetry mesh (FAM-PCT) provides timestamped field-device evidence at inspection time',
        receipt: 'PCTHB-CR',
      },
      {
        id: 'nrc-3',
        event: 'New AI system deployed in I&C or safety-related functions',
        urgency: 'High',
        deadline: '10 CFR 73.54(e): Changes affecting Cyber Security Plan require prior NRC review',
        requirement: 'AI systems must be evaluated as CDAs; decision provenance documented before go-live',
        gpCapability: 'MIA-CR (Model Identity Attestation) certifies the model used, when, and under what authorization before first inference',
        receipt: 'MIA-CR',
      },
      {
        id: 'nrc-4',
        event: 'Licensee Event Report (LER) involving a digital I&C system',
        urgency: 'Medium',
        deadline: '60-day LER filing; follow-up inspection likely',
        requirement: 'Root cause analysis must include CDA contribution; corrective action documented',
        gpCapability: 'VeriGate dual-gate chain (VGA-CR + VGB-CR) proves every AI decision passed structural and semantic validation at time of incident',
        receipt: 'VGA-CR',
      },
    ],
  },
  {
    id: 'oig',
    label: 'OIG AI Use Findings',
    framework: 'DoD OIG · Agency OIG Reports · Congressional Inquiries',
    icon: Gavel,
    accentColor: '#F87171',
    bgColor: 'rgba(248,113,113,0.08)',
    description:
      'DoD and federal agency OIG offices are actively auditing AI use in mission-critical decisions. Findings cite "lack of decision provenance" and "no documented governance." Congressional inquiry follows.',
    triggers: [
      {
        id: 'oig-1',
        event: 'OIG report cites agency — AI used without documented decision governance',
        urgency: 'Critical',
        deadline: 'Management comments due 30 days; corrective action plan 60 days',
        requirement: 'OIG recommendations typically require AI decision logs, authorization documentation, and audit trails',
        gpCapability: 'IAR-CR (Inference Authorization Receipt) documents every AI decision: who authorized it, under what scope, at what time',
        receipt: 'IAR-CR',
      },
      {
        id: 'oig-2',
        event: 'DoD OIG AI Governance Audit Program — agency selected for review',
        urgency: 'Critical',
        deadline: 'Notification typically 30–60 days before fieldwork',
        requirement: 'Auditors request AI system inventory, decision logs, and governance policy evidence',
        gpCapability: 'AI Governance Evidence hub provides OIG-ready evidence packages: model registry, decision log, NIST AI RMF alignment, receipt chain',
        receipt: 'EVCC-CR',
      },
      {
        id: 'oig-3',
        event: 'Congressional inquiry following OIG AI finding — request for briefing materials',
        urgency: 'High',
        deadline: 'Response requested within 10–15 business days',
        requirement: 'Agency must demonstrate AI governance program is in place and effective',
        gpCapability: 'Board-level compliance briefs (quarterly PDF): 11-stage chain status, NIST AI RMF score, incident-zero verification',
        receipt: 'GGAV-CR',
      },
      {
        id: 'oig-4',
        event: 'OMB M-24-10 compliance review — AI use case inventory submitted with gaps',
        urgency: 'High',
        deadline: 'Annual AI use case inventory due October 1 each year',
        requirement: 'M-24-10 requires documented governance for each AI use case, including high-impact AI',
        gpCapability: 'NIST AI RMF full-function coverage (GOVERN/MAP/MEASURE/MANAGE) documented per use case with receipt per subcategory',
        receipt: 'GGAV-CR',
      },
    ],
  },
  {
    id: 'fisma',
    label: 'FISMA Moderate / High',
    framework: 'FISMA 2014 · NIST SP 800-53 Rev 5 · FedRAMP',
    icon: Building2,
    accentColor: '#A78BFA',
    bgColor: 'rgba(167,139,250,0.08)',
    description:
      'FedRAMP and FISMA assessments now include AI system controls under Rev 5. ATO renewals with AI in scope require new evidence. 3PAO assessors are examining AI decision provenance for the first time.',
    triggers: [
      {
        id: 'fisma-1',
        event: 'ATO renewal — AI system added to authorization boundary since last assessment',
        urgency: 'Critical',
        deadline: 'ATO expiry date; typically 3-year cycle',
        requirement: 'AI system must be inventoried, assessed under applicable 800-53 Rev 5 controls, and have documented evidence',
        gpCapability: 'FedRAMP Moderate evidence mapping: per-control artifact for 18 control families, each with GP receipt primitive',
        receipt: 'ACL-CR',
      },
      {
        id: 'fisma-2',
        event: 'FedRAMP 3PAO assessment — assessor requests AI decision logs',
        urgency: 'Critical',
        deadline: 'Assessment fieldwork window (typically 4–8 weeks)',
        requirement: 'SI-7 (Software Integrity), AU-2 (Event Logging), CA-7 (Continuous Monitoring) for AI systems',
        gpCapability: 'Evidence Collection chain (FAM-EVC) produces 3PAO-ready evidence packs with SHA-256 Merkle root over all control receipts',
        receipt: 'EPKG-CR',
      },
      {
        id: 'fisma-3',
        event: 'ConMon deviation — automated scan shows AI system not in inventory',
        urgency: 'High',
        deadline: 'Monthly ConMon report due; deviation must be resolved or POA&M opened',
        requirement: 'CM-8 (System Component Inventory) must include AI models and their version lineage',
        gpCapability: 'MIA-CR tracks every model: checkpoint hash, version lineage, quantization state, deployment provenance — CM-8 evidence native',
        receipt: 'MIA-CR',
      },
      {
        id: 'fisma-4',
        event: 'ISSO quarterly review — no AI governance documentation found',
        urgency: 'Medium',
        deadline: 'POA&M milestone typically 90 days',
        requirement: 'NIST SP 800-137 continuous monitoring requires documented AI system governance',
        gpCapability: 'Process registry (PRC-001–030) maps every control to a "says / does / evidence" triple — ISSO review-ready',
        receipt: 'CRTA-CR',
      },
    ],
  },
  {
    id: 'nist-ai-rmf',
    label: 'NIST AI RMF',
    framework: 'NIST AI 100-1 · EO 14110 · OMB M-24-10',
    icon: BookOpen,
    accentColor: '#34D399',
    bgColor: 'rgba(52,211,153,0.08)',
    description:
      'NIST AI RMF is being incorporated into federal acquisition language. Agencies procuring AI must demonstrate framework alignment. EO 14110 implementation guidance makes RMF compliance contractual.',
    triggers: [
      {
        id: 'rmf-1',
        event: 'Solicitation includes NIST AI RMF alignment as evaluation criterion',
        urgency: 'Critical',
        deadline: 'Proposal submission deadline',
        requirement: 'Technical volume must demonstrate GOVERN / MAP / MEASURE / MANAGE coverage',
        gpCapability: 'NIST AI RMF evidence page maps all four functions with per-subcategory GP receipt — proposal-ready',
        receipt: 'GGAV-CR',
      },
      {
        id: 'rmf-2',
        event: 'EO 14110 Section 4.2 — agency AI safety report due',
        urgency: 'High',
        deadline: 'Annual reporting cycle; varies by agency',
        requirement: 'Agencies must report AI systems with safety implications and governance measures in place',
        gpCapability: 'AI Risk Register (/ai-risk-register) provides live risk inventory with likelihood × impact ratings and mitigation evidence',
        receipt: 'IAR-CR',
      },
      {
        id: 'rmf-3',
        event: 'AI system classified as "high-impact" under agency AI use case inventory',
        urgency: 'High',
        deadline: 'OMB M-24-10 requires governance documentation within 60 days of classification',
        requirement: 'High-impact AI use cases require documented risk management, human oversight, and transparency measures',
        gpCapability: 'VeriGate dual-gate (VGA-CR + VGB-CR) provides structural + semantic validation on every AI decision — human-oversight gate built in',
        receipt: 'VGB-CR',
      },
      {
        id: 'rmf-4',
        event: 'EU AI Act Article 9 technical risk documentation required (multinational operators)',
        urgency: 'Medium',
        deadline: 'EU AI Act binding August 2026; conformity assessment before high-risk deployment',
        requirement: 'Technical risk management documentation; conformity assessment; Article 9 risk register',
        gpCapability: 'GP receipt chain satisfies Article 9 requirements: model identity, decision provenance, risk log, human oversight gate',
        receipt: 'MIA-CR',
      },
    ],
  },
  {
    id: 'nerc-cip',
    label: 'NERC CIP',
    framework: 'CIP-002 through CIP-013 · FERC Order 887',
    icon: TrendingUp,
    accentColor: '#FB923C',
    bgColor: 'rgba(251,146,60,0.08)',
    description:
      'FERC Order 887 requires NERC to address AI in BES Cyber Systems. CIP-013 supply chain rules now cover AI vendors. Utilities operating grid assets with AI-assisted decisions face enforcement exposure.',
    triggers: [
      {
        id: 'nerc-1',
        event: 'FERC Order 887 — NERC reliability standard revision including AI systems',
        urgency: 'Critical',
        deadline: 'Compliance effective date per revised standard (watch FERC rulemaking calendar)',
        requirement: 'BES Cyber Systems with AI components must meet CIP-002 categorization and CIP-005/007 security requirements',
        gpCapability: 'NERC CIP evidence page maps CIP-002 through CIP-013 with per-requirement GP receipt and Pi mesh field attestation',
        receipt: 'ACL-CR',
      },
      {
        id: 'nerc-2',
        event: 'NERC compliance audit — auditor requests AI governance documentation for BES assets',
        urgency: 'Critical',
        deadline: 'Audit fieldwork (typically 5–10 business days on-site)',
        requirement: 'CIP-007 R4: Logging must cover AI-assisted decisions on BES Cyber Systems',
        gpCapability: 'Pi³ Telemetry (FAM-PCT) provides hardware-attested field logs; PCTHB-CR seals each BES device heartbeat',
        receipt: 'PCTHB-CR',
      },
      {
        id: 'nerc-3',
        event: 'CIP-013 supply chain review — AI vendor added to critical digital asset supply chain',
        urgency: 'High',
        deadline: 'CIP-013 R1: Plan must be updated within 15 months of vendor change',
        requirement: 'AI vendor must be evaluated under supply chain risk management plan; vendor compliance evidence required',
        gpCapability: 'VeriGate Trade chain (FAM-VTG) produces supply-chain attestation receipts; vendor compliance provenance is cryptographic',
        receipt: 'VTGSC-CR',
      },
      {
        id: 'nerc-4',
        event: 'NERC penalty notice for CIP violation — AI system found in-scope post-incident',
        urgency: 'Critical',
        deadline: 'Mitigation plan due 30 days from penalty notice',
        requirement: 'Mitigation must demonstrate corrective controls are in place and continuously monitored',
        gpCapability: 'OTComply posture stream (OICDB-CR) provides continuous control satisfaction evidence; POA&M auto-tracks mitigation milestones',
        receipt: 'OICDB-CR',
      },
      {
        id: 'nerc-5',
        event: 'Grid AI system incident — AI-assisted load-balancing decision during outage event',
        urgency: 'High',
        deadline: 'NERC event analysis within 60 days; potential enforcement action',
        requirement: 'Decision provenance required: what was the AI model, what inputs did it receive, who authorized the deployment',
        gpCapability: 'CRTA-CR captures the exact model, inputs hash, outputs hash, and authorization chain at inference time — replay-proof',
        receipt: 'CRTA-CR',
      },
    ],
  },
];

// ── Sub-components ─────────────────────────────────────────────────────────────

const URGENCY_STYLE: Record<string, string> = {
  Critical: 'bg-red-900/40 text-red-400 border-red-700/30',
  High:     'bg-orange-900/40 text-orange-400 border-orange-700/30',
  Medium:   'bg-yellow-900/40 text-yellow-400 border-yellow-700/30',
};

function TriggerCard({ trigger }: { trigger: Trigger }) {
  return (
    <motion.div
      variants={fadeUp}
      className="bg-background/60 border border-border/60 rounded-lg p-5 hover:border-primary/30 transition-colors"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border ${URGENCY_STYLE[trigger.urgency]}`}>
            <AlertTriangle className="w-2.5 h-2.5" />
            {trigger.urgency}
          </span>
          <span className="text-[10px] font-mono text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded">
            {trigger.receipt}
          </span>
        </div>
      </div>

      <h4 className="text-sm font-semibold text-foreground mb-2">{trigger.event}</h4>

      {trigger.deadline && (
        <div className="flex items-start gap-1.5 mb-2">
          <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground font-mono">{trigger.deadline}</p>
        </div>
      )}

      <div className="space-y-2 mt-3 pt-3 border-t border-border/40">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-1">Requirement</p>
          <p className="text-xs text-muted-foreground leading-relaxed">{trigger.requirement}</p>
        </div>
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-primary/60 mb-1">GP Capability</p>
          <p className="text-xs text-foreground/80 leading-relaxed">{trigger.gpCapability}</p>
        </div>
      </div>
    </motion.div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function BuyingTriggers() {
  const totalTriggers = TRIGGER_GROUPS.reduce((s, g) => s + g.triggers.length, 0);
  const criticalCount = TRIGGER_GROUPS.reduce(
    (s, g) => s + g.triggers.filter(t => t.urgency === 'Critical').length, 0,
  );

  return (
    <div className="min-h-screen pt-20 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="mb-12"
        >
          <div className="flex items-center gap-2 mb-4">
            <span className="inline-block px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono uppercase tracking-wider">
              Process Map · Sales Intelligence · Compliance Triggers
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">
            Buying{' '}
            <span className="text-primary italic" style={{ fontFamily: 'Georgia, serif' }}>
              Triggers
            </span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl leading-relaxed mb-6">
            The specific regulatory events, inspection findings, and deadline-driven conditions that
            create an urgent, non-discretionary need for Guardian Posse AI Governance Evidence. Every
            entry maps to the exact requirement, the customer's urgency, and the GP capability that
            closes the gap.
          </p>

          {/* Stats bar */}
          <div className="flex flex-wrap gap-4">
            {[
              { label: 'Trigger scenarios', value: String(totalTriggers), color: 'text-primary' },
              { label: 'Critical urgency', value: String(criticalCount), color: 'text-red-400' },
              { label: 'Compliance frameworks', value: String(TRIGGER_GROUPS.length), color: 'text-emerald-400' },
              { label: 'Buying trigger categories', value: '3', color: 'text-amber-400' },
            ].map(s => (
              <div key={s.label} className="bg-card border border-border/60 rounded-lg px-4 py-3">
                <div className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Category overview */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={{ hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.08 } } }}
          className="grid md:grid-cols-3 gap-4 mb-12"
        >
          {[
            {
              label: 'Deadline-Driven Triggers',
              icon: Clock,
              color: 'text-sky-400',
              bg: 'bg-sky-900/20 border-sky-700/30',
              items: ['CMMC 2.0 assessment deadlines', 'FedRAMP ATO renewal windows', 'NERC CIP filing dates', 'EU AI Act August 2026 binding'],
            },
            {
              label: 'Inspection Finding Triggers',
              icon: AlertTriangle,
              color: 'text-red-400',
              bg: 'bg-red-900/20 border-red-700/30',
              items: ['NRC 10 CFR 73.54 CALs', 'DCSA cybersecurity findings', 'NERC audit findings', 'FERC penalty notices'],
            },
            {
              label: 'OIG / Oversight Triggers',
              icon: Gavel,
              color: 'text-purple-400',
              bg: 'bg-purple-900/20 border-purple-700/30',
              items: ['DoD OIG AI governance audit', 'Agency OIG AI use findings', 'Congressional AI inquiries', 'OMB M-24-10 compliance reviews'],
            },
          ].map(cat => {
            const Icon = cat.icon;
            return (
              <motion.div
                key={cat.label}
                variants={fadeUp}
                className={`border rounded-lg p-5 ${cat.bg}`}
              >
                <div className={`flex items-center gap-2 mb-3 ${cat.color}`}>
                  <Icon className="w-4 h-4" />
                  <span className="text-sm font-semibold">{cat.label}</span>
                </div>
                <ul className="space-y-1.5">
                  {cat.items.map(item => (
                    <li key={item} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                      <ChevronRight className="w-3 h-3 shrink-0 mt-0.5 text-muted-foreground/40" />
                      {item}
                    </li>
                  ))}
                </ul>
              </motion.div>
            );
          })}
        </motion.div>

        {/* Framework sections */}
        <div className="space-y-12">
          {TRIGGER_GROUPS.map(group => {
            const Icon = group.icon;
            const critCount = group.triggers.filter(t => t.urgency === 'Critical').length;
            return (
              <motion.section
                key={group.id}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={{ hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.07 } } }}
              >
                {/* Section header */}
                <motion.div variants={fadeUp} className="flex items-start gap-4 mb-6">
                  <div
                    className="flex items-center justify-center w-10 h-10 rounded-lg shrink-0 mt-0.5"
                    style={{ background: group.bgColor, border: `1px solid ${group.accentColor}30` }}
                  >
                    <Icon className="w-5 h-5" style={{ color: group.accentColor }} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 flex-wrap mb-1">
                      <h2 className="text-xl font-bold text-foreground">{group.label}</h2>
                      <span className="text-[10px] font-mono text-muted-foreground border border-border/50 px-2 py-0.5 rounded">
                        {group.framework}
                      </span>
                      {critCount > 0 && (
                        <span className="text-[10px] font-mono text-red-400 bg-red-900/20 border border-red-700/30 px-2 py-0.5 rounded">
                          {critCount} critical
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{group.description}</p>
                  </div>
                </motion.div>

                {/* Trigger cards */}
                <motion.div
                  variants={{ hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.06 } } }}
                  className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4"
                >
                  {group.triggers.map(trigger => (
                    <TriggerCard key={trigger.id} trigger={trigger} />
                  ))}
                </motion.div>
              </motion.section>
            );
          })}
        </div>

        {/* Process alignment footer */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mt-16 bg-card border border-primary/20 rounded-lg p-8"
        >
          <div className="flex items-start gap-4">
            <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-1" />
            <div>
              <h3 className="text-lg font-bold mb-2">
                Process Alignment — We Write What We Do, We Do What We Write
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                Every buying trigger on this page is backed by a process record in the Evidence
                Collection Center. Each record documents the policy (SAY), the technical implementation
                (DO), and the cryptographic receipt that proves they match (EVIDENCE). No trigger is
                listed here unless Guardian Posse has an operational capability to close it — and that
                capability is continuously tested.
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="/evidence-collection-center"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80 transition-colors"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  View Process Map (PRC-001–031)
                </a>
                <span className="text-muted-foreground/30">·</span>
                <a
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80 transition-colors"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Live Compliance Dashboard
                </a>
                <span className="text-muted-foreground/30">·</span>
                <a
                  href="/packages"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Download Evidence Packages
                </a>
              </div>
            </div>
          </div>
        </motion.div>

      </div>
    </div>
  );
}
