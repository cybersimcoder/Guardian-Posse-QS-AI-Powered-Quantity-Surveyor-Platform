---
name: Jacob unified product release
description: User direction for one Jacob experience and reduced customer-facing signing burden.
---

The user now wants actual consolidation into one simple Jacob application/codebase, using the Guardian Hub tabs and their destination pages as the reference. Jacob is the entry point, not merely a launcher for separate apps. Preserve the actual page information, actions, calculations, integrations and permissions as modular internals.

The installed reporting Hub should look and act like the full unified GPJacob
application, not reproduce the older Hub presentation. Jacob Desktop and the
reporting Hub are installation roles within the same product family.

**Why:** The user explicitly distinguished the desired GPJacob reporting Hub
from the existing Hub despite their shared codebase and existing keys.

**How to apply:** Preserve the unified functional experience in local delivery,
while keeping native-agent authority, Hub-owned reporting state and independent
device enrollment separate. Shared code does not establish key compatibility
or permission to redistribute private keys.

The desktop installation must contain the whole unified Jacob application with
the native Jacob agent, preserving the existing Hub connection—not merely a
standalone companion or links to separate applications.

GPJacob is the user's intended main installed software. Reuse the full Hub
installation engine to install GPJacob as the Hub together with Jacob Desktop,
rather than treating the unified experience as cloud-only.

**Why:** The user explicitly wants GPJacob as their main software and proposed
installing Jacob Desktop with GPJacob as a Hub, retaining their existing
Nucleus/PCM keys and PEM-based setup.

**How to apply:** Preserve the existing owner's keys, identities and operational
state during an approved upgrade; verify compatibility rather than inferring it
from shared source or branding. A fresh customer installation receives its own
identity, not copies of the operator's private keys.

Preserve the user's requested v1.1 changes in the next desktop rebuild even
if its version becomes v1.2. The user specifically recalled automatic
SpiderClaw credential setup for each user, available through Jacob's menu,
and wants the existing native LSOA-to-Hub experience extended to SpiderClaw
and Jacob's CMMC evidence workflow.

**Why:** The user explicitly said those changes are still needed before the
rebuild; a version-number change must not drop them.

**How to apply:** Reconcile the requested behavior with current source and
verify ordinary-user onboarding rather than treating an admin-only pairing
endpoint or an installer token as proof of end-to-end automation. Preserve
the working desktop connection while evaluating optional VPN reachability
separately from pairing, evidence permission and CUI admission.

The approved connection scope is **local Hub first, existing VPN optional**,
not a built-in VPN installer. Browser handoff may propose an address; the
native operator must still review it and approve connection. Keep automatic
local SpiderClaw reader pairing distinct from remote pairing or node enrollment.

**Why:** The user selected this scope to retain the working native experience
without adding VPN setup complexity.

**How to apply:** Do not silently configure network routes or promote browser
configuration into evidence of a live connection. Preserve destination-bound
credentials, including legacy keys awaiting explicit reconciliation.

The user wants Jacob in both cloud and on-premises installations to organize
complex issues into simple, automatable workflows, with a signed application as
an explicit delivery goal.

**Why:** The user explicitly reiterated this product purpose while asking to
continue release work.

**How to apply:** Prioritize continuity from project selection through actions,
results and history; keep cloud behavior and native installation acceptance
separately demonstrated.

**Why:** The user is preparing signing and cloud deployment, considers ten separately signed applications too burdensome, and explicitly directed a strong consolidation attempt even though it changes the previous incremental approach.

**How to apply:** Consolidate the active frontend and common experience rather than adding more cross-app launch links. Keep recoverable compatibility paths while migrating real implementations. Distinguish one frontend codebase from native signing requirements; this direction does not authorize signing, publishing, customer-data migration or changes to working native installations.

Do not automatically adopt legacy unscoped browser drafts into the unified Jacob entry. Preserve the original import tools until an account-bound migration is separately reviewed.

**Why:** A shared browser draft can belong to a different signed-in account or workflow. Unifying navigation does not establish ownership of imported material, and preserving existing integrations does not require silent cross-account reuse.

**How to apply:** Require attributable inputs and explicit review before carrying legacy browser material into a new project or identity.

Legacy module credential globals can survive SPA unmounting; clearing query
caches alone does not reset them. However, a transient null SDK session is not
proof that remote sign-out has finished.

**Why:** Immediate document navigation on the null-session event interrupted
real SDK sign-out. Browser verification succeeded after allowing revocation
and its configured redirect to finish.

**How to apply:** Clear caches promptly, retain the last verified session across
transient null states, and reset dormant credentials on a different verified
session without interrupting first sign-in or sign-out. Do not infer native
identity compatibility from hosted-session testing.

Compatibility source symlinks do not preserve the apparent directory for
relative imports inside a relocated module.

**Why:** Node and Vite resolved the canonical source location; legacy feature
suites then failed on sibling test imports even though the unified frontend
built successfully.

**How to apply:** Review cross-module relative imports against their real source
locations and run the retained feature suites, including standalone Node tests.
A production build does not exercise test-only imports.

Run the Grid export producer before the unified frontend consumers.

**Why:** Grid exports update canonical shared source/public bytes, including
generation metadata. Running that producer after Jacob compiled immediately
invalidated Jacob's exact-input build provenance.

**How to apply:** Keep producer-before-consumer order in both release and
validation preparation. Preserve the byte-hash guard; do not exclude changing
inputs or refresh historical acceptance pins to conceal a stale build.

Keep historical capability/listener inventories distinct from the current
delivered frontend count when preparing the native package.

**Why:** Reducing the customer-facing application count must not erase tool
coverage or reinterpret an older exact-byte acceptance/recovery authorization.
The existing native application identity also protects established state paths;
customer-facing Jacob naming is not permission to migrate them.

**How to apply:** Qualify a fresh unified candidate separately, preserve the
existing native identity and working installation, and require explicit evidence
for dependencies, nested signatures and target execution. Source checks,
relocation fixtures and cloud UI behavior cannot establish Mac acceptance.

Exercise every embedded audit payload's real import graph in isolated Python.

**Why:** Host-refusal tests can stop before imports, while checkout-based tests
can supply a missing module that the self-contained operator command lacks.

**How to apply:** Keep embedded dependency order complete in every handoff mode
when adding shared imports, and test the actual emitted, hash-checked loader
with `python -I` outside the checkout. Import success is not native execution
or offline dependency-closure acceptance.

Keep Jacob's active menus succinct and free of duplicate destinations. Hide CRM,
Talent Scout and Legal AI from navigation and search, without deleting action
pages or any engineering tools. Jacob desktop is the front end, including
logging and evidence-collection/intelligence workflows.

**Why:** The user explicitly requested this simpler operational scope while
retaining every action page and engineering capability.

**How to apply:** Filter presentation, not the raw module/release inventory or
permissions. Keep operational status evidence-based and distinguish installed
desktop activity from cloud-visible history.

Keep the Hub web renderer and privileged native agent in separate processes and
sessions even when delivered in the same installer. Keep standalone runtime
configuration outside the signed application resources; changed or partial
private runtime copies require explicit recovery rather than automatic reseeding.

**Why:** One desktop installation is a delivery decision, not a merger of
network-hardening policies, privileged IPC, owner keys or established state.
Setup writes would also invalidate a signed resource tree.

**How to apply:** Integrate through an explicit verified native launch path,
retain native identity/approval controls, and preserve installed supervisor
ownership and historical byte approvals.

Keep frontend-build evidence and subsequent desktop-assembly evidence separate.

**Why:** Native payloads are added after the frontend producer has sealed its
receipt. Comparing a later expanded observation to that original record rejects
valid assemblies; rewriting the receipt would erase the custody boundary.

**How to apply:** Validate the original producer's exact fields against its
unchanged receipt, then independently validate native assembly against the new
approved complete-input inventory and payload record. Test the full consumer
path, not just isolated metadata validators.

Preserve approved runtime bytes through every packaging phase, including
extra-resource copying. Give external processes real resource files, not
Electron archive paths.

**Why:** A native builder may re-sign executables while copying resources,
before its final application-signing phase. PowerShell and other ordinary
processes cannot read Electron's virtual ASAR filesystem.

**How to apply:** Exercise the qualified builder's actual copy transformer and
the packaged filesystem layout in regressions. Keep outer application and
installer signing enabled, retain exact runtime inventory checks, and compare
an external verifier with its archived original before invocation. These source
checks never replace native signing or clean-machine qualification.

Use the LSOA Jacob desktop-agent page as the branding reference when updating
Secure Comms. Make its text and backgrounds readable, enlarge the video
experience and organize it into a working flow. Expose Jacob Desktop Download
as a main menu destination.

**Why:** The user explicitly requested this direction for the next branding and
communications pass.

**How to apply:** Start with Secure Comms and its calling pages, preserve actions
and permissions, and do not infer permission for an unrelated global restyle or
claim that the download page already supplies qualified signed installers.

Keep the cloud entry very simple: Jacob and a login button, rather than opening
straight into login. Include the user's cyan-and-gold Guardian Posse eagle
artwork with “Overwatch” and “Guardian Posse Cyber Pi2” on this welcome page.

**Why:** The user requested a minimal public landing page before login, then
explicitly selected it as the location for the Guardian Posse Cyber Pi2 visual.

**How to apply:** Keep the introduction separate from protected workspace access;
preserve the installed Hub's local-access flow and existing permissions.
