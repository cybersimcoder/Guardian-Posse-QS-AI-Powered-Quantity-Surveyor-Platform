---
name: Cross-platform release signing
description: Distinct signing authorities and acceptance boundaries for Windows, macOS, Linux payloads, and customer evidence.
---

Treat operating-system transport trust, payload integrity, and customer-evidence authenticity as separate layers. Windows uses a Microsoft-recognized timestamped Authenticode identity for the bootstrap; macOS uses Developer ID Installer plus notarization and stapling for PKG media; portable payload manifests use a separately pinned Guardian Posse Ed25519 release key; customer evidence uses another organizational Ed25519 authority.

**Why:** A hash is not a signature, Apple transport signing does not establish the payload signer used by offline verification, and a bundle-provided public key permits self-trusting forgeries. Reusing one key across release and evidence functions also enlarges compromise scope and obscures revocation.

**How to apply:** Keep private keys in customer-controlled HSM/KMS or non-exportable signing hardware where possible. Require external key IDs, fingerprints, trust registries, timestamp/notarization evidence, explicit rotation/revocation, and native-host release acceptance before customer delivery. Never bundle private material.