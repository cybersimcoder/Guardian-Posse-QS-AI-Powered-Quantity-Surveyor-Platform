---
name: Cross-platform release signing
description: Distinct signing authorities and acceptance boundaries for Windows, macOS, Linux payloads, and customer evidence.
---

Treat operating-system transport trust, payload integrity, and customer-evidence authenticity as separate layers. Windows uses a Microsoft-recognized timestamped Authenticode identity for the bootstrap; macOS uses Developer ID Installer plus notarization and stapling for PKG media; portable payload manifests use a separately pinned Guardian Posse Ed25519 release key; customer evidence uses another organizational Ed25519 authority.

**Why:** A hash is not a signature, Apple transport signing does not establish the payload signer used by offline verification, and a bundle-provided public key permits self-trusting forgeries. Reusing one key across release and evidence functions also enlarges compromise scope and obscures revocation.

**How to apply:** Keep private keys in customer-controlled HSM/KMS or non-exportable signing hardware where possible. Require external key IDs, fingerprints, trust registries, timestamp/notarization evidence, explicit rotation/revocation, and native-host release acceptance before customer delivery. Never bundle private material.

The operator reported an existing native build/signing process on 2026-10-05.
Its artifact coverage, signing authorities and independent trust pins have not
been inspected; availability is operator-reported, not verified acceptance.

**Why:** The operator selected an existing process rather than requesting a new
one. Creating replacement keys or a competing signing process could disrupt
the established trust chain.

**How to apply:** First request non-secret process details and inspect native
outputs, public trust references and notarization evidence. Preserve the
existing process unless its verified gaps require an explicitly agreed change.