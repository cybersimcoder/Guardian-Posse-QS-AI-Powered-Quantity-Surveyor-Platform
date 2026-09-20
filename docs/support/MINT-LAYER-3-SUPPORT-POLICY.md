# MINT Layer 3 support policy

**Current status: pilot only — not customer-ready, qualified, or sellable.**

The initial support candidate is a Raspberry Pi 5 running Linux aarch64 with
at least 8 GB RAM, a 64 GB A2 microSD card, the official 27 W USB-C power
supply, and Ethernet-first networking for bounded home-networking pilot evaluation.
“Candidate” does not mean qualified support, production approval, or an offer
for sale.

Windows, macOS, Linux x86_64, Raspberry Pi 4, Raspberry Pi Zero, and
Wi-Fi-only production are not supported. MINT Layer 3 must not be used for
OT/industrial or other production purposes. Source previews and unsigned
builds are not release media. A release without a verified signature and
SHA-256 digest is rejected.

Heartbeat data and installation receipts are operational evidence only. Neither
one, alone or together, establishes hardware qualification, customer readiness,
or sellability. The authoritative machine-readable boundary is the API
`mint-layer3-release-support-manifest.json`; decisions fail closed when
required information is absent or contradictory.

The candidate remains reconciled with the Sovereign Package manifest:
`mint-home-networking-appliance` is staged on Linux aarch64, not activated as a
customer-ready package. The component catalogue currently describes an
unsigned source payload archive and therefore cannot establish a saleable
release.

## Machine-enforced qualification gate

Promotion is blocked unless every required gate in
`mint-layer3-release-support-manifest.json` is satisfied with typed,
independently verifiable evidence. The gates cover signed/versioned release
media with digest and SBOM, hardware matching, recoverable provisioning,
backup/restore, rollback and power-loss behavior, Internet/DNS outage
behavior, Hub and router replacement, revoked-device rejection, update
rollback, monitoring and alert ownership, support/incident procedures,
independent security review, the internal 30-day pilot, the limited-customer
90-day pilot, and independent final approval. Evidence is rejected when
missing, invalid, or stale according to its gate freshness rule.

The authenticated API endpoints
`GET /mint-layer3/qualification-gates` and
`POST /mint-layer3/qualification-evaluate` expose this fail-closed result.
CI can run `pnpm check:mint-layer3-qualification [evidence.json]`; it exits
nonzero while any gate is incomplete. A heartbeat, installation receipt, or
self-asserted label is never qualification evidence and cannot promote this
pilot. Even a future qualified gate result does not change the current
pilot-only, not-sellable lifecycle without a separate product decision.

Every evidence item must be explicitly verified, SHA-256-bound, dated, and
identify both its issuer and reviewer. Independent review gates reject evidence
when the issuer and reviewer are the same party. Pilot reports must prove their
minimum 30-day or 90-day duration.