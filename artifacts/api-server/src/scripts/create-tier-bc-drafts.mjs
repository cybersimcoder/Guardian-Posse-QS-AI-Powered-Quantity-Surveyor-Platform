#!/usr/bin/env node
// Tier B/C outreach drafts — 6 targets across cleared defense IT and DoE
// site operators. Same idempotent IMAP APPEND pattern as the Tier-A script:
// re-running deletes prior drafts by Subject, so the Drafts folder stays
// clean. Run from inside artifacts/api-server so imapflow resolves.

import { ImapFlow } from "imapflow";

const EMAIL = process.env.GMAIL_EMAIL;
const PASS  = process.env.GMAIL_APP_PASSWORD;
if (!EMAIL || !PASS) {
  console.error("Missing GMAIL_EMAIL or GMAIL_APP_PASSWORD in env.");
  process.exit(1);
}

const SIG = `\n\n— Kojie\nkojie@kojie.works · (479) 324-2884\nhttps://kojie.works/talent-scout/compliance-and-cleared-hiring`;

const DRAFTS = [
  // ─── Tier B — Cleared defense IT primes ────────────────────────────────
  {
    to: "",
    subject: "ManTech — cleared IT pipeline that doesn't lose applicants to a recruiter's Gmail",
    body: `Hi [Name],

Quick note from a recruiter-tooling builder — I run Kojie Talent Scout, a public board + recruiter inbox built for one specific problem: filling TS/SCI and full-scope-poly roles at the speed ManTech needs them filled, without applications scattering to personal Gmail.

The board filters every posting by clearance tier (Secret / TS / TS-SCI / TS-SCI w/ poly) and discipline (cyber, SIGINT, software, intel analysis). Every Apply-Now lands on the posting it came from — recruiter sees applicant, snapshot, mailto, and pipeline status on one page.

Free for the first five postings. 15 minutes against a current FS-poly opening you've had open >60 days — when works?${SIG}`,
  },
  {
    to: "",
    subject: "CACI — would a clearance-filtered board cut the time a TS-SCI req sits open?",
    body: `Hi [Name],

CACI's pipeline pressure on cleared cyber and SIGINT roles is the exact buyer Kojie Talent Scout was built for. The board surfaces postings by clearance tier and discipline; every Apply-Now lands on the posting it came from; the recruiter inbox is on the same page as the listing. No personal Gmail in the loop, no spreadsheet glue.

A worked example: open a "Cyber Threat Analyst, TS/SCI w/ Poly" scout and the board surfaces candidates already filtered for poly-eligibility before a recruiter touches the loop.

Free for the first five postings. 15 minutes against your slowest-moving cleared cyber req — when's good?${SIG}`,
  },
  {
    to: "",
    subject: "Leidos — cleared engineering pipeline, one Apply-Now per posting, no inbox leakage",
    body: `Hi [Name],

Leidos hires more cleared engineers in a month than most primes hire in a year, and the cleared-staffing problem you face is the one Kojie Talent Scout was built for: cleared software, systems engineering, and intel analysis roles where applications today scatter across recruiter inboxes and the candidate experience varies by who caught the email.

Our public board filters by clearance tier (Secret / TS / TS-SCI / poly) and by discipline. Every Apply-Now lands on the posting it came from. The recruiter sees applicant + snapshot + pipeline status on one page. 5-vendor AI consensus drafts the interview pack so the recruiter just runs the loop.

Free for the first five postings. 15 minutes against a current cleared engineering req — when works?${SIG}`,
  },

  // ─── Tier C — DoE site operators (NNSA + EM complex) ────────────────────
  {
    to: "",
    subject: "Consolidated Nuclear Security (Y-12 / Pantex) — Q-cleared pipeline on one page",
    body: `Hi [Name],

CNS runs Y-12 and Pantex — two of the hardest-to-staff sites in the NNSA complex, where every hire needs DOE-Q clearability before they're useful. Kojie Talent Scout is a public board + recruiter inbox built for exactly that buyer.

The board filters by clearance tier (DOE-Q, Q-eligible, L) and discipline (nuclear engineering, health physics, security, weapons handling). Every Apply-Now lands on the posting it came from. The recruiter sees applicant, snapshot, mailto, and pipeline status on one page. No personal inbox in the loop.

I'm based in Russellville, AR — three miles from Arkansas Nuclear One — so the nuclear-complex vocabulary is native, not bolted on.

Free for the first five postings. 15 minutes against your slowest-moving Q-clearable req at Y-12 or Pantex — when's good?${SIG}`,
  },
  {
    to: "",
    subject: "Battelle Energy Alliance — INL cleared pipeline + decom calculator side too",
    body: `Hi [Name],

BEA operates INL — the most active DOE-Q-clearance R&D site in the country — and Kojie Talent Scout was built for the exact problem your recruiters face: reactor engineers, health physicists, ICS/OT cyber, and waste-management staff where applications today scatter to recruiter inboxes.

Our public board filters by clearance tier (DOE-Q, Q-eligible) and discipline (reactor engineering, ICS/OT, radcon, project controls). Every Apply-Now lands on the posting it came from. The recruiter inbox is on the same page as the listing.

Bonus: I also run Kojie Tools (a free decom-calculator suite — MARSSIM survey planning, DCGL release criteria, radcon dose budgets). Same domain, same vendor. Useful even before we talk price.

Free for the first five postings. 15 minutes against a current cleared reactor or radcon req at INL — when works?${SIG}`,
  },
  {
    to: "",
    subject: "Hanford Mission Integration Solutions — cleared site-services pipeline, one Apply-Now per posting",
    body: `Hi [Name],

HMIS provides site services across the Hanford complex, and the cleared-staffing problem you face is the one Kojie Talent Scout was built for: site-services, health physics, project controls, ICS/OT — every Apply-Now lands on the posting it came from; the recruiter inbox is on the same page; no personal Gmail in the loop.

The board filters by clearance tier (DOE-Q, Q-eligible, L) and by discipline. Recruiter sees applicant, snapshot, mailto, and pipeline status on one page.

Free for the first five postings. 15 minutes against a current cleared site-services req at Hanford — when's good?${SIG}`,
  },
];

const NORMALIZE = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');

function buildRfc822({ to, subject, body }) {
  const date = new Date().toUTCString();
  const headers = [
    `From: ${EMAIL}`,
    to ? `To: ${to}` : "",
    `Subject: ${subject}`,
    `Date: ${date}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=utf-8`,
    `Content-Transfer-Encoding: 8bit`,
  ].filter(Boolean).join("\r\n");
  return `${headers}\r\n\r\n${NORMALIZE(body)}\r\n`;
}

const client = new ImapFlow({
  host: "imap.gmail.com",
  port: 993,
  secure: true,
  auth: { user: EMAIL, pass: PASS },
  logger: false,
});

await client.connect();

const DRAFTS_MBOX = "[Gmail]/Drafts";
const lock = await client.getMailboxLock(DRAFTS_MBOX);
const results = [];
try {
  for (const d of DRAFTS) {
    const found = await client.search({ header: { Subject: d.subject } });
    if (found && found.length) await client.messageDelete(found);
  }
  try { await client.mailboxClose(); } catch {}
  await client.mailboxOpen(DRAFTS_MBOX);

  for (const d of DRAFTS) {
    const raw = buildRfc822(d);
    const res = await client.append(DRAFTS_MBOX, raw, ["\\Draft"], new Date());
    results.push({ subject: d.subject, uid: res?.uid ?? null, ok: !!res });
  }
} finally {
  lock.release();
  await client.logout();
}

console.log(JSON.stringify({ created: results.length, drafts: results }, null, 2));
