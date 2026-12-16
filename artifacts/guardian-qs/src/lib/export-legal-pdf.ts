import { jsPDF } from "jspdf";
import nucleusPcmNotice from "./nucleus-pcm-installation-notice.json";

const EFFECTIVE_DATE = "23 November 2026";
const VERSION = "v4.14.0";

const dark = [10, 15, 28] as [number, number, number];
const mid = [20, 30, 55] as [number, number, number];
const teal = [0, 255, 200] as [number, number, number];
const gold = [212, 168, 67] as [number, number, number];
const light = [160, 175, 200] as [number, number, number];
const muted = [100, 115, 140] as [number, number, number];

const TAB_TITLES: Record<string, string> = {
  privacy: "Privacy Policy",
  terms: "Terms of Service",
  cookies: "Cookies & Browser Storage Policy",
  "acceptable-use": "Acceptable Use Policy",
  dpa: "Data Processing Agreement",
  regulation: "Regulatory Compliance",
  payments: "Payments & Refunds",
  "software-license": "Software License Agreement",
  "government-contracts": "Government Contract Representations (FAR)",
};

// Eagle logo pre-fetched at module load
let _legalLogoDataUrl = "";
(async () => {
  try {
    const base = (import.meta as any).env?.BASE_URL?.replace(/\/$/, "") ?? "";
    const resp = await fetch(`${base}/eagle-logo.png`);
    if (!resp.ok) return;
    const blob = await resp.blob();
    await new Promise<void>(resolve => {
      const reader = new FileReader();
      reader.onload = () => { _legalLogoDataUrl = reader.result as string; resolve(); };
      reader.readAsDataURL(blob);
    });
  } catch { /* fall back to text */ }
})();

function addHeader(doc: jsPDF, title: string, page: number) {
  const w = doc.internal.pageSize.getWidth();

  // Background
  doc.setFillColor(...dark);
  doc.rect(0, 0, w, doc.internal.pageSize.getHeight(), "F");

  // Header bar
  doc.setFillColor(...mid);
  doc.rect(0, 0, w, 42, "F");

  // Teal accent stripe at top
  doc.setFillColor(...teal);
  doc.rect(0, 0, w, 2, "F");

  // Teal separator
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.5);
  doc.line(0, 42, w, 42);

  // Eagle logo
  const logoX = 10, logoY = 6, logoSize = 24;
  if (_legalLogoDataUrl) {
    doc.setFillColor(8, 12, 24);
    doc.roundedRect(logoX - 1, logoY - 1, logoSize + 2, logoSize + 2, 3, 3, "F");
    doc.setDrawColor(...teal);
    doc.setLineWidth(0.3);
    doc.roundedRect(logoX - 1, logoY - 1, logoSize + 2, logoSize + 2, 3, 3, "S");
    doc.addImage(_legalLogoDataUrl, "PNG", logoX, logoY, logoSize, logoSize);
  } else {
    doc.setFillColor(...teal);
    doc.roundedRect(logoX, logoY, logoSize, logoSize, 3, 3, "F");
    doc.setTextColor(...dark);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text("K", logoX + logoSize / 2, logoY + logoSize / 2 + 2, { align: "center" });
  }

  // Brand text
  const textX = logoX + logoSize + 5;
  doc.setTextColor(...teal);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("KOJIE", textX, 17);

  doc.setTextColor(...gold);
  doc.setFontSize(6);
  doc.setFont("helvetica", "bold");
  doc.text("POWERED BY GUARDIAN POSSE", textX, 23);

  doc.setTextColor(...light);
  doc.setFontSize(6);
  doc.setFont("helvetica", "normal");
  doc.text(`${title}  ·  ${VERSION}  ·  Effective ${EFFECTIVE_DATE}`, textX, 30);

  doc.setTextColor(...muted);
  doc.setFontSize(5.5);
  doc.text(title === TAB_TITLES.privacy || title === TAB_TITLES.terms
    ? "Guardian Posse, LLC · Platform policy · Deployment-specific obligations remain separately governed."
    : "WCOC Elk Creek Generating Station Decommissioning  ·  Guardian Posse Federal", textX, 36);

  if (page > 1) {
    doc.setTextColor(...muted);
    doc.setFontSize(7);
    doc.text(`Page ${page}`, w - 12, 24, { align: "right" });
  }
}

function addFooter(doc: jsPDF, currentTab?: string) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...mid);
  doc.setLineWidth(0.3);
  doc.line(10, h - 16, w - 10, h - 16);
  doc.setTextColor(...muted);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text(currentTab === "privacy" || currentTab === "terms"
    ? "Guardian Posse, LLC · guardianposse.com · Jurisdiction and obligations follow the applicable policy and agreement."
    : "Verified AI Systems · Guardian QS  ·  kojie@guardianposse.com  ·  Kansas Law / KDHE K.A.R. 28-35 / 10 CFR 20.1402", 10, h - 9);
  doc.setTextColor(...gold);
  doc.setFont("helvetica", "bold");
  doc.text("KOJIE", w - 10, h - 9, { align: "right" });
}

function addSection(doc: jsPDF, y: number, title: string, lines: string[], pageW: number, currentTab?: string): number {
  if (y > 240) {
    addFooter(doc, currentTab);
    doc.addPage();
    addHeader(doc, TAB_TITLES[currentTab ?? "privacy"] ?? title, doc.getNumberOfPages());
    y = 50;
  }
  doc.setFillColor(20, 30, 50);
  doc.roundedRect(10, y, pageW - 20, 9, 2, 2, "F");
  doc.setTextColor(...teal);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text(title, 14, y + 6.5);
  y += 14;

  doc.setTextColor(...light);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  for (const line of lines) {
    const isItem = line.startsWith("• ");
    const wrapped: string[] = doc.splitTextToSize(line, pageW - (isItem ? 32 : 20));
    for (const row of wrapped) {
      if (y > 255) {
        addFooter(doc, currentTab);
        doc.addPage();
        addHeader(doc, TAB_TITLES[currentTab ?? "privacy"] ?? "", doc.getNumberOfPages());
        y = 50;
      }
      doc.setTextColor(...(isItem ? muted : light));
      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.text(row, isItem ? 18 : 10, y);
      y += 5.5;
    }
    if (!isItem) y += 1;
  }
  return y + 6;
}

export function exportLegalPDF(tab: string) {
  // Privacy/terms export the actual current policy, not the historical
  // project-specific condensed copy below. Refuse stale/mismatched DOM.
  const policy = tab === "privacy" || tab === "terms"
    ? document.getElementById("legal-policy-content") : null;
  let policyLines: string[] | null = null;
  if (tab === "privacy" || tab === "terms") {
    const text = policy?.innerText ?? policy?.textContent ?? "";
    if (policy?.dataset.legalTab !== tab || !text.includes(nucleusPcmNotice.version))
      throw new Error("Current privacy/terms policy is not rendered; refusing a stale PDF export.");
    policyLines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
  }
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const title = TAB_TITLES[tab] || "Legal Document";

  addHeader(doc, title, 1);

  let y = 50;
  if (policyLines) {
    y = addSection(doc, y, `${title} - current displayed policy`, [
      `Effective Date: ${EFFECTIVE_DATE} | Version: ${VERSION}`,
      ...policyLines,
    ], pageW, tab);
    addFooter(doc, tab);
    doc.save(`KojieAI_${title.replace(/\s+/g, "_")}_${VERSION}.pdf`);
    return;
  }

  // Cover intro block
  doc.setFillColor(0, 30, 25);
  doc.roundedRect(10, y, pageW - 20, 28, 3, 3, "F");
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.3);
  doc.roundedRect(10, y, pageW - 20, 28, 3, 3, "S");
  doc.setTextColor(...teal);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(title, pageW / 2, y + 10, { align: "center" });
  doc.setTextColor(...gold);
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.text("WCOC Elk Creek Generating Station Decommissioning  ·  Guardian Posse Federal / James Collins", pageW / 2, y + 17, { align: "center" });
  doc.setTextColor(...muted);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text(`Effective Date: ${EFFECTIVE_DATE}  ·  Version: ${VERSION}  ·  Governing Law: State of Kansas`, pageW / 2, y + 23, { align: "center" });
  y += 34;

  if (tab === "privacy") {
    y = addSection(doc, y, "1. Who We Are", [
      "Kojie is operated by Guardian Posse LLC, deployed for Guardian Posse Federal for the WCOC Elk Creek Generating Station nuclear decommissioning project at 1 Elk Creek Plant Road, Burlington, KS 66839.",
      "This platform operates under Kansas law, federal NRC regulations (10 CFR Part 20), and Kansas Department of Health and Environment (KDHE) K.A.R. 28-35 radiation protection regulations.",
    ], pageW, tab);
    y = addSection(doc, y, "2. Data We Collect", [
      "• Site Investigation Photos (ECGS- prefix survey units across 84 units, 5 buildings) — AI quantity surveying & progress documentation",
      "• Radiation Survey Data (SENSITIVE) — C-14, H-3, Co-60, Cs-137. DCGL_W: C-14 18,000 · H-3 350,000 (LSC only) · Co-60 8,200 · Cs-137 28,000 dpm/100cm².",
      "• Hot-Zone Records — Aux Bldg Rm 3017 (Floor 3) and Rm 2007 (Floor 2) Class 1 designations; Containment & SFP work zones",
      "• Progress Claims & BOQ — $487.5M lump-sum contract, 5-tranche milestone schedule (T1–T5)",
      "• Project Schedules (SENSITIVE) — Primavera P6 XER / CSV / XLSX up to 50 MB; parsed activities (task code, name, dates, float, % complete, WBS, resource labels), promotable into new projects",
      "• 4-Agent Consensus Logs — SecuritySentinel/Grok, AiOracle/GPT-5, DataWizard/Gemini, ComplianceChief/Claude",
      "• Sovereign 144 Hashes — SHA-256 audit trail for all verified measurements",
      "• Device & Usage Data — Browser type, anonymised IP (after 90 days), feature usage",
    ], pageW, tab);
    y = addSection(doc, y, "3. AI Analysis Processing", [
      "Site photos and survey data are processed by the 4-Agent Consensus Engine. All model providers (Google, OpenAI, Anthropic, xAI) operate under enterprise APIs prohibiting training on customer data.",
      "Text-mode LLM use (Schedule Q&A, Site Intelligence Brief, document chat): the same providers receive a deterministic structured context (project header, summary stats, schedule diff stats, top-relevant activity rows) plus the user's question. Responses are shown to the user and are not retained in the AI Interaction Log beyond the request unless the user saves them.",
      "All AI processing occurs within the United States. Data is transmitted over TLS 1.3, processed in-memory, and not stored by sub-processors.",
    ], pageW, tab);
    y = addSection(doc, y, "4. Sovereign 144 Verification", [
      "A SHA-256 hash is generated for every verified measurement. This hash is one-directional (cannot reconstruct source data), tamper-evident, and retained for the full 10-year NRC decommissioning record period.",
    ], pageW, tab);
    y = addSection(doc, y, "5. Data Rights", [
      "• Full Export: All Elk Creek Generating Station project data, survey records, BOQ, and AI logs available in JSON/PDF",
      "• Correction: Request correction of any inaccurate project, survey, or financial data",
      "• AI Decision Review: Request human review of any 4-Agent Consensus result used in a progress claim",
      "• Audit Trail Access: Full Sovereign 144 audit trail available to WCOC and Guardian Posse Federal",
      "Contact: kojie@guardianposse.com or your Guardian Posse Federal project representative",
    ], pageW, tab);
    y = addSection(doc, y, "6. Retention Schedule", [
      "• Site Investigation Photos (ECGS): 10 years post-project — 10 CFR 50.75(g) NRC decommissioning records",
      "• MARSSIM Survey Data (C-14, H-3, Co-60, Cs-137): 10 years minimum — 10 CFR 50.75(g) / NUREG-1757",
      "• Schedule Snapshots (XER / CSV / XLSX): Project lifetime + 24 months — deletable by uploader at any time",
      "• Progress Claims & BOQ ($487.5M): 7 years — Kansas contract law",
      "• Sovereign 144 Hashes: Indefinite — NRC decommissioning audit requirements",
      "• AI Consensus Logs: 10 years — NRC decommissioning record requirements",
      "• Account & Access Data: Project lifetime + 24 months",
    ], pageW, tab);
  } else if (tab === "cookies") {
    y = addSection(doc, y, "1. Cookies We Set (First-Party)", [
      "guardianposse.com itself sets a single first-party cookie, strictly necessary for the user interface:",
      "• sidebar_state — guardianposse.com (first-party). Remembers whether the left navigation sidebar is open or collapsed. Duration: 7 days. Category: Strictly necessary.",
      "guardianposse.com does not set any other first-party cookies. It does not embed Google Tag Manager, Google Analytics, Hotjar, Segment, Mixpanel, LinkedIn Insight, or TikTok Pixel.",
    ], pageW, tab);
    y = addSection(doc, y, "2. Meta (Facebook) Pixel — Marketing Landing Page Only", [
      "The public marketing landing page at guardianposse.com/ loads the Meta Pixel (ID 877133066350332) from connect.facebook.net for advertising conversion measurement. The Pixel fires PageView on load and additional track events on paywall interactions (e.g. checkout start). Authenticated app surfaces beyond the landing page do not fire new Pixel events.",
      "Cookies set as a result of loading the Pixel:",
      "• _fbp (.guardianposse.com) — Meta browser identifier. Duration: 90 days.",
      "• _fbc (.guardianposse.com) — click identifier set when the visit originated from a Meta ad click (fbclid). Duration: 90 days.",
      "• fr, sb, datr, others (.facebook.com) — set directly by Meta. Governed by Meta's data policy.",
      "Opt-out options: (1) any tracking-protection mode in Firefox / Brave / Safari, or any standard ad-blocker, will prevent the Pixel script from loading; (2) configure Meta ad preferences at facebook.com/adpreferences; (3) send the Global Privacy Control (GPC) signal; (4) use the authenticated app surfaces only.",
      "Meta acts as an independent data controller for Pixel data. Meta's cookie disclosures: facebook.com/policies/cookies/. Meta's data policy: facebook.com/privacy/policy/.",
    ], pageW, tab);
    y = addSection(doc, y, "3. Browser Storage (localStorage / sessionStorage)", [
      "Authentication, in-app preferences and inter-tool calculator hand-offs are stored in browser storage. These keys never travel as cookies, are scoped to the guardianposse.com origin, and are deleted when site data is cleared:",
      "• kojie_user_email (localStorage) — authenticated user's work email. Sent as X-User-Email request header.",
      "• kojie_session_token (localStorage) — bearer token issued at sign-in. Sent as Authorization: Bearer header. Cleared on sign-out.",
      "• kojie_lang (localStorage) — selected interface language for the i18n layer.",
      "• gqs_theme (localStorage) — theme preference (dark / light).",
      "• kojie_knowledge_bank (localStorage) — user's local document/notes library, read across Documents, Calendar, Dashboard, New Project modal.",
      "• kojie_agent_config (localStorage) — per-user enable/disable state for each of the four consensus agents.",
      "• kojie_community_identity (localStorage) — display name + handle for the in-app Community page (local only).",
      "• kojie_bridge_* (localStorage) — read-only inter-tool bridges from the Kojie Tools calculator suite (cfr_part11, evm, compliance, arc_flash, mtbf, dose_rate, hotspot, air_sample, alara, waste_manifest, hanger_schedule and similar).",
      "• gqs-dce-prefill (localStorage) — last Decommissioning Cost Estimator inputs, prefilled into Funding Plan.",
      "• gqs-risk-emv-* (localStorage) — per-project Expected Monetary Value handoff from Risk Register to Funding Plan.",
      "• gqs-dfp-coverage (localStorage) — Decommissioning Funding Plan coverage ratio, surfaced on Program Dashboard.",
      "• gqs-bd-pipeline, gqs-bd-analytics (localStorage) — BD pipeline / analytics snapshot used by Leads and Program Dashboard pages.",
      "• gqs-lookahead-* (localStorage) — per-project 6-week look-ahead schedule cache.",
      "• gqs_demo_mode (sessionStorage) — tab-scoped demo-mode flag set via ?demo=1.",
      "• guardian_dismiss_kojie_alara_bridge (sessionStorage) — tab-scoped dismissal flag for the ALARA bridge notice.",
      "Clearing these keys signs you out and resets UI preferences but does not affect project, survey, schedule, or claim data on Platform servers.",
    ], pageW, tab);
    y = addSection(doc, y, "4. Authentication Storage Note", [
      "Authentication is currently held in browser localStorage (kojie_user_email + kojie_session_token), not in an HTTP-only session cookie. This means the session is never transmitted as a Cookie header and the user can fully sign out by clearing site data.",
      "Bearer tokens in localStorage are readable by any script running on the page; we mitigate this with strict third-party-script discipline (only the Meta Pixel on the public landing page; no other third-party scripts on authenticated app surfaces). Tokens are sent over TLS 1.3 to platform-controlled infrastructure only.",
    ], pageW, tab);
    y = addSection(doc, y, "5. Do Not Track & Global Privacy Control", [
      "The Platform performs no behavioural advertising, no cross-site profile-building, and no sale of personal data, so DNT / GPC have nothing to suppress on Platform surfaces themselves.",
      "For the Meta Pixel on the marketing landing page: when a browser sends GPC, we treat it as an opt-out signal for the Pixel surface. Tracking-protection / ad-blocker tools remain the most reliable opt-out.",
    ], pageW, tab);
    y = addSection(doc, y, "6. Sub-processor Cookies & Hosted Embeds", [
      "Beyond the Meta Pixel disclosed above, we do not embed third-party iframes, widgets, fonts, or scripts that set cookies on Platform pages:",
      "• No Google Fonts loader (fonts are self-hosted or system).",
      "• No embedded YouTube / Vimeo / Loom players that set cookies.",
      "• No social-media share widgets.",
      "• Stripe Checkout, when invoked, runs on Stripe-hosted pages governed by Stripe's own cookie policy.",
      "• External US government APIs (EPA ECHO, US Census Geocoder, BLS, EIA, US Treasury, NY Fed) are called server-to-server; your browser does not contact them directly.",
    ], pageW, tab);
  } else if (tab === "regulation") {
    y = addSection(doc, y, "Regulatory Compliance Overview", [
      "guardianposse.com supports — and never substitutes for — independent licensed certification by the Consultant of record. All AI-generated outputs are decision-support tools only; the licensed Quantity Surveyor / Radiation Protection Surveyor must independently review and certify outputs before any regulatory submission.",
    ], pageW, tab);
    y = addSection(doc, y, "Nuclear Decommissioning (Guardian QS)", [
      "• 10 CFR 50.75(g) — NRC decommissioning record retention (10 years).",
      "• 10 CFR 20.1402 — Unrestricted release criteria for license termination.",
      "• 10 CFR 50.82 — License termination process.",
      "• NUREG-1575 (MARSSIM Rev. 1) — Multi-Agency Radiation Survey and Site Investigation Manual.",
      "• NUREG-1757 Vol. 2 — Consolidated NMSS Decommissioning Guidance (C-14 specific).",
      "• Agreement State regulations (e.g. KDHE K.A.R. 28-35 for Kansas) — apply in parallel to NRC.",
    ], pageW, tab);
    y = addSection(doc, y, "Privacy & Data Protection", [
      "• EU GDPR (Regulation 2016/679) — controller / processor roles, lawful basis, data subject rights.",
      "• UK Data Protection Act 2018 — UK GDPR equivalent post-Brexit.",
      "• California CCPA / CPRA — California resident rights, opt-out of sale (we do not sell).",
      "• ePrivacy Directive (2002/58/EC) — cookie-consent rules for non-essential cookies; addressed in the Cookies & Storage Policy.",
    ], pageW, tab);
    y = addSection(doc, y, "Engineering Standards (Kojie Tools)", [
      "Free engineering calculators in Kojie Tools cite the applicable standards inline. Common references include ANSI/IEEE 1584 (arc flash), ANSI Z535 (safety signs), IEC 60909 (short-circuit), API 650 (storage tanks), ASME B31.3 (process piping), and the relevant Eurocodes for structural calculations. Calculators are educational reference tools; competent engineering judgement and a licensed Professional Engineer's review are required before any safety-critical use.",
    ], pageW, tab);
    y = addSection(doc, y, "AI Governance", [
      "All LLM sub-processors (xAI, OpenAI, Google, Anthropic) operate under enterprise contracts that prohibit training on customer data. Processing occurs in-memory over TLS 1.3. The 4-Agent Consensus Engine produces a Sovereign 144 SHA-256 verification hash for every consensus result, retained for the full 10-year NRC decommissioning audit period.",
    ], pageW, tab);
  } else if (tab === "terms") {
    y = addSection(doc, y, "1. Platform Description & Critical Limitations", [
      "Kojie manages MARSSIM radiation surveys for C-14, H-3, Co-60, and Cs-137 across the Elk Creek Generating Station decommissioning (1,200 MWe PWR, ~520 acres, 5 major structures, 84 survey units), quantity surveying, and progress claims for the $487.5M Guardian Posse Federal / WCOC contract.",
      "CRITICAL: All MARSSIM statistical outputs (Wilcoxon Rank Sum, survey unit pass/fail) and BOQ assessments are decision-support tools. James Collins / Guardian Posse Federal must independently certify all data before submission to NRC Region IV (10 CFR 50.82, 10 CFR 20.1402) and KDHE (K.A.R. 28-35).",
    ], pageW, tab);
    y = addSection(doc, y, "2. H-3 Measurement Requirement", [
      "H-3 (Tritium) is NOT detectable by direct scanning. ALL H-3 measurements must use LSC (liquid scintillation counting) exclusively.",
      "Entering H-3 scan data as if it were LSC is a prohibited use and constitutes a regulatory violation under K.A.R. 28-35.",
    ], pageW, tab);
    y = addSection(doc, y, "3. User Responsibilities", [
      "• All C-14 and H-3 measurements entered by qualified personnel using KDHE-approved calibrated instruments",
      "• Verify MARSSIM results and DCGL compliance before KDHE/NRC submission",
      "• Certify AI-generated quantity assessments before submitting progress claims to WCOC",
      "• Restrict platform access to personnel authorised under the WCOC decommissioning contract",
      "• Report any security breach immediately to Guardian Posse LLC",
    ], pageW, tab);
    y = addSection(doc, y, "4. 5-Tranche Payment Schedule", [
      "• T1: $73.13M (15%) — Mobilisation, ISFSI fuel transfer, historical site assessment complete",
      "• T2: $121.88M (25%) — Containment & Aux Bldg Class 1 survey units characterised and remediation in progress",
      "• T3: $146.25M (30%) — All-building scanning, LSC sampling, RVI segmentation & packaging complete",
      "• T4: $97.50M (20%) — MARSSIM Final Status Survey & statistical evaluation across 84 survey units",
      "• T5: $48.74M (10%) — NRC license termination approval (10 CFR 50.82) for unrestricted release",
      "All amounts USD. Payment terms governed by Kansas law per the Guardian Posse Federal / WCOC contract.",
    ], pageW, tab);
    y = addSection(doc, y, "5. Intellectual Property", [
      "WCOC retains all IP rights in Elk Creek Generating Station decommissioning data. Guardian Posse Federal retains rights to survey methodologies.",
      "The Kojie platform, 4-Agent Consensus Engine, and Sovereign 144 system are proprietary to Guardian Posse LLC.",
    ], pageW, tab);
    y = addSection(doc, y, "6. Liability & Governing Law", [
      "Guardian Posse's liability is limited to platform fees paid in the 12 months preceding any claim.",
      "We exclude liability for unverified AI data submitted to KDHE/NRC, incorrect H-3 measurements from non-LSC methods, and indirect or consequential damages.",
      "Governing law: State of Kansas. Disputes: Wyandotte County, Kansas courts.",
    ], pageW, tab);
  } else if (tab === "acceptable-use") {
    y = addSection(doc, y, "Permitted Uses — WCOC Elk Creek Generating Station ONLY", [
      "• Elk Creek Generating Station site photos and survey documentation for AI quantity surveying and decommissioning progress",
      "• MARSSIM radiation surveys for C-14, H-3, Co-60, and Cs-137 across all 84 survey units (5 major structures)",
      "• LSC measurements for H-3 (the ONLY valid H-3 method); direct beta scan/smear for C-14; gamma scan/spec for Co-60 and Cs-137",
      "• Progress claims against the $487.5M Guardian Posse Federal / WCOC contract (T1–T5 schedule)",
      "• 4-Agent Consensus analysis for survey unit pass/fail determination",
      "• MARSSIM Final Status Survey reports for Guardian Posse Federal regulatory submission",
    ], pageW, tab);
    y = addSection(doc, y, "Prohibited Uses — Strict Violations", [
      "ISOTOPE / METHOD VIOLATIONS:",
      "• Entering H-3 direct scan data — H-3 is NOT scannable. All H-3 must be LSC measurements only.",
      "• Entering data for isotopes other than C-14 or H-3 — DCGLs are calibrated for these two only",
      "• Applying C-14 DCGL_W (18,000 dpm/100cm²) to H-3 or H-3 DCGL_W (350,000 dpm/100cm²) to C-14",
      "REGULATORY VIOLATIONS:",
      "• Submitting Kojie MARSSIM outputs to KDHE or NRC without Guardian Posse Federal RPS certification",
      "• Using platform for any facility other than Elk Creek Generating Station at 1 Elk Creek Plant Road, Burlington, KS 66839",
      "FRAUDULENT CLAIMS:",
      "• Uploading documentation of incomplete work to generate false progress claims against WCOC",
      "• Manipulating AI inputs to inflate quantity measurements or claim values",
    ], pageW, tab);
    y = addSection(doc, y, "KDHE / NRC Regulatory Obligations", [
      "All MARSSIM outputs must be reviewed and certified by James Collins / Guardian Posse Federal as the licensed RPS before submission to KDHE (K.A.R. 28-35) or NRC (10 CFR 20.1402).",
      "Survey designs must comply with NUREG-1575 (MARSSIM Rev. 1) and NUREG-1757 Vol. 2 (C-14 decommissioning guidance).",
      "Hot-room Class 1 designations for Room 3017 (Floor 3) and Room 2007 (Floor 2) are KDHE-approved classifications. Do not reclassify without KDHE approval.",
      "DCGL_W values represent NRC-approved unrestricted release criteria for this facility and may not be substituted.",
    ], pageW, tab);
  } else if (tab === "dpa") {
    y = addSection(doc, y, "Data Controller / Processor Relationship", [
      "WCOC is the ultimate Data Owner and NRC licensee. Guardian Posse Federal is the Data Controller (Consultant).",
      "Guardian Posse LLC (Kojie) is the Data Processor — processing Elk Creek Generating Station data per contractual instructions from Guardian Posse Federal.",
      "Vision AI providers (Google, OpenAI, Anthropic, xAI) are Sub-processors under written agreements prohibiting training on customer data.",
    ], pageW, tab);
    y = addSection(doc, y, "Technical & Organizational Security Measures", [
      "• AES-256 encryption at rest for all photos, MARSSIM data (C-14/H-3), BOQ records, and AI analysis results",
      "• TLS 1.3 minimum in transit — HSTS enforced on all web endpoints",
      "• FIPS 140-2 Level 3 compliant HSM for encryption key management",
      "• Role-based access control (RBAC) limited to WCOC decommissioning contract personnel",
      "• PostgreSQL Row Level Security (RLS) — Elk Creek Generating Station data is architecturally isolated",
      "• Security incidents reported to Guardian Posse Federal and WCOC within 24 hours",
      "• Immutable audit logs retained for full 10-year NRC decommissioning record period",
    ], pageW, tab);
    y = addSection(doc, y, "AI Sub-processors (All US-Based)", [
      "• Google Cloud Platform — Infrastructure, object storage, key management (US — Kansas/Iowa region)",
      "• Google Gemini 2.5 Flash — DataWizard: statistical analysis & consensus (US, no training)",
      "• OpenAI GPT-5 — AiOracle: photo analysis & estimation (US, no training)",
      "• Anthropic Claude 3.5 — ComplianceChief: MARSSIM standards validation (US, no training)",
      "• xAI Grok — SecuritySentinel: image integrity & chain of custody (US, no training)",
      "• Neon PostgreSQL — Relational database for project, survey & claims data (US us-east-1)",
    ], pageW, tab);
    y = addSection(doc, y, "Regulatory Data Commitments", [
      "NRC 10 CFR 20.1402: MARSSIM final status survey data is structured to support unrestricted release criteria. All C-14 and H-3 survey unit records are maintained in audit-ready format for NRC license termination review.",
      "KDHE K.A.R. 28-35: All survey unit records, measurement logs, and decommissioning documentation maintained per Kansas state regulatory requirements.",
      "NUREG-1575 / NUREG-1757: MARSSIM statistical evaluations follow NUREG-1575 (MARSSIM Rev. 1) and NUREG-1757 Vol. 2 (C-14 decommissioning guidance). H-3 follows LSC-only protocols for non-scannable isotopes.",
    ], pageW, tab);
  } else if (tab === "government-contracts") {
    y = addSection(doc, y, "FAR Warranty & Representations — Effective 4 August 2026", [
      "Guardian Posse, LLC makes the following express warranties and representations to any U.S. Federal Government prime contractor, subcontractor, or contracting officer acquiring the Licensed Software or related services under a Federal contract.",
      "Representations effective: 4 August 2026. Entity: Guardian Posse, LLC · Pulaski County, Arkansas. Contact: kojie@guardianposse.com.",
    ], pageW, tab);
    y = addSection(doc, y, "§ 1 · FAR 52.204-21 — Basic CUI Safeguarding (Level 1 Baseline)", [
      "Guardian Posse, LLC applies the 15 basic safeguarding requirements from NIST SP 800-171 Rev. 2 Appendix E to all covered contractor information systems processing Federal Contract Information (FCI).",
      "• Access Control (AC.1.001/002): RBAC with per-project ACLs; no FCI accessible to unauthorized users; admin gate with email OTP on destructive operations.",
      "• Identification & Authentication (IA.1.076/077): MFA via Clerk (TOTP); unique user IDs enforced; no shared accounts; sessions bound to issuing identity.",
      "• System & Comms Protection (SC.1.175/SC.3.177): TLS 1.3 enforced in transit; network segmentation via per-project tenant isolation; CUI labeled and separated.",
      "• Incident Response (IR.2.092/093): Security incident procedures documented; breach notification within 72 hours to contracting officer.",
      "• Media Protection (MP.1.118): Data encrypted at rest (AES-256 PostgreSQL); exports encrypted; no FCI on removable media without authorization.",
      "FCI handling commitment: Guardian Posse, LLC will not process, store, or transmit FCI outside authorized covered contractor information systems. Sub-processors handling FCI will be disclosed to the contracting officer.",
    ], pageW, tab);
    y = addSection(doc, y, "§ 2 · FAR 52.204-24 — Section 889 Telecommunications Representation", [
      "AFFIRMATIVE REPRESENTATION — Section 889(a)(1)(A) and (a)(1)(B):",
      "Guardian Posse, LLC DOES NOT provide covered telecommunications equipment or services as part of its offered products or services, and DOES NOT use covered telecommunications equipment or services in the performance of any contract, subcontract, or other contractual instrument.",
      "Covered entities: Huawei Technologies Company, ZTE Corporation, Hytera Communications Corporation, Hangzhou Hikvision Digital Technology Company, Dahua Technology Company, and their subsidiaries, affiliates, and successors.",
      "Basis: Guardian Posse, LLC has reviewed its hardware infrastructure, cloud service provider stack, network equipment, and telecommunications services. No covered equipment or services are in use in any system used to perform Federal contract work. Production infrastructure runs on Replit (US-based) with US-based carriers not affiliated with covered entities.",
    ], pageW, tab);
    y = addSection(doc, y, "§ 3 · FAR 52.215-2 — Audit and Records (Cost Proposals)", [
      "Applies to cost-type, T&M, or labor-hour Federal contracts or subcontracts, or any contract requiring cost or pricing data under 10 U.S.C. § 3702 or 41 U.S.C. § 3502.",
      "Accounting System: Guardian Posse, LLC maintains an accounting system capable of accumulating and reporting costs on individual contracts, distinguishing direct from indirect costs, and segregating allowable from unallowable costs consistent with FAR Part 31 and GAAP.",
      "Record Retention: All books, records, and supporting data are retained for a minimum of 3 years after final payment, or longer if required by the contracting officer. Records subject to ongoing audit, litigation, or claim are retained until final resolution plus 3 years.",
      "Audit Access: Upon reasonable advance written notice, Guardian Posse, LLC will make available to the Comptroller General, Inspector General, and authorized representatives all books, records, and supporting data related to contract proposals and performance.",
      "NOTE: For fixed-price commercial item contracts (FAR Part 12), FAR 52.215-2 does not apply. This warranty applies exclusively to cost-type, T&M, or non-commercial contract vehicles where FAR 52.215-2 is incorporated by the contracting officer.",
    ], pageW, tab);
    y = addSection(doc, y, "§ 4 · FAR 52.222-54 — Employment Eligibility Verification (E-Verify)", [
      "Applies to Federal contracts exceeding the Simplified Acquisition Threshold ($250,000) with a period of performance exceeding 120 days.",
      "E-Verify Enrollment: Guardian Posse, LLC is enrolled as an employer participant in the E-Verify program operated jointly by DHS and SSA. Enrollment is maintained in active status throughout the period of any applicable Federal contract.",
      "Verification of New Hires: All new employees hired after the award of a covered Federal contract are processed through E-Verify within 3 business days of their first day of employment.",
      "Verification of Assigned Employees: All current employees assigned to work directly on a covered Federal contract are processed through E-Verify within 90 days of contract award (or within 30 days of assignment for employees assigned after award).",
      "Non-Discrimination: E-Verify verification is conducted in a non-discriminatory manner consistent with IER guidance and 8 U.S.C. § 1324b.",
      "Subcontractor Flow-Down: E-Verify requirements will be included in all subcontracts for work subject to FAR 52.222-54.",
    ], pageW, tab);
    y = addSection(doc, y, "§ 5 · FAR 52.227-14 — Government Data Rights (Commercial Software Carve-Out)", [
      "COMMERCIAL SOFTWARE DESIGNATION: All Guardian Posse software products — including Guardian QS, SpiderClaw™, VeriGate™, Nucleus PCM codec, AIGoverner™ RTOS SDK, PCM^RTOS governance engine, and all APIs, tooling, firmware, and documentation — constitute commercial computer software and commercial computer software documentation as defined in FAR 2.101 and DFARS 252.227-7014.",
      "Developed Entirely at Private Expense: The Licensed Software was developed entirely at the private expense of Guardian Posse, LLC and its affiliated inventors. No Federal funding, contract, grant, or cooperative agreement contributed to development. All 845+ patent-pending inventions (GP-#1 through GP-#1846) were conceived and reduced to practice using exclusively private resources.",
      "Government's License — Limited Rights: Absent a specific expanded license, the Federal Government receives only the minimum rights under FAR 52.227-14(c)(1)(ii): use, execute, reproduce (backup/archival only), display, and disclose solely for government purposes. No right to modify, distribute, sublicense, create derivative works, or use for non-government purposes.",
      "Restricted Rights Legend: 'RESTRICTED RIGHTS — Use, duplication, or disclosure by the Government is subject to restrictions as set forth in subparagraph (c)(1)(ii) of the Rights in Technical Data and Computer Software clause at DFARS 252.227-7013, and FAR 52.227-14(c)(1)(ii). Contractor/manufacturer: Guardian Posse, LLC, Pulaski County, Arkansas.'",
      "DFARS Alternate (DOD): For DOD contracts, protection is provided under DFARS 252.227-7014. Guardian Posse asserts the commercial software carve-out in all DOD contracts via DFARS 252.227-7017 technical data and software rights schedule.",
      "No Waiver: Delivery of Licensed Software to the Federal Government under any contract does not constitute a waiver of Guardian Posse's trade secrets, copyrights, or patent rights.",
    ], pageW, tab);
    y = addSection(doc, y, "§ 6 · Additional FAR/DFARS Obligations", [
      "• FAR 52.203-13 — Contractor Code of Business Ethics: Maintained. Ethics contact: kojie@guardianposse.com.",
      "• FAR 52.204-25 — Prohibition on Certain Telecommunications: Compliant; covered by § 2 representation above.",
      "• FAR 52.212-4(u) — Commercial Items Cyber: Acknowledged. Incident reporting to US-CERT within 8 hours of discovery.",
      "• DFARS 252.204-7012 — Safeguarding Covered Defense Information: Covered. NIST SP 800-171 controls applied. Cyber incident reporting procedures active.",
      "• DFARS 252.239-7010 — Cloud Computing Services: Acknowledged. Data localization to CONUS available by contract requirement.",
    ], pageW, tab);
    y = addSection(doc, y, "§ 7 · Flow-Down & Contact", [
      "Flow-down to subcontractors: When acting as prime, Guardian Posse, LLC will include applicable FAR clause equivalents in all subcontracts at every tier where required.",
      "Subcontractor obligations: Prime contractors incorporating Guardian Posse's software must identify it in the Technical Data and Computer Software Rights assertion schedule and include the FAR 52.227-14 restricted rights legend in all deliverables.",
      "Contact: kojie@guardianposse.com | Guardian Posse, LLC · Pulaski County, Arkansas",
      "CAGE Code / DUNS: Available upon request to verified contracting officers.",
      "SAM.gov registration: Maintained active for the duration of any Federal contract period.",
    ], pageW, tab);
  }

  addFooter(doc);
  doc.save(`KojieAI_${title.replace(/\s+/g, "_")}_${VERSION}.pdf`);
}
