---
name: First core offline release scope
description: User-selected scope and native-versus-container boundary for the first offline customer release.
---

The first release covers the Apple Silicon Mac Hub and existing ARM64 Sovereign and Pentesting Pi agents only. Other GP/Kojie tools are later additions after validation. Keep the Hub and Pi host-specific services native; a verification enclave container is not a replacement for the Hub or for macOS internet/Bluetooth and LAN controls.

**Why:** The user explicitly chose the smaller core scope. The existing Compose enclosure is for a separate verification enclave, while the Hub needs native launchd, PostgreSQL/Ollama, LAN/Pi identity and macOS host controls. Replacing it with containers would misrepresent what was actually built and tested.

**How to apply:** Ship independently signed, exact-byte media with macOS and ARM64 hardware acceptance before saying customer-ready. Preserve existing Pi identities and endpoints. Treat an offline Hub with no verified Pi receipts as ready for Hub service only, not as proof that either Pi is present.