#!/usr/bin/env node
// Creates 4 Tier-A outreach drafts in the configured Gmail account via IMAP APPEND.
// Reads GMAIL_EMAIL + GMAIL_APP_PASSWORD from env.  Idempotent-ish:  before
// appending, deletes any existing draft whose Subject matches one we're about
// to write, so re-running this doesn't pile up duplicates.

import { ImapFlow } from "imapflow";

const EMAIL = process.env.GMAIL_EMAIL;
const PASS  = process.env.GMAIL_APP_PASSWORD;
if (!EMAIL || !PASS) {
  console.error("Missing GMAIL_EMAIL or GMAIL_APP_PASSWORD in env.");
  process.exit(1);
}

const SIG = `\n\n— Kojie\nkojie@kojie.works · (479) 324-2884\nhttps://kojie.works/talent-scout/compliance-and-cleared-hiring`;

const DRAFTS = [
  {
    to: "",  // Recruiter contact at D&Z (LinkedIn-searchable)
    subject: "D&Z nuclear pipeline — Apply-Now traffic + recruiter inbox on one page",
    body: `Hi [Name],

Quick note from Russellville — we're three miles from Arkansas Nuclear One, and we built Kojie Talent Scout for the cleared-staffing problem D&Z runs into every quarter: applications scatter to recruiter inboxes, half of them never close the loop, and the candidate experience varies by which recruiter caught the email.

Our public board surfaces clearance-filtered postings, every Apply-Now lands on the posting it came from, and the recruiter sees the applicant + snapshot + pipeline status on the same page. No personal inbox in the loop. 5-vendor AI consensus drafts the interview pack so the recruiter just runs the loop.

Free for your first 5 postings — would you take 15 minutes for a live demo against one of your harder-to-fill cleared reactor roles?${SIG}`,
  },
  {
    to: "",  // Director / VP Talent Acquisition at BHI Energy
    subject: "BHI cleared pipeline at Hanford / INL — would a clearance-filtered board save the recruiter inbox?",
    body: `Hi [Name],

I run Kojie Talent Scout — a public board + recruiter inbox built for one specific problem: filling DoE-Q and TS-cleared roles at Hanford, INL, SRS, and the rest of the complex without losing applications to personal Gmail.

The board filters every posting by clearance tier (Public Trust / Secret / TS / TS-SCI / DOE-Q) and by discipline (D&D, reactor engineering, ICS/OT, health physics). Every Apply-Now lands on the posting it came from — the recruiter sees applicant, snapshot, mailto, and pipeline status on one page. No spreadsheet glue.

I'd like to scout three of your hardest-to-fill DoE-Q roles at no cost, so you can see the pipeline before you commit to anything. 15-minute call?${SIG}`,
  },
  {
    to: "",  // HR Director / Head of Recruiting at MPR Associates (Alexandria, VA)
    subject: "MPR — engineering-grade ontology, not generic 'nuclear' tagging",
    body: `Hi [Name],

You place cleared reactor engineers into Navy nuclear, DOE, and commercial accounts — a vocabulary that generic ATS taxonomies butcher. Kojie Talent Scout has a discipline ontology tuned for the actual job: PWR core design, neutronics, thermal hydraulics, RELAP/TRACE, CASMO/SIMULATE, 10 CFR 50 design basis, transient analysis. Not "engineer" with a tag soup.

A worked example: open a Sr. Reactor Engineer scout, and the board surfaces candidates filtered for SMR experience and DOE-Q clearability before a recruiter touches the loop. Every Apply-Now lands on the posting; no email leakage.

Free for the first five postings. 15 minutes against your hardest current cleared reactor req — when's good?${SIG}`,
  },
  {
    to: "",  // Talent Acquisition lead at EnergySolutions (Salt Lake City)
    subject: "EnergySolutions D&D — board, recruiter inbox, and the decom calculator side too",
    body: `Hi [Name],

EnergySolutions runs more commercial D&D than anyone in the country, and the cleared-staffing problem you face is the one Kojie Talent Scout was built for: D&D project leads, MARSSIM surveyors, health physicists, radcon techs — every Apply-Now lands on the posting it came from, the recruiter inbox is on the same page, no personal Gmail in the loop.

Bonus: I also run Kojie Tools (a free decom-calculator suite — DCGL release criteria, MARSSIM survey planning, radcon dose budgets). Same domain, same vendor. Worth a relationship even before we talk price.

Free for the first five postings. 15 minutes against a current D&D project lead opening — when works?${SIG}`,
  },
];

const NORMALIZE = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');

function buildRfc822({ to, subject, body }) {
  const date = new Date().toUTCString();
  const headers = [
    `From: ${EMAIL}`,
    to ? `To: ${to}` : "",  // empty To: omitted; Gmail draft accepts it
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

// Open Drafts.  Gmail exposes them at [Gmail]/Drafts.
const DRAFTS_MBOX = "[Gmail]/Drafts";
const lock = await client.getMailboxLock(DRAFTS_MBOX);
const results = [];
try {
  // De-dupe: delete prior drafts with the same Subject so re-runs don't pile up.
  const subjects = DRAFTS.map((d) => d.subject);
  for (const subject of subjects) {
    const found = await client.search({ header: { Subject: subject } });
    if (found && found.length) {
      await client.messageDelete(found);
    }
  }
  // Expunge to actually free the slots in the Drafts view.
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
