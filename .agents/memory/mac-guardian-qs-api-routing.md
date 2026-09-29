---
name: Mac Guardian QS API routing
description: Why a healthy Guardian QS web page and two healthy local ports can still leave Mac Hub activity views disconnected.
---

The Guardian QS web listener and the Hub API listener are separate. An HTTP 200 from each port's health check does not prove that the browser's proxied API routes reach the correct Hub process. The former default API port can be occupied by another service that answers health while returning 404 for Hub-specific paths.

**Why:** On a physical Mac, the Hub API answered on a non-default port while another listener answered on the default port. Guardian QS loaded normally, but two exact Hub routes through its browser proxy returned 404. Treating either health response or the loaded page as a successful telemetry connection would have hidden the routing fault.

**How to apply:** Check an expected Hub API route directly and through the Guardian QS same-origin preview proxy, comparing only HTTP status categories when reporting diagnostics. Set the proxy's upstream from the Hub API port independently of the Guardian QS web port; keep client-side SpiderClaw requests on the same-origin API path. After correcting routing, verify authentication and signed receipts separately rather than equating HTTP 200 with operational evidence.