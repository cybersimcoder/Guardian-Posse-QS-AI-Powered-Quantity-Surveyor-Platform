---
name: Static archive delivery encoding
description: Exact-byte delivery rule for downloadable compressed archives served by a Vite artifact.
---

Serve checksum-bound `.tar.gz` media from public Vite artifacts under a neutral transport extension, then use the browser download filename to restore `.tar.gz` for the customer.

**Why:** The preview delivery path can transparently decode a static asset whose URL ends in `.tar.gz`. The request still succeeds, but the received bytes are an uncompressed tar and no longer match the published checksum.

**How to apply:** Publish the compressed bytes under a neutral final extension such as `.kit`, publish the sidecar under the corresponding routed name, and set the anchor `download` filename to the customer-facing `.tar.gz` name. Verify with an HTTP download and `sha256sum -c`, not only by comparing workspace files.