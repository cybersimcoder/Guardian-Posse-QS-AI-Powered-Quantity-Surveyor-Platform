---
name: GP_RTOS release signing boundary
description: Trust and receipt rules for customer-executable GP_RTOS proof media.
---

Customer-executable GP_RTOS media must carry a detached signature from a dedicated release authority, and installation must require an independently pinned public key and exact key ID before extraction or execution. A same-origin checksum or convenience key download is not independent publisher authentication.

**Why:** The installer can execute archive-controlled build steps with elevated privileges. Delivering an archive and checksum through the same channel proves byte consistency only, not publisher identity.

**How to apply:** Keep archive authenticity, limitations acknowledgement, and runtime readiness as separate receipt facts. Persist the verified publisher key ID in acceptance evidence. Do not reuse another product's signing authority, bundle the trust key as the sole trust source, or describe formal source inclusion as package-executed proof.

Treat public-key parsing failures as failures even when a downstream hash command prints a hexadecimal digest.

**Why:** During Pi field recovery, a downloaded `.pub.pem` file existed but OpenSSL could not parse it. The pipeline still printed the SHA-256 of empty output. OpenSSL's error mentioned a private key despite the intended input being public; neither the filename nor that wording established the file's actual contents. The operator subsequently confirmed that a single-line reconstruction of the exact existing public PEM into a separate no-clobber file restored the expected DER fingerprint on the Pi; the cause of the original file's parsing failure remained undetermined.

**How to apply:** Use public-key mode and pipeline failure propagation, and accept only the exact approved DER fingerprint. Do not request a private key or dump an unknown file's contents into chat. If repairing delivery, copy the exact existing release PUBLIC key into a separate no-clobber file, preserve the original, and verify the fingerprint again. This does not create a new authority or replace independent approval.