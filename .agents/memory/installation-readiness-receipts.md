---
name: Installation readiness receipts
description: Honesty boundary for common installation readiness evidence across local, Pi, Hub, and simulated installers.
---

An installation may report READY only after bounded live checks pass for every component the installation owns. Configuration creation, service enablement, launch-manager acceptance, package assembly, and simulated phase completion are not readiness evidence.

Customer alpha requires production governance evidence, not merely promotion
of the local configuration work into a source repository.

**Why:** The operator explicitly required governance chains in production
before starting customer alpha testing on 2026-11-12.

**How to apply:** Keep source approval, configuration presence, installed-target
signing/history, customer isolation, restart/restore and applicable receiver
acceptance as separate gates. Preserve working hosts and keys; missing
qualification is not authority to rotate keys or disable unrelated products.

**Why:** Different installers previously used “ready,” “installed,” and “verified” for different states. In particular, a simulator can finish successfully without proving that any target runtime is operational.

**How to apply:** Emit NOT_READY during setup and simulation. Upgrade to READY only from live target checks, preserve the receipt predecessor chain, and use deterministic exits for valid NOT_READY versus malformed receipt evidence. Optional components that are absent must remain `ready: false`; bypass their gate through `required: false`, never by inventing readiness. Treat a self-computed SHA-256 receipt hash as an unauthenticated checksum, never as a signature or issuer proof.

An occupied-listener refusal at startup is not a rollback of earlier installer
phases. Perform the selected-port preflight before installation mutations on an
already occupied Mac, not merely before launching its new processes.

**Why:** A second-checkout installation updated configuration and applied the
local database schema before refusing nginx and existing application listeners.
The startup message correctly described no startup mutations, but did not mean
the complete installation was read-only or transactional.

**How to apply:** Preserve nginx and the owning Hub. Reuse the actual startup
port/profile resolver, honor explicit port selection, and fail closed on unknown
listeners before setup changes. Do not recommend rerunning setup, broadly killing
processes, or treating a new checkout as an approved runtime/state cutover.

## Operator completion contract

Consolidate installation, activation and verification into one supported,
profile-scoped operator workflow instead of requiring repeated manual diagnostic
commands after installation.

**Why:** The user explicitly wants the lessons from field installations turned
into scripted checks and balances, avoiding days of local command-by-command
qualification after setup.

**How to apply:** Convert each confirmed field failure into a regression test
and an applicable installation or activation check. Reuse the maintained
installers, share resolved runtime configuration, preserve working state, and
produce one sanitized report with explicit blockers and bounded recovery steps.
Automation must retain any missing physical, approval or signed-release evidence
as incomplete rather than substituting a green setup-complete indicator.

## Optional Isabelle and installation observation

The operator wants Isabelle available as an optional offline-installation
component, with SpiderClaw watching whether its installation and evaluation
actually succeed for the intended RTOS integration.

**Why:** The operator explicitly requested optional Isabelle selection and an
installation watcher, rather than treating an installed directory or completed
setup command as verification.

**How to apply:** Preserve the distinction between toolchain availability,
successful selected proof-session evaluation and RTOS implementation/target
qualification. Watching an installation never grants authority to install,
repair, activate services or approve its own evidence. The operator clarified
that “port through RTOS” means the governed RTOS execution path, not a network
port or a hardware/platform port.