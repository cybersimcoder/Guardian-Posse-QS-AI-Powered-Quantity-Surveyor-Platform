# Information Disclosure Statement (IDS) and the duty of candor

## The duty (37 CFR 1.56)

Everyone substantively involved in filing has a **duty to disclose to the USPTO all
information they know to be material to patentability.** You discharge it by filing an
**Information Disclosure Statement (IDS)** listing the prior art you are aware of. Breaching
the duty can render an issued patent **unenforceable** for inequitable conduct — so when in
doubt, disclose. Disclosing a reference is **not** an admission that it is prior art or that
it defeats your claims.

## How to file

- Form **PTO/SB/08a/08b** (the reference list), plus:
  - **U.S. patents/publications:** list by number — you do **not** need to submit copies.
  - **Foreign patent documents and non-patent literature (NPL):** you must submit a **copy**
    of each (PDF). NPL includes academic papers, RFCs, standards, blog posts, and your own
    public disclosures.
- **Timing matters for fees:** an IDS filed **within 3 months of filing** (or before the
  first office action) generally needs **no IDS fee and no certification**. File it early.
- Submit through Patent Center with the application or shortly after.

## Your own public disclosures must be listed

Each invention's disclosure file logs public disclosures (the live Replit deployment, demo
pages, this monorepo). **These are NPL references you must disclose in the IDS** — list the
public URL, the date, and attach a PDF/screenshot capture. The 35 U.S.C. § 102(b)(1)(A)
grace period protects an inventor's own disclosure within 12 months, but you still must
disclose it.

## Per-application reference lists

Each packet's **PART E** contains a starter reference list drawn from the engineering
disclosure's prior-art assessment (e.g. RFC 2104 HMAC, RFC 6962 Certificate Transparency,
Merkle 1979, GSN Community Standard, OMG SACM, Platt 1999 calibration, Graham/Alice are case
law not IDS items). **You must run your own search** (Patent Public Search at
ppubs.uspto.gov, Google Patents, Google Scholar) and add what you find. The starter list is
a floor, not a ceiling.

## What goes where

| Item | IDS? | Notes |
|---|---|---|
| U.S. patents / published applications | Yes, by number | no copy needed |
| Foreign patents | Yes | attach copy |
| Journal papers, RFCs, standards (HMAC, CT, SACM, GSN) | Yes (NPL) | attach copy |
| Your own public web disclosures / demos | Yes (NPL) | attach capture + date |
| Case law (Alice, Mayo, Graham, KSR) | **No** | that is legal argument, not prior art |
