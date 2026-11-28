---
name: Mac Guardian QS API routing
description: Why a healthy Guardian QS web page and two healthy local ports can still leave Mac Hub activity views disconnected.
---

The Guardian QS web listener and the Hub API listener are separate. An HTTP 200 from each port's health check does not prove that the browser's proxied API routes reach the correct Hub process. The former default API port can be occupied by another service that answers health while returning 404 for Hub-specific paths.

**Why:** On a physical Mac, the Hub API answered on a non-default port while another listener answered on the default port. Guardian QS loaded normally, but two exact Hub routes through its browser proxy returned 404. Treating either health response or the loaded page as a successful telemetry connection would have hidden the routing fault.

**How to apply:** Check an expected Hub API route directly and through the Guardian QS same-origin preview proxy, comparing only HTTP status categories when reporting diagnostics. Set the proxy's upstream from the Hub API port independently of the Guardian QS web port; keep client-side SpiderClaw requests on the same-origin API path. After correcting routing, verify authentication and signed receipts separately rather than equating HTTP 200 with operational evidence.

Read the installed nonsecret port selections and LaunchAgent overrides before
giving physical health commands. Template defaults are not the working Mac's
configuration, even after its original plist and running job are confirmed.

**Why:** Default-port probes have returned misleading responses while the Hub UI
remained available. Repeating a default URL cannot resolve listener identity.

Preserve the installed native proxy and launcher profile during Mac updates.
Do not infer the desktop UI address from development defaults or replace the
primary LaunchAgent simply because a newer installer template exists.

**Why:** Native diagnostics showed nginx owning the default HTTP listener,
no listener at the development UI port, and a Bash-owned Hub job separate from
the Node/Electron tray job. Later launcher inspection identified the standard
offline start script, not a separate custom launcher. Process shape alone
cannot identify the installation profile; listener presence alone does not
identify the UI or API.

**How to apply:** Inspect nonsecret launcher paths, source revision, actual
listeners, and local HTTP status/content types before selecting an update
path. Do not kill parentless Node processes without identifying their service
and ownership. Keep the tray's future-login policy change separate from a
source cutover or current-process shutdown.

A successful codec-status API response does not establish that the same origin
serves the dashboard. Resolve the current Guardian QS frontend and its browser
API routing before giving an `open` command; do not substitute another default
port without current evidence.

**Why:** The gateway reported healthy external codecs while browser navigation
to its dashboard path returned an nginx 404. That is a web-routing observation,
not evidence of a failed codec or permission to replace the gateway.

Jacob's native desktop Guardian Hub panel must also provide access to the Hub's
`/lsoa-dashboard`, not just its optional API/session connection.

**Why:** The operator explicitly requested this in the desktop app, clarifying
that the existing website link was not the requested connection.

**How to apply:** Preserve dashboard navigation and optional session sync as
separate actions. Use the confirmed web listener, retain browser authentication,
and never treat opening the dashboard as enrolling or connecting the agent.