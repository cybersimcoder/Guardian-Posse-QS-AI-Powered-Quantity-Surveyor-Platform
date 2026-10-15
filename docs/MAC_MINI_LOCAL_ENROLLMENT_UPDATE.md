# Mac mini local Nucleus enrollment candidate

This is an unsigned source-review candidate, not an installed or accepted release.
Use the exact commit and tree supplied in its verified transfer manifest, never a
moving branch tip. Do not run older installation or cutover commands against it.

The parent is the previously installed native-capture source. This candidate adds
an explicit Darwin ARM64, loopback-only local administrator approval route and
public-key approval form. Installation-operator access cannot approve enrollment.
It preserves the existing receiver-origin and decoder-forwarding corrections.
No account, device key, sequence state or enrollment is automatically replaced.

Its tracked `gpMacHubBuildProfile` selects `native-local` for the isolated native
builder: local identity, loopback operator access and an empty Clerk key. Regression
children must use test mode; compiler children remain production. The normal source
build compiles the SDK before tests importing its compiled package entry.

Use the supplied standalone, checksum-bound Mac mini guide to stage and compile
without affecting the running Hub. Preserve failed stages and logs. Do not rerun a
single-use command, resume with a different profile, or overwrite occupied paths.
Cutover and administrator enrollment remain separate reviewed operations.

Existing public enrollment requests must retain their original IDs and fingerprints.
The existing local administrator approves each through the local-only route after
update; no owner ID is supplied by the client. Duplicate records are conflicts, not
permission to rotate, delete, re-enroll or reset continuity.

Build inventories and fixture tests are not live execution receipts or signatures.
Trusted Hub identity, fresh source signatures/continuity, real roundtrip, integrated
SpiderClaw, PCM/terminal VeriGate disposition, enrolled Pi 1 evidence, release signing,
hardware acceptance and online receiver acknowledgement remain separate gates.
