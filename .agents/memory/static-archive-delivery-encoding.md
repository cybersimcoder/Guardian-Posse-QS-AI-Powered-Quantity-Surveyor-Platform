---
name: Static archive delivery encoding
description: Exact-byte delivery rule for downloadable compressed archives served by a Vite artifact.
---

Serve checksum-bound `.tar.gz` media from public Vite artifacts under a neutral transport extension, then use the browser download filename to restore `.tar.gz` for the customer.

**Why:** The preview delivery path can transparently decode a static asset whose URL ends in `.tar.gz`. The request still succeeds, but the received bytes are an uncompressed tar and no longer match the published checksum.

**How to apply:** Publish the compressed bytes under a neutral final extension such as `.kit`, publish the sidecar under the corresponding routed name, and set the anchor `download` filename to the customer-facing `.tar.gz` name. Verify with an HTTP download and `sha256sum -c`, not only by comparing workspace files.

For private Mac source-review archives, do not rely solely on an embedded
HTML data-URL download. Keep a plain ZIP available in a visible workspace
download directory for the Files panel's individual-file download.

**Why:** The operator reported repeated failures of the HTML-embedded archive
link and consequently never received the checker. Replit's documentation
confirms individual-file download through the file's three-dot menu. The
precise cause of the embedded-link failure was not established.

**How to apply:** Preserve the sealed original archive, create a ZIP of the exact
review inventory, verify every extracted byte and run its integrity checker,
then provide its SHA-256 and direct Files-panel instructions. Distinguish
archive validation from actual browser-download acceptance. Do not expose
private source through a public web route just to bypass delivery problems.