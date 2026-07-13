import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { Menu, X, ChevronDown } from 'lucide-react';

const VERIGATE_LINKS = [
  { label: '▶ Water Conservation', href: '/water-conservation',          primary: true },
  { label: '▶ Nuclear Water & Wells', href: '/nuclear-water-wells',      primary: true },
  { label: '▶ ZeroClaw C2 Cyber',    href: '/zeroclaw',                  primary: true },
  { label: '▶ SCADA Sensor Chain',  href: '/scada-chain',               primary: true },
  { label: '▶ Drone Swarm Chain',   href: '/drone-swarm',               primary: true },
  { label: '▶ Medical Device Chain',href: '/medical-device-chain',      primary: true },
  { label: '▶ Power Grid Chain',    href: '/power-grid-chain',           primary: true },
  { label: '▶ AV Sensor Chain',     href: '/av-chain',                   primary: true },
  { label: '▶ Water Treatment Chain',href: '/water-treatment-chain',     primary: true },
  { label: '▶ Raptor Engine Chain', href: '/raptor-chain',               primary: true },
  { label: '▶ Water Deluge Chain',  href: '/water-deluge-chain',         primary: true },
  { label: '▶ Starship Loading Chain', href: '/starship-loading-chain',  primary: true },
  { label: '▶ Maritime MARPOL Chain', href: '/maritime-chain',           primary: true },
  { label: '▶ Drone BVLOS Chain',    href: '/bvlos-chain',               primary: true },
  { label: '▶ Colorado River Chain', href: '/colorado-river-chain',      primary: true },
  { label: '▶ Railroad Track Chain', href: '/railroad-chain',            primary: true },
  { label: '▶ Food Safety FSMA Chain', href: '/food-safety-chain',       primary: true },
  { label: '▶ Bridge Health Chain',  href: '/bridge-chain',              primary: true },
  { label: '▶ AI Inference Governance', href: '/ai-governance-chain',    primary: true },
  { label: '▶ Training Data Provenance', href: '/training-data-chain',   primary: true },
  { label: '▶ Model Drift Surveillance', href: '/model-drift-chain',     primary: true },
  { label: '▶ AI Explainability & Contestation', href: '/ai-explainability-chain', primary: true },
  { label: '▶ AI Incident Reporting', href: '/ai-incident-chain',        primary: true },
  { label: '▶ AI Procurement Audit', href: '/ai-procurement-chain',      primary: true },
  { label: '▶ PCM Calculators',    href: '/pcm-calculators',             primary: true },
  { label: '▶ Live Pipeline',      href: '/pipeline',                    primary: true },
  { label: '▶ C2 Demo',           href: '/neurpac-c2',                  primary: true },
  { label: '▶ PCM Testbed',       href: '/neurpac-testbed',             primary: true },
  { label: '▶ rtosPCM',          href: '/rtospcm',                     primary: true },
  { label: 'First Use Case',       href: '/verigate-first-use-case',     primary: false },
  { label: 'Nuclear Telemetry',    href: '/nuclear-telemetry',           primary: false },
  { label: 'Optical Lab / Linac',  href: '/linac',                       primary: false },
  { label: 'How It Works',         href: '/neurpac-how-it-works',        primary: false },
  { label: 'NeurPac Telemetry',    href: '/neurpac-telemetry',           primary: false },
  { label: 'Integration Testbed',  href: '/verigate-integration',        primary: false },
  { label: 'RTOS Compliance',      href: '/rtos-compliance',             primary: false },
  { label: 'SDK Validator',        href: '/rtos-sdk',                    primary: false },
  { label: 'Readiness Map',        href: '/cmmc',                        primary: false },
  { label: 'Quantum Readiness',    href: '/quantum-readiness',           primary: false },
  { label: 'Security Briefing',    href: '/security-briefing',           primary: false },
  { label: 'VeriGate Spec',        href: '/verigate',                    primary: false },
];

export function Header() {
  const { scrollY } = useScroll();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [verigateOpen, setVerigateOpen] = useState(false);
  const [location] = useLocation();
  const onHome = location === '/';

  const sectionHref = (id: string) =>
    onHome ? `#${id}` : `${import.meta.env.BASE_URL}#${id}`;

  const backgroundColor = useTransform(
    scrollY,
    [0, 100],
    ['rgba(10, 10, 10, 0)', 'rgba(10, 10, 10, 1)']
  );
  const borderBottom = useTransform(
    scrollY,
    [0, 100],
    ['1px solid rgba(255, 255, 255, 0)', '1px solid rgba(255, 255, 255, 0.1)']
  );
  const backdropFilter = useTransform(
    scrollY,
    [0, 100],
    ['blur(0px)', 'blur(12px)']
  );

  return (
    <>
      <motion.header
        className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
        style={{ backgroundColor, borderBottom, backdropFilter }}
      >
        <div className="container mx-auto px-6 h-20 flex items-center justify-between">
          {/* Wordmarks */}
          <div className="flex items-center gap-5">
            <div className="flex flex-col">
              <span className="font-bold text-lg leading-none tracking-tight">
                Guardian Posse<span className="text-primary">™</span>
              </span>
              <span className="text-xs text-primary uppercase tracking-widest font-mono">
                VeriGate
              </span>
            </div>
          </div>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-mono uppercase tracking-wider text-muted-foreground">
            <a href={sectionHref('visualizer')} className="hover:text-primary transition-colors whitespace-nowrap">
              Visualizer
            </a>
            <a href={sectionHref('how-it-works')} className="hover:text-primary transition-colors whitespace-nowrap">
              Technology
            </a>

            {/* VeriGate dropdown — position:relative so the absolute child clears the backdrop-filter ancestor */}
            <div
              className="relative"
              onMouseEnter={() => setVerigateOpen(true)}
              onMouseLeave={() => setVerigateOpen(false)}
            >
              <button
                type="button"
                className="flex items-center gap-1 hover:text-primary transition-colors whitespace-nowrap focus:outline-none"
                onClick={() => setVerigateOpen((v) => !v)}
                aria-expanded={verigateOpen}
              >
                VeriGate
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${verigateOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <AnimatePresence>
                {verigateOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full left-0 mt-3 border border-border bg-background/95 backdrop-blur-sm rounded shadow-[0_8px_32px_-8px_rgba(0,0,0,0.8)] z-50"
                    style={{ width: '560px' }}
                  >
                    <div className="px-4 pt-2.5 pb-1.5 text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground/85 border-b border-border/60">
                      VeriGate — edge gate chains &amp; tools
                    </div>
                    <div className="grid grid-cols-2 gap-x-1 p-1.5">
                      {/* Left col — operational domain chains */}
                      <div>
                        <p className="px-2 py-1 text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/40">Operational Chains</p>
                        {VERIGATE_LINKS.filter(l => l.primary).map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setVerigateOpen(false)}
                            className="flex items-center px-2 py-1.5 text-[11px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary font-bold rounded whitespace-nowrap"
                          >
                            {item.label}
                          </Link>
                        ))}
                      </div>
                      {/* Right col — platform tools */}
                      <div className="border-l border-border/40 pl-1">
                        <p className="px-2 py-1 text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/40">Platform &amp; Tools</p>
                        {VERIGATE_LINKS.filter(l => !l.primary).map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setVerigateOpen(false)}
                            className="flex items-center px-2 py-1.5 text-[11px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-muted-foreground hover:text-foreground rounded whitespace-nowrap"
                          >
                            {item.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link href="/maritime" className="hover:text-primary transition-colors whitespace-nowrap">
              Maritime
            </Link>
            <Link href="/accreditation" className="hover:text-primary transition-colors whitespace-nowrap">
              Accreditation
            </Link>
            <a href={sectionHref('patents')} className="hover:text-primary transition-colors whitespace-nowrap">
              Patents
            </a>
            <a href={sectionHref('legal')} className="hover:text-primary transition-colors whitespace-nowrap">
              Legal
            </a>
            <a href={sectionHref('calculator')} className="hover:text-primary transition-colors whitespace-nowrap">
              ROI Calculator
            </a>
            <Link href="/drones" className="hover:text-primary transition-colors whitespace-nowrap">
              Drones
            </Link>
            <Link href="/bridge" className="hover:text-primary transition-colors whitespace-nowrap">
              Bridge
            </Link>
            <Link href="/team" className="hover:text-primary transition-colors whitespace-nowrap">
              Team
            </Link>
            <a
              href="https://kojie.works/atombeam-grid/#contact"
              className="text-foreground hover:text-primary transition-colors border border-border px-4 py-2 rounded whitespace-nowrap"
            >
              Contact
            </a>
          </nav>

          <button
            className="md:hidden text-foreground hover:text-primary transition-colors p-2"
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu className="w-6 h-6" />
          </button>
        </div>
      </motion.header>

      {/* Mobile full-screen menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 z-[100] bg-background backdrop-blur-xl border-b border-border flex flex-col overflow-y-auto"
          >
            <div className="container mx-auto px-6 h-20 flex items-center justify-between border-b border-border/50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="flex flex-col">
                  <span className="font-bold text-lg leading-none tracking-tight">
                    Guardian Posse<span className="text-primary">™</span>
                  </span>
                  <span className="text-xs text-primary uppercase tracking-widest font-mono">VeriGate</span>
                </div>
              </div>
              <button
                className="text-foreground hover:text-primary transition-colors p-2"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <nav className="flex flex-col items-center justify-center flex-1 gap-6 text-xl font-mono uppercase tracking-wider text-foreground py-10">
              <a href={sectionHref('visualizer')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Visualizer</a>
              <a href={sectionHref('how-it-works')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Technology</a>

              {/* VeriGate group in mobile */}
              <div className="flex flex-col items-center gap-2 border-t border-b border-border/40 py-4 w-full text-center">
                <Link href="/verigate" onClick={() => setMobileMenuOpen(false)} className="text-primary font-bold hover:text-primary/80 transition-colors">
                  VeriGate ↗
                </Link>
                <div className="flex flex-wrap justify-center gap-4 mt-1">
                  {VERIGATE_LINKS.filter((l) => l.href !== '/verigate').map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`text-sm tracking-widest transition-colors ${
                        item.primary ? 'text-primary font-bold' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>

              <Link href="/maritime" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Maritime</Link>
              <Link href="/accreditation" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Accreditation</Link>
              <a href={sectionHref('patents')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Patents</a>
              <a href={sectionHref('legal')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Legal</a>
              <a href={sectionHref('calculator')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">ROI Calculator</a>
              <Link href="/drones" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Drones</Link>
              <Link href="/bridge" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Bridge</Link>
              <Link href="/team" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Team</Link>
              <a
                href="https://kojie.works/atombeam-grid/#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="text-primary hover:text-primary/80 transition-colors border border-primary px-8 py-4 rounded mt-2"
              >
                Contact
              </a>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
