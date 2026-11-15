---
name: Cross-platform release signing
description: Distinct signing authorities and acceptance boundaries for Windows, macOS, Linux payloads, and customer evidence.
---

Treat operating-system transport trust, payload integrity, and customer-evidence authenticity as separate layers. Windows uses a Microsoft-recognized timestamped Authenticode identity for the bootstrap; macOS uses Developer ID Installer plus notarization and stapling for PKG media; portable payload manifests use a separately pinned Guardian Posse Ed25519 release key; customer evidence uses another organizational Ed25519 authority.

For the cloud-hosted GP platform, the user selected Google Cloud managed release
signing and approved up to **USD 3 per month** for one shared Cloud HSM
P-256/SHA-256 key version plus bounded manual usage. Preserve the existing
Ed25519 authorities for their own release/evidence scopes.

**Why:** On 2026-11-14 the user delegated the choice to what can be activated on
Google Cloud and then explicitly approved the disclosed single-key cost ceiling.

**How to apply:** Keep production private material in Google Cloud KMS; use
independently approved public trust pins. The approval does not cover dedicated
HSM clusters, multiple active versions, unbounded operations, IAM expansion or
application infrastructure costs. Verify actual key creation and signatures
rather than treating budget approval or fixture signatures as activation.

**Why:** A hash is not a signature, Apple transport signing does not establish the payload signer used by offline verification, and a bundle-provided public key permits self-trusting forgeries. Reusing one key across release and evidence functions also enlarges compromise scope and obscures revocation.

**How to apply:** Keep private keys in customer-controlled HSM/KMS or non-exportable signing hardware where possible. Require external key IDs, fingerprints, trust registries, timestamp/notarization evidence, explicit rotation/revocation, and native-host release acceptance before customer delivery. Never bundle private material.

The operator reported an existing native build/signing process on 2026-10-05.
The operator subsequently identified the MacBook Pro as the machine holding the
existing Apple signing identity. Start read-only signing preparation there;
do not infer that the identity or private key is available on the Mac mini or CI.
Its artifact coverage, signing authorities and independent trust pins have not
been inspected; availability is operator-reported, not verified acceptance.

**Why:** The operator selected an existing process rather than requesting a new
one. Creating replacement keys or a competing signing process could disrupt
the established trust chain.

**How to apply:** First request non-secret process details and inspect native
outputs, public trust references and notarization evidence. Preserve the
existing process unless its verified gaps require an explicitly agreed change.

Apple certificate issuance, a usable local signing identity, and a verified
signed executable are separate acceptance gates.

**Why:** A certificate can be paired with its private key yet remain unusable
because its issuer chain is incomplete. Zero valid identities alone does not
justify replacing the key or certificate. A valid identity does not prove that
any worker was signed, notarized, executed, or qualified for timing.

**How to apply:** Establish certificate presence, private-key pairing and
default-trust chain validity separately. Select Apple intermediates by the
certificate's Issuer Name, not its Subject Name or Team ID. Preserve existing
keys and avoid Always Trust as a substitute for a valid chain.

Use a disposable native executable's actual sign-and-verify result as the local
signing-capability gate, rather than relying on identity enumeration alone.

**Why:** An identity can be listed while real signing still fails to build its
trust chain. The operator-confirmed successful approach preserved default trust
and existing keys, and verified real signing only after issuer-chain repair.

**How to apply:** Keep the probe separate from the worker and working Hub. A
probe without a secure timestamp establishes neither timestamp-service access
nor notarization, and never substitutes for exact-worker verification.

For the first core Mac PKG, preserve the retained compiled Hub and installed LSOA
app. Prepare a separate app-only candidate when no qualifying signed Hub app is
available; do not re-sign the installed LSOA app or substitute a legacy DMG.

**Why:** The operator approved isolated app-only preparation after the available
LSOA candidate did not pass the Developer ID check. That observation did not
establish the cause, authorize repairing the installed app, or approve native
execution, installation, notarization or publication.

**How to apply:** Continue from retained build receipts and bytes rather than
repeating completed baseline/key probes. Keep app-signing and timestamp consent,
Installer signing, notarization, installation and release acceptance distinct.
Full retained source can legitimately include public trust keys, environment
templates and noncredential package configuration. Preserve their historical
bytes through individually reviewed path/digest declarations; never delete
inventoried files or make blanket private-name exemptions to force packaging.

An observed Developer ID/Team ID is not its own independent publisher-identity
pin. A successful signature check, exact-byte release provenance and publisher
acceptance remain separate findings.

**Why:** A vendor executable can pass strict Apple signature verification while
the reviewed authoritative build scripts delegate the signer identity to
configuration rather than publishing an independent expected identity.
Repeating the same validity check or quoting third-party observations does not
close that gap.

**How to apply:** Retain the actual signature result and provenance; label the
expected identity unresolved when no adequate reference is established in the
reviewed sources. Do not claim no reference exists anywhere or manufacture a
requirement from the observed identity. A bounded metadata review may complete
with explicit unresolved gates without granting execution or release authority.

When the user asks to proceed with offline-build signature validation, repair
resolvable validator defects in the current scope rather than only proposing
follow-ups. Distinguish the GP app/Installer authorities from vendor Node identity.

**Why:** The user explicitly requested on-the-spot fixes toward a production-ready
application, not repeated diagnostic-only reports or deferred fixes.

**How to apply:** Fix and test the maintained build/release path and synchronized
operator guidance. Preserve working installations and historical bytes. Never
convert source-test success into native signing, notarization or production
acceptance; obtain actual artifact/signing-policy inputs where they are missing.

Telemetry reboot baselines and their encoder/decoder public fingerprints are not
Apple Application/Installer signer references. Public Keychain certificate
enumeration may supply unapproved candidates, never independent GP ownership.

**Why:** A retained telemetry baseline explicitly left signing-key availability
unchecked; healthy listeners and process metadata cannot close release-signing gates.

**How to apply:** Preserve the baseline without repeating it. If approved public
Apple identifiers are missing, collect only the existing public certificate
metadata, with no unlock, signing, key replacement or trust repair. Keep Installer
basic-policy identity pairing distinct from actual Installer-purpose verification.

## Operator-approved GP Application certificate

The operator explicitly approved this exact Application certificate for GP
release-signing authority after reviewing its reported public identifiers:

- Apple Team ID: `4QUDTVQXHN`
- Application certificate SHA-1: `43b7a2aa7dd5c254e68f7562a382cfd4adcd68d2`
- Application certificate SHA-256: `e5db04bfce52b1d16fedf749226c2c9a00202bcb6053b8615ea9848b95602b6a`

**Why:** The operator selected this authority explicitly; do not discard that
decision, ask for the same approval repeatedly, or replace it with an identity
inferred from a future artifact. These are public certificate identifiers, not
private-key material. Approval is operator-attested, not an independent audit of
the Apple Developer account.

**How to apply:** Bind Application validation to this exact certificate and Team
unless the operator explicitly approves a rotation. This identity decision does
not authorize signing execution, new keys/certificates, Keychain import/unlock,
trust changes, notarization, installation, or service changes. Installer
authority remains a distinct certificate and approval; never substitute the
Application certificate into an Installer pin.

## Operator-approved GP Installer certificate

The operator approved this exact new Installer certificate and its public
certificate import into the CSR-creating MacBook's login Keychain:

- Apple Team ID: `4QUDTVQXHN`
- Installer certificate SHA-256: `27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9`
- Installer certificate SHA-1 (public identity selector): `7b1a181172098cf6bdb821ce1015d9a35a77d657`

**Why:** The inspected certificate has Installer-purpose metadata, matches the
approved team and exactly matches the public key in the operator's verified
CSR. Explicit approval binds this certificate, rather than an arbitrary future
same-team certificate.

**How to apply:** Preserve this Installer pin unless the operator approves a
rotation. Do not repeatedly request approval for the same identity. This public
authority record is not evidence of successful Mac import, current private-key
availability, Apple default trust, signing operability, timestamp/notarization,
or release acceptance. Import approval does not authorize signing, trust repair,
Keychain unlock, private-key export or changes to the approved Application identity.

Use one guarded current-phase handoff carrying the already-approved public
certificate when CSR/certificate selection is unreliable. Validate its exact
bytes before any Keychain write; do not rely on filename or manual drag/hash
instructions, or weaken source ownership/permission checks to force an import.

**Why:** A post-import report still contained no Installer candidate, and its
accompanying hash matched the CSR rather than the approved certificate. That
handoff mismatch did not establish missing private keys or broken trust. A later
file-picker metadata refusal still did not establish which file property failed.
The operator then returned a successful native report from the embedded-public-
certificate approach: the approved public add succeeded and the exact Installer
identity was listed under basic policy, without new keys or trust-setting changes.

**How to apply:** Embed only the reviewed public DER, never a CSR or private key,
with its independent approved certificate hash. Remove the local file-selection
dependency rather than loosening guards. Skip an already observed exact
certificate, perform the public check in the same phase, and report uncertain
add/interruption outcomes without claiming rollback. Preserve the approved keys;
never use a handoff mismatch as authority to repair or reissue.

## Separate disposable Installer signing authority

The operator separately approved one disposable Installer signing test using the
existing approved Installer key and an Apple secure-timestamp operation. This is
not general authority to sign a real app/customer installer or notarize releases.
That one-time approval has been consumed. The operator returned a native report
whose payload matched the maintained handoff: one signing invocation attempt
succeeded, the pinned Installer leaf/team and trusted timestamp were verified,
and the probe receipt was written. This is operator-reported disposable-artifact
evidence, not independent host attestation or qualification of the real Hub/PKG.

**Why:** A valid basic-policy identity listing cannot establish that the private
key works for Installer signing or that a trusted timestamp can be obtained.
The operator limited this next operation to one test, no automatic retries.

**How to apply:** Preserve the single-attempt claim and all probe results after
failure or interruption. Never delete/rename its folder to reuse the approval.
Keep the payload text-only and never install/open the PKG, change key permissions
or trust, unlock the Keychain, repeat the Application probe, or touch the working
Hub/LSOA/retained builds. Successful disposable signing is not release acceptance.

## Approved Node vendor trust basis

The operator approved the verified official Node v22.23.5 Darwin ARM64 release
as the vendor trust basis for isolated production-build preparation. Use the
exact release archive authenticated by the official PGP-signed checksum
manifest, plus Apple strict signature validity as an additional check.
The independent expected Node Apple Team reference remains unresolved and is
not an authority inferred from the executable itself.

**Why:** The operator explicitly selected “Use verified Node release” after
reviewing this alternative to the unresolved Apple Team reference. Do not
repeat that decision request or silently convert it to a purported Team pin.

**How to apply:** Preserve historical unresolved observations and GP's exact
Application/Installer pins. Use a fresh private hash-bound runtime, never
global relinks or chmod of historical Node inputs. The approved next scope is
version startup and the pinned parser's synthetic and retained API static
reviews, progressing toward dependency qualification. This is not authority
to execute application/package code, install, alter services/trust, repeat
certificate probes, sign real media, notarize or publish; those remain separate.

## Production dependency deployment boundary

Use pinned pnpm's hoisted deployment into a fresh private working area rather
than dereferencing/flattening an existing pnpm symlink store. Review the complete
tool package and bind compiled inputs to matching source/build records. A
candidate deployment is not complete native/import/data closure or resource
approval, and installer metadata stays outside the payload.

**Why:** A real pnpm fixture showed that regular-file deployment can preserve
workspace data/licenses without hooks, but default executable handling produces
symlinks. A project pnpmfile also ran during manager version startup when only
command configuration flags disabled it.

**How to apply:** Set hook disabling in the stripped process environment before
any pnpm startup, not just command flags. Explicitly disable symlink-preferred
executables and extended Node paths; reject unexpected links or non-relocatable
shims rather than patching them. Fetch requires explicit authority; never reuse
or write historical stores implicitly. Preserve failed stages and leave actual
Mac/native/resource/signing acceptance separate from source-fixture success.

A retained successful build can predate the current dependency producer's source
policy. Treat that as a compatibility-review boundary, not a failed compilation
or automatic permission to rebuild.

**Why:** A completed-build summary can identify real retained outputs while their
pinned source lacks metadata required by newer preparation tools. Relabeling
source or editing retained manifests would break custody.

**How to apply:** Preserve the receipt, source and artifact inventories. Inspect
the complete build/toolchain record before preparing a reviewed compatibility
path. Do not bypass gates, silently substitute newer source, or reinterpret
Node/static-analysis success as a completed application build.

The operator approved the exact retained-build compatibility policy alternative
only. Its separately recorded approved policy does not authorize a preparation
command, downloads, copying, package-manager/application execution, services,
signing, notarization, installation or publication.

**Why:** The explicit choice was “Approve compatibility policy only”; do not
reinterpret the schema's preparation-purpose approval label as execution consent
or repeatedly ask for the same source-policy decision.

**How to apply:** Preserve the proposal and use the separately hash-bound approved
policy when planning. Obtain independent exact-command consent before a native
operation with effects; keep runtime compatibility and release acceptance open.

Read-only source qualification must not rely on `git status` to establish
cleanliness. Read the index/tree and untracked names as metadata, compare pinned
index entries, hash tracked bytes and disable optional Git locks.

**Why:** Git status may refresh the index or invoke configured clean filters,
which conflicts with a phase that forbids source changes and repository-code
execution. An apparently read-only Git command is not sufficient authority.

**How to apply:** Preserve this property when changing source validation or
packaging handoffs; retain tests for unchanged index metadata and a non-executed
configured filter. Do not inherit Git/Node configuration from the operator shell.

The operator separately approved one private preparation-tool staging attempt
followed by the maintained read-only dependency plan. This permits writing the
reviewed procedure files, a verified regular-file pnpm copy, private scratch/logs
and the attempt receipt, and starting the approved private Node for the stager
and plan with read-only Git metadata checks.

**Why:** The explicit choice was “Approve staging and plan only”. It is distinct
from the earlier source-policy approval and does not authorize executing pnpm,
materializing/downloading dependencies, application execution, installation,
services, real signing, notarization or publication.

The operator subsequently returned successful Mac tool-staging and read-only
plan evidence. That single staging/plan consent is consumed; retain its directory
as an input. The plan's `DEPENDENCY_PLAN_NOT_EXECUTED` status is intentional
dry-run behavior, not a failed staging result.

**How to apply:** Do not rerun staging or delete/rename its claim. Connected
dependency materialization is a new operation requiring explicit consent for
pnpm execution and locked downloads; source-policy or plan approval cannot be
reused for it. Native completion is operator-reported, not independent attestation.

The operator separately approved one connected production-dependency candidate
preparation attempt. This permits the reviewed pnpm version check and
production-only deployment under the qualified private Node, with locked registry
downloads into a fresh private working/store/cache/output area and hooks disabled.

**Why:** The explicit choice was “Approve connected preparation only”; this is
new authority beyond the already consumed tool-staging/read-only-plan grant.

**How to apply:** Enable only the reviewed preparation handoff with its fixed
exclusive output and unchanged source/tool/receipt bindings. Preserve occupied
or partial output; never rename/delete it to reuse consent or automatically retry.
Do not ask for this same unchanged grant again. It does not authorize application
execution, rebuilds, installation, state/services/devices, signing-key access,
real signing, notarization or publication. Consent is not execution evidence.

The operator returned a stopped connected-preparation receipt after pnpm
execution was attempted: `STAGED_SOURCE_DRIFT` at production deployment.
The connected-preparation grant is consumed. Preserve the output and caches;
inspect exact working-file differences read-only before proposing any repair.

**Why:** The stop did not identify its changed path, and a disposable Linux
non-executable workspace-bin fixture did not reproduce it. Guessing a benign
pnpm normalization or accepting hash/mode changes would bypass the evidence gate.

**How to apply:** Do not retry the old command, reset its output or weaken
validation. Compare retained/working bytes and source modes. Historical compiled
inventories did not bind modes, so current-retained-mode comparisons must say so.
Any changed procedure/new materialization attempt needs a separate decision.

The returned native comparison isolated mode-only drift in a compiled,
source-declared workspace CLI: bytes matched and the retained inputs matched
their inventories. The working copy became executable relative to the current
retained artifact; this still does not establish its historical compiled mode.

**Why:** The earlier tracked-source-bin Linux fixture passed, so that fixture
does not cover the observed compiled-artifact behavior. A passing surrogate
must not override target evidence or justify accepting arbitrary mode changes.

**How to apply:** Exercise compiled bin artifacts in future regression coverage.
Any normalization must be an explicitly approved, exact-path/size/hash/manifest
rule for a fresh private copy, recorded separately from historical evidence.
Never chmod retained builds or consumed attempts or relax general integrity
checks. The operator has now approved **permission policy only**, allowing its
source implementation/tests, not another native preparation attempt.

Use a separately recorded, fresh normalized input copy and the unchanged strict
producer rather than adding general mode exceptions to historical procedure bytes.

**Why:** This preserves the previously reviewed procedure and all its strict
source-mode checks while making the one intentional copy transformation explicit.
It avoids altering retained artifacts or treating newly normalized permissions
as historical build evidence.

**How to apply:** Carry the copy transformation and original-input reverification
with any future candidate. A separate exact-command review must precede all new
Mac staging, manager execution or downloads. Source fixtures, including real
offline pnpm, are not native acceptance; policy approval grants no execution.

Preparing a locked corrected-command review was separately authorized; it does
not grant a new Mac attempt. Keep review commands locked before input reads,
claims and process launches, and preserve all consumed attempt directories.

For future preparation launchers, cooperate with an entry that tracks its live
package-manager child groups before forcing entry termination.

**Why:** The manager uses detached groups; killing the outer Node entry alone
can leave it running after the source of its timeout has disappeared.

**How to apply:** Retain bounded per-phase limits, signal cooperative cleanup,
and explicitly mark descendant termination unverified after a forced fallback.
Do not kill untracked processes, auto-retry uncertain output or treat successful
source-fixture interruption tests as qualification of physical Mac cleanup.

The operator subsequently selected **Approve new preparation only** for the
unchanged corrected exact-command review. This separately permits one fresh
mode-aware connected preparation attempt, including its private procedure copy,
the approved exact CLI-copy permission rule and locked pnpm downloads.

**Why:** This is execution consent distinct from policy-only and review-only
approval. It does not reuse either consumed attempt or establish a successful run.

**How to apply:** Enable only the unchanged reviewed command; verify its locked
review before changing the authority marker. Preserve both older attempts and
refuse an occupied new claim. Await actual native evidence before considering
the grant consumed or claiming a candidate exists. No app execution, rebuild,
installation, state/services/devices, key access, signing, notarization or
publication is included.

The user requires repairs and identified gaps to be retained for the **final PR**,
with their evidence and tests, not merely reported in chat.

**Why:** Field work spans repeated attempts and checkpoints; an archived suggestion
or clean working tree is not a complete final-change record.

**How to apply:** Maintain the final-PR repair register in the release source,
carry source regressions and sanitized observations forward, and keep unresolved
qualification/security gaps explicit. Never include key contents, credentials,
private logs/maps or customer state. Do not infer permission to open/push a PR.

The corrected mode-copy native attempt returned a recorded transformation and
original-input reverification PASS, then stopped on the dependency private-header
content gate. That corrected attempt's grant is consumed too.

**Why:** Fixing the observed permission mismatch did not establish complete
dependency content, native compatibility, application or release acceptance.

**How to apply:** Preserve all three consumed attempts. Diagnose the offending
deployed paths with bounded, content-free local metadata only. Marker matches
alone do not establish an exposed credential or a harmless fixture; do not
export material, whitelist files or relax the producer on that assumption.

Public vendor provenance and a delimiter-only match must be separated from
escaped fixture material. Type declarations can contain full PEM-shaped
strings; the raw-file diagnostic's non-PEM-body category does not rule that out.

**Why:** Public-byte review distinguished ordinary documentation/parser/binary
delimiters from escaped PEM-shaped strings in both Clerk and ImapFlow fixture
files. Matching a published package proves neither production necessity nor
permission to include its fixture material.

**How to apply:** Retain the exact public-byte/provenance review for the final PR.
Never allow a whole extension, package tree or vendor on reputation. Keep unknown
or changed hashes denied, and review exports/imports and app use before any
separately approved fresh-copy omission. Do not rewrite consumed evidence or
claim this public comparison verified a publisher signature or original lock pin.

A public vendor-byte match does not establish use of the selected dependency
lock. Compare the retained postbuild and actual deployment locks, not just
unchanged source-lock bytes or original Git lock membership.

**Why:** The returned actual-lock comparison found retained, normalized and
working source locks unchanged and bound to original Git, while the deployment
modules lock contained different targeted versions. Unchanged source-lock bytes
and a requested frozen configuration therefore did not establish selected
deployment versions. This did not establish tampering or the exact mechanism.

**How to apply:** Keep operational preparation blocked pending hash-bound,
read-only lock reconciliation. Do not re-resolve dependencies, update locks or
turn static source/export searches into compiled/dynamic fixture-use proof.
Approval to prepare source/tests is not policy activation, fresh-copy execution,
native handoff approval or installed release acceptance.

Targeted lock package membership is not selected dependency-graph proof.
Unsupported or missing integrity is unknown, not an integrity mismatch or a pass.

**Why:** A lock can retain unused or multiple versions, while copied manifests
and source-lock byte identity alone do not identify the deployment's chosen graph.

**How to apply:** Keep missing/unsupported states explicit in read-only lock
reports, bind retained root locks to actual inventories, and treat deployment
locks as current observations. Do not automatically clear preparation authority
from a successful metadata comparison, even when all eight targeted versions match.

Do not use pnpm legacy hoisted deployment as an implementation of frozen
dependency selection, even with a frozen option and an unchanged source-lock check.

**Why:** A same-version real-pnpm source fixture reproduced newer selection;
the legacy handler resets frozen enforcement and disables lockfile use when
hoisted. Normal frozen installation preserved the pin but left a workspace,
not the historical portable node_modules layout.

**How to apply:** Keep the historical reviewed procedures immutable. Compose any
future replacement from the existing native/tool/source/approval gates and a
separately reviewed frozen-workspace assembly. Do not weaken link/closure guards
to fit that layout. Correctly locked versions also require renewed exact content
review; the previous proposal's different-version hashes are not transferable.

A frozen-workspace copy inventory proves current byte/link identity, not the
installation's execution or native source/build/approval chain.

**Why:** The real-pnpm assembly fixture also exposed machine-absolute installer
caches distinct from dependency locks. Copying the layout safely did not
establish a customer resource projection or authorize native execution.

**How to apply:** Keep cache exclusions exact and recorded, preserve dependency
locks, and reject unsafe links/private content rather than rewriting them.
Compose native authority separately and require renewed correct-version content
and target-runtime review before describing a generic copy as a qualified Hub.

Keep the historical dependency-selection negative control independent of the
current producer command.

**Why:** Once the native preparer switched to normal frozen installation, tests
that obtained their "old" command from that preparer stopped exercising legacy
drift. The normal installer also chmods some source-declared workspace bins;
that remains unapproved source drift, not evidence that the copy rule is broad.

**How to apply:** Preserve the exact historical command inside disposable test
fixtures. Test the repaired producer separately. Never expand the compiled-CLI
mode policy to other source paths or reuse an old handoff's module inventory.

Positive runner fixtures must not regenerate consumed historical authorization
packages from current source or refresh a real approval pin to make CI pass.

**Why:** Source changes legitimately invalidate a historical renderer's exact
package binding. Treating that refusal as a fixture failure to bypass would
confuse simulated runner coverage with renewed operational authority.

**How to apply:** Give runner/UI tests explicitly synthetic metadata and simulated
effects, and separately test that the real historical renderer still refuses
changed source in every authority mode. Keep native checks, immutable pins and
fresh-attempt consent outside the synthetic fixture's authority.

The operator will run reviewed signing and installation steps on the Mac
personally; the Linux workspace should prepare and validate the handoff, not
claim to execute Mac signing or native acceptance.

**Why:** The user explicitly selected the Mac-operator route for the release
after confirming that no verified connected Mac runner is available here.

**How to apply:** Supply commands only after the new source, dependency-content
policy and runtime-resource closure are independently pinned; use new private
output locations and return actual Mac receipts for separate acceptance review.
