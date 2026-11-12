# Existing Mac Hub: preserve the working services

For the end-to-end download, migration, installation and startup procedure,
start at **Live `master`: download → installation → startup** in
`docs/offline-edition/FULL_HUB_INSTALL.md`. The canonical source is the original
QS repository's protected `master`, not the separate production repository's
`main`. Its dated GitHub verification record is adjacent to the guide.
Download into a new approved root, preserve the existing Hub and database,
and do not treat a fresh folder on a working Mac as a fresh-machine install.

For missing Pi telemetry tables and early passive network-governance acceptance,
follow the numbered validation SOP in
`docs/offline-edition/FULL_HUB_INSTALL.md`. Its schema-only check/repair does not
load the API or create replacement Pi identity. Deliver and qualify the reviewed
source first; workspace changes do not repair an older running Mac API.

The supplied installation log shows a second checkout applying database schema
and updating its environment before startup refused occupied listeners. That
startup refusal did not undo the earlier setup changes. Do not rerun setup as a
way to reconnect an already-running Hub.

nginx owns port 8080; existing Node listeners occupy the application ports.
Those are observations, not proof of which checkout or build is loaded.
Do not kill nginx, use broad process-kill commands, clear ports, replace keys,
or start a competing Hub.

The maintained generic Mac installer now checks the selected ports before
installation changes and requires pnpm 10.26.1. The lightweight proof path
uses the source-audit and arithmetic SMT runners, not the Bash-4 Isabelle
installation harness. The system USB watcher needs a separate, explicitly
approved administrator installation. Regulation seeding uses the scripts
package's tsx and resolves the maintained database library.

Updated Guardian QS source exposes **Command → CRTA Certificates** and
**Command → GP Relay Telemetry**, with the certificate destination also in
Hub Governance. The certificate view reuses authenticated project receipts,
their periodic refresh and the issued-attestation lookup. Receipt JSON and
unkeyed consistency reports are not signed certificates. GP authentication
errors remain visible; no credentials are substituted.

These workspace changes do not update a GitHub branch, a published application,
an old Mac checkout, or a running native bundle. Qualify a separate exact-source
candidate and obtain explicit cutover/recovery approval before changing the
existing Hub. Local credentials must be configured locally; cloud Secrets do
not establish the Mac's configuration.
