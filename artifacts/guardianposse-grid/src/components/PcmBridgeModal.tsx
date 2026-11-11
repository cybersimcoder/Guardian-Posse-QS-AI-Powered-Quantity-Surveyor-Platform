import { motion, AnimatePresence } from 'framer-motion';
import { X, Globe, Shield, Lock } from 'lucide-react';

export interface PcmBridgeItem {
  code?: string;
  id?: string;
  gp: string;
  pcm: string;
  title: string;
  summary?: string;
  claims?: string[];
  standards?: string | string[];
  color?: string;
  border?: string;
  bg?: string;
  icon?: unknown;
  sub?: string;
  subtitle?: string;
  what?: string;
  details?: unknown;
  patent?: unknown;
  desc?: string;
  family?: string;
  problem?: string;
}

interface AiGovLayer {
  label: string;
  detail: string;
  color: string;
  bg: string;
  border: string;
}

interface CyberLayer {
  primitive: string;
  role: string;
  color: string;
}

function deriveAiGovLayers(standards: string): AiGovLayer[] {
  const layers: AiGovLayer[] = [];
  if (/EU AI Act/i.test(standards))
    layers.push({ label: 'EU AI Act', detail: 'Art. 9 risk management · Art. 12 logging · Art. 17 QMS annual evidence chain', color: 'text-blue-400', bg: 'bg-blue-500/5', border: 'border-blue-500/20' });
  if (/NIST AI RMF/i.test(standards))
    layers.push({ label: 'NIST AI RMF 1.0', detail: 'GOVERN · MAP · MEASURE · MANAGE — trustworthy AI risk management at every governance tier', color: 'text-emerald-400', bg: 'bg-emerald-500/5', border: 'border-emerald-500/20' });
  if (/EO 14110/i.test(standards))
    layers.push({ label: 'EO 14110', detail: 'Safe, secure & trustworthy AI — Federal agency AI governance accountability §4', color: 'text-amber-400', bg: 'bg-amber-500/5', border: 'border-amber-500/20' });
  if (/ISO.IEC 42001/i.test(standards))
    layers.push({ label: 'ISO/IEC 42001', detail: 'AI management system standard — continuous improvement & evidence cycle', color: 'text-violet-400', bg: 'bg-violet-500/5', border: 'border-violet-500/20' });
  if (/OMB M-24-10/i.test(standards))
    layers.push({ label: 'OMB M-24-10', detail: 'Federal AI governance — Chief AI Officer accountability & annual compliance evidence', color: 'text-rose-400', bg: 'bg-rose-500/5', border: 'border-rose-500/20' });
  if (/CMMC/i.test(standards))
    layers.push({ label: 'CMMC 2.0', detail: 'DoD supply-chain assurance — Level 2/3 AI-assisted process evidence requirements', color: 'text-cyan-400', bg: 'bg-cyan-500/5', border: 'border-cyan-500/20' });
  if (/NIST SP 800/i.test(standards))
    layers.push({ label: 'NIST SP 800-53', detail: 'Federal security controls — AT/AU/CM/IR/SI family evidence mapping', color: 'text-green-400', bg: 'bg-green-500/5', border: 'border-green-500/20' });
  if (/DoD/i.test(standards))
    layers.push({ label: 'DoD AI Principles', detail: 'Responsible AI — human judgment, explicability, traceability across mission operations', color: 'text-sky-400', bg: 'bg-sky-500/5', border: 'border-sky-500/20' });
  if (/14 CFR|FAA/i.test(standards))
    layers.push({ label: 'FAA / 14 CFR', detail: 'Aviation regulatory compliance — operational waiver & airworthiness evidence chain', color: 'text-orange-400', bg: 'bg-orange-500/5', border: 'border-orange-500/20' });
  if (/NATO|STANAG/i.test(standards))
    layers.push({ label: 'NATO STANAG', detail: 'Allied interoperability — coalition chain-of-custody & C2 governance standards', color: 'text-indigo-400', bg: 'bg-indigo-500/5', border: 'border-indigo-500/20' });
  if (/ISA.62443|IEC 62443/i.test(standards))
    layers.push({ label: 'IEC 62443', detail: 'OT/ICS security series — zone-conduit model with continuous receipt evidence', color: 'text-teal-400', bg: 'bg-teal-500/5', border: 'border-teal-500/20' });
  if (/NIST CSF/i.test(standards))
    layers.push({ label: 'NIST CSF 2.0', detail: 'Identify · Protect · Detect · Respond · Recover — continuous governance evidence', color: 'text-lime-400', bg: 'bg-lime-500/5', border: 'border-lime-500/20' });
  return layers;
}

function deriveCyberLayers(claims: string[]): CyberLayer[] {
  const all = claims.join(' ');
  const layers: CyberLayer[] = [];
  if (/GCERT-CR/i.test(all))
    layers.push({ primitive: 'GCERT-CR', role: 'Nucleus Governance Certificate — bridge evidence becomes a first-class governance chain event', color: 'text-cyan-400' });
  if (/CRTA|HMAC/i.test(all))
    layers.push({ primitive: 'CRTA Chain', role: 'Cryptographic Receipt Timestamp Array — tamper-evident epoch binding across all receipts', color: 'text-primary' });
  if (/BDRFT-CR/i.test(all))
    layers.push({ primitive: 'BDRFT-CR', role: 'Behavioral Drift — continuous gap detection; sustained gaps trigger escalation cascade', color: 'text-amber-400' });
  if (/EMRG-CR/i.test(all))
    layers.push({ primitive: 'EMRG-CR', role: 'Emergency Escalation — sustained compliance gap signals mission-critical response', color: 'text-rose-400' });
  if (/AUTH-CR/i.test(all))
    layers.push({ primitive: 'AUTH-CR', role: 'Authorization Gate — unverified action demands re-authorization at governance layer', color: 'text-orange-400' });
  if (/LONG-CR/i.test(all))
    layers.push({ primitive: 'LONG-CR', role: 'Long-term Archival — 15-year WORM retention anchoring sovereignty declaration', color: 'text-violet-400' });
  if (/ZKAG-CR|ZKAG/i.test(all))
    layers.push({ primitive: 'ZKAG-CR', role: 'Zero-Knowledge Disclosure Gate — tiered evidence release without raw record exposure', color: 'text-emerald-400' });
  if (/SpiderClaw|ZCR|ZTA/i.test(all))
    layers.push({ primitive: 'SpiderClaw ZTA', role: 'Zero-Trust C2 posture — cyber chain binding for operational relay receipts', color: 'text-green-400' });
  if (/VeriGate/i.test(all))
    layers.push({ primitive: 'VeriGate', role: 'Edge verification gate — field evidence anchored to VeriGate image/video chain', color: 'text-blue-400' });
  return layers;
}

export function PcmBridgeModal({
  item,
  onClose,
  open,
  items,
  title: listTitle,
}: {
  item?: PcmBridgeItem | null;
  onClose: () => void;
  open?: boolean;
  items?: PcmBridgeItem[];
  title?: string;
}) {
  const isOpen = item != null || (open === true && !!items?.length);
  const standardsStr = typeof item?.standards === 'string'
    ? item.standards
    : (item?.standards ?? []).join(', ');

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            className="fixed inset-0 bg-black/70 backdrop-blur-md z-50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-primary/20 bg-[#05172a] shadow-2xl pointer-events-auto"
              style={{ boxShadow: '0 0 80px rgba(0,229,255,0.06), 0 25px 60px rgba(0,0,0,0.55)' }}
              initial={{ scale: 0.92, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.92, y: 20, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 340, damping: 30 }}
              onClick={e => e.stopPropagation()}
            >
              <button
                onClick={onClose}
                className="absolute top-4 right-4 z-10 w-7 h-7 flex items-center justify-center rounded-full border border-border/40 text-muted-foreground/60 hover:text-foreground hover:border-border transition-colors"
                aria-label="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              {item != null ? (
                <div className="p-6 space-y-5">
                  <div>
                    <div className="flex items-center gap-2 mb-2.5 flex-wrap pr-8">
                      {item.code && <span className="font-mono text-xs font-bold text-primary">{item.code}</span>}
                      <span className="font-mono text-[13px] border border-primary/30 text-primary/60 rounded px-1.5 py-px">{item.gp}</span>
                      <span className="font-mono text-[13px] border border-border/30 text-muted-foreground/50 rounded px-1.5 py-px">{item.pcm}</span>
                      <span className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">
                        PCM^rtos Bridge Structural Innovation
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-foreground leading-snug">{item.title}</h3>
                  </div>

                  {item.summary && (
                    <div className="rounded-xl border border-border/30 bg-card/30 p-4">
                      <p className="text-sm text-foreground/85 leading-relaxed">{item.summary}</p>
                    </div>
                  )}

                  {item.claims && item.claims.length > 0 && (
                    <div>
                      <h4 className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-2.5">
                        Structural Claims
                      </h4>
                      <ul className="space-y-1.5">
                        {item.claims.map(c => (
                          <li key={c} className="flex gap-2 font-mono text-xs text-muted-foreground/80">
                            <span className="text-primary/60 shrink-0">›</span>
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {deriveAiGovLayers(standardsStr).length > 0 && (
                    <div>
                      <h4 className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3 flex items-center gap-1.5">
                        <Globe className="w-3 h-3" />
                        AI Governance Layer Mapping
                      </h4>
                      <div className="grid grid-cols-1 gap-2">
                        {deriveAiGovLayers(standardsStr).map(g => (
                          <div
                            key={g.label}
                            className={`flex items-start gap-3 rounded-lg border p-3 ${g.border} ${g.bg}`}
                          >
                            <span className={`shrink-0 text-[13px] font-mono font-bold ${g.color} mt-px w-28`}>
                              {g.label}
                            </span>
                            <span className="text-xs text-muted-foreground/80 leading-snug">{g.detail}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {deriveCyberLayers(item.claims ?? []).length > 0 && (
                    <div>
                      <h4 className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3 flex items-center gap-1.5">
                        <Shield className="w-3 h-3" />
                        Cybersecurity Primitive Binding
                      </h4>
                      <div className="space-y-2">
                        {deriveCyberLayers(item.claims ?? []).map(c => (
                          <div
                            key={c.primitive}
                            className="flex items-start gap-3 rounded-lg border border-border/20 bg-card/20 p-2.5"
                          >
                            <Lock className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${c.color}`} />
                            <div>
                              <span className={`font-mono text-[13px] font-bold ${c.color}`}>
                                {c.primitive}
                              </span>
                              <p className="text-xs text-muted-foreground/70 mt-0.5 leading-snug">{c.role}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {standardsStr && (
                    <div className="rounded-lg bg-muted/10 border border-border/20 p-3">
                      <p className="font-mono text-[13px] text-muted-foreground/50 leading-relaxed">
                        {standardsStr}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-6 space-y-4">
                  {listTitle && (
                    <h3 className="text-base font-bold text-foreground pr-8 leading-snug">{listTitle}</h3>
                  )}
                  <div className="space-y-2">
                    {(items ?? []).map(inv => (
                      <div key={inv.id ?? inv.code ?? inv.pcm}
                        className="flex items-start gap-3 rounded-xl border border-border/25 bg-card/20 p-3.5">
                        <div className="shrink-0 pt-0.5">
                          <span className="font-mono text-[13px] font-bold text-primary">
                            {inv.id ?? inv.code ?? inv.pcm}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground/90 leading-snug">{inv.title}</p>
                          {(inv.desc ?? inv.subtitle ?? inv.summary) && (
                            <p className="text-xs text-muted-foreground/70 mt-1 leading-relaxed line-clamp-2">
                              {inv.desc ?? inv.subtitle ?? inv.summary}
                            </p>
                          )}
                          <div className="flex gap-1.5 mt-1.5 flex-wrap">
                            <span className="font-mono text-[13px] border border-primary/25 text-primary/60 rounded px-1 py-px">{inv.gp}</span>
                            <span className="font-mono text-[13px] border border-border/25 text-muted-foreground/50 rounded px-1 py-px">{inv.pcm}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
