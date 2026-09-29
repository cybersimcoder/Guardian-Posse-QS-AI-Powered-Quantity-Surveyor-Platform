---
name: GP Cybersecurity owned containment target
description: User-confirmed identity of the first proposed live-containment workload.
---

Treat gpcybersecurity.com as the owned target for the proposed containment pilot. The user identifies ai-comic-art as the same product/application, not a second independently authorized target.

**Why:** Treating the two names as separate pilots would create an unnecessary and potentially unsafe authorization split. Their shared product identity does not by itself prove that every hostname, route, control provider, or relay event has the same technical trust boundary.

**How to apply:** Scope any future action authority to exact verified deployment identifiers and routes for gpcybersecurity.com. Confirm the available enforcement control and signed event feed before enabling side effects; do not infer a WAF, agent, or authority from a public health response.

Treat Fleet registration and check-in separately from governance evidence acceptance. An authenticated check-in and a configured session do not prove the GP receiver has an evidence endpoint, let alone a durable record.

**Why:** The published host allowed relay check-in while the proposed evidence POST path returned 404; an in-memory sender counter or HTTP 2xx alone cannot prove receiver custody.

**How to apply:** Require a receipt-bound acknowledgement, then reconcile its ID and digest against a retained GP-side record and an exact retry. Keep the sender's structural check labelled receiver-reported until the deployed receiver implementation and persistence are verified.