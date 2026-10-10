# Menu-to-engine source audit

This tool reads source without importing application modules or calling APIs.
It writes reports only to a new, unoccupied output directory.

```bash
node --test scripts/decision-layer-audit/source-graph.test.mjs
node scripts/decision-layer-audit/audit.mjs . /tmp/gp-menu-coverage-new
```

Outputs:

- `coverage.html`: self-contained searchable declaration matrix. Details are
  bounded for browser performance and explicitly identify the display limits.
- `coverage.csv`: all declaration rows and unique API target/state lists.
  Formula-like leading characters are escaped for spreadsheet readers.
- `coverage.json`: complete input hashes and source evidence. Each row's
  `traceId` indexes `traces`; these hashes are data deduplication, not signatures.

Coverage states:

- `STATIC_TRACE_RESOLVED`: supported static page/helper/API traces resolved.
- `PARTIAL_STATIC_TRACE`: dynamic targets, opaque exports, container-level tabs,
  uncertain HTTP methods, external providers or API-base inference need review.
- `API_REVIEW_REQUIRED`: at least one extracted call has no matching handler
  in the supported static mounting graph.
- `PAGE_NOT_RESOLVED`: no individual page target resolved, including dynamic
  navigation declarations.
- `CROSS_PRODUCT_REVIEW`: link targets another inventoried product.
- `REFERENCE_OR_EXTERNAL`: non-app contact, fragment or external reference.

These are static trace states, not permission, test, compliance, vulnerability
or live-readiness verdicts. Row counts include aliases/repeated declarations.
Arithmetic signals may be counters or layout math, not validated engineering
formulas. Conditional menus and router factories are not runtime-exercised.
Global middleware order, deployment rewrites, lazy loading, receiver controls,
opaque/dynamic mounts and physical-device behavior need separate verification.
Import chains are evidence of source reachability, not executed decision paths.

The auditor hashes consumed code and package/artifact metadata and rechecks it
before output. No services, providers, scans, devices, databases, working Mac
state, secrets or configuration are modified or queried.
