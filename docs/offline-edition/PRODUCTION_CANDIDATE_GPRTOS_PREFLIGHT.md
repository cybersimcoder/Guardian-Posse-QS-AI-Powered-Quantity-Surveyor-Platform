# Production candidate and GP_RTOS installation preflight

## Source handoff

- Repository: https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
- Visibility: private, verified through the authorized GitHub connection.
- Review branch: `review/native-boot-approval-2026-10-04`
- Immutable commit: `4b6168451bf8208133787658945fe45dbfbc494c`
- Parent: `6e9cddd2cd222d72224ea7f8976cb8b38dd7ac64`
- Verified tree: `4cabc6479eb29ead5522a0d147d247d48eda02b0`
- Eleven selected boot/discovery/approval source files uploaded and their Git
  blob IDs verified. Unselected parent source blobs were preserved.
- Default branch was not changed. The existing private review commit was not
  overwritten. No physical checkout was updated.

The GP_RTOS installer, POSIX harness Makefile and Pi fleet-agent companion at
this immutable commit match their current workspace source bytes. This does
not attest unrelated source, installed dependencies or compiled release assets.

Status: **SOURCE_CANDIDATE — NOT PRODUCTION ACCEPTED**.

## GP_RTOS media checked

The available release is the Linux x86_64/aarch64 POSIX proof package. It is
not a bootable replacement OS, native appliance image or bare-metal RTOS
qualification. Native macOS installation is unsupported.

- Kit: `gp-rtos-posix-proof-install-kit-1.0.0.kit`
- Kit SHA-256:
  `7b1a36948a86e187fb1139949293ca8feacb626280376e216b13671ca54f04ee`
- Embedded release: `gp-rtos-pcm-premium-1.0.0-linux.tar.gz`
- Release SHA-256:
  `e80b8e338e90af7df48662820d7438f590cb871508417874520056ebe4550281`
- Observed public-key DER SHA-256:
  `2b5207a036f14beed7746f0c2e6bbbafd07d61c3fb9b13136c3115863e3286fe`

The release signature verifies cryptographically against the supplied public
key. The kit's embedded release and installer bytes match the checked local
copies. Installer and customer-kit regression suites passed.

**Trust distinction:** This observed key ID is not evidence of independently
pinned target trust. The operator must validate the dedicated release authority
through an independent trusted channel before execution. No private signing
key is required in chat or in the target's installation arguments.

## Before target installation

1. Select the exact Linux device and retain its independent identity/role.
2. Confirm Hub acceptance and a usable authenticated target-access path.
3. Confirm Linux x86_64 or aarch64, toolchain/prerequisite availability,
   storage and absence of a conflicting installation.
4. Independently pin the public signing authority; verify transferred archive,
   detached signature, key ID and manifest on that target.
5. Review a non-mutating plan and the isolated installation root. The default
   proof-package root is `/opt/gp-rtos-proof`, not an OS replacement.
6. Obtain explicit target/action approval and acknowledgement of the POSIX,
   native-target, WCET and certification limitations.
7. Install, run the five-payload harness, verify the installed release and
   retain its receipt and tested recovery path.

No installation, service restart, firmware write, network change or live
device cutover was performed during this preflight. Host acceptance, full
human-approval enforcement, native boot/protection evidence and production
readiness remain unverified. Passing fixture tests do not close these gates.