# Nucleus GCQ placement and regulatory-calculation handoff

## Current boundary

GCQ is the codebook-building/quantization part of Nucleus, not a regulatory
calculator or a source of compliance decisions. The existing Mac Mini C2 Edge
installer sets up the relay and local-model services; it does not install a
Nucleus codec. Nucleus field installers and the codebook registry exist
separately. Their existence does **not** prove that the Mac Hub currently owns
an installed, approved codec or that a C2 Edge has passed an exact-byte codec
acceptance test.

## Placement decision

Keep codebook review, approval, version pinning, and distribution under the
governed Hub/operator boundary. Do **not** add GCQ training or a Nucleus field
service to every Mac Mini provisioning run. The Mini may receive a separately
signed and verified **runtime** only when a measured Pi-to-Edge/Edge-to-Hub
flow actually needs local compression, an exact codebook version is approved,
and both ends can prove byte-for-byte round-trip recovery. A codebook is not
an encryption key. Installing the C2 relay does not confer codebook activation
authority.

Before enabling an Edge codec, require independent checks of:

1. The exact installer/payload signature against a separately pinned release
   key; the approved codebook fingerprint and activation record.
2. The owner-paired Edge identity and source-to-destination scope. A heartbeat
   proves presence, not a codec run.
3. Lossless decoding of the **same canonical bytes**, including any exact-byte
   correction tokens. Reject missing versions, mismatched hashes, or an
   unverifiable decoder; never silently switch to an unapproved codebook.
4. A bounded resource/capacity run and offline recovery of queued packets.
   Keep codec, relay, and regulatory-calculation receipts separate.

## What the first calculation record establishes

The first DCGL path stores a server-recomputed screening comparison together
with the operator's citation edition/as-of label, applicability and selection
rationale, site/survey-unit labels, site-basis document *reference*, exact
inputs and outputs, and their hashes. It is owner-scoped and immutable.
The software has **not** fetched the legal text or the referenced site-basis
document, verified the document's approval, checked instrument calibration,
or made a release/compliance determination. Older RCR receipts are unchanged.

Until those source documents and output artifacts have independent custody and
review, this record is a traceable **operator-declared screening record**, not
an approved evidence bundle. A future Nucleus handoff should transport its
canonical record and retained artifact manifest *without changing the bytes*;
it cannot repair missing regulation-to-calculator provenance after the fact.