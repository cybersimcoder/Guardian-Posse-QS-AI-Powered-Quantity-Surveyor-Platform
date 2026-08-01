import { motion } from 'framer-motion';
import { Lock, FileCheck, Users, Shield } from 'lucide-react';

const primitives = [
  {
    code: 'CRTA-CR',
    name: 'Cryptographic Runtime Telemetry Attestation',
    icon: Lock,
    description: 'Captures the computational event itself — the exact tick of the inference.',
    layer: 'Runtime Layer',
    whatItCaptures: [
      'Model identifier (hash or registry ID)',
      'Inference inputs hash (SHA-256)',
      'Inference outputs hash (SHA-256)',
      'Timestamp (UTC + nanosecond precision)',
      'Runtime environment hash (OS, libs, hardware attestation)',
    ],
    whatItProves: 'This model, on this hardware, at this exact moment, received these inputs and produced these outputs.',
    regulations: [
      { ref: 'HIPAA § 164.312(b)', desc: 'Audit controls — maintain audit logs of system activity' },
      { ref: 'NERC CIP-005', desc: 'Electronic Security Perimeter — logging and monitoring' },
      { ref: 'SOX 404', desc: 'Internal controls over financial reporting' },
      { ref: 'FedRAMP AC-2', desc: 'Account management and audit logging' },
    ],
    exampleReceipt: {
      receipt_type: 'CRTA-CR',
      version: '1.0',
      timestamp_utc: '2024-03-15T14:23:47.382847291Z',
      model_id: 'sha256:a3f2c9d8e1b4...',
      inputs_hash: 'sha256:7e8f2a1c9d3b...',
      outputs_hash: 'sha256:4b9e1f3a8c2d...',
      runtime_env_hash: 'sha256:2c5d8e9f1a3b...',
      signature: 'ed25519:9f3e2a1c8d7b...',
    },
  },
  {
    code: 'MIA-CR',
    name: 'Model Identity Attestation',
    icon: FileCheck,
    description: "Proves the model's lineage, state, and deployment provenance.",
    layer: 'Model Layer',
    whatItCaptures: [
      'Model checkpoint hash (weights + architecture)',
      'Version lineage (training run ID, parent models)',
      'Quantization state (FP32, INT8, etc.)',
      'Deployment provenance (who deployed, when, where)',
      'Training data lineage hash (if available)',
    ],
    whatItProves: 'This is the exact model version specified, not a drift or unauthorized substitution.',
    regulations: [
      { ref: 'FDA AI/ML Action Plan', desc: 'Model provenance and version tracking' },
      { ref: '21 CFR Part 11', desc: 'Electronic records and electronic signatures' },
      { ref: 'EU AI Act Art. 11', desc: 'Technical documentation for high-risk AI systems' },
      { ref: 'NIST AI RMF', desc: 'Map function — identify AI model characteristics' },
    ],
    exampleReceipt: {
      receipt_type: 'MIA-CR',
      version: '1.0',
      model_checkpoint_hash: 'sha256:a3f2c9d8e1b4...',
      model_version: 'v2.3.1',
      parent_model_hash: 'sha256:1c8e9f2a3d7b...',
      quantization: 'INT8',
      deployed_by: 'ops-team@example.com',
      deployed_at: '2024-03-01T08:00:00Z',
      training_run_id: 'run-20240215-001',
      signature: 'ed25519:4e1f8a3c9d2b...',
    },
  },
  {
    code: 'IAR-CR',
    name: 'Inference Authorization Receipt',
    icon: Users,
    description: 'Establishes who authorized the inference and under what scope.',
    layer: 'Authorization Layer',
    whatItCaptures: [
      'Authorizing principal identity (username, CAC/PIV, bar number, etc.)',
      'Authorization scope (advisory vs. autonomous, classification level)',
      'Expiry timestamp (time-bounded authorization)',
      'Multi-signature chain (if multi-party approval required)',
      'Client/patient consent hash (if applicable)',
    ],
    whatItProves: 'This person, with this authority, explicitly authorized this inference under these constraints.',
    regulations: [
      { ref: 'CMMC L3 AC.1.001', desc: 'Limit system access to authorized users' },
      { ref: 'GDPR Art. 22', desc: 'Automated individual decision-making (requires human review)' },
      { ref: 'ABA Model Rule 1.1', desc: 'Competence — including technology competence' },
      { ref: 'HIPAA § 164.308(a)(4)', desc: 'Access authorization and establishment' },
    ],
    exampleReceipt: {
      receipt_type: 'IAR-CR',
      version: '1.0',
      principal_id: 'dr-jane-smith@hospital.example',
      principal_type: 'licensed_clinician',
      authorization_scope: 'diagnostic_support_only',
      authorized_at: '2024-03-15T14:20:00Z',
      expires_at: '2024-03-15T15:20:00Z',
      patient_consent_hash: 'sha256:8e2f9a1c3d7b...',
      multi_sig_chain: ['sig1:...', 'sig2:...'],
      signature: 'ed25519:7f2e1a8c9d3b...',
    },
  },
  {
    code: 'ACL-CR',
    name: 'Access Control Log',
    icon: Shield,
    description: 'Records access grants, revocations, and time-bounded permissions.',
    layer: 'Access Layer',
    whatItCaptures: [
      'Accessor identity (who accessed the resource)',
      'Resource scope (model ID, data set, inference endpoint)',
      'Time-bounded grant (start/end timestamps)',
      'Revocation state (active, expired, manually revoked)',
      'Emergency override state (if applicable)',
    ],
    whatItProves: 'This person had access to this resource at this time, and that access is now expired or revoked.',
    regulations: [
      { ref: 'FedRAMP AC-2', desc: 'Account management — access authorization and monitoring' },
      { ref: 'NRC 10 CFR 73', desc: 'Physical protection of plants and materials — access control' },
      { ref: 'PCI-DSS 4.0 Req. 7', desc: 'Restrict access by business need to know' },
      { ref: 'SOC 2 CC6.1', desc: 'Logical and physical access controls' },
    ],
    exampleReceipt: {
      receipt_type: 'ACL-CR',
      version: '1.0',
      accessor_id: 'analyst-bob@company.example',
      resource_id: 'model:a3f2c9d8e1b4',
      access_granted_at: '2024-03-15T09:00:00Z',
      access_expires_at: '2024-03-15T17:00:00Z',
      revocation_state: 'active',
      emergency_override: false,
      granted_by: 'security-admin@company.example',
      signature: 'ed25519:3e9f2a1c8d7b...',
    },
  },
];

const crosswalk = [
  { standard: 'HIPAA', primitives: ['CRTA-CR', 'IAR-CR', 'ACL-CR'], controls: '§ 164.312(b), § 164.308(a)(4)' },
  { standard: 'FDA AI/ML', primitives: ['MIA-CR', 'CRTA-CR'], controls: 'Model provenance, version tracking' },
  { standard: 'CMMC L3', primitives: ['IAR-CR', 'ACL-CR'], controls: 'AC.1.001, AC.2.007' },
  { standard: 'FedRAMP', primitives: ['IAR-CR', 'ACL-CR', 'CRTA-CR'], controls: 'AC-2, AU-2, AU-3' },
  { standard: 'GDPR', primitives: ['IAR-CR', 'CRTA-CR'], controls: 'Art. 22 (automated decisions), Art. 30 (records)' },
  { standard: 'SOX 404', primitives: ['CRTA-CR', 'ACL-CR'], controls: 'Internal controls, audit trails' },
  { standard: 'PCI-DSS 4.0', primitives: ['ACL-CR', 'CRTA-CR'], controls: 'Req. 7 (access), Req. 10 (logging)' },
  { standard: 'NERC CIP', primitives: ['CRTA-CR', 'ACL-CR'], controls: 'CIP-005 (ESPs), CIP-007 (systems)' },
];

export default function Primitives() {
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
            <h1 className="text-5xl font-bold mb-4">IP Primitive Registry</h1>
            <p className="text-lg text-muted-foreground max-w-3xl">
              Four foundational cryptographic receipts that form the Guardian Posse® CRTA chain. Each primitive captures a distinct dimension of the AI inference event.
            </p>
          </motion.div>

          <div className="space-y-12">
            {primitives.map((primitive, i) => {
              const Icon = primitive.icon;
              return (
                <motion.div
                  key={primitive.code}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: i * 0.1 }}
                  viewport={{ once: true }}
                  className="bg-gradient-to-br from-card to-card/50 border border-primary/20 rounded-lg p-8 sm:p-12 shadow-xl"
                >
                  <div className="flex items-start gap-6 mb-8">
                    <div className="p-4 bg-primary/10 rounded-lg">
                      <Icon className="w-12 h-12 text-primary" />
                    </div>
                    <div className="flex-1">
                      <div className="font-mono text-sm text-primary font-semibold mb-2">{primitive.code}</div>
                      <h2 className="text-3xl font-bold mb-3">{primitive.name}</h2>
                      <p className="text-muted-foreground text-lg">{primitive.description}</p>
                      <div className="mt-4 inline-block px-3 py-1 bg-primary/10 text-primary rounded text-sm font-semibold">
                        {primitive.layer}
                      </div>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-8 mb-8">
                    <div>
                      <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                        What It Captures
                      </h3>
                      <ul className="space-y-2">
                        {primitive.whatItCaptures.map((item) => (
                          <li key={item} className="flex items-start gap-2 text-sm">
                            <span className="text-primary mt-1">•</span>
                            <span className="text-foreground">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                        What It Proves
                      </h3>
                      <p className="text-sm text-foreground leading-relaxed italic bg-primary/5 border-l-2 border-primary pl-4 py-3">
                        "{primitive.whatItProves}"
                      </p>
                    </div>
                  </div>

                  <div className="mb-8">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                      Satisfies Regulations
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {primitive.regulations.map((reg) => (
                        <div key={reg.ref} className="bg-background/50 border border-border rounded p-3">
                          <div className="font-mono text-xs text-primary font-semibold mb-1">{reg.ref}</div>
                          <div className="text-xs text-muted-foreground">{reg.desc}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                      Example Receipt Structure
                    </h3>
                    <div className="bg-background border border-border rounded-lg p-6 font-mono text-sm overflow-x-auto">
                      <pre className="text-foreground">
                        {JSON.stringify(primitive.exampleReceipt, null, 2)}
                      </pre>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="py-20 bg-card/30 border-y border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
            className="mb-12"
          >
            <h2 className="text-4xl font-bold mb-4">Standards Crosswalk Table</h2>
            <p className="text-lg text-muted-foreground max-w-3xl">
              Mapping Guardian Posse® primitives to major regulatory frameworks and compliance standards.
            </p>
          </motion.div>

          <div className="overflow-x-auto">
            <table className="w-full border border-border rounded-lg overflow-hidden">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-6 py-4 text-sm font-semibold text-foreground border-b border-border">
                    Standard / Framework
                  </th>
                  <th className="text-left px-6 py-4 text-sm font-semibold text-foreground border-b border-border">
                    GP Primitives
                  </th>
                  <th className="text-left px-6 py-4 text-sm font-semibold text-foreground border-b border-border">
                    Controls Satisfied
                  </th>
                </tr>
              </thead>
              <tbody>
                {crosswalk.map((row, i) => (
                  <motion.tr
                    key={row.standard}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: i * 0.05 }}
                    viewport={{ once: true }}
                    className="border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors"
                  >
                    <td className="px-6 py-4 text-sm font-semibold text-foreground">{row.standard}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-2">
                        {row.primitives.map((p) => (
                          <span
                            key={p}
                            className="px-2 py-1 bg-primary/10 text-primary rounded font-mono text-xs font-semibold"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">{row.controls}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── GP receipt chain cross-links ── */}
      <section className="py-12 px-6 border-t border-border/40">
        <div className="max-w-5xl mx-auto">
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-6 text-center">
            These primitives power Guardian Posse receipt chains
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { href: "/guardian-qs/", label: "Guardian QS Hub", badge: "GP-#1–#1642", desc: "Full suite of 160+ receipt chains built on CRTA-CR, MIA-CR, IAR-CR, and ACL-CR.", color: "hsl(43 74% 56%)" },
              { href: "/guardian-qs/verigate-squared", label: "VeriGate² Dual Gate", badge: "VG2SD-CR", desc: "Gate A structural + Gate B semantic verification running on sovereign site output.", color: "#8b5cf6" },
              { href: "/guardian-qs/sovereign-platform-network", label: "Sovereign Platform Network", badge: "SPNSD-CR", desc: "Mesh routing where every node announcement and heartbeat carries a GP receipt.", color: "#10b981" },
              { href: "/guardian-qs/arc-certification", label: "ARCS Certification", badge: "ARCSD-CR", desc: "Automated Rapid Certification Suite — Pi-mesh cert built on these primitives.", color: "#06b6d4" },
            ].map((link) => (
              <a
                key={link.badge}
                href={link.href}
                className="flex flex-col gap-2 p-4 rounded-xl border hover:bg-muted/20 transition-all group"
                style={{ borderColor: `${link.color}25` }}
              >
                <span className="text-[10px] font-mono font-bold" style={{ color: link.color }}>{link.badge}</span>
                <p className="text-sm font-semibold group-hover:text-foreground transition-colors">{link.label}</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed flex-1">{link.desc}</p>
                <span className="text-[10px] font-mono" style={{ color: `${link.color}70` }}>→ View chain</span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
