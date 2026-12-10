# guardianposse.com — potential Google Cloud cutover effects

**Read-only assessment. The initial advice preceded inspection; the subsequent
public observations below are limited DNS/HTTPS and deployment-metadata checks.
No domain, DNS, registrar, certificate, identity-provider or cloud-network
settings were changed.**

## Subsequent read-only public observations

On 2026-11-15 the operator reported creating `sales.guardianposse.com`.
Its purpose/destination was not yet specified. A subsequent public check found:

- Replit deployment metadata lists `guardianposse.com` as an additional URL of
  the existing public autoscale deployment, with primary URL `https://kojieai.com`.
  It does not list `sales.guardianposse.com`.
- The apex returned HTTP 200 without an HTTP redirect to another hostname.
  Its TLS certificate validated for `guardianposse.com`, with reported expiry
  January 15, 2027. This is point-in-time endpoint evidence, not all-app or
  sign-in acceptance.
- Google Public DNS returned apex A `34.111.179.208`, MX
  `1 smtp.google.com.`, and Name.com-branded NS records; returned record TTLs
  were 300 seconds. No apex AAAA or CAA answer was returned.
- The same resolver returned NXDOMAIN for sales A/AAAA/CNAME queries.
  Local HTTPS/TLS probes could not resolve the sales hostname. This does not
  disprove its creation in a control panel or private zone, and is not proof
  that every resolver has the same view.

If the sales record was created in a separate DNS service without delegation,
it will not automatically appear through the apex's current authoritative
nameservers. Resolver caching/propagation and the actual authoritative zone
configuration must be distinguished. No registrar/DNS control panel, complete
zone export, production identity-provider settings or external callback
registrations were inspected. No records were changed. These observations
are an interim inventory, not a complete cutover dependency audit.

## What “disconnect” would do

Disconnecting the custom domain from Replit stops the Replit app being served
at that address. Repointing the website DNS records sends clients toward the
new destination as caches expire; it does not copy the application, database,
files, users or identity-provider settings.

Domain ownership, DNS hosting and application hosting are separate. Moving
application hosting does not inherently require transferring domain ownership
or replacing nameservers. The exact record changes depend on the approved
Google entrypoint; there is no safe target DNS value to supply yet.

## Potential effects

| Area | Risk / prerequisite |
|---|---|
| Website and bookmarks | Interruptions if the old binding is removed before the replacement serves the same HTTPS hostname and paths |
| APIs, agents and devices | Existing callers can fail if API paths, authentication, streaming/WebSockets or receiver routing change |
| Webhooks and integrations | Callbacks may reach the wrong service or fail TLS/auth; independently test their exact production endpoints |
| Sign-in and sessions | Verify provider domain/proxy/origin/callback configuration, cookie scope and server-side sessions; a domain move does not authorize a new identity store or account merge |
| Email | Preserve MX and mail-related TXT records, including SPF/DKIM/DMARC; a nameserver change without the complete mail zone can break mail |
| HTTPS | The new entrypoint must present a valid certificate for the exact hostname; retaining a Replit certificate does not provision Google TLS |
| DNS propagation | Clients can temporarily reach old and new destinations according to caching/TTL behavior; prepare compatibility and rollback rather than promise instant switching |
| Other domains/subdomains | Change only explicitly scoped records; preserve unrelated aliases, mail, identity and verification records |

Mail records also need dependency review: if an MX destination ultimately
resolves through the website's hostname, changing its A/AAAA records can affect
mail even when the MX text itself is unchanged. Likewise, existing application
data will not appear in the fresh Google database automatically. Qualify a
single authoritative data cutover and avoid old/new installations accepting
independent writes to diverging databases.

Guardian Posse's intended visible and live-auth domain remains
`guardianposse.com`. A future move must preserve that identity intentionally,
not redirect it to an unrelated brand or silently migrate its users. Existing
provider configuration must be freshly verified before any cutover.

## Why the current pilot is not the destination yet

The private Google pilot has no qualified public HTTPS application entrypoint.
Its API remains disabled and activation-blocked, and auth/schema/startup-effect
gates remain open. Pointing public website DNS at its private `10.90.0.2`
address would not provide an Internet-reachable replacement application.
DNS alone does not establish private client access either.

## Recommended sequence

1. Keep the current main-domain binding and DNS unchanged.
2. Propose a separate pilot name, for example `pilot.guardianposse.com`,
   only after an approved private routing/HTTPS access design exists. This
   note does not authorize creating that record or making the pilot public.
3. Qualify the exact signed application, identity, schema, required product
   paths, integrations and recovery through that approved pilot path.
4. Inventory the authoritative DNS zone, domain bindings, identity settings,
   certificates, callers and data/state custody read-only; retain a rollback
   plan. Do not copy registrar credentials into the workspace.
5. Rehearse hostname/path compatibility, then approve a timed main-domain
   cutover separately. Preserve mail and unrelated records. Keep the previous
   service available for the agreed transition/rollback period.
6. Verify the new endpoint from the intended clients and monitor real
   callbacks and sessions before retiring the old binding/service.

Reference consulted: [Replit custom domains](https://docs.replit.com/features/publishing/custom-domains).
This is not a provider eligibility, compliance-boundary or public-launch
approval; those remain separate from domain routing.
