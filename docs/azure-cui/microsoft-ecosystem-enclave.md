# Microsoft ecosystem extension — proposed enclave design and buying scope

Reviewed November 10, 2026. **Design and procurement scope only. Not deployed,
connected, licensed, qualified or approved for CUI.**

## Recommendation and verified scope

The user confirmed **FedRAMP Moderate is acceptable**. Evaluate **Azure Government
for this repository's Ubuntu application, plus Microsoft 365 GCC with Microsoft
365 Copilot for GCC** as the Moderate candidate. GCC High is a conditional
alternative, not the assumed minimum or an approved purchase. These are separate
services and security boundaries, not Microsoft 365 installed in the Ubuntu VM.

The FedRAMP Marketplace's GCC record, package **MSO365MT**, displays FedRAMP
Certified, Class C (Moderate), and explicitly includes Microsoft 365 Copilot.
The separate GCC High record, FR1824057433, displays Class D (High) and also
includes Copilot. Neither record authorizes Guardian Posse, a connector or this
combined architecture. Microsoft's service description governs tenant features.

**Defense-contract gate:** If DFARS 252.204-7012 applies, its paragraph
(b)(2)(ii)(D) requires FedRAMP Moderate-equivalent cloud security **and** support
for paragraphs (c)–(g), including incident reporting, preservation and forensic
access. Verify the selected Microsoft service's contractual commitments, exact
CUI/export restrictions and any additional DoD requirements before approving
GCC for defense data. Do not infer GCC suitability solely from its Moderate
record, or infer that High is universally required. Use GCC High or another
approved design if the accepted contract/data requirements demand it.

## Preserve the verification enclave; add a collaboration zone

```text
Authorized staff on approved, managed devices
  |-- Government identity, MFA and access policies
  |-- Private approved access --> Azure Government Ubuntu application
  |                                |
  |                                +--> existing isolated verification service
  |                                     loopback mTLS + local PostgreSQL
  |
  +--> Microsoft 365 GCC tenant (Moderate candidate; contract gate applies)
         Exchange/Outlook, SharePoint/OneDrive, Teams, Office apps
         Microsoft 365 Copilot for GCC (licensed users and supported features)

Ubuntu application -> explicit review/export -> approved government-tenant library
                      PROPOSED, NOT IMPLEMENTED OR ENABLED
```

- Leave the packaged verification service's loopback-only binding, mTLS,
  application authorization and deny-egress controls unchanged. Do not add
  Microsoft endpoints, credentials or mail/AI routes to that service.
- Microsoft 365/Copilot are online SaaS. They cannot operate inside a truly
  air-gapped or zero-egress process. Collaboration devices and any future
  transfer broker are distinct from the isolated verification runtime.
- Start with synthetic documents and a manually approved transfer procedure.
  Before actual CUI transfer, approve both source and destination boundaries,
  user access, labels, retention, DLP, audit, recovery and the transfer itself.
  Do not automatically upload databases, private keys, custody state, raw audit
  stores, repositories or project folders.
- Copilot does not automatically see the Ubuntu application's data. A future
  connector/export requires separate design, consent, tenant permissions,
  government-cloud API/endpoint verification and acceptance tests.
- An eventual broker must run outside the isolated verification process, use
  least-privilege destination-library access, preserve source ownership/ACLs and
  record approved transfer identity, hashes and outcomes without logging raw CUI
  into an unrelated evidence system. Reject wrong-tenant destinations and deny
  unapproved scopes. Failures must not silently retry into commercial services.
- Propose Entra government identity for the connected application separately;
  do not remove current authentication or equate a matching email with ownership.
  Government identity does not replace the verification service's mTLS or
  project-owner authorization. No SSO changes have been made.
- Keep web grounding and external/partner connectors disabled for the initial
  evaluation. Review each optional feature's data flow before enabling it.
- Copilot is an assistant, not approval authority. Require human review before
  using generated material as engineering, legal or compliance evidence. Provider
  audit exports do not expose all internal Copilot reasoning or actions.

## Microsoft experience and feature limits

Microsoft's current table lists GCC work-data grounding, Copilot chat, Outlook,
Copilot in Teams, Copilot in SharePoint, SharePoint agents and Copilot Chat in
Word/Excel/PowerPoint/OneNote, subject to license/client restrictions. Standard
Microsoft 365 services still require the selected base plan and configuration.
These GCC features must not be confused with the narrower GCC High feature set.

Do **not** promise commercial feature parity:

- In GCC, scheduled prompts and Edit with Copilot in Office are currently listed
  as unavailable. In the conditional GCC High alternative, Copilot in Teams,
  Copilot in SharePoint, SharePoint agents and Power Platform connectors are also
  unavailable. Teams and SharePoint themselves are distinct from those features.
- Structured Excel analysis is affected by the absence of Edit with Copilot.
- Government Copilot has no Mac desktop Copilot app; validate supported browser
  and Office client experiences on the actual devices. Native Windows Office
  applications are not installed into Ubuntu by purchasing these licenses.
- Government external/partner connectors and web grounding are not enabled by
  default. Availability is not permission to enable them.
- A Microsoft 365 Copilot user license is **not** a generic AI API license for our
  Ubuntu application. Azure-hosted model inference, Copilot Studio, automation,
  agents and premium connectors require their own supported scope and pricing.

Recheck the service description and tenant Message Center before purchase and
each feature rollout; the list above is a dated observation, not a product promise.

## Added line items and cost formula

The prior Azure pilot known-usage infrastructure subtotal remains **$123.49/month**.
It is not the total Microsoft-enabled enclave cost.

| Added item | Billing basis | Price status |
| --- | --- | --- |
| Eligible Microsoft 365 GCC base plan | Each licensed staff member | Written GCC quote required |
| Microsoft 365 Copilot for GCC | Each selected Copilot user, in addition to eligible base licensing | Written GCC quote required |
| Government identity, MFA, Conditional Access and device management | Selected plan and devices/users | Verify inclusion; quote only gaps |
| Purview labels, DLP, audit, retention and Defender coverage | Selected features, licenses and retention | Verify inclusion; quote only gaps |
| SharePoint/OneDrive storage and backup | Included capacity plus actual excess and recovery service | Quote required; do not double-count included storage |
| Approved integration/export broker, network and traffic | Separate design, hosting and operations | Not priced or implemented |
| GCC onboarding, hardening and document/email migration | One-time services | Quote required |
| Microsoft support/managed services | Coverage, hours, responsibilities and response times | Quote required; avoid duplicate coverage |

**Monthly total = $123.49 + U × B + C × P + E**, where U is base-license user
count, C is Copilot user count (C ≤ U), B/P are the approved GCC monthly
equivalent unit prices, and E is all remaining recurring costs after removing
bundled duplicates. Add separately quoted one-time implementation costs.
Document annual commitments, payment schedule, minimum seats, taxes and renewals.
Do not assume commercial Copilot pricing is a verified government quote.
If GCC High is required after contract review, obtain separate prices; do not
silently substitute one government environment's rates for another.

The earlier unpriced requirements remain: private access, government support,
consistent backup/restore, Ubuntu/crypto qualification, PKI, security operations,
compliance work, Guardian Posse licensing and application migration.
AWS remains a hosting comparison only; its subtotal does not buy Microsoft 365.

## Purchase and acceptance gate

1. Confirm user count and Copilot seat subset, existing tenant/cloud, domain and
   licenses; request an eligible Microsoft government reseller's itemized quote
   naming **GCC** for both base licensing and Copilot, with **GCC High** priced as
   an optional contract-dependent alternative. Confirm every required
   feature, base-license prerequisite and contract term in writing.
2. Retain the provider authorization package/service-scope evidence and map
   customer responsibilities to the actual defense contract. Determine whether
   additional DoD requirements apply; Moderate alone does not satisfy every
   DFARS obligation and GCC High is not a blanket IL5 approval.
3. Configure a separate approved government tenant and managed devices; verify
   MFA, least privilege, guest/sharing restrictions, DLP, labels, logging and
   retention. Test with synthetic data first.
4. Prove user/project/library access denials, Copilot permission behavior,
   disabled external grounding, audit coverage, backup/restore and containment
   from both permitted and prohibited clients.
5. Design and test any Ubuntu-to-Microsoft transfer and identity changes as a
   separate implementation. Preserve rollback and the working Vercel deployment.
6. Obtain responsible approval before any CUI migration or live connector
   activation. Nothing in this document creates subscriptions or transfers data.

## Official sources

- [GCC Moderate FedRAMP record, including Microsoft 365 Copilot](https://www.fedramp.gov/marketplace/products/MSO365MT)
- [Conditional GCC High alternative](https://www.fedramp.gov/marketplace/products/FR1824057433)
- [Microsoft government cloud and Copilot overview](https://learn.microsoft.com/en-us/copilot/plan/gov-overview)
- [Microsoft Copilot service description and per-cloud feature table](https://learn.microsoft.com/en-us/office365/servicedescriptions/office-365-platform-service-description/microsoft-365-copilot)
- [Microsoft 365 Government plans and purchasing](https://www.microsoft.com/en-us/microsoft-365/enterprise/government-plans-and-pricing)
- [Copilot data, privacy and security](https://learn.microsoft.com/en-us/copilot/plan/microsoft-365-copilot-privacy)
- [DFARS 252.204-7012, including cloud-service requirements](https://www.acquisition.gov/dfars/252.204-7012-safeguarding-covered-defense-information-and-cyber-incident-reporting.)
- [Microsoft DFARS service commitments and scope](https://learn.microsoft.com/en-us/compliance/regulatory/offering-dfars)

Public purchasing information did not establish a numeric government base-plan
or Copilot price for this organization. Availability evidence is not a quote.
