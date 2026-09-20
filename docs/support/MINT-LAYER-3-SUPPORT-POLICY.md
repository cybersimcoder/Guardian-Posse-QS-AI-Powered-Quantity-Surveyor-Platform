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