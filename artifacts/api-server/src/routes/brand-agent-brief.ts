/**
 * GP Brand Agent Brief — /api/gp-brand/agent-brief/:partner
 *
 * Machine-readable brand instruction package designed specifically for a
 * Replit Agent running on an external partner project. Returns everything
 * the agent needs to bring the external site into GP co-brand:
 *   - Exact CSS variable declarations to inject
 *   - Ready-to-paste badge HTML (nav + footer variants)
 *   - Color palette with hex values + usage rules
 *   - Typography tokens
 *   - Text replacements (exact find → replace pairs)
 *   - A plain-English checklist the agent can verify against
 *   - The full agent prompt template (copy-paste into Replit Agent)
 *
 * Partners: artrails | codesearcher
 */

import { Router } from "express";

const router = Router();

// ── Partner definitions ───────────────────────────────────────────────────────

// codewitness.com added as the production domain for the CodeSearcher / code
// intelligence platform. Shares the same bridge as codesearcher but with its
// own domain identity so the agent prompt and badge URLs resolve correctly.
const PARTNERS: Record<string, {
  name: string;
  domain: string;
  replitUrl: string;
  accentColor: string;
  accentHex: string;
  accentRgb: string;
  emoji: string;
  tagline: string;
  bridgeEndpoint: string;
  inventionRef: string;
  patentRef: string;
  bridgePagePath: string;
}> = {
  artrails: {
    name: "DuckHuntingAR.com",
    domain: "duckhuntingar.com",
    replitUrl: "https://artrails.replit.app",
    accentColor: "amber",
    accentHex: "#F59E0B",
    accentRgb: "245, 158, 11",
    emoji: "🦆",
    tagline: "Duck Migration Intelligence — AI Governed by Guardian Posse™",
    bridgeEndpoint: "/api/artrails",
    inventionRef: "ARTB-CR",
    patentRef: "GP-NP-106",
    bridgePagePath: "/artrails-bridge",
  },
  codesearcher: {
    name: "CodeSearcher",
    domain: "codesearcher.replit.app",
    replitUrl: "https://codesearcher.replit.app",
    accentColor: "blue",
    accentHex: "#3B82F6",
    accentRgb: "59, 130, 246",
    emoji: "</>",
    tagline: "Code Search Intelligence — AI Security Governed by Guardian Posse™",
    bridgeEndpoint: "/api/codesearcher",
    inventionRef: "CSBA-CR",
    patentRef: "GP-NP-108",
    bridgePagePath: "/codesearcher-bridge",
  },
  codewitness: {
    name: "CodeWitness",
    domain: "codewitness.com",
    replitUrl: "https://codewitness.com",
    accentColor: "indigo",
    accentHex: "#6366F1",
    accentRgb: "99, 102, 241",
    emoji: "👁",
    tagline: "Code Intelligence & Audit — AI Security Governed by Guardian Posse™",
    bridgeEndpoint: "/api/codesearcher",
    inventionRef: "CSBA-CR",
    patentRef: "GP-NP-108",
    bridgePagePath: "/codesearcher-bridge",
  },
};

// ── GET /api/gp-brand/agent-brief/:partner ───────────────────────────────────

router.get("/gp-brand/agent-brief/:partner", (req, res) => {
  const partnerKey = (req.params as any).partner?.toLowerCase();
  const p = PARTNERS[partnerKey];

  if (!p) {
    return res.status(404).json({
      error: `Unknown partner: ${partnerKey}. Valid partners: ${Object.keys(PARTNERS).join(", ")}`,
    });
  }

  const gpApiBase = process.env["REPLIT_DEV_DOMAIN"]
    ? `https://${process.env["REPLIT_DEV_DOMAIN"]}`
    : "https://gpcybersecurity.com";

  const brief = {
    schema: "gp-brand-agent-brief-v1",
    generatedAt: new Date().toISOString(),
    forAgent: "Replit Agent on partner project",
    partner: {
      name: p.name,
      domain: p.domain,
      replitUrl: p.replitUrl,
    },
    sovereigntyProvider: {
      name: "Guardian Posse™",
      url: "https://gpcybersecurity.com",
      sdvosb: true,
      tagline: "Sovereign Intelligence — Receipted, Provable, Free",
      inventionRef: p.inventionRef,
      patentRef: p.patentRef,
    },

    // ── 1. COLOR PALETTE ──────────────────────────────────────────────────────
    colorPalette: {
      description: "Apply these CSS custom properties to :root in your main stylesheet or index.css",
      cssBlock: `
/* Guardian Posse™ Co-Brand Tokens — ${p.name} */
:root {
  /* GP Sovereign Green — primary brand color */
  --gp-emerald:       #10B981;
  --gp-emerald-light: #34D399;
  --gp-emerald-dark:  #059669;
  --gp-emerald-bg:    rgba(16, 185, 129, 0.08);
  --gp-emerald-border:rgba(16, 185, 129, 0.30);

  /* Partner accent — ${p.accentColor} */
  --partner-accent:       ${p.accentHex};
  --partner-accent-bg:    rgba(${p.accentRgb}, 0.08);
  --partner-accent-border:rgba(${p.accentRgb}, 0.30);

  /* GP Dark background (use for badge/widget backgrounds) */
  --gp-bg:     #06192D;
  --gp-bg-mid: #0A1E35;
  --gp-card:   rgba(255,255,255,0.04);
  --gp-border: rgba(255,255,255,0.08);

  /* GP Text */
  --gp-text:         rgba(255,255,255,0.92);
  --gp-text-muted:   rgba(255,255,255,0.50);
  --gp-text-subtle:  rgba(255,255,255,0.30);
}`.trim(),
      swatches: [
        { name: "GP Emerald",       hex: "#10B981", usage: "Primary GP brand — headers, badges, active states" },
        { name: "GP Emerald Light", hex: "#34D399", usage: "Hover states, accents" },
        { name: "Partner Accent",   hex: p.accentHex, usage: `Partner identity — ${p.accentColor} for ${p.name} elements` },
        { name: "GP Dark BG",       hex: "#06192D", usage: "Widget and badge backgrounds" },
        { name: "GP Mid BG",        hex: "#0A1E35", usage: "Card backgrounds inside widgets" },
      ],
    },

    // ── 2. TYPOGRAPHY ─────────────────────────────────────────────────────────
    typography: {
      description: "Add to your <head>. Use these fonts for GP-branded elements.",
      fontLinkTag: `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" rel="stylesheet">`,
      usage: {
        body:      "Inter, system-ui, sans-serif",
        mono:      "JetBrains Mono, Menlo, monospace — use for receipt IDs, CRTA tags, invention refs",
        badgeText: "JetBrains Mono, 10-11px, uppercase tracking-widest",
      },
    },

    // ── 3. BADGE HTML (ready to paste) ───────────────────────────────────────
    badges: {
      description: "Paste the appropriate badge into your frontend. All badges are standalone — no JS required.",

      navBadge: {
        placement: "Top navigation bar — right side, beside main nav links",
        html: `<a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer"
   style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;
          border:1px solid rgba(16,185,129,0.4);border-radius:6px;
          background:rgba(16,185,129,0.06);font-family:'JetBrains Mono',monospace;
          font-size:11px;font-weight:600;color:#10B981;text-decoration:none;
          white-space:nowrap;">
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
  AI Governed · Guardian Posse™
</a>`,
      },

      footerBadge: {
        placement: "Site footer — bottom of page, center or left-aligned",
        html: `<div style="display:flex;align-items:center;gap:10px;padding:12px 16px;
            border:1px solid rgba(16,185,129,0.20);border-radius:8px;
            background:rgba(16,185,129,0.04);max-width:fit-content;">
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.5">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
  <div style="font-family:'JetBrains Mono',monospace;">
    <div style="font-size:11px;font-weight:700;color:#10B981;letter-spacing:0.05em;">GUARDIAN POSSE™</div>
    <div style="font-size:10px;color:rgba(255,255,255,0.40);margin-top:1px;">${p.tagline}</div>
  </div>
</div>`,
      },

      miniChip: {
        placement: "Beside AI-generated content, search results, or any output that is GP-governed",
        html: `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;
           border:1px solid rgba(16,185,129,0.35);border-radius:4px;
           background:rgba(16,185,129,0.06);font-family:'JetBrains Mono',monospace;
           font-size:9px;font-weight:700;color:#10B981;letter-spacing:0.08em;">
  &#x1F6E1; GP GOVERNED
</span>`,
      },

      markdownBadge: {
        placement: "README.md or documentation",
        markdown: `[![AI Governed by Guardian Posse™](https://img.shields.io/badge/AI%20Governor-Guardian%20Posse%E2%84%A2-10B981?style=flat&logo=shield)](https://gpcybersecurity.com)`,
      },
    },

    // ── 4. TEXT REPLACEMENTS ──────────────────────────────────────────────────
    textReplacements: {
      description: "Find these strings in your codebase and apply the replacements. These bring GP attribution into user-visible copy.",
      replacements: [
        {
          context: "Footer copyright or attribution",
          find:    ["Powered by AI", "Built with AI", "AI-powered", "AI features by"],
          replace: `AI Governed by Guardian Posse™ · <a href="https://gpcybersecurity.com">gpcybersecurity.com</a>`,
        },
        {
          context: "Page title or meta description",
          find:    [],
          append:  ` — AI Governed by Guardian Posse™`,
          note:    "Append to <title> and og:description if not already present",
        },
        {
          context: "AI output disclaimers",
          find:    ["AI-generated", "Generated by AI"],
          replace: `AI-governed by Guardian Posse™ (CRTA-receipted)`,
        },
      ],
    },

    // ── 5. SCRIPT BLOCK (optional live receipt widget) ────────────────────────
    liveReceiptWidget: {
      description: "Optional — paste before </body> to show a live CRTA receipt count badge that updates every 30s",
      scriptTag: `<script>
(function() {
  var API = "${gpApiBase}${p.bridgeEndpoint}/status";
  var el = document.createElement("div");
  el.id = "gp-live-receipt";
  el.style.cssText = "position:fixed;bottom:16px;right:16px;z-index:9999;font-family:'JetBrains Mono',monospace;font-size:10px;cursor:pointer;";
  el.onclick = function(){ window.open("https://gpcybersecurity.com","_blank"); };
  document.body.appendChild(el);
  function refresh() {
    fetch(API).then(function(r){ return r.json(); }).then(function(d) {
      el.innerHTML = '<a href="https://gpcybersecurity.com" target="_blank" style="display:flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid rgba(16,185,129,0.4);border-radius:6px;background:#06192D;color:#10B981;text-decoration:none;font-weight:700;">' +
        '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>' +
        (d.receiptsSealed || d.queriesStored || 0) + ' GP receipts</a>';
    }).catch(function(){});
  }
  refresh();
  setInterval(refresh, 30000);
})();
</script>`,
    },

    // ── 6. VERIFICATION CHECKLIST ─────────────────────────────────────────────
    verificationChecklist: [
      { id: "CSS-1",  task: "GP color tokens injected into :root in main stylesheet" },
      { id: "CSS-2",  task: "No hardcoded color values conflict with --gp-emerald or --partner-accent" },
      { id: "FONT-1", task: "Inter + JetBrains Mono font links added to <head>" },
      { id: "BADGE-1",task: "Nav badge present and links to https://gpcybersecurity.com" },
      { id: "BADGE-2",task: "Footer badge present with correct tagline" },
      { id: "BADGE-3",task: "Mini chip applied beside any AI-generated output" },
      { id: "META-1", task: "og:title and <title> include GP attribution" },
      { id: "META-2", task: "meta description updated" },
      { id: "ATTR-1", task: "Footer attribution updated to GP language" },
      { id: "LIVE-1", task: "(Optional) Live receipt widget script added before </body>" },
    ],

    // ── 7. AGENT PROMPT (ready to paste into Replit Agent) ───────────────────
    agentPrompt: {
      description: `Copy this entire prompt and paste it into the Replit Agent on the ${p.name} project.`,
      prompt: `You are updating the ${p.name} frontend (${p.replitUrl}) to be co-branded with Guardian Posse™.

Read the brand brief at: ${gpApiBase}/api/gp-brand/agent-brief/${partnerKey}

Then apply ALL of the following changes to this codebase:

1. **CSS Tokens** — Add the cssBlock from colorPalette to :root in the main stylesheet (or index.css / globals.css). Do not override existing site colors — add GP tokens alongside them.

2. **Fonts** — Add the fontLinkTag from typography into the <head> of index.html (or _document.tsx / layout.tsx).

3. **Nav Badge** — Add the navBadge HTML from badges into the top navigation bar, right-aligned beside the main nav links.

4. **Footer Badge** — Add the footerBadge HTML from badges into the site footer, bottom section.

5. **Mini Chip** — Apply the miniChip HTML beside any AI-generated output, search results, or content that is processed by the GP bridge.

6. **Text Replacements** — Apply all replacements from textReplacements: update footer attribution, page title, and any AI disclaimers.

7. **Markdown Badge** — Add the markdownBadge to README.md.

8. **(Optional) Live Receipt Widget** — Add the liveReceiptWidget scriptTag before </body> in the main HTML entry point.

After making all changes, walk through the verificationChecklist and confirm each item is complete.

DO NOT remove any existing site branding, colors, or functionality. GP brand is additive — it layers on top of the existing site identity.

The GP brand bridge API for this site is at: ${gpApiBase}${p.bridgeEndpoint}/status`,
    },

    // ── 8. QUICK REFERENCE ───────────────────────────────────────────────────
    quickReference: {
      bridgeStatusUrl:    `${gpApiBase}${p.bridgeEndpoint}/status`,
      intelligenceUrl:    `${gpApiBase}${p.bridgeEndpoint}/intel`,
      brandManifestUrl:   `${gpApiBase}${p.bridgeEndpoint}/brand-manifest`,
      agentBriefUrl:      `${gpApiBase}/api/gp-brand/agent-brief/${partnerKey}`,
      gpPlatformBridgePage: `${gpApiBase}${p.bridgePagePath}`,
      gpWebsite:          "https://gpcybersecurity.com",
    },
  };

  return res.json(brief);
});

// ── GET /api/gp-brand/partners ───────────────────────────────────────────────
// Lists all supported partners

router.get("/gp-brand/partners", (_req, res) => {
  return res.json({
    ok: true,
    partners: Object.entries(PARTNERS).map(([key, p]) => ({
      key,
      name: p.name,
      domain: p.domain,
      agentBriefUrl: `/api/gp-brand/agent-brief/${key}`,
      bridgeEndpoint: p.bridgeEndpoint,
      inventionRef: p.inventionRef,
      patentRef: p.patentRef,
    })),
  });
});

export default router;
