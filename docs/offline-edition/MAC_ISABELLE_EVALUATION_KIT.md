# Apple Silicon Isabelle evaluation kit (no service activation)

This change prepares portable proof tooling, not a Mac installation, a signed
release, a PCM compression enhancement or native RTOS qualification. Preserve the
existing Hub, identities, evidence stores, ports and launchd jobs. The Linux
proof-package installer must not run on the Mac. The existing Mac service
stager's activation prohibition remains unchanged.

## Dependency preparation, separate from evaluation

Use independently reviewed source outside the live Hub tree. Pin its full Git
revision and review the diff. Use native ARM64 Node.js 20+ on the Mac. The shell
entry point also works with macOS Bash 3.2; associative arrays and automatic
Homebrew/JDK installers have been removed.

Before disconnecting the preparation host:

1. Obtain the official Isabelle2024 Mac-compatible distribution and verify its
   archive checksum against an independently trusted publisher source. A digest
   calculated from an untrusted download alone does not authenticate it.
2. Stage the complete distribution, runtime, components and HOL heaps outside
   the Hub. For an application/disk-image distribution, use its official manual
   staging instructions. This harness does not mount disk images, extract
   archives, execute downloaded installers or alter application services.
3. Stage this checkout's Node dependencies from its frozen lockfile. The
   `scripts` workspace requires cached `tsx`, `z3-solver` and its WASM/runtime
   dependencies. No `npm`, `pnpm`, `brew`, `apt`, Corepack download or Java
   installer is invoked by this harness.
4. For a native candidate later, separately stage the macOS SDK/Xcode
   command-line tools. Isabelle proof evaluation itself does not compile the
   native service.

Optional explicit acquisition (not installation), from a reviewed checkout:

```sh
# Set these locally to the independently approved official URL, digest, and a
# new absolute destination. They are integrity metadata, not credentials:
# ISABELLE_URL, ISABELLE_SHA256, ISABELLE_TARBALL
bash scripts/spiderclaw-pi/install-isabelle-harness.sh --fetch-toolchain
```

Only HTTPS distribution URLs at `isabelle.in.tum.de` are accepted. Redirects are
rejected rather than followed to a different host. Files are streamed to a
private partial file, hash-verified, then published without overwriting an
existing archive. Failed partials are removed. Acquisition cannot be combined
with offline or source-audit mode. There are no fabricated built-in digests.
The destination must have at least 8 GiB free before acquisition; streamed
archives are capped at 4 GiB. There is no force-space bypass.
With `--dry-run`, acquisition validates configuration without contacting the
server or writing files.

Configure `ISABELLE_HOME` to the directory containing `bin/isabelle`, or set
`ISABELLE_BIN` to the absolute installed launcher path. Optional
`ISABELLE_TARBALL` plus `ISABELLE_SHA256` bind a retained archive; a missing or
mismatched supplied archive fails instead of falling back to the network.
Without an archive, the evaluation records the configured launcher hash, not
an assertion of independently authenticated distribution provenance.

## Evaluate without modifying the Hub

From that reviewed checkout:

```sh
# Read-only dependency/version preflight; creates no proof result.
bash scripts/spiderclaw-pi/install-isabelle-harness.sh --offline --dry-run

# Audit + cached SMT only. Never invokes or acquires Isabelle; reports PARTIAL.
bash scripts/spiderclaw-pi/install-isabelle-harness.sh --offline --skip-proofs

# Full evaluation; requires all cached dependencies and successful kernel build.
bash scripts/spiderclaw-pi/install-isabelle-harness.sh --offline
```

A downloaded standalone script embeds the same runner; invoke it with
`--source-root /absolute/path/to/reviewed/checkout`. `GP_SOURCE_ROOT` is also
accepted. The API's existing authentication remains in force: resolving the
download asset does not fix missing hosted-auth configuration or grant access.
Packaged API deployments must include `formal/ROOT` and
`scripts/spiderclaw-pi/isabelle-harness.mjs`; set `GP_SOURCE_ROOT` when the bundle
is staged separately from those assets. Missing assets return 503, not a fake
script or HTML fallback.

`--with-isabelle` in either offline installer now means **required evaluation**:
it propagates strict-offline mode and fails the installer if evaluation fails.
It no longer silently downgrades a requested proof run. Do not rerun the full
Hub installer merely to evaluate proofs; use the standalone commands above.

Offline mode forbids this runner's network provisioning and disables Corepack
network acquisition in children. It is not an OS network sandbox for arbitrary
reviewed theory code or user-supplied executables. Physical offline acceptance
must run with network access disabled and all components already cached.
Proof tools can use their ordinary configured Isabelle caches; this runner does
not erase those caches or change the Hub.

## Gates and evidence semantics

The source audit includes the existing LegalVerify/VeriGate theories plus the
three GPRTOS theories and PCM composition theory. The established product gate
does not silently promote the pending RTOS/PCM models; the explicit offline
harness opts them in.

Full evaluation requires successful exits from:

- The extended source audit (`--include-rtos-pcm --source-audit-only`).
- Isabelle2024 building `LegalVerify_Compliance`, `VeriGate_Trust`,
  `GPRTOS_Properties`, and `PCM_Compositions` with `quick_and_dirty=false`.
- The arithmetic-core SMT checker.
- The SMT bundle checker.

No grep of “PASS” or “Finished” can override a failed or signalled process.
Each evaluation uses a fresh mode-0700 temporary directory with mode-0600 logs
and `receipt.json`. Failed process runs retain a FAIL record; preflight failures
exit nonzero without issuing a success record. Partial audit runs explicitly
mark the kernel SKIPPED and never claim full verification. The record includes
the Git revision/dirty state, exact formal inputs, launcher digest, gate exits
and log hashes. Changed proof inputs invalidate the run. Copy evaluation
evidence to approved offline storage before temporary-directory cleanup.

These records are **unsigned evaluation evidence**, not a publisher signature,
compliance certificate, hardware timing qualification or native execution
approval. `signed`, `productionReady` and activation remain false/not performed.

## Mac-only acceptance still required

The Linux tests use explicitly synthetic process fixtures to test failure
propagation, missing caches, mode separation and download integrity. Their
success does not establish a real Isabelle kernel build or Mac execution.

On the physical Mac, independently validate the complete offline toolchain and
all four real sessions, then follow the existing source-pinned candidate and
signature/staging workflow. Keep separate approvals for native runtime actions.
Live owner/project approval binding, native signing, governed runtime
integration, PCM strategy benchmarks and device timing acceptance remain outside
this preparation PR. Nothing here turns macOS into a bare-metal RTOS.
