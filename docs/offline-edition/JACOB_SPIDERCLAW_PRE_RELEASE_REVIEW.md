# Jacob and SpiderClaw pre-release review

Start installation and signing work from the
[canonical Operations Manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
This is a source-review record, not another installation procedure or a release
authorization. No Mac app, DMG, PKG, signing identity, notarization ticket or
physical-device startup was verified in this review.

## Operator experience

Jacob leads the native welcome, window title and operator conversation. The
existing bundled nuclear-workwear character remains unchanged. SpiderClaw is
described as the supporting workflow and evidence assistant.

Both system prompts use the same voice instructions:

- Lead with the useful answer or supported capability.
- Explain current status and the next useful action.
- State a relevant limitation once, together with a specific way forward.
- Keep material risk and uncertainty visible without repeated disclaimers,
  alarmist language or unsupported reassurance.
- Follow requested structured formats.

This changes prompts and presentation, not model weights or established answer
quality. Source, identity, approval and evidence controls remain in place.
Native and web Jacob share the subject-grounding prompt.

## Source findings addressed

1. **SpiderClaw host and execution claims.** The workflow prompt previously
   asserted Raspberry Pi 5 hardware and autonomous business-process execution.
   It now reports the generating host/platform and describes guidance and
   proposed output. Execution, delivery, protection and compliance claims require
   supplied verified results. Host metadata is not hardware attestation.
2. **Jacob startup error recovery.** Initial local-storage or window-creation
   failures previously had no terminal promise handler. Initial startup and
   Mac window reopening now provide a concise recovery message and quit.
   Recovery does not reset configuration, remove evidence or start a second Hub.
3. **Stale reference provenance.** The installation-runbook fingerprint in the
   curated pack was stale. The document changes were reviewed; its retained
   literal excerpt remains unchanged. The pack and non-admitted review baseline
   now identify the refreshed metadata. This is not new corpus admission,
   publisher authentication or training.

Regression checks cover common voice instructions, actual host wording,
retained approval boundaries, the real startup-storage failure path, bundled
branding, reference integrity, model selection and existing release contracts.
Native test execution is not physical-Mac acceptance.

## Choose the correct release media

| Product | Maintained delivery path | Important distinction |
| --- | --- | --- |
| Jacob desktop | `desktop/lsoa-agent`, Apple Silicon DMG and ZIP | Existing package and bundle identifiers stay stable for installation continuity; Jacob leads inside the app. |
| First core full Mac Hub | `scripts/offline/core-release`, Apple Silicon PKG plus the independently qualified ARM64 Pi kit | Requires the actual signed owner app and reviewed built full-Hub runtime. |
| Legacy Offline Edition DMG | `scripts/offline/build-macos-app.sh` legacy mode | A source snapshot is not the complete full-Hub release. Do not substitute this DMG for the core package. |

SpiderClaw's native service, Hub integration and independently enrolled Pi roles
need their own delivered-component and receipt checks. A Jacob installation or a
healthy status route does not establish that those components were activated.

## Before customer production delivery

1. **Freeze the candidate.** Pin the reviewed source and dependency lockfile.
   Build fresh media, check packaged-source parity and bind the hashes to those
   exact output files. Preserve existing signing and enrollment identities.
2. **Verify Apple distribution trust.** On the approved signing Mac, verify the
   intended Developer ID/team, hardened-runtime signature, Gatekeeper assessment,
   notarization and stapling for the actual delivered media/app as applicable.
   Never turn an unsigned QA build into a customer release by changing a label.
3. **Witness clean-Mac first launch.** On the supported Apple Silicon target,
   check drag/install behavior, folder permissions, first-run configuration,
   bundled QuickStart/artwork/reference files, model selection, missing-model
   guidance and optional Hub connection. Repeat offline using the actual
   preparation procedure; do not introduce a hidden download fallback.
4. **Witness the complete workflow.** Confirm Jacob's local answer, the approved
   SpiderClaw handoff, the intended Hub/Nucleus/SpiderClaw components and their
   terminal receipts on the machines that actually perform the work. Confirm
   that denial or an unavailable optional connection leaves other tools usable.
5. **Witness lifecycle and recovery.** Test quit/reopen, Hub stop/start, sign-in
   or reboot supervision where supported, occupied ports, interrupted startup
   and recovery. Preserve existing PostgreSQL/Ollama, keys, evidence and working
   installations. A CI check using `--skip-launch` does not witness these steps.
6. **Approve release evidence and distribution.** Retain target results, exact
   media hashes, signature/notarization results, installed disclosures and
   rollback guidance. Approve the tested candidate before customer publication.

The existing Jacob release workflow already checks signatures, packaged-source
parity and registered archive identity, and restricts unsigned artifacts to
explicit manual QA. Its signed CI smoke check skips launching the app. These
are useful release controls, not a completed clean-Mac or full-Hub acceptance.
