# Pi desktop shortcuts during installation

## Scope

Shortcut creation is an installer step, not a required post-install command.
No installer was executed on a physical Pi during this change.

- The full Pi 1/SpiderClaw web installer creates the Pi 1 shortcut to its nginx
  GUI; API-only mode declares no GUI unless an approved address is supplied.
- The dedicated Pi 2 Pen Testing installer creates its shortcut to the configured
  C2 web port. That existing static shell does not imply a local Node API.
- The standalone Pi 2 field agent accepts an approved GUI address during
  installation. Without one, it reports an agent-only skip.
- Portal-generated Pi scripts embed the canonical Python helper and SVG. Pi 1
  and the home-network dashboard use their real local GUI listeners; other
  profiles accept `GP_DESKTOP_APP_URL` rather than guessing an endpoint.
  Mac and generic non-Pi Linux installers are unchanged.
- The offline full-Hub installer invokes creation on Raspberry Pi before
  `--skip-start` or service handoff.
- The standalone Pi, legacy SpiderClaw and Pen Testing Pi bundles carry the helper,
  icon and installer step. The Pi 1 required-tool inventory names all three.

## Account and authority boundaries

The helper uses the sudo-invoking desktop account, an explicitly selected
`GP_DESKTOP_USER`, or one eligible unambiguous local account. Root never owns
the desktop launcher. Root stages read-only helper bytes, drops privileges and
uses a clean environment. Missing desktop folders are reported as headless;
they are not fabricated. Ambiguous users require an installation-time selection.

The helper preserves custom/symlinked/conflicting entries. Exact previously
maintained launcher bytes remain compatible without replacing them. Repeated
installation of the same role/address is idempotent. Normal desktop trust
prompts remain in force.

Creating an icon does not open a browser, start a service, enroll a device,
transfer CUI or grant a logged-in identity. Opening it retains normal browser
sign-in and authorization, including visible failures for unavailable GUIs.

## Shortcut outcome evidence

Each automatic attempt emits `gp.pi-desktop-shortcut.v1` with an allowlisted
`outcome`: `created`, `already_present`, `skipped_headless`,
`skipped_agent_only`, `blocked_conflict`, or `failed`. Skips exit zero;
conflicts and failures exit nonzero and stop the installer. Other failures
(invalid configuration, ambiguous desktop owner, missing tools or I/O errors)
must never be reported as headless or agent-only skips.

Source installers retain separate, new, private JSON observations under
`desktop-shortcut-outcomes` in their keys, receipt, or field-agent state directory.
Generated and offline installers default to
`$HOME/.local/state/guardian-posse/pi-desktop-outcomes`; operators can set
`GP_DESKTOP_EVIDENCE_DIR` during installation. Evidence-write failures are
explicit failures, not successful installation. Each file is exclusive and
unique, including on retries; existing receipts and schemas are untouched.
These records are unsigned local observations, not additions to historical
signed evidence. They contain only schema, time, role, outcome and fixed scope
and attestation text—never URLs, credentials, account names or raw errors.

Completion summaries include the exact shortcut outcome. Shortcut creation
does not establish GUI health, browser trust, enrollment, CUI admission or
overall installation acceptance. A later readiness gate can still reject
installation after the shortcut observation was written.

## Source regression checks

- Python launcher regression suite covers all six outcomes, including real
  GLib desktop-entry parsing and browser handoff to a local synthetic server.
- Embedded-delivery regressions exercise generated installers and source
  completion/failure summaries.
- Pi 1 inventory regression: nine passing checks.
- Dedicated Pi 2 installer regression: 57 passing checks.
- API TypeScript check, embedded-asset drift check and installer shell syntax.

Root privilege dropping was checked with isolated mocks; it was not claimed as
observed execution on a desktop Pi. Physical Raspberry Pi OS/X11/Wayland trust
behavior and commissioned GUI availability still need target observation.
