import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { Shield, Zap, AtSign, Target, ArrowUp, CheckCircle2, Lock, FileCheck, Users, Building2, Hospital, Landmark, Gavel, DollarSign, Icon } from 'lucide-react';

const fadeUpVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0 },
};

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

export default function Home() {
  return (
    <div className="min-h-screen pt-16">
      {/* Hero Section */}
      <section className="relative min-h-[85vh] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 grid-pattern opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/50 to-background" />
        
        <motion.div
          initial="hidden"
          animate="visible"
          variants={staggerContainer}
          className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center"
        >
          <motion.div variants={fadeUpVariants} className="mb-6">
            <span className="inline-block px-4 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-mono uppercase tracking-wider">
              OTComply Intelligence Layer · FAM-OIC GP-#1438–#1447
            </span>
          </motion.div>

          <motion.h1
            variants={fadeUpVariants}
            className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight mb-6"
          >
            AI Governance /{' '}
            <span className="text-primary italic" style={{ fontFamily: 'Georgia, serif' }}>
              Evidence
            </span>
          </motion.h1>

          <motion.p
            variants={fadeUpVariants}
            className="text-lg sm:text-xl text-muted-foreground max-w-4xl mx-auto mb-4 italic"
            style={{ fontFamily: 'Georgia, serif' }}
          >
            Proving what the model was, what it was asked, who authorized it, and what the regulatory posture was — at the exact tick of the inference.
          </motion.p>

          <motion.p
            variants={fadeUpVariants}
            className="text-sm text-muted-foreground/70 font-mono mb-12"
          >
            CMMC Level 2 · 105/110 controls · 95.5% posture · 5 open POAMs tracked · OTComply passthrough active
          </motion.p>

          <motion.div
            variants={fadeUpVariants}
            className="flex flex-col sm:flex-row items-center justify-center gap-4"
          >
            <Link
              href="/dashboard"
              className="px-8 py-4 bg-primary text-primary-foreground rounded font-semibold hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl hover:scale-105"
            >
              Compliance Dashboard
            </Link>
            <Link
              href="/registry"
              className="px-8 py-4 bg-card border border-border text-foreground rounded font-semibold hover:bg-muted/50 transition-all"
            >
              Evidence Registry
            </Link>
          </motion.div>
        </motion.div>
      </section>

      {/* IP Card Section */}
      <section className="py-20 bg-card/30 border-y border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
            className="bg-gradient-to-br from-card to-card/50 border border-primary/20 rounded-lg p-8 sm:p-12 shadow-2xl"
          >
            <div className="grid md:grid-cols-2 gap-12">
              <div>
                <h2 className="text-3xl font-bold mb-6">
                  Guardian Posse® <span className="text-primary">CRTA Chain Primitives</span>
                </h2>
                <p className="text-muted-foreground mb-8 leading-relaxed">
                  Four foundational cryptographic receipts that attach to any AI inference, on any hardware, under any regulatory regime. Each primitive operates independently of AI platform or vendor.
                </p>
                
                <div className="space-y-4">
                  {[
                    { code: 'CRTA-CR', name: 'Cryptographic Runtime Telemetry Attestation', desc: 'Model ID, inputs hash, outputs hash, timestamp, runtime env hash' },
                    { code: 'MIA-CR', name: 'Model Identity Attestation', desc: 'Checkpoint hash, version lineage, quantization state, deployment provenance' },
                    { code: 'IAR-CR', name: 'Inference Authorization Receipt', desc: 'Authorizing principal, authorization scope, expiry, multi-sig chain' },
                    { code: 'ACL-CR', name: 'Access Control Log', desc: 'Accessor identity, resource scope, time-bounded grant, revocation state' },
                  ].map((primitive, i) => (
                    <motion.div
                      key={primitive.code}
                      initial={{ opacity: 0, x: -20 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.4, delay: i * 0.1 }}
                      viewport={{ once: true }}
                      className="border-l-2 border-primary/50 pl-4 py-2 hover:border-primary transition-colors"
                    >
                      <div className="font-mono text-sm text-primary font-semibold">{primitive.code}</div>
                      <div className="text-sm font-medium text-foreground mt-1">{primitive.name}</div>
                      <div className="text-xs text-muted-foreground mt-1">{primitive.desc}</div>
                    </motion.div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xl font-bold mb-6 text-muted-foreground uppercase tracking-wider text-sm">
                  Capability Badges
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { icon: Zap, label: 'Any AI runtime', sublabel: 'Runtime-agnostic' },
                    { icon: AtSign, label: 'Any hardware', sublabel: 'Platform-neutral' },
                    { icon: Target, label: 'Any reg. regime', sublabel: 'Jurisdiction-flexible' },
                    { icon: ArrowUp, label: 'Telemetry-native', sublabel: 'Observable by design' },
                  ].map((badge, i) => {
                    const Icon = badge.icon;
                    return (
                      <motion.div
                        key={badge.label}
                        initial={{ opacity: 0, scale: 0.9 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.4, delay: i * 0.1 }}
                        viewport={{ once: true }}
                        className="bg-background/50 border border-border rounded p-4 text-center hover:border-primary/50 transition-all hover:shadow-md"
                      >
                        <Icon className="w-8 h-8 text-primary mx-auto mb-2" />
                        <div className="font-semibold text-sm text-foreground">{badge.label}</div>
                        <div className="text-xs text-muted-foreground mt-1">{badge.sublabel}</div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* What is AI Governance Evidence */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
            className="max-w-4xl mx-auto"
          >
            <h2 className="text-4xl font-bold mb-6 text-center">
              What is <span className="text-primary">AI Governance Evidence</span>?
            </h2>
            <div className="prose prose-invert prose-lg mx-auto">
              <p className="text-muted-foreground leading-relaxed mb-6">
                Every regulated industry—medical, defense, nuclear, legal, financial, sovereign—has the same problem: <strong className="text-foreground">AI systems make decisions, but there's no cryptographic proof of what happened.</strong>
              </p>
              <p className="text-muted-foreground leading-relaxed mb-6">
                Guardian Posse® AI Governance Evidence is the missing layer. It's a cryptographic evidence package that attaches to any AI inference, on any hardware, under any regulatory regime. When an AI model runs, you get four signed receipts:
              </p>
              <ul className="space-y-3 text-muted-foreground">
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
              <p className="text-muted-foreground leading-relaxed mt-6">
                Nothing is anonymous. Nothing is deniable. Everything is named, signed, and time-stamped.
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Four Primitives Deep Dive */}
      <section className="py-20 bg-card/30 border-y border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
            className="mb-12 text-center"
          >
            <h2 className="text-4xl font-bold mb-4">The Four Primitives</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Every evidence package is built from these four cryptographic receipts. Each primitive captures a distinct dimension of the inference event.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-8">
            {[
              {
                code: 'CRTA-CR',
                name: 'Cryptographic Runtime Telemetry Attestation',
                icon: Lock,
                what: 'Captures the computational event itself',
                proves: 'Model ID, inference inputs hash, outputs hash, timestamp, runtime environment hash',
                layer: 'Runtime Layer',
                satisfies: ['HIPAA § 164.312(b) — Audit Controls', 'NERC CIP-005 — Electronic Security Perimeter', 'SOX 404 — Internal Controls'],
              },
              {
                code: 'MIA-CR',
                name: 'Model Identity Attestation',
                icon: FileCheck,
                what: "Proves the model's lineage and state",
                proves: 'Model checkpoint hash, version lineage, quantization state, deployment provenance',
                layer: 'Model Layer',
                satisfies: ['FDA AI/ML Action Plan — Model Provenance', '21 CFR Part 11 — Electronic Records', 'EU AI Act Art. 11 — Technical Documentation'],
              },
              {
                code: 'IAR-CR',
                name: 'Inference Authorization Receipt',
                icon: Users,
                what: 'Establishes who authorized the inference',
                proves: 'Authorizing principal, authorization scope, expiry timestamp, multi-signature chain',
                layer: 'Authorization Layer',
                satisfies: ['CMMC L3 — Access Control', 'GDPR Art. 22 — Automated Decision-Making', 'ABA Model Rule 1.1 — Competence'],
              },
              {
                code: 'ACL-CR',
                name: 'Access Control Log',
                icon: Shield,
                what: 'Records access grants and revocations',
                proves: 'Accessor identity, resource scope, time-bounded grant, revocation state',
                layer: 'Access Layer',
                satisfies: ['FedRAMP High — AC-2', 'NRC 10 CFR 73 — Physical Protection', 'PCI-DSS 4.0 Req. 7 — Restrict Access'],
              },
            ].map((primitive, i) => {
              const Icon = primitive.icon;
              return (
                <motion.div
                  key={primitive.code}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                  viewport={{ once: true }}
                  className="bg-card border border-border rounded-lg p-6 hover:border-primary/50 transition-all hover:shadow-lg"
                >
                  <div className="flex items-start gap-4 mb-4">
                    <div className="p-3 bg-primary/10 rounded-lg">
                      <Icon className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <div className="font-mono text-xs text-primary font-semibold mb-1">{primitive.code}</div>
                      <h3 className="text-lg font-bold text-foreground">{primitive.name}</h3>
                    </div>
                  </div>
                  
                  <div className="space-y-3 text-sm">
                    <div>
                      <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">What it captures</div>
                      <div className="text-foreground">{primitive.what}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">What it proves</div>
                      <div className="text-foreground">{primitive.proves}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Layer</div>
                      <div className="text-primary font-semibold">{primitive.layer}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Satisfies</div>
                      <ul className="space-y-1">
                        {primitive.satisfies.map((item) => (
                          <li key={item} className="text-xs text-muted-foreground flex items-start gap-2">
                            <span className="text-primary">•</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Verticals Strip */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
            className="mb-12 text-center"
          >
            <h2 className="text-4xl font-bold mb-4">Regulated Domains</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Guardian Posse® evidence packages map to six major regulated verticals. Each domain has specific regulations and GP chain families.
            </p>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { icon: Hospital, name: 'Medical & Clinical AI', regs: 'HIPAA, FDA AI/ML, EU MDR', color: 'text-blue-400' },
              { icon: Shield, name: 'Defense & CMMC', regs: 'CMMC L2/L3, FedRAMP High, ITAR', color: 'text-green-400' },
              { icon: Zap, name: 'Nuclear & Critical Infrastructure', regs: 'NRC 10 CFR, NERC CIP, CISA CPG', color: 'text-yellow-400' },
              { icon: Gavel, name: 'Legal & AI Accountability', regs: 'EU AI Act, ABA Model Rules, GDPR', color: 'text-purple-400' },
              { icon: DollarSign, name: 'Financial & Audit', regs: 'SOC 2, SOX 404, PCI-DSS 4.0, DORA', color: 'text-emerald-400' },
              { icon: Landmark, name: 'Sovereign & Government', regs: 'FedRAMP, FISMA, NIST AI RMF, EO 14110', color: 'text-cyan-400' },
            ].map((vertical, i) => {
              const Icon = vertical.icon;
              return (
                <motion.div
                  key={vertical.name}
                  initial={{ opacity: 0, scale: 0.95 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.4, delay: i * 0.05 }}
                  viewport={{ once: true }}
                  className="bg-card border border-border rounded-lg p-6 hover:border-primary/50 transition-all hover:shadow-lg group cursor-pointer"
                >
                  <Icon className={`w-10 h-10 ${vertical.color} mb-4 group-hover:scale-110 transition-transform`} />
                  <h3 className="text-lg font-bold text-foreground mb-2">{vertical.name}</h3>
                  <p className="text-xs text-muted-foreground">{vertical.regs}</p>
                </motion.div>
              );
            })}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            viewport={{ once: true }}
            className="mt-12 text-center"
          >
            <Link
              href="/verticals"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded font-semibold hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl"
            >
              Explore Evidence Packages
              <ArrowUp className="w-4 h-4 rotate-45" />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-b from-card/30 to-background border-t border-border/50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl font-bold mb-6">
              Ready to build cryptographic governance into your AI systems?
            </h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">
              Guardian Posse® CRTA chain primitives integrate with any AI runtime, on any hardware, under any regulatory regime.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/verticals"
                className="px-8 py-4 bg-primary text-primary-foreground rounded font-semibold hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl"
              >
                View Evidence Packages
              </Link>
              <Link
                href="/primitives"
                className="px-8 py-4 bg-card border border-border text-foreground rounded font-semibold hover:bg-muted/50 transition-all"
              >
                Read the Specification
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
