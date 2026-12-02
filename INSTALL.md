# Guardian Posse — Installation: start here

**The operator manual is
[Installation, Operations & Work Instructions](docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md)
(GP-OPS-001).** This file is a directory, not another installation procedure.

In the Hub, open `/full-hub-install` and choose **Open the complete operator
manual** or **Download the canonical operator manual**. The complete HTML file
contains installation, daily SOPs and work instructions for offline reading.
The Markdown source contains assembly markers and is not the complete export.

## Install at a glance

**Jacob Desktop (LSOA Desktop Agent) is the primary offering.** The Hub is the
separate server side. Each row links to the maintained procedure; this table
does not replace it.

| Product | macOS | Windows | Linux |
|---|---|---|---|
| **Jacob Desktop (LSOA agent)** | Apple Silicon: [Mac package handoff](docs/offline-edition/LSOA_SPREADSHEET_MAC_RELEASE.md). The current workspace ZIP is unsigned QA only. The signed, notarized release is in qualification. | x64: [Windows/Linux desktop work instruction](docs/offline-edition/LSOA_WINDOWS_LINUX_INSTALL.md). Native installer acceptance and Authenticode signing are not yet complete. | x86_64 and aarch64: [same work instruction](docs/offline-edition/LSOA_WINDOWS_LINUX_INSTALL.md) |
| **Hub** | [Full Hub installation](docs/offline-edition/FULL_HUB_INSTALL.md), covering a fresh Mac and approved migration | Not supported. The Hub runs on a Mac. | Not supported. The Hub runs on a Mac. Pi roles: [Sovereign Pi 1](docs/offline-edition/SOVEREIGN_PI1_GPRTOS_INSTALLATION.md) |

Before any install: verify the archive checksum against the release manifest,
install as the intended user, and never disable OS security (Gatekeeper,
SmartScreen) to get past a failure. Checksums are not publisher signatures.

## Supporting references — not extra operator manuals

| Need | Maintained reference |
|---|---|
| Mac installation or existing-Hub migration | [Full Hub installation engineering](docs/offline-edition/FULL_HUB_INSTALL.md) |
| Daily use after commissioning | [Daily SOP source](docs/offline-edition/DAILY_OPERATOR_SOP.md) |
| Windows/Linux native desktop agent | [Desktop-specific instructions](docs/offline-edition/LSOA_WINDOWS_LINUX_INSTALL.md) |
| Sovereign Pi 1 | [Role-specific installation and acceptance](docs/offline-edition/SOVEREIGN_PI1_GPRTOS_INSTALLATION.md) |
| Lifecycle and data-preserving uninstall | [Stop/uninstall engineering contract](scripts/offline/HUB-STOP-UNINSTALL.md) |

Review and pin the canonical QS repository's protected `master`, stage a new
unoccupied source root, and follow the manual's fresh-install or approved
migration procedure. Preserve the working Hub, tested database recovery,
nginx, keys and existing Pi roles. Windows/Linux instructions and their current
restrictions are in the manual's own platform sections; Mac parity is not implied.

Historical handoffs and source inventories are not current installation
instructions. A source build or healthy endpoint is not physical acceptance.
The manual's **I-00** identifies source-dependent instructions and **I-03a**
explains Mac Terminal variables. Do not treat a documentation comparison commit
or a retained database backup as approval to run the migration command.

---

## Need help?

Email: **kojie@guardianposse.com**

GitHub: **https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform**
