import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearch } from "wouter";
import { Lock, Scale, Cookie, FileText, Shield, Globe, Database, Server } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Reveal from "@/components/Reveal";

const PLATFORM = "Verified Legal AI";
const OPERATOR = "Guardian Posse, LLC";
const CONTACT = "kojie@kojie.works";

const TABS = [
  { id: "privacy", label: "Privacy Policy", icon: <Lock className="w-3.5 h-3.5" /> },
  { id: "terms", label: "Terms of Service", icon: <Scale className="w-3.5 h-3.5" /> },
  { id: "cookies", label: "Cookies & Storage", icon: <Cookie className="w-3.5 h-3.5" /> },
] as const;

type TabId = (typeof TABS)[number]["id"];

const TAB_META: Record<TabId, { icon: React.ReactNode; blurb: string }> = {
  privacy: {
    icon: <Lock className="w-5 h-5" />,
    blurb: "How information flows through the demonstration — and what never leaves your device.",
  },
  terms: {
    icon: <Scale className="w-5 h-5" />,
    blurb: "The agreement that governs use of the Platform, and the limits of what its output is.",
  },
  cookies: {
    icon: <Cookie className="w-5 h-5" />,
    blurb: "The small amount of browser storage we rely on — and the trackers we deliberately don't.",
  },
};

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm leading-relaxed text-muted-foreground mb-3">{children}</p>;
}

function H({ children }: { children: React.ReactNode }) {
  return <strong className="text-foreground font-medium">{children}</strong>;
}

function Ul({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="space-y-2 mb-3">
      {items.map((it, i) => (
        <li key={i} className="relative pl-5 text-sm leading-relaxed text-muted-foreground">
          <span className="absolute left-0 top-2 h-1.5 w-1.5 rounded-full bg-primary/50" />
          {it}
        </li>
      ))}
    </ul>
  );
}

function Section({ title, icon, index = 0, children }: { title: string; icon: React.ReactNode; index?: number; children: React.ReactNode }) {
  return (
    <Reveal delay={Math.min(index, 6) * 70}>
      <section className="card-lift group mb-4 rounded-lg border border-card-border bg-card/70 backdrop-blur-sm p-5 md:p-6 shadow-sm hover:shadow-md hover:border-primary/30">
        <div className="flex items-center gap-3 mb-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/[0.07] text-primary ring-1 ring-primary/10 transition-colors group-hover:bg-primary/[0.12]">
            {icon}
          </span>
          <h2 className="text-base font-semibold text-foreground tracking-tight">{title}</h2>
        </div>
        <div className="pl-0 md:pl-12">{children}</div>
      </section>
    </Reveal>
  );
}

const UPDATED = "18 July 2026";

function PrivacyPolicy() {
  return (
    <div>
      <Reveal>
        <P>
          This Privacy Policy explains how <H>{OPERATOR}</H> ("we", "us") handles information processed through {PLATFORM},
          an interactive demonstration of a multi-agent verification methodology for legal questions. Our contact for data
          matters is <H>{CONTACT}</H>. This platform operates under the laws of the <H>State of Kansas</H>. {PLATFORM} is a
          technology demonstration; it is not a law firm, does not form an attorney–client relationship, and its output is
          not legal advice.
        </P>
      </Reveal>
      <Section index={0} title="1. What We Collect" icon={<Database className="w-4 h-4" />}>
        <Ul
          items={[
            <><H>Account data.</H> When you sign in to the demo workspace, our authentication provider (Clerk) processes your email address and, for social sign-in, the basic profile fields returned by your chosen provider.</>,
            <><H>Demo inputs.</H> The legal questions and jurisdiction context you submit to the verification engine. Do not submit confidential, privileged, or personally sensitive matter — this is a public demonstration environment.</>,
            <><H>Operational data.</H> Standard request metadata (timestamps, coarse usage counts, error logs) used to keep the service running and to enforce rate limits.</>,
          ]}
        />
      </Section>
      <Section index={1} title="2. How Your Questions Are Processed" icon={<Server className="w-4 h-4" />}>
        <P>
          When you run a verification, your question is sent to a large language model (Google Gemini, accessed through a
          Replit-managed integration proxy) to produce a draft and a verification analysis. Where the live model is
          unavailable, a curated example response is returned instead so the demonstration remains functional. We do not
          use your submitted questions to train models.
        </P>
        <P>
          <H>NeurPac × Nucleus C2 pipeline.</H> The platform also operates a live Command &amp; Control telemetry pipeline
          (Nucleus PCM-I through XII) for the DARPA NEURPAC-DEFEND demonstration. This pipeline processes streaming
          C2 telemetry frames in real time, applying Persistent Cognitive Memory wear tracking, KWW phase-coherence
          gating, CRTA (Cryptographic Round-Trip Attestation) HMAC-SHA256 tagging, and VeriGate verification — all
          server-side, in under 1 ms per frame. No personally identifiable information is present in or derivable
          from these telemetry frames; they contain only sensor identifiers, coordinates, threat scores, and link
          parameters associated with the demonstration dataset.
        </P>
      </Section>
      <Section index={2} title="3. Legal Basis & Retention" icon={<FileText className="w-4 h-4" />}>
        <P>
          We process account data to provide access you requested and operational data for our legitimate interest in
          running a secure service. Demo inputs are retained only as long as needed to return a result and to investigate
          abuse; they are not part of any client engagement and carry no regulatory retention obligation.
        </P>
      </Section>
      <Section index={3} title="4. Your Rights" icon={<Shield className="w-4 h-4" />}>
        <P>
          You may request access to, correction of, or deletion of the personal data we hold about you by writing to{" "}
          <H>{CONTACT}</H>. You can delete your demo account at any time through the sign-out / account controls, which
          removes the associated authentication record.
        </P>
      </Section>
      <Section index={4} title="5. Sub-processors" icon={<Globe className="w-4 h-4" />}>
        <Ul
          items={[
            <><H>Clerk</H> — authentication and session management.</>,
            <><H>Google Gemini (via Replit AI Integrations)</H> — language-model inference for the verification engine.</>,
            <><H>Replit</H> — application hosting and infrastructure.</>,
            <><H>TobenLink / sdk.toben.io</H> — Nucleus PCM codebook encode/decode for the DARPA C2 pipeline demonstration. Only sensor telemetry frames (no PII) are transmitted to this endpoint.</>,
          ]}
        />
      </Section>
    </div>
  );
}

function TermsOfService() {
  return (
    <div>
      <Reveal>
        <P>
          By accessing or using {PLATFORM} ("the Platform"), you agree to these Terms of Service. The Platform is operated
          by <H>{OPERATOR}</H> and is governed by the laws of the <H>State of Kansas</H>, without regard to conflict-of-law
          principles. Any dispute arising from use of the Platform is subject to the exclusive jurisdiction of the courts of{" "}
          <H>Wyandotte County, Kansas</H>.
        </P>
      </Reveal>
      <Section index={0} title="1. Not Legal Advice" icon={<Scale className="w-4 h-4" />}>
        <P>
          {PLATFORM} is a demonstration of an AI verification methodology. It does <H>not</H> provide legal advice, does
          not create an attorney–client relationship, and is not a substitute for a licensed attorney. Outputs — including
          any citations, confidence scores, or "verified" answers — are illustrative and may be incomplete or inaccurate.
          Do not rely on them for any actual legal decision. Always consult a qualified attorney licensed in the relevant
          jurisdiction.
        </P>
      </Section>
      <Section index={1} title="2. Acceptable Use" icon={<FileText className="w-4 h-4" />}>
        <Ul
          items={[
            "Do not submit confidential, privileged, export-controlled, or personally sensitive information.",
            "Do not use the Platform to generate content that is unlawful, harassing, or infringing.",
            "Do not attempt to overwhelm, reverse-engineer, or circumvent the rate limits or authentication of the service.",
            "Do not represent the Platform's output as the advice of a licensed attorney.",
            <>Do not use the NeurPac × Nucleus C2 telemetry pipeline (PCM-I through XII, CRTA chain, VeriGate gate) for any purpose other than authorized demonstration and evaluation under <H>DARPA HR001125S0013 (NEURPAC-DEFEND)</H>. This pipeline is a live production capability; misuse or unauthorized load generation is prohibited.</>,
          ]}
        />
      </Section>
      <Section index={2} title="3. Accounts" icon={<Lock className="w-4 h-4" />}>
        <P>
          Access to the interactive verification workspace requires an account. You are responsible for activity under
          your account and for keeping your sign-in credentials secure. We may suspend access for conduct that violates
          these Terms.
        </P>
      </Section>
      <Section index={3} title="4. Disclaimers & Limitation of Liability" icon={<Shield className="w-4 h-4" />}>
        <P>
          The Platform is provided "as is" and "as available", without warranties of any kind, express or implied,
          including accuracy, fitness for a particular purpose, or non-infringement. To the maximum extent permitted by
          law, {OPERATOR} is not liable for any indirect, incidental, or consequential damages, or for any decision made in
          reliance on Platform output.
        </P>
      </Section>
      <Section index={4} title="5. Changes" icon={<Globe className="w-4 h-4" />}>
        <P>
          We may update these Terms from time to time. Continued use after an update constitutes acceptance of the revised
          Terms.
        </P>
      </Section>
      <Section index={5} title="6. Third-Party Technology References — AtomBeam / NeurPac" icon={<Server className="w-4 h-4" />}>
        <P>
          AtomBeam's <H>NeurPac</H> codec is referenced throughout this platform and its sibling codebases as a representative example
          of a high-performance neural codec that Guardian Posse's <H>Nucleus PCM</H> governance layer is designed to operate alongside.
          These references are descriptive and architectural — they do not imply a license, partnership, or endorsement by AtomBeam.
        </P>
        <Ul
          items={[
            <>No AtomBeam proprietary source code, SDK, trained model weights, codebook data, or any other AtomBeam intellectual property is present in, bundled with, or executed by the {PLATFORM} codebase. All Guardian Posse repositories contain exclusively Guardian Posse-authored code.</>,
            <>Testbeds and demonstrations that reference NeurPac run with a Guardian Posse surrogate codec. Where integration with the real NeurPac SDK is intended, it is explicitly marked <H>STATUS: AWAITING ATOMBEAM SDK</H> and a surrogate codec handles all live processing.</>,
            <>"NeurPac" and "AtomBeam" are trademarks and intellectual property of AtomBeam, Inc. Guardian Posse, LLC holds no sublicense to AtomBeam technology and makes no claim of ownership over any AtomBeam IP.</>,
            <>When this platform displays the compound label <H>NeurPac × Nucleus</H>, it denotes the conceptual pairing of AtomBeam's codec (as a future integration target) with Guardian Posse's Nucleus governance and attestation layer — not a claim that the AtomBeam codec is currently present or executing.</>,
          ]}
        />
      </Section>
    </div>
  );
}

function CookiePolicy() {
  return (
    <div>
      <Reveal>
        <P>
          This Cookie & Storage Policy explains the small amount of browser storage {PLATFORM} relies on. We do not run
          advertising trackers or third-party analytics pixels on this Platform.
        </P>
      </Reveal>
      <Section index={0} title="1. Authentication Cookies" icon={<Cookie className="w-4 h-4" />}>
        <P>
          Our authentication provider (Clerk) sets <H>strictly necessary</H> cookies to keep you signed in to the demo
          workspace and to protect against cross-site request forgery. These are required for the sign-in feature to work
          and cannot be disabled while using authenticated areas. Signing out and clearing site data removes them.
        </P>
      </Section>
      <Section index={1} title="2. Local Storage" icon={<Database className="w-4 h-4" />}>
        <P>
          The interface may keep small, non-identifying preferences (such as your last-used jurisdiction or a layout
          setting) in your browser's local storage so the demo feels continuous between visits. This data never leaves
          your device unless you submit a verification.
        </P>
      </Section>
      <Section index={2} title="3. No Tracking / GPC" icon={<Shield className="w-4 h-4" />}>
        <P>
          We do not sell or share personal information and we do not deploy cross-site advertising trackers. We honor the
          Global Privacy Control (GPC) signal as a do-not-share preference. For questions, contact <H>{CONTACT}</H>.
        </P>
      </Section>
    </div>
  );
}

function TabBar({ tab, onSelect }: { tab: TabId; onSelect: (t: TabId) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; top: number; width: number; height: number }>({ left: 0, top: 0, width: 0, height: 0 });

  const measure = () => {
    const el = btnRefs.current[tab];
    const container = containerRef.current;
    if (el && container) {
      const cRect = container.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      setIndicator({ left: r.left - cRect.left, top: r.top - cRect.top, width: r.width, height: r.height });
    }
  };

  useLayoutEffect(measure, [tab]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label="Policy documents"
      className="relative inline-flex flex-wrap gap-1 rounded-lg border border-border bg-card/60 backdrop-blur p-1 shadow-sm"
    >
      <span
        aria-hidden
        className="absolute rounded-md bg-primary shadow-sm transition-all duration-300 ease-out motion-reduce:transition-none"
        style={{ left: indicator.left, top: indicator.top, width: indicator.width, height: indicator.height }}
      />
      {TABS.map((t) => {
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            ref={(el) => { btnRefs.current[t.id] = el; }}
            onClick={() => onSelect(t.id)}
            role="tab"
            aria-selected={active}
            aria-controls={`panel-${t.id}`}
            id={`tab-${t.id}`}
            data-testid={`tab-${t.id}`}
            className={`relative z-10 inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background ${
              active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export default function Legal() {
  const search = useSearch();
  const initial = (new URLSearchParams(search).get("tab") as TabId) || "privacy";
  const [tab, setTab] = useState<TabId>(TABS.some((t) => t.id === initial) ? initial : "privacy");

  useEffect(() => {
    const t = new URLSearchParams(search).get("tab") as TabId;
    if (t && TABS.some((x) => x.id === t)) setTab(t);
  }, [search]);

  const selectTab = (t: TabId) => {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState({}, "", url.toString());
  };

  const body = { privacy: <PrivacyPolicy />, terms: <TermsOfService />, cookies: <CookiePolicy /> }[tab];
  const meta = TAB_META[tab];

  return (
    <div className="min-h-screen flex flex-col bg-background selection:bg-primary selection:text-primary-foreground">
      <Header />
      <main className="flex-1">
        {/* Header band — ambient depth that echoes the home hero */}
        <section className="relative overflow-hidden border-b border-border">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(hsl(var(--muted-foreground)/0.08)_1px,transparent_1px)] [background-size:24px_24px] opacity-60" />
          <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
            <div className="glow-blob animate-drift absolute -top-28 -left-20 w-[420px] h-[420px] bg-primary/10" />
            <div className="glow-blob animate-float-slow absolute -top-10 right-0 w-[360px] h-[360px] bg-accent/10" />
          </div>

          <div className="container mx-auto px-4 md:px-8 py-14 md:py-20 max-w-3xl">
            <Reveal>
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/70 backdrop-blur px-3 py-1 text-xs font-mono uppercase tracking-wider text-primary shadow-sm mb-5">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 animate-ping" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
                </span>
                Legal &amp; Compliance
              </div>
            </Reveal>
            <Reveal delay={80}>
              <h1 className="text-3xl md:text-5xl font-serif font-medium text-foreground tracking-tight leading-[1.1]">
                Policies for <span className="text-sheen">{PLATFORM}</span>
              </h1>
            </Reveal>
            <Reveal delay={160}>
              <p className="text-sm text-muted-foreground mt-3">Last updated {UPDATED} · {OPERATOR}</p>
            </Reveal>

            <Reveal delay={240}>
              <div className="mt-8">
                <TabBar tab={tab} onSelect={selectTab} />
              </div>
            </Reveal>
          </div>
        </section>

        <div className="container mx-auto px-4 md:px-8 py-12 max-w-3xl">
          {/* Active-policy intro chip — gives each tab a distinct, animated identity */}
          <Reveal key={`meta-${tab}`}>
            <div className="flex items-start gap-3 mb-8">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/[0.07] text-primary ring-1 ring-primary/10">
                {meta.icon}
              </span>
              <p className="text-sm md:text-base text-muted-foreground leading-relaxed pt-1.5 max-w-xl">
                {meta.blurb}
              </p>
            </div>
          </Reveal>

          {/* key={tab} remounts the article so each Reveal re-animates on tab change */}
          <article key={tab} id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>{body}</article>
        </div>
      </main>
      <Footer />
    </div>
  );
}
