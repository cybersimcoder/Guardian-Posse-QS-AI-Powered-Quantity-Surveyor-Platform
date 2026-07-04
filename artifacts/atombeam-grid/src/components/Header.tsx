import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { EnergrationWordmark } from '@/components/EnergrationWordmark';

export function Header() {
  const { scrollY } = useScroll();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [location] = useLocation();
  const onHome = location === '/';
  // On the home page these are in-page anchors; on any other route (e.g. /bridge)
  // they must navigate back to the home page and then scroll to the section.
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
        <div className="flex items-center gap-5">
          <div className="flex flex-col">
            <span className="font-bold text-lg leading-none tracking-tight">Guardian Posse<span className="text-primary">™</span></span>
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono">Verified AI Systems</span>
          </div>
          <div className="h-8 w-px bg-border transform rotate-12" />
          <div className="flex flex-col">
            <EnergrationWordmark className="text-lg" />
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono">Delivery Centers</span>
          </div>
          <div className="h-8 w-px bg-border transform rotate-12" />
          <div className="flex flex-col">
            <span className="font-bold text-lg leading-none tracking-tight text-primary">AtomBeam</span>
            <span className="text-[10px] text-primary/70 uppercase tracking-widest font-mono">Data Compaction</span>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-8 text-sm font-mono uppercase tracking-wider text-muted-foreground">
          <a href={sectionHref('visualizer')} className="hover:text-primary transition-colors">Visualizer</a>
          <a href={sectionHref('how-it-works')} className="hover:text-primary transition-colors">Technology</a>
          <Link href="/maritime" className="hover:text-primary transition-colors">Maritime</Link>
          <Link href="/accreditation" className="hover:text-primary transition-colors">Accreditation</Link>
          <a href={sectionHref('patents')} className="hover:text-primary transition-colors">Patents</a>
          <a href={sectionHref('legal')} className="hover:text-primary transition-colors">Legal</a>
          <a href={sectionHref('calculator')} className="hover:text-primary transition-colors">ROI Calculator</a>
          <Link href="/drones" className="hover:text-primary transition-colors">Drones</Link>
          <Link href="/bridge" className="hover:text-primary transition-colors">Bridge</Link>
          <Link href="/team" className="hover:text-primary transition-colors">Team</Link>
          <a href="https://energration.com/contact" target="_blank" rel="noreferrer" className="text-foreground hover:text-primary transition-colors border border-border px-4 py-2 rounded">
            Contact Energration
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

    <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 z-[100] bg-background backdrop-blur-xl border-b border-border flex flex-col"
          >
            <div className="container mx-auto px-6 h-20 flex items-center justify-between border-b border-border/50">
              <div className="flex items-center gap-3">
                <span className="font-bold text-lg leading-none tracking-tight">Guardian Posse<span className="text-primary">™</span></span>
                <span className="text-muted-foreground">×</span>
                <EnergrationWordmark className="text-lg" showTM={false} />
                <span className="text-primary">×</span>
                <span className="font-bold text-lg leading-none tracking-tight text-primary">AtomBeam</span>
              </div>
              <button 
                className="text-foreground hover:text-primary transition-colors p-2"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <nav className="flex flex-col items-center justify-center flex-1 gap-8 text-xl font-mono uppercase tracking-wider text-foreground pb-20">
              <a href={sectionHref('visualizer')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Visualizer</a>
              <a href={sectionHref('how-it-works')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Technology</a>
              <Link href="/maritime" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Maritime</Link>
              <Link href="/accreditation" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Accreditation</Link>
              <a href={sectionHref('patents')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Patents</a>
              <a href={sectionHref('legal')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Legal</a>
              <a href={sectionHref('calculator')} onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">ROI Calculator</a>
              <Link href="/drones" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Drones</Link>
              <Link href="/bridge" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Bridge</Link>
              <Link href="/team" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Team</Link>
              <a href="https://energration.com/contact" target="_blank" rel="noreferrer" onClick={() => setMobileMenuOpen(false)} className="text-primary hover:text-primary/80 transition-colors border border-primary px-8 py-4 rounded mt-4">
                Contact Energration
              </a>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
