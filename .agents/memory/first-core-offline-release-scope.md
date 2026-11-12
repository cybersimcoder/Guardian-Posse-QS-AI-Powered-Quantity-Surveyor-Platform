---
name: First core offline release scope
description: User-selected scope and native-versus-container boundary for the first offline customer release.
---

The first release covers the Apple Silicon Mac Hub and existing ARM64 Sovereign and Pentesting Pi agents only. Other GP/Kojie tools are later additions after validation. Keep the Hub and Pi host-specific services native; a verification enclave container is not a replacement for the Hub or for macOS internet/Bluetooth and LAN controls.

**Why:** The user explicitly chose the smaller core scope. The existing Compose enclosure is for a separate verification enclave, while the Hub needs native launchd, PostgreSQL/Ollama, LAN/Pi identity and macOS host controls. Replacing it with containers would misrepresent what was actually built and tested.

**How to apply:** Ship independently signed, exact-byte media with macOS and ARM64 hardware acceptance before saying customer-ready. Preserve existing Pi identities and endpoints. Treat an offline Hub with no verified Pi receipts as ready for Hub service only, not as proof that either Pi is present.

Discover the existing Pi runtime before applying repository-based source checks.
A compiled installation need not contain Git or the source tree's diagnostics.
Missing default-path files must not trigger a clone, reinstall or role change.

The user also selected this Mac Hub plus existing-Pis topology as the first
GP_RTOS production qualification target, ahead of a native Pi RTOS appliance.

**Why:** The explicit target choice keeps the immediate release focused on
the working equipment, rather than silently broadening it into a new OS port.

**How to apply:** Qualify the hosted POSIX runtime and its governed native
integration on that topology. A bare-metal Pi/MCU port, hard-real-time guarantee
or changed Pi role requires separate scope and target evidence.

**Why:** Native observations found active application services in an extracted
layout, while checks of the source installer's default directory did not locate
the API. Requiring a checkout would misclassify that working installation and
encourage an unnecessary replacement.

**How to apply:** Use bounded service metadata and file-marker observations to
locate the actual runtime. Keep configured paths, observed process links, file
presence, source provenance and signed release acceptance as separate facts.
Unavailable process links remain unknown; never relax permissions just to
complete a diagnostic. Stage diagnostics separately without treating their source
pin as the installed runtime's identity.