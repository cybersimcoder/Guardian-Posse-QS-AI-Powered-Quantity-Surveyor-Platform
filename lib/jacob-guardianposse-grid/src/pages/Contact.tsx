import { useState } from "react";
import { Link } from "wouter";
import { Header } from "@/components/Header";
import { API_BASE } from "@/lib/api";
import { CheckSquare, Square, Send, ArrowLeft, ShieldCheck } from "lucide-react";

const VERTICALS = [
  { id: "nuclear-dd",              label: "Nuclear Decommissioning (D&D)",    desc: "MARSSIM, ALARA, 10 CFR 50/73 compliance and project controls" },
  { id: "maritime",                label: "Maritime",                          desc: "Shipboard telemetry, IEC 60945, IMO MSC.428 cyber risk" },
  { id: "defense-dod",             label: "Defense / DoD",                     desc: "CMMC L2, CUI handling, DoD 5205.07, SAP posture" },
  { id: "grid-energy",             label: "Grid Energy & Utilities",           desc: "NERC CIP, IEC 62443, OT/ICS compliance and grid edge" },
  { id: "drones-uas",              label: "Drones & UAS",                      desc: "DO-178C, FAA Part 107, BVLOS chain attestation" },
  { id: "legal-ai",                label: "Legal AI",                          desc: "Verified Legal AI, ABA + NIST AI RMF + EU AI Act evidence" },
  { id: "cybersecurity",           label: "Cybersecurity",                     desc: "VeriGate, ZTA, ICS/OT network defense, threat chain" },
  { id: "engineering-automation",  label: "Engineering Automation",            desc: "AutoSpec — 263 regulated engineering calculators" },
  { id: "talent-intelligence",     label: "Talent Intelligence",               desc: "AI-sourced recruiting with BEM-calibrated multi-agent scoring" },
  { id: "ai-governance",           label: "AI Governance",                     desc: "PCM^RTOS, EU AI Act, NIST AI RMF, compliance chain" },
];

type Status = "idle" | "sending" | "sent" | "error";

export default function Contact() {
  const [name,      setName]      = useState("");
  const [email,     setEmail]     = useState("");
  const [selected,  setSelected]  = useState<Set<string>>(new Set());
  const [message,   setMessage]   = useState("");
  const [status,    setStatus]    = useState<Status>("idle");
  const [errText,   setErrText]   = useState("");

  function toggleVertical(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || selected.size === 0) return;
    setStatus("sending");
    setErrText("");

    const verticals = VERTICALS
      .filter(v => selected.has(v.id))
      .map(v => v.label);

    try {
      const res = await fetch(`${API_BASE}contact`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ name: name.trim(), email: email.trim(), verticals, message: message.trim() || undefined }),
      });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      setStatus("sent");
    } catch (err: any) {
      setErrText(err?.message ?? "Something went wrong — please email kojie@guardianposse.com directly.");
      setStatus("error");
    }
  }

  return (
    <>
      <Header />
      <main className="min-h-screen bg-background pt-24 pb-16">
        <div className="container mx-auto px-6 max-w-2xl">

          {/* Back link */}
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors mb-8">
            <ArrowLeft className="w-3 h-3" />
            Back to home
          </Link>

          {/* Header */}
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
              <ShieldCheck className="w-3 h-3 text-primary" />
              Guardian Posse™ VeriGate
            </div>
            <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-3 leading-tight">
              Let's talk.
            </h1>
            <p className="text-muted-foreground leading-relaxed">
              Tell us your name, email, and which verticals you're focused on — we'll get back to you personally.
            </p>
          </div>

          {status === "sent" ? (
            <div className="border border-primary/40 bg-primary/5 rounded-xl p-8 text-center">
              <ShieldCheck className="w-10 h-10 text-primary mx-auto mb-4" />
              <h2 className="text-xl font-bold text-foreground mb-2">Message received.</h2>
              <p className="text-sm text-muted-foreground mb-6">
                We'll be in touch at <span className="text-primary font-mono">{email}</span> shortly.
              </p>
              <Link href="/"
                className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-foreground hover:text-primary hover:border-primary transition-colors">
                <ArrowLeft className="w-3 h-3" />
                Back to home
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">

              {/* Name + Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
                    Name <span className="text-primary">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full bg-background border border-border rounded px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
                    Email <span className="text-primary">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@yourorg.com"
                    className="w-full bg-background border border-border rounded px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-colors"
                  />
                </div>
              </div>

              {/* Verticals */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Verticals of interest <span className="text-primary">*</span>
                  <span className="text-muted-foreground/50 normal-case ml-2">(select all that apply)</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {VERTICALS.map(v => {
                    const active = selected.has(v.id);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => toggleVertical(v.id)}
                        className={`text-left flex items-start gap-3 px-4 py-3 rounded border transition-colors ${
                          active
                            ? "border-primary bg-primary/8 text-foreground"
                            : "border-border bg-background text-muted-foreground hover:border-border/80 hover:text-foreground"
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">
                          {active
                            ? <CheckSquare className="w-4 h-4 text-primary" />
                            : <Square      className="w-4 h-4 text-muted-foreground/40" />
                          }
                        </div>
                        <div>
                          <div className="text-xs font-mono font-semibold uppercase tracking-wide leading-tight mb-0.5">
                            {v.label}
                          </div>
                          <div className="text-[13px] text-muted-foreground/70 leading-tight">
                            {v.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional message */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
                  Message
                  <span className="text-muted-foreground/50 normal-case ml-2">(optional)</span>
                </label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  placeholder="Anything you'd like us to know before we connect…"
                  className="w-full bg-background border border-border rounded px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-colors resize-none"
                />
              </div>

              {/* Error */}
              {status === "error" && (
                <p className="text-xs font-mono text-red-400 bg-red-400/10 border border-red-400/30 rounded px-3 py-2">
                  {errText}
                </p>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={status === "sending" || !name.trim() || !email.trim() || selected.size === 0}
                className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-6 py-3 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
                {status === "sending" ? "Sending…" : "Send message"}
              </button>

              <p className="text-[13px] text-muted-foreground/50 font-mono leading-relaxed">
                Your message goes directly to{" "}
                <a href="mailto:kojie@guardianposse.com" className="text-primary/70 hover:text-primary transition-colors">
                  kojie@guardianposse.com
                </a>
                . No marketing list. No third-party CRM.
              </p>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
