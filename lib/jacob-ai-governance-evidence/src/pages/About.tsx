import { motion } from 'framer-motion';
import { Shield, Lock, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function About() {
  return (
    <div className="min-h-screen pt-16">
      <section className="py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mb-12 text-center"
          >
            <div className="inline-flex items-center justify-center w-20 h-20 bg-primary/10 rounded-full mb-6">
              <Shield className="w-10 h-10 text-primary" />
            </div>
            <h1 className="text-5xl font-bold mb-4">
              Guardian Posse<sup className="text-2xl">®</sup>
            </h1>
            <p className="text-xl text-muted-foreground">
              Wrapper-Agnostic Cryptographic Governance for AI Inference
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="prose prose-invert prose-lg max-w-none mb-12"
          >
            <div className="bg-card border border-border rounded-lg p-8 mb-8">
              <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
                <Lock className="w-8 h-8 text-primary" />
                What Guardian Posse® Is
              </h2>
              <div className="space-y-4 text-muted-foreground leading-relaxed">
                <p>
                  Guardian Posse® is a <strong className="text-foreground">wrapper-agnostic IP framework</strong> for cryptographic AI governance. It provides four foundational primitives (CRTA-CR, MIA-CR, IAR-CR, ACL-CR) that attach to any AI inference event, on any hardware, under any regulatory regime.
                </p>
                <p>
                  These primitives operate <strong className="text-foreground">independently of any AI platform, runtime, or vendor</strong>. They are not a medical device, not an FDA-cleared system, not a security product. They are a governance evidence layer.
                </p>
                <p>
                  Guardian Posse® CRTA chain primitives produce cryptographic receipts that prove:
                </p>
                <ul className="space-y-2 mt-4">
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-1" />
                    <span><strong className="text-foreground">What the model was</strong> — checkpoint hash, version lineage, quantization state</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-1" />
                    <span><strong className="text-foreground">What it was asked</strong> — inputs hash, outputs hash, timestamp</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-1" />
                    <span><strong className="text-foreground">Who authorized it</strong> — principal identity, scope, expiry, multi-sig chain</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-1" />
                    <span><strong className="text-foreground">What the regulatory posture was</strong> — access control log, time-bounded grant, revocation state</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg p-8 mb-8">
              <h2 className="text-3xl font-bold mb-6">Wrapper-Agnostic IP Claim</h2>
              <div className="space-y-4 text-muted-foreground leading-relaxed">
                <p>
                  Guardian Posse® primitives are <strong className="text-foreground">wrapper-agnostic</strong>: they do not depend on a specific AI framework (TensorFlow, PyTorch, JAX), inference runtime (ONNX, TensorRT, OpenVINO), hardware vendor (NVIDIA, AMD, Intel), or cloud platform (AWS, Azure, GCP).
                </p>
                <p>
                  The CRTA chain operates at the <strong className="text-foreground">event layer</strong>, not the implementation layer. It captures the cryptographic proof of what happened, regardless of how it happened.
                </p>
                <p className="text-sm italic border-l-2 border-primary pl-4 py-2 bg-primary/5">
                  "Guardian Posse® does not care if you're running Llama on a Raspberry Pi or GPT-4 on a TPU cluster. The primitives are the same."
                </p>
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg p-8 mb-8">
              <h2 className="text-3xl font-bold mb-6">Who Uses Guardian Posse®</h2>
              <div className="grid sm:grid-cols-2 gap-6 mt-6">
                {[
                  { title: 'Medical & Clinical AI', desc: 'Hospitals, medical device manufacturers, clinical research organizations deploying AI for diagnostics or patient monitoring.' },
                  { title: 'Defense Contractors', desc: 'Organizations building AI for command & control, autonomous targeting, or intelligence analysis under CMMC/FedRAMP.' },
                  { title: 'Nuclear Operators', desc: 'Utilities and regulators using AI for reactor monitoring, grid stability, or safety-critical oversight.' },
                  { title: 'Legal Tech Providers', desc: 'Law firms and legal tech companies deploying AI for contract review, case law research, or compliance automation.' },
                  { title: 'Financial Services', desc: 'Banks, trading firms, and auditors using AI for fraud detection, algorithmic trading, or compliance monitoring.' },
                  { title: 'Government Agencies', desc: 'Federal, state, and local agencies deploying AI for citizen services, benefits adjudication, or policy analysis.' },
                ].map((use) => (
                  <div key={use.title} className="bg-background/50 border border-border rounded p-4">
                    <h3 className="text-lg font-bold text-foreground mb-2">{use.title}</h3>
                    <p className="text-sm text-muted-foreground">{use.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg p-8">
              <h2 className="text-3xl font-bold mb-6">Technical Architecture</h2>
              <div className="space-y-4 text-muted-foreground leading-relaxed">
                <p>
                  Guardian Posse® CRTA chain primitives are implemented as <strong className="text-foreground">signed JSON receipts</strong> with cryptographic hashes (SHA-256) and digital signatures (Ed25519 or equivalent).
                </p>
                <p>
                  Each primitive is independent but composable. A single inference event generates four receipts:
                </p>
                <ol className="list-decimal list-inside space-y-2 ml-4">
                  <li className="text-foreground"><strong>CRTA-CR</strong> — Runtime telemetry attestation</li>
                  <li className="text-foreground"><strong>MIA-CR</strong> — Model identity attestation</li>
                  <li className="text-foreground"><strong>IAR-CR</strong> — Inference authorization receipt</li>
                  <li className="text-foreground"><strong>ACL-CR</strong> — Access control log</li>
                </ol>
                <p className="mt-4">
                  These receipts can be stored in immutable logs (blockchain, Merkle trees, append-only databases), transmitted to auditors, or presented to regulators as cryptographic proof of compliance.
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="bg-destructive/10 border border-destructive/30 rounded-lg p-8"
          >
            <div className="flex items-start gap-4 mb-6">
              <AlertCircle className="w-8 h-8 text-destructive shrink-0" />
              <div>
                <h2 className="text-2xl font-bold text-destructive mb-2">Honest Scope Disclaimer</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Guardian Posse® is a governance evidence framework. It is not:
                </p>
              </div>
            </div>
            <ul className="space-y-3 text-sm text-muted-foreground">
              <li className="flex items-start gap-3">
                <span className="text-destructive font-bold">✗</span>
                <span><strong className="text-foreground">Not FDA-cleared.</strong> Guardian Posse® is not a medical device and does not replace FDA clearance, clinical validation, or medical judgment.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-destructive font-bold">✗</span>
                <span><strong className="text-foreground">Not a security product.</strong> Guardian Posse® does not provide intrusion detection, malware scanning, or threat prevention. It documents governance posture, not security posture.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-destructive font-bold">✗</span>
                <span><strong className="text-foreground">Not legal counsel.</strong> Guardian Posse® receipts are evidence artifacts, not legal advice. Attorneys remain responsible for Rule 1.1 competence and Rule 1.6 confidentiality.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-destructive font-bold">✗</span>
                <span><strong className="text-foreground">Not a substitute for domain certification.</strong> Guardian Posse® does not replace FedRAMP authorization, CMMC assessments, SOC 2 audits, NRC approvals, or other domain-specific certifications.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-destructive font-bold">✗</span>
                <span><strong className="text-foreground">Not a guarantee of AI correctness.</strong> Guardian Posse® proves what happened, not that the AI output was correct, unbiased, or ethically sound.</span>
              </li>
            </ul>
            <p className="text-sm text-muted-foreground mt-6 italic border-t border-destructive/30 pt-6">
              Guardian Posse® provides cryptographic proof of AI governance events. Organizations remain responsible for clinical validation, security controls, legal compliance, regulatory approvals, and ethical AI practices.
            </p>
          </motion.div>
        </div>
      </section>

      <section className="py-12 bg-card/30 border-t border-border/50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <p className="text-sm text-muted-foreground">
              Guardian Posse® is a registered trademark. CRTA, MIA, IAR, and ACL chain primitives are proprietary IP.
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              For licensing, integration, or technical documentation, contact the Guardian Posse® team.
            </p>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
