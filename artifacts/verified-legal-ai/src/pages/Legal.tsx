import { useEffect, useState } from "react";
import { useSearch } from "wouter";
import { Lock, Scale, Cookie, FileText, Shield, Globe, Database, Server } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const PLATFORM = "Verified Legal AI";
const OPERATOR = "Guardian Posse, LLC";
const CONTACT = "contact@kojie.works";

const TABS = [
  { id: "privacy", label: "Privacy Policy", icon: <Lock className="w-3.5 h-3.5" /> },
  { id: "terms", label: "Terms of Service", icon: <Scale className="w-3.5 h-3.5" /> },
  { id: "cookies", label: "Cookies & Storage", icon: <Cookie className="w-3.5 h-3.5" /> },
] as const;

type TabId = (typeof TABS)[number]["id"];

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm leading-relaxed text-muted-foreground mb-3">{children}</p>;
}

function H({ children }: { children: React.ReactNode }) {
  return <strong className="text-foreground font-medium">{children}</strong>;
}

function Ul({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc pl-5 space-y-1.5 mb-3">
      {items.map((it, i) => (
        <li key={i} className="text-sm leading-relaxed text-muted-foreground">{it}</li>
      ))}
    </ul>
  );
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-primary">{icon}</span>
        <h2 className="text-base font-semibold text-foreground tracking-tight">{title}</h2>
      </div>
      {children}
    </section>
  );
}

const UPDATED = "May 2026";

function PrivacyPolicy() {
  return (
    <div>
      <P>
        This Privacy Policy explains how <H>{OPERATOR}</H> ("we", "us") handles information processed through {PLATFORM},
        an interactive demonstration of a multi-agent verification methodology for legal questions. Our contact for data
        matters is <H>{CONTACT}</H>. This platform operates under the laws of the <H>State of Kansas</H>. {PLATFORM} is a
        technology demonstration; it is not a law firm, does not form an attorney–client relationship, and its output is
        not legal advice.
      </P>
      <Section title="1. What We Collect" icon={<Database className="w-4 h-4" />}>
        <Ul
          items={[
            <><H>Account data.</H> When you sign in to the demo workspace, our authentication provider (Clerk) processes your email address and, for social sign-in, the basic profile fields returned by your chosen provider.</>,
            <><H>Demo inputs.</H> The legal questions and jurisdiction context you submit to the verification engine. Do not submit confidential, privileged, or personally sensitive matter — this is a public demonstration environment.</>,
            <><H>Operational data.</H> Standard request metadata (timestamps, coarse usage counts, error logs) used to keep the service running and to enforce rate limits.</>,
          ]}
        />
      </Section>
      <Section title="2. How Your Questions Are Processed" icon={<Server className="w-4 h-4" />}>
        <P>
          When you run a verification, your question is sent to a large language model (Google Gemini, accessed through a
          Replit-managed integration proxy) to produce a draft and a verification analysis. Where the live model is
          unavailable, a curated example response is returned instead so the demonstration remains functional. We do not
          use your submitted questions to train models.
        </P>
      </Section>
      <Section title="3. Legal Basis & Retention" icon={<FileText className="w-4 h-4" />}>
        <P>
          We process account data to provide access you requested and operational data for our legitimate interest in
          running a secure service. Demo inputs are retained only as long as needed to return a result and to investigate
          abuse; they are not part of any client engagement and carry no regulatory retention obligation.
        </P>
      </Section>
      <Section title="4. Your Rights" icon={<Shield className="w-4 h-4" />}>
        <P>
          You may request access to, correction of, or deletion of the personal data we hold about you by writing to{" "}
          <H>{CONTACT}</H>. You can delete your demo account at any time through the sign-out / account controls, which
          removes the associated authentication record.
        </P>
      </Section>
      <Section title="5. Sub-processors" icon={<Globe className="w-4 h-4" />}>
        <Ul
          items={[
            <><H>Clerk</H> — authentication and session management.</>,
            <><H>Google Gemini (via Replit AI Integrations)</H> — language-model inference for the verification engine.</>,
            <><H>Replit</H> — application hosting and infrastructure.</>,
          ]}
        />
      </Section>
    </div>
  );
}

function TermsOfService() {
  return (
    <div>
      <P>
        By accessing or using {PLATFORM} ("the Platform"), you agree to these Terms of Service. The Platform is operated
        by <H>{OPERATOR}</H> and is governed by the laws of the <H>State of Kansas</H>, without regard to conflict-of-law
        principles. Any dispute arising from use of the Platform is subject to the exclusive jurisdiction of the courts of{" "}
        <H>Wyandotte County, Kansas</H>.
      </P>
      <Section title="1. Not Legal Advice" icon={<Scale className="w-4 h-4" />}>
        <P>
          {PLATFORM} is a demonstration of an AI verification methodology. It does <H>not</H> provide legal advice, does
          not create an attorney–client relationship, and is not a substitute for a licensed attorney. Outputs — including
          any citations, confidence scores, or "verified" answers — are illustrative and may be incomplete or inaccurate.
          Do not rely on them for any actual legal decision. Always consult a qualified attorney licensed in the relevant
          jurisdiction.
        </P>
      </Section>
      <Section title="2. Acceptable Use" icon={<FileText className="w-4 h-4" />}>
        <Ul
          items={[
            "Do not submit confidential, privileged, export-controlled, or personally sensitive information.",
            "Do not use the Platform to generate content that is unlawful, harassing, or infringing.",
            "Do not attempt to overwhelm, reverse-engineer, or circumvent the rate limits or authentication of the service.",
            "Do not represent the Platform's output as the advice of a licensed attorney.",
          ]}
        />
      </Section>
      <Section title="3. Accounts" icon={<Lock className="w-4 h-4" />}>
        <P>
          Access to the interactive verification workspace requires an account. You are responsible for activity under
          your account and for keeping your sign-in credentials secure. We may suspend access for conduct that violates
          these Terms.
        </P>
      </Section>
      <Section title="4. Disclaimers & Limitation of Liability" icon={<Shield className="w-4 h-4" />}>
        <P>
          The Platform is provided "as is" and "as available", without warranties of any kind, express or implied,
          including accuracy, fitness for a particular purpose, or non-infringement. To the maximum extent permitted by
          law, {OPERATOR} is not liable for any indirect, incidental, or consequential damages, or for any decision made in
          reliance on Platform output.
        </P>
      </Section>
      <Section title="5. Changes" icon={<Globe className="w-4 h-4" />}>
        <P>
          We may update these Terms from time to time. Continued use after an update constitutes acceptance of the revised
          Terms.
        </P>
      </Section>
    </div>
  );
}

function CookiePolicy() {
  return (
    <div>
      <P>
        This Cookie & Storage Policy explains the small amount of browser storage {PLATFORM} relies on. We do not run
        advertising trackers or third-party analytics pixels on this Platform.
      </P>
      <Section title="1. Authentication Cookies" icon={<Cookie className="w-4 h-4" />}>
        <P>
          Our authentication provider (Clerk) sets <H>strictly necessary</H> cookies to keep you signed in to the demo
          workspace and to protect against cross-site request forgery. These are required for the sign-in feature to work
          and cannot be disabled while using authenticated areas. Signing out and clearing site data removes them.
        </P>
      </Section>
      <Section title="2. Local Storage" icon={<Database className="w-4 h-4" />}>
        <P>
          The interface may keep small, non-identifying preferences (such as your last-used jurisdiction or a layout
          setting) in your browser's local storage so the demo feels continuous between visits. This data never leaves
          your device unless you submit a verification.
        </P>
      </Section>
      <Section title="3. No Tracking / GPC" icon={<Shield className="w-4 h-4" />}>
        <P>
          We do not sell or share personal information and we do not deploy cross-site advertising trackers. We honor the
          Global Privacy Control (GPC) signal as a do-not-share preference. For questions, contact <H>{CONTACT}</H>.
        </P>
      </Section>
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

  const body = { privacy: <PrivacyPolicy />, terms: <TermsOfService />, cookies: <CookiePolicy /> }[tab];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        <div className="container mx-auto px-4 md:px-8 py-12 max-w-3xl">
          <div className="mb-8">
            <p className="text-xs font-mono uppercase tracking-wider text-primary mb-2">Legal &amp; Compliance</p>
            <h1 className="text-2xl md:text-3xl font-serif font-bold text-foreground tracking-tight">
              Policies for {PLATFORM}
            </h1>
            <p className="text-sm text-muted-foreground mt-2">Last updated {UPDATED} · {OPERATOR}</p>
          </div>

          <div className="flex flex-wrap gap-2 mb-8 border-b border-border pb-4">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                data-testid={`tab-${t.id}`}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === t.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          <article>{body}</article>
        </div>
      </main>
      <Footer />
    </div>
  );
}
