import { useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Shield, Lock, Activity, Eye, Zap, Database, Cpu, Terminal, Network, ShieldCheck, ChevronRight, Fingerprint, Monitor } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import heroBg from '../../attached_assets/generated_images/hero-bg.jpg';

export default function Home() {
  const { toast } = useToast();
  const { scrollYProgress } = useScroll();
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '50%']);

  const [formState, setFormState] = useState({
    name: '',
    email: '',
    os: 'windows',
    usesOllama: false,
    loading: false,
    success: false
  });

  const handleEarlyAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormState(prev => ({ ...prev, loading: true }));
    
    try {
      const res = await fetch('/api-server/api/lsoa/early-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formState.name,
          email: formState.email,
          os: formState.os,
          usesOllama: formState.usesOllama
        })
      });

      if (res.ok) {
        setFormState(prev => ({ ...prev, success: true, loading: false }));
        toast({
          title: "Access Granted",
          description: "You're on the list — we reach out before anyone else.",
          className: "bg-primary text-primary-foreground border-primary",
        });
      } else {
        throw new Error('Failed');
      }
    } catch (err) {
      setFormState(prev => ({ ...prev, loading: false }));
      toast({
        title: "Connection Failed",
        description: "Something went wrong — email hello@guardianposse.com directly.",
        variant: "destructive"
      });
    }
  };

  const modules = [
    {
      title: "Local AI Engine",
      icon: <Cpu className="w-5 h-5 text-primary" />,
      desc: "Ollama, LM Studio, GPT4All native integration. Cloud processing is opt-in only, never the default. Your data never leaves the chassis."
    },
    {
      title: "Microsoft 365 Sovereignty",
      icon: <Database className="w-5 h-5 text-secondary" />,
      desc: "Governs your work, not just your files. Complete interception of Outlook, Teams, SharePoint, OneDrive, and Calendar via Graph API."
    },
    {
      title: "Zapier Automation Relay",
      icon: <Zap className="w-5 h-5 text-primary" />,
      desc: "Natural language to Zap creation. Secure, monitored trigger and action bridges directly from your local environment to the cloud."
    },
    {
      title: "MCP Command Bridge",
      icon: <Terminal className="w-5 h-5 text-muted-foreground" />,
      desc: "Acts as both server and client. Autodiscovers tools via mDNS. Every destructive action requires explicit cryptographic confirmation."
    },
    {
      title: "Pi Network Scanner",
      icon: <Network className="w-5 h-5 text-primary" />,
      desc: "The Inside View. Monitors ARP presence, inside-facing ports, and subnet traffic. A radar sweep inside the hardened perimeter."
    },
    {
      title: "Local Machine Governance",
      icon: <Lock className="w-5 h-5 text-secondary" />,
      desc: "Complete oversight of filesystem, processes, clipboard, and scripts. Actions are cryptographically sealed before execution."
    },
    {
      title: "Sovereign Desktop Console",
      icon: <Monitor className="w-5 h-5 text-primary" />,
      desc: "A dedicated sidebar that lives alongside your work, showing every action step-by-step with raw transparency."
    },
    {
      title: "Attestation Chain",
      icon: <Activity className="w-5 h-5 text-muted-foreground" />,
      desc: "NIST SP 800-53 AU-compliant export. Every action pre-sealed into a SHA-256 linked chain for a legally defensible audit trail."
    },
    {
      title: "Platform Relay Bridge",
      icon: <Network className="w-5 h-5 text-primary" />,
      desc: "Syncs inside-view Pi scan back to the Cluster Control Center. Dormant until activated by an authorized administrator."
    },
    {
      title: "Agent Qualification Receipt",
      icon: <Fingerprint className="w-5 h-5 text-secondary" />,
      desc: "Self-proving posture. Verifies model provenance, tool catalog hash, and M365 scope on every launch. CRTA-signed."
    },
    {
      title: "Compliance Automation & Control",
      icon: <ShieldCheck className="w-5 h-5 text-primary" />,
      desc: "Cryptographic control gate on every agent action. CRTA-chained trigger → risk-scored gate → 5-hop evidence pipeline → multi-system reconciliation. Human approval required for risk ≥ 80. Every decision is audit-replayable."
    },
    {
      title: "Inside / Outside Posture",
      icon: <Eye className="w-5 h-5 text-secondary" />,
      desc: "Dual-perspective sovereignty. Cryptographically proves that what your network looks like internally matches what you've reported externally. Live divergence detection seals the gap between your inside view and your regulatory disclosures."
    }
  ];

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden selection:bg-primary/30 relative">
      <div className="grid-pattern fixed inset-0 opacity-50 pointer-events-none" />
      <div className="scanline fixed inset-0 pointer-events-none" />

      {/* Hero Section */}
      <section className="relative min-h-[90vh] flex flex-col justify-center px-6 md:px-12 lg:px-24 pt-20 border-b border-border/50 overflow-hidden">
        <motion.div 
          className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-20 mix-blend-screen"
          style={{ y, backgroundImage: `url(${heroBg})` }}
        />
        <motion.div 
          className="absolute inset-0 z-0 bg-gradient-to-b from-transparent to-background"
        />
        
        <div className="max-w-5xl relative z-10">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="flex items-center gap-4 mb-8"
          >
            <div className="h-1 w-12 bg-primary" />
            <span className="font-mono text-sm tracking-[0.2em] text-primary uppercase">Guardian Posse // LSOA Desktop Agent</span>
          </motion.div>
          
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="text-5xl md:text-7xl lg:text-8xl font-serif text-white leading-[1.1] tracking-tight mb-8"
          >
            Provable AI.<br />
            <span className="text-muted-foreground italic">Sealed</span> on your local machine.
          </motion.h1>

          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="text-lg md:text-xl text-muted-foreground max-w-2xl font-mono leading-relaxed mb-12"
          >
            Run local models. Connect critical infrastructure. Every action is cryptographically sealed before it executes. A legally defensible audit trail from the inside of your network out.
          </motion.p>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="flex flex-col sm:flex-row gap-6"
          >
            <Button size="lg" className="text-lg h-14 px-8 tech-glow" onClick={() => document.getElementById('early-access')?.scrollIntoView({ behavior: 'smooth' })}>
              Request Early Access
              <ChevronRight className="ml-2 w-5 h-5" />
            </Button>
            <Button size="lg" variant="outline" className="text-lg h-14 px-8" onClick={() => document.getElementById('invention')?.scrollIntoView({ behavior: 'smooth' })}>
              View The Architecture
            </Button>
          </motion.div>
        </div>

        {/* Decorative metrics */}
        <div className="absolute right-12 bottom-12 hidden lg:flex flex-col gap-2 text-right font-mono text-xs text-muted-foreground">
          <div className="flex justify-end items-center gap-2"><div className="w-2 h-2 rounded-full bg-primary animate-pulse"/> SYSTEM: ONLINE</div>
          <div>HASH: SHA-256 (NIST SP 800-53)</div>
          <div>ATTESTATION: ACTIVE</div>
        </div>
      </section>

      {/* The Core Invention */}
      <section id="invention" className="py-24 px-6 md:px-12 lg:px-24 relative z-10 bg-background/80 backdrop-blur-sm border-b border-border/50">
        <div className="max-w-6xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="font-mono text-secondary tracking-widest text-sm mb-4">THE CORE INVENTION</h2>
              <h3 className="text-4xl md:text-5xl font-serif text-white mb-6">Two-Perspective Security.</h3>
              <p className="text-muted-foreground font-mono text-sm leading-relaxed mb-6">
                A compromised Pi can look healthy from the outside while behaving abnormally on the LAN. By cross-referencing two distinct vantage points, we catch threats that neither view can detect alone.
              </p>
              <ul className="space-y-6 font-mono text-sm text-muted-foreground">
                <li className="flex items-start gap-4">
                  <div className="p-2 bg-primary/10 border border-primary/20 text-primary mt-1">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="text-white block mb-1">The Cloud Hub (Outside LAN)</strong>
                    Watches your Pi devices from the internet—monitoring external exposure and boundary integrity.
                  </div>
                </li>
                <li className="flex items-start gap-4">
                  <div className="p-2 bg-secondary/10 border border-secondary/20 text-secondary mt-1">
                    <Network className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="text-white block mb-1">The Desktop Agent (Inside LAN)</strong>
                    Sits on the same subnet as the Pis. Observes ARP presence, inside-facing ports, and subnet signals.
                  </div>
                </li>
              </ul>
            </motion.div>

            {/* Diagram visualization */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
              className="relative p-8 border border-border bg-card/50 aspect-square flex items-center justify-center tech-glow"
            >
              <div className="absolute inset-0 grid-pattern opacity-30" />
              <div className="relative w-full max-w-sm flex flex-col gap-8 z-10">
                <div className="p-4 border border-primary/30 bg-primary/5 flex items-center justify-between">
                  <span className="font-mono text-xs text-primary">CLOUD HUB</span>
                  <Eye className="w-4 h-4 text-primary" />
                </div>
                <div className="h-16 flex justify-center items-center opacity-50">
                  <div className="w-px h-full bg-gradient-to-b from-primary to-secondary" />
                </div>
                <div className="p-4 border border-border bg-background flex items-center justify-between shadow-2xl">
                  <span className="font-mono text-xs text-white">RASPBERRY PI INFRA</span>
                  <ShieldCheck className="w-4 h-4 text-white" />
                </div>
                <div className="h-16 flex justify-center items-center opacity-50">
                  <div className="w-px h-full bg-gradient-to-t from-secondary to-border" />
                </div>
                <div className="p-4 border border-secondary/30 bg-secondary/5 flex items-center justify-between">
                  <span className="font-mono text-xs text-secondary">DESKTOP AGENT</span>
                  <Terminal className="w-4 h-4 text-secondary" />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Capability Modules */}
      <section className="py-24 px-6 md:px-12 lg:px-24 relative z-10 bg-card border-b border-border/50">
        <div className="max-w-6xl mx-auto">
          <div className="mb-16">
            <h2 className="font-mono text-primary tracking-widest text-sm mb-4">CAPABILITIES</h2>
            <h3 className="text-3xl md:text-5xl font-serif text-white">Ten pillars of sovereignty.</h3>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {modules.map((mod, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.05 }}
              >
                <Card className="h-full bg-background/50 hover:bg-background transition-colors border-border/50 hover:border-primary/50 group">
                  <CardHeader>
                    <div className="mb-4 p-3 bg-muted/50 w-fit border border-border group-hover:border-primary/30 transition-colors">
                      {mod.icon}
                    </div>
                    <CardTitle className="text-lg">{mod.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="font-mono text-xs leading-relaxed text-muted-foreground group-hover:text-muted-foreground/80">
                      {mod.desc}
                    </CardDescription>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Tables Section */}
      <section className="py-24 px-6 md:px-12 lg:px-24 relative z-10 bg-background">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-5 gap-12">
          
          <div className="lg:col-span-3">
            <h3 className="font-mono text-sm text-primary tracking-widest mb-8">LOCAL MODEL RUNTIMES</h3>
            <div className="border border-border bg-card/30 overflow-x-auto">
              <table className="w-full text-left font-mono text-sm">
                <thead>
                  <tr className="border-b border-border text-muted-foreground bg-muted/30">
                    <th className="py-4 px-6 font-medium">RUNTIME</th>
                    <th className="py-4 px-6 font-medium">PLATFORM</th>
                    <th className="py-4 px-6 font-medium">MODELS</th>
                    <th className="py-4 px-6 font-medium text-right">STATUS</th>
                  </tr>
                </thead>
                <tbody className="text-white divide-y divide-border">
                  <tr className="hover:bg-muted/20 transition-colors">
                    <td className="py-4 px-6">Ollama</td>
                    <td className="py-4 px-6 text-muted-foreground">Win/Mac/Linux</td>
                    <td className="py-4 px-6">Llama 3.1, Mistral, Phi-3</td>
                    <td className="py-4 px-6 text-right text-primary">Supported</td>
                  </tr>
                  <tr className="hover:bg-muted/20 transition-colors">
                    <td className="py-4 px-6">LM Studio</td>
                    <td className="py-4 px-6 text-muted-foreground">Win/Mac</td>
                    <td className="py-4 px-6">Any GGUF</td>
                    <td className="py-4 px-6 text-right text-primary">Supported</td>
                  </tr>
                  <tr className="hover:bg-muted/20 transition-colors">
                    <td className="py-4 px-6">GPT4All</td>
                    <td className="py-4 px-6 text-muted-foreground">Win/Mac/Linux</td>
                    <td className="py-4 px-6">Local GGUF</td>
                    <td className="py-4 px-6 text-right text-primary">Supported</td>
                  </tr>
                  <tr className="hover:bg-muted/20 transition-colors opacity-60">
                    <td className="py-4 px-6">Cloud Fallback</td>
                    <td className="py-4 px-6 text-muted-foreground">All</td>
                    <td className="py-4 px-6">GPT-4o, Claude 3.5</td>
                    <td className="py-4 px-6 text-right text-secondary">Opt-in only</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-mono text-sm text-secondary tracking-widest mb-8">INVENTION REGISTRY</h3>
            <div className="border border-border p-6 bg-card/30 flex flex-col gap-4 font-mono text-sm">
              <div className="flex justify-between border-b border-border/50 pb-2">
                <span className="text-muted-foreground">FILING ID</span>
                <span className="text-white">GP-NP-134</span>
              </div>
              <div className="flex justify-between border-b border-border/50 pb-2">
                <span className="text-muted-foreground">CLAIMS</span>
                <span className="text-white">GP-#2250 / #2259</span>
              </div>
              <div className="flex justify-between border-b border-border/50 pb-2">
                <span className="text-muted-foreground">DATE</span>
                <span className="text-white">2026-08-15</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">STATUS</span>
                <span className="text-secondary animate-pulse">Preparing</span>
              </div>
            </div>
          </div>
          
        </div>
      </section>

      {/* Early Access Form */}
      <section id="early-access" className="py-32 px-6 md:px-12 lg:px-24 relative z-10 border-t border-border/50 bg-[radial-gradient(ellipse_at_bottom,rgba(0,200,150,0.05)_0%,transparent_60%)]">
        <div className="max-w-2xl mx-auto border border-primary/20 bg-card p-8 md:p-12 shadow-2xl shadow-primary/5 tech-glow">
          <div className="mb-10 text-center">
            <Shield className="w-8 h-8 text-primary mx-auto mb-6" />
            <h2 className="text-3xl font-serif text-white mb-3">Field Deployment Candidacy</h2>
            <p className="text-muted-foreground font-mono text-xs tracking-wide uppercase">Request binary access for local evaluation</p>
          </div>

          {formState.success ? (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-12 border border-primary/30 bg-primary/5"
            >
              <ShieldCheck className="w-12 h-12 text-primary mx-auto mb-4" />
              <h3 className="text-xl text-primary font-mono mb-2 uppercase">You're on the list</h3>
              <p className="text-muted-foreground text-sm font-mono">We will reach out before anyone else.</p>
            </motion.div>
          ) : (
            <form onSubmit={handleEarlyAccessSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="name">Clearance Name</Label>
                <Input 
                  id="name" 
                  required 
                  placeholder="e.g. A. Turing"
                  value={formState.name}
                  onChange={(e) => setFormState(prev => ({ ...prev, name: e.target.value }))}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Official Communication Channel (Email)</Label>
                <Input 
                  id="email" 
                  type="email" 
                  required 
                  placeholder="turing@b-park.gov"
                  value={formState.email}
                  onChange={(e) => setFormState(prev => ({ ...prev, email: e.target.value }))}
                />
              </div>

              <div className="space-y-2">
                <Label>Target Architecture</Label>
                <Select value={formState.os} onValueChange={(val) => setFormState(prev => ({ ...prev, os: val }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select Architecture" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="windows">Windows (x64 / ARM64)</SelectItem>
                    <SelectItem value="macos">macOS (Apple Silicon)</SelectItem>
                    <SelectItem value="linux">Linux (Debian / RHEL)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center space-x-3 border border-border p-4 bg-background/50">
                <Checkbox 
                  id="ollama" 
                  checked={formState.usesOllama}
                  onCheckedChange={(checked) => setFormState(prev => ({ ...prev, usesOllama: checked === true }))}
                />
                <Label htmlFor="ollama" className="cursor-pointer normal-case text-xs tracking-normal">
                  I plan to use local models via Ollama
                </Label>
              </div>

              <Button type="submit" disabled={formState.loading} className="w-full h-12 text-md mt-4">
                {formState.loading ? 'INITIATING HANDSHAKE...' : 'REQUEST PROTOCOL BINARY'}
              </Button>
            </form>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 border-t border-border bg-background text-center">
        <p className="font-mono text-xs text-muted-foreground uppercase tracking-widest">
          Guardian Posse © 2026 // Sovereign Desktop Agent // F-CUI COMPLIANT
        </p>
      </footer>
    </div>
  );
}