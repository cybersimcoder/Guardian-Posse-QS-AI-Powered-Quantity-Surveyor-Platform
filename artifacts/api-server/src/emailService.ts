import nodemailer from 'nodemailer';

const FROM_EMAIL = 'cpweaeo@gmail.com';
const FROM_NAME = 'Robert Collins | Kojie.works';

function getTransporter() {
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!pass) throw new Error('GMAIL_APP_PASSWORD environment variable is not set');
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: FROM_EMAIL, pass },
  });
}

function getToolsBaseUrl(): string {
  const domains = process.env.REPLIT_DOMAINS?.split(',')[0];
  if (domains) return `https://${domains}/kojie-tools`;
  return 'https://kojie.works';
}

function getPlatformUrl(): string {
  const domains = process.env.REPLIT_DOMAINS?.split(',')[0];
  if (domains) return `https://${domains}/guardian-qs`;
  return 'https://kojie.works/platform';
}

export async function sendWelcomeEmail(to: string, name: string): Promise<void> {
  const firstName = name?.split(' ')[0] ?? 'there';
  const toolsBase = getToolsBaseUrl();
  const platformUrl = getPlatformUrl();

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
    .header { background: linear-gradient(135deg, #0a0f1c 0%, #111827 100%); padding: 40px 40px 32px; border-bottom: 1px solid #1e293b; text-align: center; }
    .logo-text { font-size: 28px; font-weight: 900; color: #ffffff; letter-spacing: 2px; margin: 0; }
    .logo-dot { color: #00ffc8; }
    .tagline { color: #64748b; font-size: 13px; margin: 6px 0 0; letter-spacing: 0.5px; }
    .body { padding: 40px; }
    .greeting { font-size: 20px; font-weight: 700; color: #f1f5f9; margin: 0 0 16px; }
    .intro { color: #94a3b8; font-size: 15px; line-height: 1.7; margin: 0 0 32px; }
    .section-label { font-size: 11px; font-weight: 700; color: #00ffc8; letter-spacing: 2px; text-transform: uppercase; margin: 0 0 16px; font-family: monospace; }
    .tools-grid { display: block; margin: 0 0 36px; }
    .tool-card { background: #111827; border: 1px solid #1e293b; border-radius: 12px; padding: 20px 24px; margin: 0 0 12px; text-decoration: none; display: block; }
    .tool-card:hover { border-color: #00ffc8; }
    .tool-icon { font-size: 24px; margin: 0 0 8px; display: block; }
    .tool-name { font-size: 15px; font-weight: 700; color: #f1f5f9; margin: 0 0 4px; }
    .tool-desc { font-size: 13px; color: #64748b; margin: 0; line-height: 1.5; }
    .tool-link { font-size: 12px; color: #00ffc8; font-weight: 600; margin: 8px 0 0; display: block; font-family: monospace; }
    .divider { border: none; border-top: 1px solid #1e293b; margin: 32px 0; }
    .blog-item { padding: 16px 0; border-bottom: 1px solid #1e293b; }
    .blog-item:last-child { border-bottom: none; }
    .blog-cat { font-size: 10px; font-weight: 700; color: #d4a843; letter-spacing: 1.5px; text-transform: uppercase; font-family: monospace; }
    .blog-title { font-size: 14px; font-weight: 600; color: #e2e8f0; margin: 4px 0; line-height: 1.4; }
    .blog-link { font-size: 12px; color: #00ffc8; text-decoration: none; font-family: monospace; }
    .cta-block { background: linear-gradient(135deg, #00ffc820, #00ffc808); border: 1px solid #00ffc830; border-radius: 16px; padding: 32px; text-align: center; margin: 36px 0; }
    .cta-title { font-size: 18px; font-weight: 800; color: #f1f5f9; margin: 0 0 8px; }
    .cta-sub { font-size: 13px; color: #64748b; margin: 0 0 24px; line-height: 1.6; }
    .cta-btn { display: inline-block; background: #00ffc8; color: #0a0f1c; font-size: 14px; font-weight: 800; padding: 14px 32px; border-radius: 10px; text-decoration: none; letter-spacing: 0.5px; }
    .footer { padding: 24px 40px; border-top: 1px solid #1e293b; text-align: center; }
    .footer-text { font-size: 12px; color: #334155; line-height: 1.6; }
    .footer-email { color: #00ffc8; text-decoration: none; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <p class="logo-text">KOJIE<span class="logo-dot">.</span>WORKS</p>
      <p class="tagline">Nuclear Decommissioning Platform &middot; Powered by Guardian Posse</p>
    </div>

    <div class="body">
      <p class="greeting">Hi ${firstName},</p>
      <p class="intro">
        Welcome to Kojie.works — the only purpose-built AI platform for MARSSIM Final Status Survey management and nuclear decommissioning compliance. I wanted to personally reach out and give you immediate access to our free tools and resources, no subscription required.
        <br /><br />
        Whether you're managing a research reactor, a university lab, or a hospital nuclear medicine programme, these tools are built specifically for C-14 and H-3 — the two isotopes that dominate most D&amp;D projects.
      </p>

      <p class="section-label">Free Tools — Use Them Right Now</p>
      <div class="tools-grid">

        <a href="${toolsBase}/dcgl-calculator" class="tool-card" style="text-decoration:none;">
          <span class="tool-icon">☢️</span>
          <p class="tool-name">DCGL Calculator</p>
          <p class="tool-desc">Calculate DCGL_W and DCGL_EMC for C-14 and H-3 against 10 CFR 20.1402 unrestricted release criteria. Get the exact values NRC reviewers expect to see.</p>
          <span class="tool-link">Open DCGL Calculator →</span>
        </a>

        <a href="${toolsBase}/wrs-calculator" class="tool-card" style="text-decoration:none;">
          <span class="tool-icon">📊</span>
          <p class="tool-name">WRS Test Calculator</p>
          <p class="tool-desc">Run a full Wilcoxon Rank Sum test with proper tie correction — the exact statistical test MARSSIM requires for every survey unit. Most Excel templates get the tie correction wrong.</p>
          <span class="tool-link">Open WRS Calculator →</span>
        </a>

        <a href="${toolsBase}/marssim" class="tool-card" style="text-decoration:none;">
          <span class="tool-icon">📋</span>
          <p class="tool-name">MARSSIM FSS Planning Guide</p>
          <p class="tool-desc">A plain-English breakdown of NUREG-1575 requirements: survey unit classification, sample size calculation, MDC verification, and the FSS report structure NRC expects.</p>
          <span class="tool-link">Read the Guide →</span>
        </a>

      </div>

      <hr class="divider" />

      <p class="section-label">Recommended Reading — Expert Resources</p>
      <div>
        <div class="blog-item">
          <p class="blog-cat">Software</p>
          <p class="blog-title">The Only Purpose-Built MARSSIM Final Status Survey Software in 2026</p>
          <a href="${toolsBase}/blog/marssim-software-2026" class="blog-link">Read article →</a>
        </div>
        <div class="blog-item">
          <p class="blog-cat">Technical Guide</p>
          <p class="blog-title">DCGL Calculator for C-14 and H-3: NRC Unrestricted Release Criteria Explained</p>
          <a href="${toolsBase}/blog/dcgl-calculator-guide" class="blog-link">Read article →</a>
        </div>
        <div class="blog-item">
          <p class="blog-cat">Statistics</p>
          <p class="blog-title">Wilcoxon Rank Sum Test for MARSSIM: A Practical Step-by-Step Guide</p>
          <a href="${toolsBase}/blog/wrs-test-marssim" class="blog-link">Read article →</a>
        </div>
        <div class="blog-item">
          <p class="blog-cat">Compliance</p>
          <p class="blog-title">H-3 Survey Methods: Why Scan Surveys Don't Work and What NRC Actually Requires</p>
          <a href="${toolsBase}/blog/h3-tritium-survey-methods" class="blog-link">Read article →</a>
        </div>
      </div>

      <div class="cta-block">
        <p class="cta-title">Ready for the full platform?</p>
        <p class="cta-sub">
          The platform includes 4-agent AI consensus, MARSSIM survey unit management, progress claims, legal hub, photo library, Monte Carlo simulation, and white label rights — everything from initial characterisation through NRC licence termination.
        </p>
        <a href="${platformUrl}" class="cta-btn">Access Kojie.works Platform</a>
      </div>

      <p style="color:#64748b;font-size:14px;line-height:1.7;">
        If you have questions about whether Kojie is the right fit for your project, reply to this email directly. I personally review every enquiry — nuclear D&amp;D projects have unique constraints and I want to make sure the platform solves your actual problem before you commit.
        <br /><br />
        Robert Collins<br />
        <span style="color:#94a3b8;font-size:13px;">Collins Federal Services &middot; Consultant, Kojie.works</span>
      </p>
    </div>

    <div class="footer">
      <p class="footer-text">
        Kojie.works &middot; Powered by Guardian Posse LLC &middot; Kansas City, KS<br />
        <a href="mailto:kojie@kojie.works" class="footer-email">kojie@kojie.works</a>
        &middot; <a href="${toolsBase}" class="footer-email" style="color:#64748b;">Free Tools</a>
        &middot; <a href="https://billing.stripe.com/p/login/cNi9ATcfO4hd0rU7boasg00" class="footer-email" style="color:#64748b;">Manage Billing</a>
        <br /><br />
        <span style="color:#1e293b;">You're receiving this because you signed up at Kojie.works. Reply STOP to unsubscribe.</span>
      </p>
    </div>
  </div>
</body>
</html>
  `.trim();

  const text = `
Hi ${firstName},

Welcome to Kojie.works — the AI platform for MARSSIM Final Status Survey management.

FREE TOOLS (no account needed):
- DCGL Calculator: ${toolsBase}/dcgl-calculator
- WRS Test Calculator: ${toolsBase}/wrs-calculator
- MARSSIM FSS Planning Guide: ${toolsBase}/marssim

RECOMMENDED READING:
- MARSSIM Software 2026: ${toolsBase}/blog/marssim-software-2026
- DCGL Guide: ${toolsBase}/blog/dcgl-calculator-guide
- WRS Test Guide: ${toolsBase}/blog/wrs-test-marssim
- H-3 Survey Methods: ${toolsBase}/blog/h3-tritium-survey-methods

Access the full platform: ${platformUrl}

Questions? Reply to this email — I personally review every enquiry.

Robert Collins
Collins Federal Services · Consultant, Kojie.works
kojie@kojie.works
  `.trim();

  const transporter = getTransporter();
  await transporter.sendMail({
    from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
    to,
    subject: `Your free MARSSIM tools — Welcome to Kojie.works`,
    text,
    html,
  });
}
