import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Hospital, Shield, Zap, Gavel, DollarSign, Landmark, ChevronDown, CheckCircle2, AlertCircle } from 'lucide-react';

interface Vertical {
  id: string;
  icon: typeof Hospital;
  name: string;
  tagline: string;
  regulations: string[];
  chains: string[];
  receipts: string[];
  controls: string[];
  scopeDisclaimer: string;
  color: string;
}

const verticals: Vertical[] = [
  {
    id: 'medical',
    icon: Hospital,
    name: 'Medical & Clinical AI',
    tagline: 'Clinical decision support, diagnostic AI, patient data handling',
    regulations: ['HIPAA § 164.312', 'FDA AI/ML Action Plan', 'EU MDR 2017/745', '21 CFR Part 11'],
    chains: ['FAM-CIED', 'FAM-CGM', 'FAM-BCI', 'FAM-PSY', 'FAM-SFX', 'FAM-RX'],
    receipts: [
      'CRTA-CR: Inference timestamp, model hash, inputs/outputs hash, runtime env',
      'MIA-CR: Model checkpoint provenance, version lineage, FDA submission ID (if applicable)',
      'IAR-CR: Clinician authorization, scope of use (diagnostic support vs. autonomous), patient consent hash',
      'ACL-CR: PHI access log, time-bounded grant, emergency override state, revocation trail',
    ],
    controls: [
      'HIPAA § 164.312(b) — Audit controls and logging',
      'FDA AI/ML Action Plan — Model provenance and version tracking',
      '21 CFR Part 11 — Electronic records and signatures',
      'EU MDR Art. 61 — Post-market surveillance',
    ],
    scopeDisclaimer: 'Not FDA-cleared. Not a medical device. GP evidence packages document AI governance posture — they do not replace clinical validation, FDA clearance, or medical judgment.',
    color: 'text-blue-400',
  },
  {
    id: 'defense',
    icon: Shield,
    name: 'Defense & CMMC',
    tagline: 'Command & control AI, autonomous targeting, intel analysis',
    regulations: ['CMMC L2/L3', 'FedRAMP High', 'DFARS 252.204-7012', 'ITAR § 120-130'],
    chains: ['FAM-C2', 'FAM-ATO', 'FAM-L1'],
    receipts: [
      'CRTA-CR: Mission timestamp, model hash, classified inputs hash (redacted), runtime env attestation',
      'MIA-CR: Model checkpoint hash, training data provenance (sanitized), ATO approval ID',
      'IAR-CR: Operator identity (CAC/PIV), classification level, operational scope, multi-sig chain',
      'ACL-CR: CUI/SCI access log, time-bounded clearance, emergency override state, revocation trail',
    ],
    controls: [
      'CMMC L3 AC.1.001 — Limit system access to authorized users',
      'FedRAMP High AC-2 — Account Management',
      'DFARS 252.204-7012 — Safeguarding CUI',
      'ITAR § 120.10 — Defense articles and services',
    ],
    scopeDisclaimer: 'GP evidence packages do not classify or declassify data. Operators remain responsible for classification decisions, ITAR compliance, and operational security.',
    color: 'text-green-400',
  },
  {
    id: 'nuclear',
    icon: Zap,
    name: 'Nuclear & Critical Infrastructure',
    tagline: 'Reactor monitoring AI, grid stability, safety system oversight',
    regulations: ['NRC 10 CFR 50 & 73', 'NERC CIP-005', 'CISA CPG', 'IEC 61513'],
    chains: ['FAM-QPCM', 'FAM-NC', 'FAM-CP'],
    receipts: [
      'CRTA-CR: Timestamp (UTC+nanosecond), model hash, sensor inputs hash, outputs hash, safety interlock state',
      'MIA-CR: Model checkpoint hash, training data lineage, NRC approval ID (if applicable), V&V report hash',
      'IAR-CR: Licensed operator identity, scope (advisory vs. control), shift log reference, supervisor approval',
      'ACL-CR: Safety-critical system access log, time-bounded grant, emergency shutdown state, audit trail',
    ],
    controls: [
      'NRC 10 CFR 50 Appendix B — Quality Assurance',
      'NRC 10 CFR 73 — Physical protection of plants and materials',
      'NERC CIP-005 — Electronic Security Perimeter',
      'IEC 61513 — Nuclear power plants — Instrumentation and control',
    ],
    scopeDisclaimer: 'GP evidence packages do not replace NRC-mandated V&V processes, licensed operator oversight, or safety interlock systems. This is governance documentation, not safety certification.',
    color: 'text-yellow-400',
  },
  {
    id: 'legal',
    icon: Gavel,
    name: 'Legal & AI Accountability',
    tagline: 'Contract review AI, case law research, legal decision support',
    regulations: ['EU AI Act Art. 6 & 13', 'ABA Model Rules 1.1 & 1.6', 'GDPR Art. 22', 'ISO/IEC 42001'],
    chains: ['FAM-SLI', 'FAM-VG2'],
    receipts: [
      'CRTA-CR: Timestamp, model hash, case inputs hash (anonymized), legal outputs hash, jurisdiction tag',
      'MIA-CR: Model checkpoint hash, training corpus provenance, EU AI Act conformity assessment ID (if applicable)',
      'IAR-CR: Attorney identity (bar number), client matter ID, scope of use, client consent hash',
      'ACL-CR: Client file access log, time-bounded grant, conflict check state, privilege assertion',
    ],
    controls: [
      'EU AI Act Art. 13 — Transparency and provision of information',
      'ABA Model Rule 1.1 — Competence (including tech competence)',
      'ABA Model Rule 1.6 — Confidentiality of information',
      'GDPR Art. 22 — Automated individual decision-making',
    ],
    scopeDisclaimer: 'GP evidence packages are not legal advice. Attorneys remain responsible for Rule 1.1 competence, Rule 1.6 confidentiality, and substantive legal judgment.',
    color: 'text-purple-400',
  },
  {
    id: 'financial',
    icon: DollarSign,
    name: 'Financial & Audit',
    tagline: 'Fraud detection AI, trading algorithms, compliance monitoring',
    regulations: ['SOC 2 Type II', 'SOX 404', 'PCI-DSS 4.0', 'DORA (EU) 2022/2554'],
    chains: ['FAM-GGA', 'FAM-GPCC'],
    receipts: [
      'CRTA-CR: Timestamp, model hash, transaction inputs hash, decision outputs hash, risk score',
      'MIA-CR: Model checkpoint hash, training data lineage, SOC 2 audit trail hash',
      'IAR-CR: Financial analyst identity, trading scope, compliance officer approval, SOX 404 control mapping',
      'ACL-CR: PCI data access log, time-bounded grant, anomaly detection state, revocation trail',
    ],
    controls: [
      'SOC 2 Type II — Logical access controls and audit logging',
      'SOX 404 — Internal control over financial reporting',
      'PCI-DSS 4.0 Req. 7 — Restrict access by business need to know',
      'DORA Art. 10 — ICT risk management framework',
    ],
    scopeDisclaimer: 'GP evidence packages do not replace SOC 2 audits, SOX 404 testing, or PCI-DSS compliance assessments. This is governance documentation, not financial certification.',
    color: 'text-emerald-400',
  },
  {
    id: 'sovereign',
    icon: Landmark,
    name: 'Sovereign & Government',
    tagline: 'Citizen services AI, policy analysis, benefits adjudication',
    regulations: ['FedRAMP High', 'FISMA', 'NIST AI RMF', 'Executive Order 14110'],
    chains: ['FAM-GOA', 'FAM-ATO'],
    receipts: [
      'CRTA-CR: Timestamp, model hash, citizen inputs hash (PII-redacted), decision outputs hash, agency tag',
      'MIA-CR: Model checkpoint hash, training data provenance, ATO approval ID, NIST AI RMF assessment hash',
      'IAR-CR: Government official identity (PIV), program authorization, OMB approval, multi-sig chain',
      'ACL-CR: PII access log, time-bounded grant, FISMA compliance state, Privacy Act notice hash',
    ],
    controls: [
      'FedRAMP High AC-2 — Account management',
      'FISMA § 3544 — Federal agency responsibilities',
      'NIST AI RMF — Govern, Map, Measure, Manage',
      'EO 14110 § 4.1 — Safety and security standards for AI',
    ],
    scopeDisclaimer: 'GP evidence packages do not replace FedRAMP authorization, FISMA compliance, or NIST AI RMF assessments. Agencies remain responsible for ATO decisions and Privacy Act compliance.',
    color: 'text-cyan-400',
  },
];

export default function Verticals() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedVertical = verticals.find((v) => v.id === selectedId);

  return (
    <div className="min-h-screen pt-16">
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mb-12"
          >
            <h1 className="text-5xl font-bold mb-4">Evidence Package Explorer</h1>
            <p className="text-lg text-muted-foreground max-w-3xl">
              Six regulated verticals, each with specific regulations and Guardian Posse® chain families. Select a domain to view the complete evidence package.
            </p>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
            {verticals.map((vertical, i) => {
              const Icon = vertical.icon;
              const isSelected = selectedId === vertical.id;

              return (
                <motion.button
                  key={vertical.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.4, delay: i * 0.05 }}
                  onClick={() => setSelectedId(isSelected ? null : vertical.id)}
                  className={`bg-card border rounded-lg p-6 text-left hover:shadow-lg transition-all w-full ${
                    isSelected ? 'border-primary shadow-lg ring-2 ring-primary/20' : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <Icon className={`w-10 h-10 ${vertical.color} transition-transform ${isSelected ? 'scale-110' : ''}`} />
                    <ChevronDown
                      className={`w-5 h-5 text-muted-foreground transition-transform ${isSelected ? 'rotate-180' : ''}`}
                    />
                  </div>
                  <h3 className="text-lg font-bold text-foreground mb-2">{vertical.name}</h3>
                  <p className="text-sm text-muted-foreground mb-3">{vertical.tagline}</p>
                  <div className="flex flex-wrap gap-2">
                    {vertical.regulations.slice(0, 2).map((reg) => (
                      <span key={reg} className="text-xs px-2 py-1 bg-primary/10 text-primary rounded font-mono">
                        {reg}
                      </span>
                    ))}
                    {vertical.regulations.length > 2 && (
                      <span className="text-xs px-2 py-1 bg-muted text-muted-foreground rounded">
                        +{vertical.regulations.length - 2} more
                      </span>
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {selectedVertical && (
              <motion.div
                key={selectedVertical.id}
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.5 }}
                className="bg-gradient-to-br from-card to-card/50 border border-primary/20 rounded-lg p-8 sm:p-12 shadow-2xl"
              >
                <div className="flex items-start gap-6 mb-8">
                  <div className="p-4 bg-primary/10 rounded-lg">
                    <selectedVertical.icon className={`w-12 h-12 ${selectedVertical.color}`} />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-3xl font-bold mb-2">{selectedVertical.name}</h2>
                    <p className="text-muted-foreground text-lg">{selectedVertical.tagline}</p>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-8 mb-8">
                  <div>
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                      Governing Regulations
                    </h3>
                    <ul className="space-y-2">
                      {selectedVertical.regulations.map((reg) => (
                        <li key={reg} className="flex items-start gap-2 text-sm">
                          <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                          <span className="text-foreground">{reg}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                      GP Chain Families
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedVertical.chains.map((chain) => (
                        <span key={chain} className="px-3 py-1.5 bg-primary/10 text-primary rounded font-mono text-sm font-semibold">
                          {chain}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mb-8">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                    Evidence Package Receipts
                  </h3>
                  <div className="space-y-3">
                    {selectedVertical.receipts.map((receipt, i) => {
                      const [code, ...rest] = receipt.split(':');
                      return (
                        <div
                          key={i}
                          className="border-l-2 border-primary/50 pl-4 py-2 bg-background/50 rounded-r"
                        >
                          <div className="font-mono text-xs text-primary font-semibold mb-1">{code}</div>
                          <div className="text-sm text-muted-foreground">{rest.join(':').trim()}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mb-8">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                    Controls Satisfied
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {selectedVertical.controls.map((control) => {
                      const [ref, ...desc] = control.split('—');
                      return (
                        <div key={control} className="bg-background/50 border border-border rounded p-3">
                          <div className="font-mono text-xs text-primary font-semibold mb-1">{ref.trim()}</div>
                          <div className="text-xs text-muted-foreground">{desc.join('—').trim()}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-destructive mb-1">Scope Disclaimer</h4>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {selectedVertical.scopeDisclaimer}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {!selectedVertical && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="text-center py-12 text-muted-foreground"
            >
              Select a vertical above to view its complete evidence package
            </motion.div>
          )}
        </div>
      </section>

      <section className="py-12 bg-card/30 border-t border-border/50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-muted/20 border border-border rounded-lg p-6">
            <h3 className="text-lg font-semibold text-foreground mb-3">Honest Scope</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Not FDA-cleared. Not a medical device. Not a substitute for clinical judgment or legal counsel. Guardian Posse® evidence packages are a governance documentation framework — they capture cryptographic proof of AI inference events, authorization chains, and regulatory posture. They do not replace domain-specific certification, validation, or professional judgment.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
