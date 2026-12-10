---
name: Evidence report readability
description: Paper contrast requirements and browser-test limitations for evidence and executive report exports.
---

Use dark text on white or light evidence reports, not yellow text on white. Keep contrasting light text where a report deliberately uses a dark header.

**Why:** The user could not read the reports and requested professional presentation while describing the existing Jacob and SpiderClaw evidence collection as fairly accurate.

**How to apply:** Keep report typography separate from bright workspace accents. Check both on-screen exports and printing with background graphics disabled. Styling must not change collected records, assessment dispositions or approval authority.

Browser-simulation export tests need a Blob implementation with the same binary-reading methods as real browsers. Restore fake timers even when an assertion fails, and finish generating asynchronous document fixtures before enabling fake timers.

**Why:** A missing binary Blob method can fail a download test early, leaving fake timers active and making subsequent working document builders appear to hang.

**How to apply:** Diagnose the first test-environment error before increasing timeouts or changing production export code. Use genuine Word packages for successful DOCX download tests, not files containing only a ZIP prefix.
