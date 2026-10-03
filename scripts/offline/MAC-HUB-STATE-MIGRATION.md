# Mac Hub live-state migration

This helper moves local Mac Hub state from an existing full checkout into a
fresh full checkout. Choose a private target root outside `~/Downloads` (for
example, a dedicated directory under the operator's home or an approved
sealed volume). Keep the old root intact until recovery has been accepted.
The target must be the exact expected Git commit with no tracked source edits.
The old root may be an older, dirty checkout or a non-Git installed runtime:
its code is never executed or copied. The helper records its observed Git HEAD
when available (otherwise `non-git-runtime`) and tracked-code status for
diagnostics, but migrates only the allowlisted state and checks that state
inventory remains unchanged throughout apply.

The Perl helper's default is a read-only preflight:

```sh
perl scripts/offline/migrate-mac-hub-state.pl \
  --source /absolute/path/to/old-checkout \
  --destination /absolute/path/to/fresh-checkout \
  --expected-source-commit EXACT_COMMIT
```

Apply through the installer only after independently arranging the database
backup and isolated restore:

```sh
bash /absolute/path/to/fresh-checkout/scripts/offline/install-mac-hub.sh \
  --migrate-from /absolute/path/to/old-checkout \
  --backup-restore-confirmed \
  --expected-source-commit EXACT_COMMIT \
  --full-platforms --skip-model
```

`--backup-restore-confirmed` is an **operator attestation**, not independent
proof. The helper records that wording in a private receipt, but does not read,
copy, restore, duplicate, validate, or delete any PostgreSQL database. The
configured external database remains untouched; its separately approved
consistent backup and isolated restore are an operator prerequisite.

The command above is a **live install**, not a simulation. Do not run it while
the existing Hub or tray is loaded. First inspect the current user’s two exact
LaunchAgent plists and confirm their working directory identifies the old
runtime. After recovery approval, unload only those verified units—never
wildcard-kill listeners. Keep all other services and the old checkout intact.
The helper itself never stops a service. `--skip-model` preserves the selected
model; it does not make a missing local model usable.

`--full-platforms` probes all selected web ports before changing configuration,
then explicitly clears an old `CORE_ONLY=1` setting. It serves the Hub tools,
including the LSOA **product page**; it does not install the native LSOA app.
Install the separately Apple-signed and notarized ARM64 application using
`install-lsoa-macos.sh` and independently trusted checksums. A successful
filesystem migration does not satisfy that native release gate.

The helper inventories `.env.offline`, `.nucleus`, `.guardian-posse`,
`.guardian`, `.spiderclaw`, `.governed-nucleus-anchor`, and `hub-info.env` when
present. It preserves state-file bytes, including encrypted queues, signing
material, governance journals, codebooks, PEMs, and JSON receipts. Only these
known `.env.offline` root-relative path settings may be rebased, and only when
their value is anchored to the old checkout root:
`NUCLEUS_CODEBOOK_PATH`, `SPIDERCLAW_STATE_DIR`, `SPIDERCLAW_KEYS_DIR`,
`NUCLEUS_CREDENTIALS_DIR`, `GOVERNED_NUCLEUS_STATE_DIR`,
`GOVERNED_NUCLEUS_ANCHOR_DIR`, `GP_LOG_DIR`, and
`GP_INSTALLATION_RECEIPT_PATH`. Root-relative custom credential/state paths
inside the source checkout are inventoried and preserved. External custody
paths stay external and are checked in place; they are not copied or
redirected. Database URLs, session
secrets, unknown keys, external paths, and receipt contents are not rewritten.
The existing Nucleus role/key bindings are checked through the Mac Keychain
diagnostic; identities are not rotated or initialized.

The read-only preflight may run while a Hub or tray unit is loaded; it reports
that apply blocker and never changes service state. Before apply, Hub and tray
launchd labels must already be fully unloaded and the configured ports free.
This command never stops a service. Existing state
at the target is a collision, not an invitation to overwrite or merge it.
Symlinks, hard links, special files, unsafe ownership, and unsafe traversal
fail closed. Staged data is private (`0700` directories and `0600` files);
publication is atomic per state root. The progress journal is durable.

An interrupted apply leaves `.mac-hub-migration/NOT_READY` and a private
progress journal. Startup must remain blocked until the same exact migration
command successfully resumes and verifies completion. **Do not remove that
marker by hand.** A completed rerun verifies migrated bytes and is a no-op;
tampering fails closed. The old checkout remains untouched as the recovery
source.

Keeping the old checkout is not permission to restart it alongside the new
runtime. After the new runtime writes receipts, queue positions, or identity
sequences, its newer state must be reconciled through the approved recovery
procedure. Blindly restarting the older state can fork journals or replay
commands. Preserve signed historical facts; never edit hashes to make a
rollback appear valid.

Run fixture coverage with:

```sh
perl scripts/offline/test-mac-hub-state-migration.pl
```