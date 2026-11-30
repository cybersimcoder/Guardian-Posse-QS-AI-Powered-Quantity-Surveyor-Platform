import { useState } from "react";
import { Link } from "wouter";
import { Shield, Lock, Eye, FileText, AlertTriangle, CheckCircle2, Globe, Cpu, Database, Scale, Zap, Server, Users, Cookie, Mail, Briefcase } from "lucide-react";
import { TalentScoutLogo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SdvosbBadge } from "@/components/SdvosbBadge";

type Tab = "privacy" | "terms" | "cookies" | "candidate-rights";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "privacy", label: "Privacy Policy", icon: <Lock className="w-3.5 h-3.5" /> },
  { id: "terms", label: "Terms of Service", icon: <Scale className="w-3.5 h-3.5" /> },
  { id: "cookies", label: "Cookies & Storage", icon: <Cookie className="w-3.5 h-3.5" /> },
  { id: "candidate-rights", label: "Candidate Rights", icon: <Users className="w-3.5 h-3.5" /> },
];

const EFFECTIVE_DATE = "4 August 2026";
const VERSION = "v1.4.0";
const COMPANY = "Guardian Posse, LLC";
const PRODUCT = "Talent Scout";
const PLATFORM = "Kojie.works";
const CONTACT = "kojie@guardianposse.com";

function Highlight({ children }: { children: React.ReactNode }) {
  return <span className="text-foreground font-medium">{children}</span>;
}

function KeyPoint({ type, children }: { type: "green" | "yellow" | "orange" | "blue"; children: React.ReactNode }) {
  const styles = {
    green: "bg-primary/5 border-primary/20 text-primary",
    yellow: "bg-yellow-500/5 border-yellow-500/20 text-yellow-400",
    orange: "bg-orange-500/5 border-orange-500/20 text-orange-400",
    blue: "bg-cyan-500/5 border-cyan-500/20 text-cyan-400",
  };
  const icons = {
    green: <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />,
    yellow: <Eye className="w-4 h-4 shrink-0 mt-0.5" />,
    orange: <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />,
    blue: <Zap className="w-4 h-4 shrink-0 mt-0.5" />,
  };
  return (
    <div className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${styles[type]}`}>
      {icons[type]}
      <span className="leading-relaxed opacity-90">{children}</span>
    </div>
  );
}

function SectionBlock({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 border-b border-border/40 pb-3">
        <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary">{icon}</div>
        <h2 className="text-base font-bold text-foreground tracking-wide">{title}</h2>
      </div>
      <div className="text-sm text-muted-foreground leading-relaxed space-y-3">{children}</div>
    </div>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="leading-7">{children}</p>;
}

function Ul({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="space-y-2 list-none pl-0">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2 leading-7">
          <span className="text-primary mt-2 shrink-0">▸</span>
          <span>{it}</span>
        </li>
      ))}
    </ul>
  );
}

// ── PRIVACY POLICY ─────────────────────────────────────────────────────────
function PrivacyPolicy() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — What we collect & why</p>
        </div>
        <KeyPoint type="green">{PRODUCT} is a recruiting workspace. We process two kinds of data: (1) <Highlight>recruiter account data</Highlight> for the people who pay for and use the tool, and (2) <Highlight>candidate data</Highlight> the recruiter sources, imports, or scrapes from public sources to fill their roles.</KeyPoint>
        <KeyPoint type="blue">Job descriptions you paste, upload, or AI-draft are sent to <Highlight>OpenAI</Highlight> (primary) and <Highlight>xAI Grok</Highlight> (fallback) under enterprise no-training agreements to extract structured scout briefs.</KeyPoint>
        <KeyPoint type="yellow">When you pull jobs from a public job board (Greenhouse, Lever, Workable, SmartRecruiters, Ashby, Workday, BambooHR, USAJobs.gov), {PRODUCT} acts as an HTTP client of that board on your behalf. For USAJobs.gov we transmit the configured operator email as a <Highlight>User-Agent</Highlight> header per the federal API's terms — see §3 below.</KeyPoint>
        <KeyPoint type="orange">Candidates surfaced by the AI scout, imported from CSV, or scraped from a public board are stored on your account. You — the recruiter — are the <Highlight>data controller</Highlight> for that candidate data under GDPR/CCPA framing; we are the <Highlight>processor</Highlight>.</KeyPoint>
      </div>

      <SectionBlock title="1. Who We Are" icon={<Shield className="w-4 h-4" />}>
        <P>{PRODUCT} is operated by <Highlight>{COMPANY}</Highlight> as part of the {PLATFORM} platform. The same legal entity operates Guardian QS, Kojie Tools, and AutoSpec. Cross-product platform policies (infrastructure security, sub-processor list, retention) are defined in the consolidated <a href="/" className="text-primary hover:underline">Guardian QS Legal Center</a>; this document is the {PRODUCT}-specific layer that supplements it.</P>
        <P>Data controller for recruiter accounts: <Highlight>{COMPANY}</Highlight>, Pulaski County, Arkansas, USA. Data contact: <Highlight>{CONTACT}</Highlight>.</P>
      </SectionBlock>

      <SectionBlock title="2. Data We Process — Recruiter Side" icon={<Users className="w-4 h-4" />}>
        <P>To deliver the {PRODUCT} workspace, we process the following categories of recruiter data:</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Category</th>
                <th className="text-left py-2 text-muted-foreground font-mono uppercase tracking-wider">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { k: "Account Identity", v: "Work email used to sign in (the X-User-Email header on every API call), display name, and the session token issued at sign-in." },
                { k: "Scout Briefs", v: "Role title, technical requirements, location preferences, target seniority, deal-breakers, and any free-text brief you write or AI-draft for each scout." },
                { k: "Job Descriptions", v: "JD text you paste into the JD Parser or upload as PDF / DOCX / TXT. Documents are parsed server-side using pdf-parse and mammoth — only the extracted plain text is sent to the AI model; the original binary is not retained after parsing completes." },
                { k: "Public Board Configurations", v: "Per-source board tokens you save (Greenhouse slug, Lever site, Workable subdomain, SmartRecruiters company ID, Ashby slug, Workday host/site, BambooHR subdomain, USAJobs search keyword)." },
                { k: "Pipeline & Notes", v: "Candidate stage transitions, scorecards, interview-pack drafts, and any notes you add to a scout or candidate record." },
                { k: "Audit Logs", v: "Action, actor email, IP, user-agent, route, status, and response time for every state-changing API call. Retained for security audit and rate-limit enforcement." },
                { k: "Feedback Signals", v: "Thumbs up / down ratings, dismiss reasons, and free-text feedback on AI-suggested candidates — used to tune your scout's future suggestions." },
              ].map(row => (
                <tr key={row.k}>
                  <td className="py-2 pr-4 text-foreground font-medium">{row.k}</td>
                  <td className="py-2 text-muted-foreground">{row.v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionBlock>

      <SectionBlock title="3. Data We Process — Candidate Side" icon={<Briefcase className="w-4 h-4" />}>
        <P>Candidate data reaches the platform through three paths. We process the minimum necessary for each path, and never enrich a candidate record with data the recruiter did not request:</P>
        <Ul items={[
          <span><Highlight>Public job-board aggregation.</Highlight> When you trigger a pull from a public board, we make a server-side HTTPS request to that board's published jobs endpoint and store the returned <Highlight>posting</Highlight> fields (title, location, department, work type, apply URL, posted-at, description). <span className="text-foreground">No candidate PII is fetched from any job board — only the open roles themselves.</span></span>,
          <span><Highlight>AI scout suggestions.</Highlight> When the scout returns suggested candidates, we store the candidate's name, current employer, role, location, and the public profile URL the suggestion is anchored to (LinkedIn, GitHub, conference speaker page, etc.). We do not scrape behind authentication; if a public URL later becomes private or is removed, that information is preserved as you saw it at the time of suggestion. Recruiter feedback on each suggestion is logged to improve future suggestions for your account only.</span>,
          <span><Highlight>Direct import.</Highlight> If you upload a CSV of candidates, paste a profile, or add a candidate manually, you assert that you have a lawful basis for processing that contact information for recruiting purposes under applicable law (GDPR Art. 6(1)(f) legitimate interest / CCPA-compliant disclosure / equivalent local rule).</span>,
        ]} />
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-3">
          <p className="text-xs font-bold text-orange-400 mb-1.5">USAJobs.gov — User-Agent disclosure</p>
          <p className="text-xs text-muted-foreground leading-relaxed">The federal USAJobs Search API requires API consumers to identify themselves with a contact email in the <code className="text-foreground">User-Agent</code> header. The operator-configured email (<code className="text-foreground">USAJOBS_USER_AGENT_EMAIL</code>) is transmitted on every USAJobs query made from this platform. No candidate or recruiter data is transmitted to USAJobs — only the search keyword you configured and the identifying header.</p>
        </div>
      </SectionBlock>

      <SectionBlock title="4. AI Sub-processors for Recruiting Flows" icon={<Cpu className="w-4 h-4" />}>
        <P>The {PRODUCT}-specific AI flows use the following sub-processors. All operate under enterprise agreements that prohibit training on customer data; data is transmitted over TLS 1.3 and is not retained by the provider beyond the request:</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono">Sub-processor</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono">Purpose</th>
                <th className="text-left py-2 text-muted-foreground font-mono">Data Sent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { name: "OpenAI (GPT-5 / GPT-5-mini)", purpose: "Primary model for JD parsing, JD writing, scout brief extraction, and candidate-fit reasoning.", data: "Pasted or uploaded JD text; recruiter-authored brief text. No candidate PII." },
                { name: "xAI Grok-2", purpose: "Fallback model invoked when OpenAI is unavailable or rate-limited.", data: "Same as above — JD text / brief text only." },
                { name: "Apollo.io", purpose: "Public-profile sourcing layer for the Finder feature when the recruiter has supplied their own Apollo API key.", data: "Search filters you enter (role, location, tech stack). Only invoked if you opted in by adding the key." },
                { name: "Twilio", purpose: "Outbound SMS to candidates from in-app outreach flows, when enabled.", data: "Candidate phone number and message body, only on explicit Send." },
                { name: "Google Gmail (workspace account)", purpose: "Outbound email to candidates from in-app outreach flows. Uses the operator's Gmail App Password — emails are sent from the operator's own mailbox, not from our infrastructure.", data: "Candidate email, subject, body — only on explicit Send. Replies land in the operator's Gmail, not on our servers." },
                { name: "ElevenLabs", purpose: "Voice synthesis for interview-pack audio briefings, when enabled by the operator.", data: "Recruiter-authored briefing text only." },
              ].map(row => (
                <tr key={row.name}>
                  <td className="py-2 pr-4 text-foreground font-medium">{row.name}</td>
                  <td className="py-2 pr-4 text-muted-foreground">{row.purpose}</td>
                  <td className="py-2 text-muted-foreground">{row.data}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P>Platform-level sub-processors (database, hosting, KMS, payment processing) are listed in the consolidated <a href="/" className="text-primary hover:underline">Guardian QS Legal Center → Data Processing</a>.</P>
      </SectionBlock>

      <SectionBlock title="5. Public Job-Board Sources" icon={<Globe className="w-4 h-4" />}>
        <P>When you save a public-board source, the server polls that board's published API on your behalf. The platform is the requesting party — not the recruiter individually — but no recruiter PII is transmitted to any board. The current supported sources are:</P>
        <Ul items={[
          <span><Highlight>Greenhouse</Highlight>, <Highlight>Lever</Highlight>, <Highlight>Workable</Highlight>, <Highlight>SmartRecruiters</Highlight>, <Highlight>Ashby</Highlight> — public job-board APIs documented for unauthenticated programmatic consumption. Only the board token (slug / subdomain) you configured is sent.</span>,
          <span><Highlight>Workday</Highlight> (myworkdayjobs.com CXS endpoint) — for Cloudflare-fronted tenants (most US D&D primes), the platform performs a priming HTTPS GET on the public careers page to obtain a bot-management cookie, then replays it on the listing POST. No recruiter or candidate data is transmitted.</span>,
          <span><Highlight>BambooHR</Highlight> (<code>/careers/list</code>) — only open postings are stored.</span>,
          <span><Highlight>USAJobs.gov</Highlight> — the operator-configured contact email is transmitted as the <code>User-Agent</code> header per federal API terms (see §3). No other identifying information is sent.</span>,
        ]} />
        <P>If a board operator asks us to stop polling their endpoint, email <Highlight>{CONTACT}</Highlight> and we will block that source within 2 business days. We respect <code>robots.txt</code> for non-API HTML scraping (the platform does not perform HTML scraping for any current source).</P>
      </SectionBlock>

      <SectionBlock title="6. Retention" icon={<Server className="w-4 h-4" />}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Data Type</th>
                <th className="text-left py-2 text-muted-foreground font-mono uppercase tracking-wider">Retention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { t: "Recruiter account & session", r: "Lifetime of subscription + 90 days, then purged." },
                { t: "Scouts, candidates, pipeline, notes", r: "Lifetime of subscription; exportable as JSON at any time; permanently deleted within 30 days of account deletion." },
                { t: "Aggregated public-board postings", r: "Refreshed on every pull; postings that disappear from the upstream source are removed from your board within one reconciliation cycle." },
                { t: "JD upload binaries (PDF / DOCX / TXT)", r: "Discarded immediately after text extraction. Only the extracted text and the structured scout draft are retained." },
                { t: "AI interaction logs (model name, latency, success/fail, no payload)", r: "90 days for rate-limit and abuse monitoring, then aggregated and the per-request rows purged." },
                { t: "Audit logs (action, actor, IP, route, status)", r: "12 months for security audit, then purged. Available to the account owner on written request." },
                { t: "Anonymised usage metrics", r: "Indefinite — feature usage counters with no recruiter or candidate identifiers." },
              ].map(row => (
                <tr key={row.t}>
                  <td className="py-2 pr-4 text-foreground font-medium">{row.t}</td>
                  <td className="py-2 text-primary font-mono">{row.r}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionBlock>

      <SectionBlock title="7. Contact" icon={<Mail className="w-4 h-4" />}>
        <P>Privacy questions, data-subject access requests, takedown requests, and sub-processor inquiries: <Highlight>{CONTACT}</Highlight>. We aim to respond within 5 business days.</P>
      </SectionBlock>
    </div>
  );
}

// ── TERMS OF SERVICE ───────────────────────────────────────────────────────
function TermsOfService() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — Key Terms</p>
        </div>
        <KeyPoint type="green">{PRODUCT} is a recruiting workspace. You — the recruiter — are responsible for ensuring that any candidate data you import, scrape, or contact through this product is processed lawfully under your jurisdiction's privacy and employment law.</KeyPoint>
        <KeyPoint type="blue">AI-generated candidate suggestions, fit reasoning, interview packs, and JD drafts are <Highlight>decision-support content</Highlight>. Final hiring decisions are made by qualified humans and must comply with applicable equal-employment law.</KeyPoint>
        <KeyPoint type="yellow">Public job-board pulls are made on your behalf as the configuring operator. If you misconfigure a board (e.g. point at someone else's tenant without authorisation) you are responsible for that misuse.</KeyPoint>
        <KeyPoint type="orange">Outbound email sent through the Gmail integration leaves <Highlight>your own</Highlight> mailbox using <Highlight>your</Highlight> Gmail App Password. You are the sender of record under CAN-SPAM, CASL, and equivalents.</KeyPoint>
      </div>

      <SectionBlock title="1. Acceptance" icon={<FileText className="w-4 h-4" />}>
        <P>By accessing or using {PRODUCT} you agree to these Terms. These Terms are governed by the laws of the <Highlight>State of Arkansas</Highlight>, without regard to conflict of law principles. Any dispute arising from use of this product shall be subject to the exclusive jurisdiction of the courts of <Highlight>Pulaski County, Arkansas</Highlight>.</P>
      </SectionBlock>

      <SectionBlock title="2. What the Product Does" icon={<Cpu className="w-4 h-4" />}>
        <P>{PRODUCT} provides:</P>
        <Ul items={[
          "An AI scout that maintains a brief for each open role and proposes candidates that fit it",
          "A public Job Board aggregator that pulls open roles from supported public job-board APIs (Greenhouse, Lever, Workable, SmartRecruiters, Ashby, Workday, BambooHR, USAJobs.gov)",
          "A JD Parser that extracts a structured scout brief from pasted text, an uploaded JD file (PDF / DOCX / TXT), or an AI-drafted JD",
          "Pipeline, scorecard, interview-pack, and outreach (email / SMS / voice) tools for the candidates you decide to engage",
          "Audit logging of every state-changing action for security and rate-limit enforcement",
        ]} />
      </SectionBlock>

      <SectionBlock title="3. Recruiter Responsibilities" icon={<Users className="w-4 h-4" />}>
        <P>As the operator of a {PRODUCT} account you are responsible for:</P>
        <Ul items={[
          "Ensuring you have a lawful basis under GDPR / CCPA / your local equivalent for processing candidate personal data sourced through this product",
          "Honouring candidate opt-out, deletion, and access requests within your jurisdiction's mandated timeframe — including for candidate data the AI scout suggested to you",
          "Only configuring public-board sources for tenants you are authorised to monitor",
          "Complying with CAN-SPAM, CASL, TCPA, and equivalent rules on every outbound email, SMS, and call placed through the platform — the integrations are tools, not legal cover",
          "Independently reviewing every AI-generated candidate suggestion, fit explanation, and interview-pack question for accuracy, fairness, and compliance with applicable equal-employment law before acting on it",
          "Keeping your account credentials, Apollo API key, and Gmail App Password secret — anyone with your session token can act as you",
        ]} />
      </SectionBlock>

      <SectionBlock title="4. AI Output — Conditions of Use" icon={<AlertTriangle className="w-4 h-4" />}>
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-4 space-y-2">
          <p className="text-xs text-muted-foreground leading-relaxed">AI-generated candidate matches, fit scores, fit reasoning, JD drafts, scout briefs, interview questions, and outreach drafts are <Highlight>decision-support outputs</Highlight>. They are not, and may not be used as, employment decisions.</p>
        </div>
        <P>As a deploying employer or recruiter, you accept the following enforceable use conditions as a condition of access to {PRODUCT}:</P>
        <Ul items={[
          <span><Highlight>No sole reliance.</Highlight> You will not make, communicate, or document an adverse hiring action (reject, deprioritise, screen-out, no-interview) on the sole or primary basis of any {PRODUCT} AI output. A qualified human reviewer must independently assess the candidate and record the basis of the decision before any candidate-impacting action.</span>,
          <span><Highlight>NYC Local Law 144 (Automated Employment Decision Tools).</Highlight> If you use {PRODUCT} to substantially assist or replace discretionary decision-making for any employment action involving a candidate residing in, or a position located in, New York City, you are responsible — as the deploying employer — for (a) commissioning and publishing an independent bias audit of the specific AEDT configuration you deploy within the preceding 12 months, (b) providing the LL144-mandated 10-business-day candidate notice with the data categories used and the source of the data, and (c) offering an alternative selection process where required. {COMPANY} does not perform the bias audit on your behalf and does not certify {PRODUCT} as LL144-compliant for any specific deployment.</span>,
          <span><Highlight>EU AI Act — High-Risk Employment AI (Title III, Annex III §4).</Highlight> If you deploy {PRODUCT} for the recruitment, selection, evaluation, or performance assessment of candidates or workers in the EU, you accept the obligations of a <Highlight>deployer of a high-risk AI system</Highlight> under Articles 26–29: meaningful human oversight, input-data appropriateness, logging retention, transparency to natural persons, monitoring, and incident reporting. {COMPANY} provides the technical documentation required to support your conformity assessment on written request to {CONTACT}.</span>,
          <span><Highlight>EEOC / ADA / Title VII.</Highlight> You are responsible for monitoring AI-assisted screening outcomes for disparate impact on protected classes under US federal anti-discrimination law and for providing reasonable accommodations under the ADA where the {PRODUCT} workflow may disadvantage candidates with disabilities. The EEOC's 2023 guidance on algorithmic hiring tools applies to you as the employer.</span>,
          <span><Highlight>Jurisdictional gating.</Highlight> Where any other jurisdiction imposes bias-audit, candidate-notice, opt-out, or human-review obligations on automated employment decision tools (e.g. Illinois AIVIA, Maryland HB 1202, Colorado SB 21-169, California ADMT proposed regulations), you are responsible for performing those obligations as the deploying party. {COMPANY} will provide reasonable assistance with data subject and logging requests on request.</span>,
        ]} />
        <P>{COMPANY} makes no representation that AI-generated content is free of factual error, free of bias, or compliant with the rules of any specific jurisdiction. Suspension of access is a remedy {COMPANY} may exercise on credible evidence that an operator is using {PRODUCT} in violation of these conditions (see Terms §8).</P>
      </SectionBlock>

      <SectionBlock title="5. Intellectual Property" icon={<Shield className="w-4 h-4" />}>
        <P><Highlight>Your data:</Highlight> You retain all rights to the scout briefs, candidate records, notes, scorecards, and pipeline data on your account. {COMPANY} has a limited licence to process this data solely to provide {PRODUCT} services to you.</P>
        <P><Highlight>Platform software:</Highlight> {PRODUCT}, including its AI scout logic, JD parser, board aggregator, and the {PLATFORM} platform code, is proprietary to {COMPANY}. You may not reverse-engineer, copy, or redistribute the platform.</P>
        <P><Highlight>Aggregated postings:</Highlight> Public job-board postings remain the property of the posting employer. We surface them as a convenience; we make no claim to them and we will remove a source on the posting employer's written request (see Privacy §5).</P>
      </SectionBlock>

      <SectionBlock title="6. Payment & Subscription" icon={<Scale className="w-4 h-4" />}>
        <Ul items={[
          "Subscription fees are billed in USD via Stripe; payment card data is never stored on platform infrastructure",
          "Subscriptions may be cancelled at any time via the billing portal; access continues to the end of the paid period",
          "Your scout, candidate, and pipeline data is exportable as JSON for 90 days after cancellation, then purged",
          `${COMPANY} reserves the right to update pricing with 30 days' notice to active subscribers`,
        ]} />
      </SectionBlock>

      <SectionBlock title="7. Liability" icon={<AlertTriangle className="w-4 h-4" />}>
        <div className="bg-card border border-border/50 rounded-lg p-4 space-y-3">
          <P>To the maximum extent permitted by Arkansas law, {COMPANY}'s aggregate liability for any claim arising from use of {PRODUCT} is limited to the <Highlight>subscription fees paid in the 12 months preceding the claim</Highlight>.</P>
          <P>We exclude liability for:</P>
          <Ul items={[
            "Hiring decisions made on the basis of AI-generated content without independent human review",
            "Equal-employment, anti-discrimination, GDPR / CCPA, CAN-SPAM / CASL / TCPA, or automated-decision-tool violations arising from how you used the platform",
            "Public-board API outages, rate-limit responses, or changes in upstream board behaviour (including Cloudflare bot-management tightening on Workday tenants)",
            "Loss of data due to circumstances beyond our reasonable control",
            "Indirect, consequential, or punitive damages of any kind under Arkansas law",
          ]} />
        </div>
      </SectionBlock>

      <SectionBlock title="8. Termination" icon={<Server className="w-4 h-4" />}>
        <P>{COMPANY} may suspend an account on evidence of abuse, attempted unauthorised access to a public-board tenant, spam-grade outreach volume, or non-payment. We will provide 7 days' written notice for non-emergency suspensions and immediate notice for security incidents. On termination your data is exportable for 90 days, then purged.</P>
      </SectionBlock>

      <SectionBlock title="9. Federal Contract Compliance (FAR 52.222-54 E-Verify)" icon={<Shield className="w-4 h-4" />}>
        <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 mb-3">
          <p className="text-xs font-mono text-primary/80 mb-1 uppercase tracking-wider">Representation · FAR 52.222-54 · Employment Eligibility Verification</p>
          <p className="text-xs text-muted-foreground leading-relaxed">This section applies when {PRODUCT} is used by a Federal contractor subject to FAR 52.222-54, or when {COMPANY} is acting as a subcontractor on a Federal prime contract requiring E-Verify compliance.</p>
        </div>
        <P><Highlight>{COMPANY} E-Verify Warranty.</Highlight> {COMPANY} is enrolled as an employer participant in the E-Verify program operated by the U.S. Department of Homeland Security and the Social Security Administration. For any Federal contract to which FAR 52.222-54 applies: all new hires are verified through E-Verify within 3 business days of their first day of employment; all employees assigned to work on the contract are verified within 30 days of assignment; and no unauthorized alien is knowingly employed in performance of the contract.</P>
        <P><Highlight>Operator responsibility.</Highlight> When you use {PRODUCT} to source, screen, or hire candidates for positions under a Federal contract, you — as the deploying employer — remain solely responsible for your own E-Verify enrollment and compliance obligations as the hiring party. {PRODUCT} is a recruiting decision-support tool; it does not manage or certify employment eligibility on your behalf.</P>
        <Ul items={[
          "The platform's USAJobs.gov integration surfaces federal job postings for your sourcing pipeline — it does not create or terminate employment relationships.",
          "Candidate records created in the platform are internal recruiting records only; they do not constitute I-9 forms or E-Verify case records.",
          "Any candidate hired through a workflow you configure on this platform must be independently processed through your own E-Verify account as required by your applicable contracts.",
          "Full Government Contract representations (FAR 52.204-21, 52.204-24, 52.215-2, 52.222-54, 52.227-14) are available in the Guardian QS Legal Center → Gov Contract tab at kojie.works/legal.",
        ]} />
      </SectionBlock>
    </div>
  );
}

// ── COOKIES & STORAGE ──────────────────────────────────────────────────────
function CookiePolicy() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Cookie className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — Cookies & local storage</p>
        </div>
        <KeyPoint type="green">{PRODUCT} sets <Highlight>no first-party cookies</Highlight> and runs <Highlight>no third-party advertising or analytics scripts</Highlight> on the authenticated app surface.</KeyPoint>
        <KeyPoint type="blue">Your session token, email, and a few UI preferences are stored in browser <Highlight>localStorage</Highlight> / <Highlight>sessionStorage</Highlight>. These keys stay on your device — they are never transmitted as Cookie headers and never sent to any third party.</KeyPoint>
      </div>

      <SectionBlock title="1. Cookies We Set" icon={<Cookie className="w-4 h-4" />}>
        <P>None on the authenticated {PRODUCT} surface. The hosting infrastructure (Replit edge proxy) may set a short-lived <code>__cf_bm</code> bot-management cookie at the network edge for DDoS protection — this is operated by Cloudflare on behalf of the hosting provider, contains no platform user identifier, and expires within 30 minutes of the last request.</P>
      </SectionBlock>

      <SectionBlock title="2. Browser Storage (localStorage / sessionStorage)" icon={<Database className="w-4 h-4" />}>
        <P>The product uses browser <Highlight>localStorage</Highlight> and <Highlight>sessionStorage</Highlight> for authentication and UI preferences. These keys are scoped to the <Highlight>kojie.works</Highlight> origin and are deleted when you clear site data.</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Key</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Area</th>
                <th className="text-left py-2 text-muted-foreground font-mono uppercase tracking-wider">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { k: "kojie_user_email", a: "localStorage", d: "Authenticated user's work email. Sent as the X-User-Email request header on every API call to identify the session." },
                { k: "kojie_session_token", a: "localStorage", d: "Bearer token issued at sign-in. Sent as the Authorization: Bearer header. Cleared on sign-out." },
                { k: "kts_last_jobs_source", a: "localStorage", d: "Last public-board source you selected, so the Jobs page opens on it next time." },
                { k: "kts_last_board_token", a: "localStorage", d: "Last board token you entered for the last selected source, for quick re-pulls." },
                { k: "kts_pipeline_filter", a: "localStorage", d: "Your saved pipeline-view filters (stage, source, recency)." },
              ].map(row => (
                <tr key={row.k}>
                  <td className="py-2 pr-4 text-foreground font-mono text-[11px]">{row.k}</td>
                  <td className="py-2 pr-4 text-primary font-mono text-[10px]">{row.a}</td>
                  <td className="py-2 text-muted-foreground">{row.d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P>localStorage-held bearer tokens are <Highlight>readable by any script running on the page</Highlight>. We mitigate this by running no third-party scripts on authenticated surfaces and by sending tokens only over TLS 1.3 to platform-controlled infrastructure.</P>
      </SectionBlock>

      <SectionBlock title="3. Third-Party Trackers" icon={<Globe className="w-4 h-4" />}>
        <P>{PRODUCT} loads <Highlight>no third-party advertising, analytics, retargeting, or social-share trackers</Highlight> on any route — neither the marketing landing page nor the authenticated app surface. There is no Meta Pixel, Google Analytics, Hotjar, Segment, or equivalent. We will update this section if that ever changes; an in-app banner and 30 days' notice in the change log will accompany any addition of a non-essential tracker.</P>
      </SectionBlock>

      <SectionBlock title="4. Your Controls" icon={<Lock className="w-4 h-4" />}>
        <P>You can:</P>
        <Ul items={[
          "Clear all browser storage at any time via your browser's Clear Site Data control — this signs you out and forgets your UI preferences.",
          "Use private / incognito browsing to ensure no state persists between sessions.",
          "Use the in-app Sign Out button, which clears kojie_user_email and kojie_session_token explicitly.",
        ]} />
      </SectionBlock>
    </div>
  );
}

// ── CANDIDATE RIGHTS ───────────────────────────────────────────────────────
function CandidateRights() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">For candidates — if you found a record of yourself on this platform</p>
        </div>
        <KeyPoint type="green">{PRODUCT} is a recruiting tool used by employers and recruiters. If a recruiter has a record about you on this platform, the <Highlight>recruiter</Highlight> — not {COMPANY} — is the data controller of that record under GDPR and equivalent frameworks. We act as their processor.</KeyPoint>
        <KeyPoint type="blue">That said, we will help. Email <Highlight>{CONTACT}</Highlight> with the request below and we will route your request to the correct controller and confirm completion within 30 days.</KeyPoint>
      </div>

      <SectionBlock title="1. Your Rights" icon={<Shield className="w-4 h-4" />}>
        <P>Depending on your jurisdiction you have some or all of the following rights with respect to candidate data held on a recruiter's {PRODUCT} account:</P>
        <Ul items={[
          <span><Highlight>Access</Highlight> — confirmation that data about you is being processed, and a copy of that data.</span>,
          <span><Highlight>Rectification</Highlight> — correction of inaccurate data (e.g. wrong current employer, outdated profile URL).</span>,
          <span><Highlight>Erasure</Highlight> — deletion of the candidate record, including any AI-generated fit reasoning attached to it.</span>,
          <span><Highlight>Restriction</Highlight> — pause processing while a dispute is resolved.</span>,
          <span><Highlight>Objection</Highlight> — to processing based on the recruiter's legitimate interest, including objection to automated candidate-matching with respect to your profile.</span>,
        ]} />
      </SectionBlock>

      <SectionBlock title="2. How to Request" icon={<Mail className="w-4 h-4" />}>
        <P>Email <Highlight>{CONTACT}</Highlight> with:</P>
        <Ul items={[
          "The right you are exercising (access / rectification / erasure / restriction / objection)",
          "Enough information for us to find your record — typically your name plus a public profile URL (LinkedIn, GitHub, etc.) the recruiter is likely to have used. We will not require you to send identity documents unless we cannot otherwise identify your record.",
          "If known, the name of the recruiter or company who contacted you through this platform — this lets us route the request directly without searching all customer accounts.",
        ]} />
        <P>We acknowledge requests within 5 business days and complete them within 30 days. There is no charge.</P>
      </SectionBlock>

      <SectionBlock title="3. Erasure Enforcement & Re-Ingestion Prevention" icon={<Lock className="w-4 h-4" />}>
        <P>On an erasure request we delete the candidate record from every recruiter account on the platform that holds it. To prevent the AI scout from re-ingesting the same public profile on its next search, we maintain an internal <Highlight>suppression denylist</Highlight> of the public profile URL(s) you supplied. Candidate suggestions whose profile URL matches an entry on the denylist are dropped before they reach any recruiter.</P>
        <P>The denylist holds <Highlight>the public profile URL(s) you supplied, the request date, and the rule type ("erasure")</Highlight> — and nothing else. We do not retain your name, email, current employer, role, location, or any free-text reasoning. The denylist is never disclosed to any third party, is never shared with any sub-processor, and is never used for any purpose other than enforcing your erasure request.</P>
        <P>Legal basis for this restricted retention: <Highlight>GDPR Art. 17(3)(b)</Highlight> — processing is necessary for compliance with a legal obligation, namely your erasure right itself. The denylist is retained <Highlight>indefinitely by default</Highlight>; deleting it would cause your record to be re-ingested on the next public-source search and defeat the purpose of the erasure. You may request deletion of the denylist entry at any time by replying to your original erasure confirmation, with the caveat that re-ingestion then becomes possible.</P>
      </SectionBlock>
    </div>
  );
}

export default function Legal() {
  const [tab, setTab] = useState<Tab>("privacy");

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/">
            <TalentScoutLogo />
          </Link>
          <Link href="/">
            <Button variant="ghost" size="sm">← Home</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 pt-24 pb-16 space-y-8">
        <div className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{PRODUCT} — Legal Center</h1>
            <Badge variant="outline" className="font-mono text-[10px]">{VERSION}</Badge>
            <Badge variant="outline" className="font-mono text-[10px]">Effective {EFFECTIVE_DATE}</Badge>
          </div>
          <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
            This is the {PRODUCT}-specific legal layer covering recruiting data flows, the JD Parser, the public Job Board aggregator, and candidate rights. For consolidated platform-wide policies (infrastructure security, sub-processor list, regulatory commitments) see the <a href="/" className="text-primary hover:underline">Guardian QS Legal Center</a>.
          </p>
        </div>

        <div className="border-b border-border">
          <div className="flex flex-wrap gap-1">
            {TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                data-testid={`tab-${t.id}`}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors -mb-px ${
                  tab === t.id
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-card/30 border border-border rounded-xl p-6 md:p-8">
          {tab === "privacy" && <PrivacyPolicy />}
          {tab === "terms" && <TermsOfService />}
          {tab === "cookies" && <CookiePolicy />}
          {tab === "candidate-rights" && <CandidateRights />}
        </div>
      </main>

      <footer className="bg-background border-t border-border py-8 px-6">
        <div className="max-w-7xl mx-auto flex justify-center mb-4"><SdvosbBadge /></div>
        <div className="max-w-7xl mx-auto text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {COMPANY} · {PRODUCT} · <a href="/" className="hover:text-primary">Platform Legal Center</a> · <a href={`mailto:${CONTACT}`} className="hover:text-primary">{CONTACT}</a>
        </div>
      </footer>
    </div>
  );
}
