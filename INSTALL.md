# Guardian Posse — Installation: start here

**The operator manual is
[Installation, Operations & Work Instructions](docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md)
(GP-OPS-001).** This file is a directory, not another installation procedure.

The Markdown is the controlled assembly source. With the reviewed toolchain and
matching approved dependencies already available, run from the repository root:

```sh
pnpm --filter @guardian-posse/nucleus-sdk run build
python3 scripts/offline/build-operator-manual.py
```

The SDK compilation is required because the manual embeds hashes of its compiled
helpers. Do not copy `dist` from another checkout or reuse stale output. These
commands compile/assemble documentation inputs, not start a runtime or execute
the operator instructions; missing dependencies are a stop, not permission for
unreviewed package installation.

The output is
`generated-artifacts/guardian-posse-operator-manual/Guardian-Posse-Operator-Manual.html`.
Retain that complete file with the approved source/release for offline reading.
Do not distribute the unresolved Markdown alone as the complete offline manual.
This documentation change does not add public download integration or UI controls.

## Supporting references — not extra operator manuals

| Need | Maintained reference |
|---|---|
| Mac installation or existing-Hub migration | [Full Hub installation engineering](docs/offline-edition/FULL_HUB_INSTALL.md) |
| Daily use after commissioning | [Daily SOP source](docs/offline-edition/DAILY_OPERATOR_SOP.md) |
| Windows/Linux native desktop agent | [Desktop-specific instructions](docs/offline-edition/LSOA_WINDOWS_LINUX_INSTALL.md) |
| Sovereign Pi 1 | [Role-specific installation and acceptance](docs/offline-edition/SOVEREIGN_PI1_GPRTOS_INSTALLATION.md) |
| Lifecycle and data-preserving uninstall | [Stop/uninstall engineering contract](scripts/offline/HUB-STOP-UNINSTALL.md) |

Use the canonical QS repository's protected `master`, review its exact commit
and checks, and stage a new unoccupied source root. Follow the manual's fresh
or separately approved existing-Hub procedure. Preserve the working Hub,
database recovery, nginx, keys and existing Pi roles. A new folder is not a
fresh machine; source compilation and a healthy endpoint are not acceptance.

**I-03a** explains the temporary Mac Terminal variables; no `etc` directory or
configuration-file edit is needed. A comparison commit, backup checksum or
readable archive is not permission to attest tested recovery or run migration.

Older guides retained in the repository are historical/supporting material,
not additional operator sequences. This PR does not delete them, change source
export policy or rewrite historical inventories.

## Need help?

Email: **kojie@guardianposse.com**

GitHub: **https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform**
