import { Resend } from 'resend';

const FROM_ADDRESS = 'Kojie.works <kojie@kojie.works>';

export async function sendOtpEmail(to: string, code: string): Promise<void> {
  const resend = getResend();
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Your Kojie.works Sign-In Code</title>
  <style>
    body { margin:0; padding:0; background:#0a0f1c; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; }
    .wrapper { max-width:480px; margin:0 auto; background:#0a0f1c; }
    .header { padding:36px 40px 28px; border-bottom:1px solid #1e293b; text-align:center; }
    .logo { font-size:26px; font-weight:900; color:#fff; letter-spacing:2px; margin:0; }
    .logo span { color:#f97316; }
    .sub { color:#64748b; font-size:12px; margin:6px 0 0; font-family:monospace; text-transform:uppercase; letter-spacing:1px; }
    .body { padding:40px; text-align:center; }
    .label { font-size:12px; font-weight:700; color:#64748b; font-family:monospace; text-transform:uppercase; letter-spacing:2px; margin:0 0 20px; }
    .code-box { display:inline-block; background:#111827; border:2px solid #f9731620; border-radius:16px; padding:28px 48px; margin:0 0 24px; }
    .code { font-size:44px; font-weight:900; letter-spacing:12px; color:#f97316; font-family:monospace; margin:0; }
    .expiry { font-size:13px; color:#475569; margin:0 0 32px; }
    .note { font-size:12px; color:#334155; line-height:1.7; }
    .footer { padding:20px 40px; border-top:1px solid #1e293b; text-align:center; }
    .footer-text { font-size:11px; color:#334155; margin:0; }
  </style>
</head>
<body>
<div class="wrapper">
  <div class="header">
    <p class="logo">KOJIE<span>.</span>WORKS</p>
    <p class="sub">Verified AI Systems &middot; Multi-Agent Verified Nuclear D&D Platform</p>
  </div>
  <div class="body">
    <p class="label">Your sign-in code</p>
    <div class="code-box">
      <p class="code">${code}</p>
    </div>
    <p class="expiry">This code expires in <strong style="color:#e2e8f0">15 minutes</strong>. Do not share it.</p>
    <p class="note">If you did not request this code, you can safely ignore this email.<br />Someone may have entered your address by mistake.</p>
  </div>
  <div class="footer">
    <p class="footer-text">Verified AI Systems &middot; Guardian Posse, LLC &middot; Russellville, AR 72802</p>
  </div>
</div>
</body>
</html>`.trim();

  const text = `Your Verified AI Systems sign-in code: ${code}\n\nThis code expires in 15 minutes. Do not share it.\n\nIf you did not request this, ignore this email.\n\nVerified AI Systems · Guardian Posse, LLC · Russellville, AR 72802`;

  const { error } = await resend.emails.send({
    from: FROM_ADDRESS,
    to: [to],
    subject: `${code} — Your Kojie.works Sign-In Code`,
    html,
    text,
  });

  if (error) throw new Error(`Resend OTP error: ${error.message}`);
}
const PORTAL_LINK  = 'https://billing.stripe.com/p/login/cNi9ATcfO4hd0rU7boasg00';

function getResend(): Resend {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY environment variable is not set');
  return new Resend(apiKey);
}

/** Returns true when RESEND_API_KEY is set. Used by callers that need to
 *  honestly degrade (e.g. surface 503 instead of pretending to send). */
export function isEmailConfigured(): boolean {
  return !!process.env.RESEND_API_KEY;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  fromName?: string;        // Display name override; defaults to "Kojie.works"
  fromAddress?: string;     // Address override; defaults to kojie@kojie.works
  /**
   * Extra RFC 5322 headers — used for CAN-SPAM List-Unsubscribe and
   * RFC 8058 List-Unsubscribe-Post (Gmail bulk-sender requirement).
   * Resend forwards these verbatim to the SMTP envelope.
   */
  headers?: Record<string, string>;
}

export interface SendEmailResult {
  id: string | null;        // Resend message id; null when no id was returned
}

/**
 * Generic Resend sender used by Talent Scout outreach.
 *
 * Throws when RESEND_API_KEY is not set — callers MUST catch this and surface
 * a 503 rather than silently swallowing (HONESTY rule).
 *
 * Throws on Resend API error — message text is preserved so the caller can
 * pass it through to the audit log.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const resend = getResend();
  const from = input.fromAddress
    ? `${input.fromName ?? 'Kojie.works'} <${input.fromAddress}>`
    : input.fromName
      ? `${input.fromName} <kojie@kojie.works>`
      : FROM_ADDRESS;
  const { data, error } = await resend.emails.send({
    from,
    to: [input.to],
    subject: input.subject,
    html: input.html,
    ...(input.text ? { text: input.text } : {}),
    ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    ...(input.headers ? { headers: input.headers } : {}),
  });
  if (error) throw new Error(`Resend send error: ${error.message}`);
  return { id: data?.id ?? null };
}

function getToolsBaseUrl(): string {
  const domain = process.env.REPLIT_DOMAINS?.split(',')[0];
  if (domain) return `https://${domain}/kojie-tools`;
  return 'https://kojie.works';
}

function getPlatformUrl(): string {
  const domain = process.env.REPLIT_DOMAINS?.split(',')[0];
  if (domain) return `https://${domain}/guardian-qs`;
  return 'https://kojie.works/platform';
}

export async function sendWelcomeEmail(to: string, name: string): Promise<void> {
  const firstName  = name?.split(' ')[0]?.trim() || 'there';
  const toolsBase  = getToolsBaseUrl();
  const platformUrl = getPlatformUrl();
  const resend     = getResend();

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to Kojie.works</title>
  <style>
    body { margin: 0; padding: 0; background: #0a0f1c; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .wrapper { max-width: 620px; margin: 0 auto; background: #0a0f1c; }
    .header { padding: 40px 40px 32px; border-bottom: 1px solid #1e293b; text-align: center; }
    .logo-text { font-size: 28px; font-weight: 900; color: #ffffff; letter-spacing: 2px; margin: 0; }
    .logo-dot { color: #f97316; }
    .tagline { color: #64748b; font-size: 13px; margin: 6px 0 0; letter-spacing: 0.5px; }
    .body { padding: 40px; }
    .greeting { font-size: 18px; font-weight: 700; color: #f1f5f9; margin: 0 0 16px; }
    .intro { color: #94a3b8; font-size: 15px; line-height: 1.75; margin: 0 0 12px; }
    .intro-p { color: #94a3b8; font-size: 15px; line-height: 1.75; margin: 0 0 28px; }
    .section-label { font-size: 11px; font-weight: 700; color: #f97316; letter-spacing: 2px; text-transform: uppercase; margin: 0 0 16px; font-family: monospace; }
    .tool-card { background: #111827; border: 1px solid #1e293b; border-radius: 12px; padding: 20px 24px; margin: 0 0 12px; display: block; text-decoration: none; }
    .tool-icon { font-size: 22px; margin: 0 0 8px; display: block; }
    .tool-name { font-size: 15px; font-weight: 700; color: #f1f5f9; margin: 0 0 4px; }
    .tool-desc { font-size: 13px; color: #64748b; margin: 0; line-height: 1.55; }
    .tool-link { font-size: 12px; color: #f97316; font-weight: 600; margin: 10px 0 0; display: block; font-family: monospace; }
    .divider { border: none; border-top: 1px solid #1e293b; margin: 32px 0; }
    .blog-item { padding: 14px 0; border-bottom: 1px solid #1e293b; }
    .blog-item:last-child { border-bottom: none; }
    .blog-cat { font-size: 10px; font-weight: 700; color: #d4a843; letter-spacing: 1.5px; text-transform: uppercase; font-family: monospace; margin: 0 0 4px; }
    .blog-title { font-size: 14px; font-weight: 600; color: #e2e8f0; margin: 0 0 6px; line-height: 1.4; }
    .blog-link { font-size: 12px; color: #f97316; text-decoration: none; font-family: monospace; }
    .cta-block { background: #0d1829; border: 1px solid #f9731630; border-radius: 16px; padding: 32px; text-align: center; margin: 36px 0; }
    .cta-title { font-size: 18px; font-weight: 800; color: #f1f5f9; margin: 0 0 8px; }
    .cta-sub { font-size: 13px; color: #64748b; margin: 0 0 24px; line-height: 1.65; }
    .cta-btn { display: inline-block; background: #f97316; color: #ffffff; font-size: 14px; font-weight: 800; padding: 14px 32px; border-radius: 10px; text-decoration: none; letter-spacing: 0.5px; }
    .cal-block { background: #111827; border: 1px solid #1e293b; border-radius: 14px; padding: 24px 28px; display: flex; align-items: center; gap: 20px; margin: 0 0 36px; }
    .cal-text { flex: 1; text-align: left; }
    .cal-title { font-size: 15px; font-weight: 700; color: #f1f5f9; margin: 0 0 4px; }
    .cal-sub { font-size: 12px; color: #64748b; margin: 0; }
    .cal-btn { display: inline-block; background: transparent; border: 1.5px solid #f97316; color: #f97316; font-size: 13px; font-weight: 700; padding: 10px 20px; border-radius: 9px; text-decoration: none; white-space: nowrap; flex-shrink: 0; }
    .sig { color: #94a3b8; font-size: 14px; line-height: 1.75; margin: 0; }
    .sig-name { color: #f1f5f9; font-weight: 700; font-size: 15px; }
    .sig-title { color: #64748b; font-size: 13px; }
    .footer { padding: 24px 40px; border-top: 1px solid #1e293b; text-align: center; }
    .footer-text { font-size: 12px; color: #334155; line-height: 1.8; margin: 0; }
    .footer-link { color: #475569; text-decoration: none; }
  </style>
</head>
<body>
<div class="wrapper">

  <div class="header">
    <p class="logo-text">KOJIE<span class="logo-dot">.</span>WORKS</p>
    <p class="tagline">Verified AI Systems &middot; Multi-Agent Verified Nuclear D&D Platform</p>
  </div>

  <div class="body">
    <p class="greeting">Dear ${firstName},</p>
    <p class="intro">
      Thank you for registering with Kojie.works. Your access to 267 free engineering calculators is active immediately — no subscription required, no credit card, no paywall.
    </p>
    <p class="intro-p">
      Kojie.works covers 19 engineering domains: nuclear decommissioning (DCGL, MARSSIM, ALARA, WRS), electrical &amp; instrumentation (arc flash, NEC wire sizing, transformer sizing), data center commissioning (NFPA 110 load bank testing, UPS transfer, N+1/2N redundancy, MTBF/system availability), construction management (project feasibility estimator for executives, structural design, MEP sizing), project controls (EVM, TCPI, Monte Carlo), oil &amp; gas process engineering, civil &amp; structural, HVAC, pipefitters, machine shop, and more. Every tool calibrated to the actual code standard.
    </p>

    <p class="section-label">Complimentary Tools — No Account Required</p>

    <a href="${toolsBase}/dcgl-calculator" class="tool-card">
      <span class="tool-icon">&#9762;</span>
      <p class="tool-name">DCGL Calculator</p>
      <p class="tool-desc">Derive DCGL<sub>W</sub> and DCGL<sub>EMC</sub> for C-14 and H-3 against 10 CFR 20.1402 criteria. Produces values consistent with what NRC staff reviewers expect to see in a Final Status Survey report.</p>
      <span class="tool-link">Open DCGL Calculator &rarr;</span>
    </a>

    <a href="${toolsBase}/dac-calculator" class="tool-card">
      <span class="tool-icon">&#128168;</span>
      <p class="tool-name">DAC / Inhalation Dose Calculator</p>
      <p class="tool-desc">Field and analytical modes for gross alpha and beta/gamma air sampling. Conservative method assigns all activity to the limiting isotope — consistent with standard HP conservative practice per 10 CFR 835.702.</p>
      <span class="tool-link">Open DAC Calculator &rarr;</span>
    </a>

    <a href="${toolsBase}/sum-of-fractions" class="tool-card">
      <span class="tool-icon">&#8721;</span>
      <p class="tool-name">Sum of Fractions Calculator</p>
      <p class="tool-desc">Evaluate multi-isotope RWP compliance against DAC limits using Analytical, Field (gross reading), or Manual entry modes. Outputs a compliant Sum of Fractions table suitable for RWP documentation.</p>
      <span class="tool-link">Open Sum of Fractions &rarr;</span>
    </a>

    <a href="${toolsBase}/waste-classification" class="tool-card">
      <span class="tool-icon">&#9832;</span>
      <p class="tool-name">Waste Classification Tool</p>
      <p class="tool-desc">Classify low-level radioactive waste against 10 CFR 61 Class A/B/C thresholds. Handles mixed waste streams and generates a classification summary for disposal documentation.</p>
      <span class="tool-link">Open Waste Classification &rarr;</span>
    </a>

    <hr class="divider" />

    <p class="section-label">Technical Reading</p>
    <div>
      <div class="blog-item">
        <p class="blog-cat">Software</p>
        <p class="blog-title">The Only Purpose-Built MARSSIM Final Status Survey Software in 2026</p>
        <a href="${toolsBase}/blog/marssim-software-2026" class="blog-link">Read article &rarr;</a>
      </div>
      <div class="blog-item">
        <p class="blog-cat">Technical Guide</p>
        <p class="blog-title">DCGL Calculator for C-14 and H-3: NRC Unrestricted Release Criteria Explained</p>
        <a href="${toolsBase}/blog/dcgl-calculator-guide" class="blog-link">Read article &rarr;</a>
      </div>
      <div class="blog-item">
        <p class="blog-cat">Statistics</p>
        <p class="blog-title">Wilcoxon Rank Sum Test for MARSSIM: A Practical Step-by-Step Guide</p>
        <a href="${toolsBase}/blog/wrs-test-marssim" class="blog-link">Read article &rarr;</a>
      </div>
      <div class="blog-item">
        <p class="blog-cat">Compliance</p>
        <p class="blog-title">H-3 Survey Methods: Why Scan Surveys Don't Work and What NRC Actually Requires</p>
        <a href="${toolsBase}/blog/h3-tritium-survey-methods" class="blog-link">Read article &rarr;</a>
      </div>
    </div>

    <div class="cta-block">
      <p class="cta-title">Kojie.works — Full Platform Access</p>
      <p class="cta-sub">
        The full platform integrates a four-agent AI consensus engine, MARSSIM survey unit management, ALARA documentation, progress claims, a legal compliance hub, photo and measurement libraries, Monte Carlo dose modelling, and white-label reporting — covering the complete project lifecycle from initial characterisation through NRC licence termination.
      </p>
      <a href="${platformUrl}" class="cta-btn">Access the Platform</a>
    </div>

    <div class="cal-block">
      <div class="cal-text">
        <p class="cal-title">Prefer to talk through it first?</p>
        <p class="cal-sub">15 minutes with Kojie — no pitch, just straight answers about your project.</p>
      </div>
      <a href="https://calendly.com/cpwe" class="cal-btn">Schedule a Call &#8594;</a>
    </div>

    <p class="sig">
      If you have questions about whether Kojie.works is the right fit for your project, please reply directly to this message.<br /><br />
      Regards,<br /><br />
      <span class="sig-name">Robert A. Collins</span><br />
      <span class="sig-title">Principal Consultant &mdash; Radiological Engineering<br />
      Guardian Posse, LLC &nbsp;&middot;&nbsp; kojie@guardianposse.com</span>
    </p>
  </div>

  <div class="footer">
    <p class="footer-text">
      Verified AI Systems &middot; Guardian Posse, LLC &middot; Russellville, AR 72802<br />
      <a href="mailto:kojie@guardianposse.com" class="footer-link" style="color:#f97316;">kojie@guardianposse.com</a>
      &nbsp;&middot;&nbsp;
      <a href="${toolsBase}" class="footer-link">Free Tools</a>
      &nbsp;&middot;&nbsp;
      <a href="${PORTAL_LINK}" class="footer-link">Manage Billing</a>
      <br /><br />
      <span style="color:#334155;">You received this message because you registered at Kojie.works. To unsubscribe, reply with &ldquo;unsubscribe&rdquo; in the subject line.</span>
    </p>
  </div>

</div>
</body>
</html>`.trim();

  const text = `Dear ${firstName},

Thank you for registering with Kojie.works. Your access to 267 free engineering calculators is active immediately — no subscription required, no credit card, no paywall.

Kojie.works covers 19 engineering domains: nuclear decommissioning (DCGL, MARSSIM, ALARA, WRS), electrical & instrumentation (arc flash, NEC wire sizing, transformer sizing), data center commissioning (NFPA 110 load bank testing, UPS transfer, N+1/2N redundancy, MTBF/availability), construction management (project feasibility estimator for C-suite initial design, structural, MEP sizing), project controls (EVM, TCPI, Monte Carlo), oil & gas process engineering, civil & structural, HVAC, pipefitters, machine shop, and more. Every tool calibrated to the actual code standard.

────────────────────────────────────────
COMPLIMENTARY TOOLS — NO ACCOUNT REQUIRED
────────────────────────────────────────

DCGL Calculator
Derive DCGL_W and DCGL_EMC for C-14 and H-3 against 10 CFR 20.1402 criteria.
${toolsBase}/dcgl-calculator

DAC / Inhalation Dose Calculator
Field and analytical modes for gross alpha and beta/gamma air sampling. Conservative method per 10 CFR 835.702.
${toolsBase}/dac-calculator

Sum of Fractions Calculator
Multi-isotope RWP compliance evaluation against DAC limits.
${toolsBase}/sum-of-fractions

Waste Classification Tool
Classify LLW against 10 CFR 61 Class A/B/C thresholds.
${toolsBase}/waste-classification

────────────────────────────────────────
TECHNICAL READING
────────────────────────────────────────

The Only Purpose-Built MARSSIM Final Status Survey Software in 2026
${toolsBase}/blog/marssim-software-2026

DCGL Calculator for C-14 and H-3: NRC Unrestricted Release Criteria Explained
${toolsBase}/blog/dcgl-calculator-guide

Wilcoxon Rank Sum Test for MARSSIM: A Practical Step-by-Step Guide
${toolsBase}/blog/wrs-test-marssim

H-3 Survey Methods: Why Scan Surveys Don't Work and What NRC Actually Requires
${toolsBase}/blog/h3-tritium-survey-methods

────────────────────────────────────────
FULL PLATFORM ACCESS
────────────────────────────────────────

The full Kojie.works platform includes a four-agent AI consensus engine, MARSSIM survey unit management, ALARA documentation, progress claims, legal compliance hub, photo and measurement libraries, Monte Carlo dose modelling, and white-label reporting — covering the complete project lifecycle from initial characterisation through NRC licence termination.

${platformUrl}

────────────────────────────────────────

If you have questions about whether Kojie.works is the right fit for your project, please reply directly to this message.

Regards,

Robert A. Collins
Principal Consultant — Radiological Engineering
Guardian Posse, LLC
kojie@guardianposse.com

────────────────────────────────────────
Verified AI Systems · Guardian Posse, LLC · Russellville, AR 72802
You received this message because you registered at Kojie.works.
To unsubscribe, reply with "unsubscribe" in the subject line.`.trim();

  const { error } = await resend.emails.send({
    from: FROM_ADDRESS,
    to:   [to],
    subject: 'Welcome to Kojie.works — Your complimentary tools are ready',
    html,
    text,
  });

  if (error) throw new Error(`Resend error: ${error.message}`);
}

const MAGNET_META: Record<string, { label: string; apiSlug: string; ext: string; tagline: string }> = {
  "marssim-checklist": {
    label: "MARSSIM FSS Field Checklist",
    apiSlug: "marssim-checklist",
    ext: "docx",
    tagline: "Your print-and-go NRC Final Status Survey reference is attached below.",
  },
  "dcgl-calculator-guide": {
    label: "DCGL & WRS Calculator Guide",
    apiSlug: "dcgl-calculator-guide",
    ext: "docx",
    tagline: "Step-by-step for soil, concrete, and metal surfaces — includes WRS test walkthrough and common mistakes.",
  },
  "nist-800-171-template": {
    label: "NIST 800-171 Self-Assessment Template",
    apiSlug: "nist-800-171-template",
    ext: "xlsx",
    tagline: "All 110 CUI security practices mapped with Implementation Status, POA&M, and Evidence columns ready to fill.",
  },
  "arc-flash-reference": {
    label: "Arc Flash Quick Reference Card",
    apiSlug: "arc-flash-reference",
    ext: "docx",
    tagline: "NFPA 70E PPE categories, approach boundaries, pre-task checklist, and incident energy formulas — field-ready.",
  },
};

function getApiBaseUrl(): string {
  const domain = process.env.REPLIT_DOMAINS?.split(',')[0];
  if (domain) return `https://${domain}/api-server`;
  return 'https://kojie.works/api-server';
}

export async function sendLeadMagnetEmail(to: string, name: string, magnetValue: string): Promise<void> {
  const meta = MAGNET_META[magnetValue];
  if (!meta) return sendWelcomeEmail(to, name);

  const firstName   = name?.split(' ')[0]?.trim() || 'there';
  const toolsBase   = getToolsBaseUrl();
  const platformUrl = getPlatformUrl();
  const apiBase     = getApiBaseUrl();
  const downloadUrl = `${apiBase}/api/documents/${meta.apiSlug}`;
  const resend      = getResend();

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your ${meta.label} — Kojie.works</title>
  <style>
    body { margin: 0; padding: 0; background: #0a0f1c; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .wrapper { max-width: 600px; margin: 0 auto; background: #0a0f1c; }
    .header { padding: 36px 40px 28px; border-bottom: 1px solid #1e293b; text-align: center; }
    .logo-text { font-size: 26px; font-weight: 900; color: #fff; letter-spacing: 2px; margin: 0; }
    .logo-dot { color: #f97316; }
    .tagline { color: #64748b; font-size: 12px; margin: 6px 0 0; letter-spacing: 0.5px; }
    .body { padding: 40px; }
    .greeting { font-size: 17px; font-weight: 700; color: #f1f5f9; margin: 0 0 14px; }
    .intro { color: #94a3b8; font-size: 15px; line-height: 1.75; margin: 0 0 28px; }
    .resource-card { background: #0d1829; border: 1px solid #f9731640; border-radius: 16px; padding: 28px 32px; text-align: center; margin: 0 0 32px; }
    .resource-icon { font-size: 40px; margin: 0 0 12px; }
    .resource-name { font-size: 18px; font-weight: 800; color: #f1f5f9; margin: 0 0 8px; }
    .resource-sub { font-size: 13px; color: #64748b; line-height: 1.65; margin: 0 0 22px; }
    .dl-btn { display: inline-block; background: #f97316; color: #fff; font-size: 15px; font-weight: 800; padding: 15px 36px; border-radius: 10px; text-decoration: none; letter-spacing: 0.5px; }
    .divider { border: none; border-top: 1px solid #1e293b; margin: 32px 0; }
    .section-label { font-size: 11px; font-weight: 700; color: #f97316; letter-spacing: 2px; text-transform: uppercase; margin: 0 0 16px; font-family: monospace; }
    .tool-card { background: #111827; border: 1px solid #1e293b; border-radius: 12px; padding: 16px 20px; margin: 0 0 10px; display: block; text-decoration: none; }
    .tool-name { font-size: 14px; font-weight: 700; color: #f1f5f9; margin: 0 0 3px; }
    .tool-desc { font-size: 12px; color: #64748b; margin: 0; }
    .tool-link { font-size: 11px; color: #f97316; font-weight: 600; margin: 8px 0 0; display: block; font-family: monospace; }
    .cta-block { background: #0d1829; border: 1px solid #f9731630; border-radius: 14px; padding: 28px; text-align: center; margin: 32px 0; }
    .cta-title { font-size: 17px; font-weight: 800; color: #f1f5f9; margin: 0 0 8px; }
    .cta-sub { font-size: 13px; color: #64748b; margin: 0 0 20px; line-height: 1.65; }
    .cta-btn { display: inline-block; background: #f97316; color: #fff; font-size: 13px; font-weight: 800; padding: 12px 28px; border-radius: 9px; text-decoration: none; }
    .cal-block { background: #111827; border: 1px solid #1e293b; border-radius: 12px; padding: 20px 24px; display: block; text-decoration: none; margin: 0 0 32px; }
    .cal-title { font-size: 14px; font-weight: 700; color: #f1f5f9; margin: 0 0 3px; }
    .cal-sub { font-size: 12px; color: #64748b; margin: 0 0 10px; }
    .cal-link { font-size: 12px; color: #f97316; font-weight: 700; font-family: monospace; }
    .sig { color: #94a3b8; font-size: 14px; line-height: 1.75; }
    .sig-name { color: #f1f5f9; font-weight: 700; }
    .footer { padding: 20px 40px; border-top: 1px solid #1e293b; text-align: center; }
    .footer-text { font-size: 11px; color: #334155; line-height: 1.8; margin: 0; }
    .footer-link { color: #475569; text-decoration: none; }
  </style>
</head>
<body>
<div class="wrapper">
  <div class="header">
    <p class="logo-text">KOJIE<span class="logo-dot">.</span>WORKS</p>
    <p class="tagline">Verified AI Systems &middot; Multi-Agent Verified Nuclear D&D Platform</p>
  </div>
  <div class="body">
    <p class="greeting">Here's your resource, ${firstName}.</p>
    <p class="intro">${meta.tagline}</p>

    <div class="resource-card">
      <div class="resource-icon">📄</div>
      <p class="resource-name">${meta.label}</p>
      <p class="resource-sub">Click the button below to download your file. If the button doesn't work, copy and paste the link into your browser.</p>
      <a href="${downloadUrl}" class="dl-btn">Download ${meta.label} &rarr;</a>
    </div>

    <p style="font-size:12px;color:#334155;text-align:center;margin:-16px 0 28px;">
      Direct link: <a href="${downloadUrl}" style="color:#475569;">${downloadUrl}</a>
    </p>

    <hr class="divider" />
    <p class="section-label">While you have it open — free tools, no account</p>

    <a href="${toolsBase}/dcgl-calculator" class="tool-card">
      <p class="tool-name">&#9762; DCGL Calculator</p>
      <p class="tool-desc">Derive DCGL_W and DCGL_EMC for C-14 and H-3. 10 CFR 20.1402 unrestricted release criteria.</p>
      <span class="tool-link">Open DCGL Calculator &rarr;</span>
    </a>
    <a href="${toolsBase}/wrs-calculator" class="tool-card">
      <p class="tool-name">&#x2211; WRS / Sign Test</p>
      <p class="tool-desc">MARSSIM Wilcoxon Rank Sum clearance — Class 1, 2 & 3 survey units.</p>
      <span class="tool-link">Open WRS Calculator &rarr;</span>
    </a>
    <a href="${toolsBase}/arc-flash-calculator" class="tool-card">
      <p class="tool-name">&#9889; Arc Flash Calculator</p>
      <p class="tool-desc">NFPA 70E incident energy &amp; PPE category. Lee method + NEC 110.16 compliance check.</p>
      <span class="tool-link">Open Arc Flash Calculator &rarr;</span>
    </a>

    <hr class="divider" />

    <div class="cta-block">
      <p class="cta-title">Kojie.works — Full Platform Access</p>
      <p class="cta-sub">4-agent AI consensus · MARSSIM survey management · ALARA documentation · Monte Carlo dose modelling · progress claims · white-label NRC reports — complete D&amp;D lifecycle.</p>
      <a href="${platformUrl}" class="cta-btn">Access the Platform</a>
    </div>

    <a href="https://calendly.com/cpwe" class="cal-block">
      <p class="cal-title">Prefer to talk through it first?</p>
      <p class="cal-sub">15 minutes with Kojie — no pitch, straight answers about your project.</p>
      <span class="cal-link">Schedule a Call &rarr;</span>
    </a>

    <p class="sig">
      Reply to this email with any questions about the resource or the platform.<br /><br />
      Regards,<br /><br />
      <span class="sig-name">Robert A. Collins</span><br />
      <span style="color:#64748b;font-size:13px;">Principal Consultant — Radiological Engineering<br />
      Guardian Posse, LLC &nbsp;&middot;&nbsp; kojie@guardianposse.com</span>
    </p>
  </div>
  <div class="footer">
    <p class="footer-text">
      Verified AI Systems &middot; Guardian Posse, LLC &middot; Russellville, AR 72802<br />
      <a href="mailto:kojie@guardianposse.com" class="footer-link" style="color:#f97316;">kojie@guardianposse.com</a>
      &nbsp;&middot;&nbsp;
      <a href="${toolsBase}" class="footer-link">166 Free Tools</a>
      &nbsp;&middot;&nbsp;
      <a href="${PORTAL_LINK}" class="footer-link">Manage Billing</a>
      <br /><br />
      <span style="color:#334155;">You received this because you requested a resource from Kojie.works. Reply with "unsubscribe" to opt out.</span>
    </p>
  </div>
</div>
</body>
</html>`.trim();

  const text = `Here's your resource, ${firstName}.

${meta.tagline}

DOWNLOAD LINK
${downloadUrl}

────────────────────────────────────────
FREE TOOLS — NO ACCOUNT REQUIRED
────────────────────────────────────────

DCGL Calculator
${toolsBase}/dcgl-calculator

WRS / Sign Test
${toolsBase}/wrs-calculator

Arc Flash Calculator
${toolsBase}/arc-flash-calculator

────────────────────────────────────────
FULL PLATFORM ACCESS
────────────────────────────────────────

4-agent AI consensus · MARSSIM survey management · ALARA documentation · Monte Carlo dose modelling · progress claims · white-label NRC reports.

${platformUrl}

Schedule a call: https://calendly.com/cpwe

────────────────────────────────────────

Reply to this email with any questions.

Robert A. Collins
Principal Consultant — Radiological Engineering
Guardian Posse, LLC · kojie@guardianposse.com

Verified AI Systems · Guardian Posse, LLC · Russellville, AR 72802
You received this because you requested a resource from Kojie.works.`.trim();

  const { error } = await resend.emails.send({
    from: FROM_ADDRESS,
    to:   [to],
    subject: `Your ${meta.label} — Kojie.works`,
    html,
    text,
  });

  if (error) throw new Error(`Resend magnet email error: ${error.message}`);
}
