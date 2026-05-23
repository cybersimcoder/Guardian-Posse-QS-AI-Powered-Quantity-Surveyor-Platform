import { useState, useEffect } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';

export function Header() {
  const { scrollY } = useScroll();
  const backgroundColor = useTransform(
    scrollY,
    [0, 100],
    ['rgba(10, 10, 10, 0)', 'rgba(10, 10, 10, 0.8)']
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
    <motion.header 
      className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
      style={{ backgroundColor, borderBottom, backdropFilter }}
    >
      <div className="container mx-auto px-6 h-20 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div className="flex flex-col">
            <span className="font-bold text-lg leading-none tracking-tight">SGI</span>
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono">Delivery Centers</span>
          </div>
          <div className="h-8 w-px bg-border transform rotate-12" />
          <div className="flex flex-col">
            <span className="font-bold text-lg leading-none tracking-tight text-primary">AtomBeam</span>
            <span className="text-[10px] text-primary/70 uppercase tracking-widest font-mono">Data Compaction</span>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-8 text-sm font-mono uppercase tracking-wider text-muted-foreground">
          <a href="#visualizer" className="hover:text-primary transition-colors">Visualizer</a>
          <a href="#how-it-works" className="hover:text-primary transition-colors">Technology</a>
          <a href="#calculator" className="hover:text-primary transition-colors">ROI Calculator</a>
          <a href="https://smartgridintegrations.com/contact" target="_blank" rel="noreferrer" className="text-foreground hover:text-primary transition-colors border border-border px-4 py-2 rounded">
            Contact SGI
          </a>
        </nav>
      </div>
    </motion.header>
  );
}
