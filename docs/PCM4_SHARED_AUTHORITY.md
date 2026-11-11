# PCM4 Codebook authority and catalogue evidence

## Authority boundary

The existing PostgreSQL database is the shared authority for Codebook lifecycle and acceptance records. All replicas serving one installation must use the same `PCM4_AUTHORITY_SCOPE` (default: `installation`) and the same independently provisioned public trust roots.

Promotion, acceptance revocation, lifecycle suspension and admission revalidation share a transaction and installation lock. Direct promotion cannot bypass current signed acceptance or independent actor checks. Revoking acceptance suspends production in the same transaction; it does not automatically re-promote later.

The database retains exact state and historical snapshot preimages alongside JSONB projections. This preserves the existing byte-order-sensitive signatures. Snapshot hashes are checksums, not independent signatures, certification or installed-target acceptance.

Database failures do not fall back to local files or invent an empty lifecycle.

## Existing file history

No customer history is imported automatically. Nonempty legacy history blocks the authority until an explicit validated import. Stop legacy writers and retain backups before invoking the host-local administrative command:

```sh
pnpm --filter @workspace/api-server exec tsx scripts/import-pcm4-history.ts operator@example.com
```

Use the real named import operator, not the example address. The name is recorded provenance; the CLI argument is not authentication or a cryptographic identity proof. Run only through the installation's authorized administrative access.

Use the existing configured legacy file paths and pinned **public** key files. The command does not request, create or import signing private keys. It refuses changed sources, writer locks, nonempty destination history, duplicate imports, invalid signatures, altered preimages and unqualified legacy production states. History signed by a retired key not represented by the configured authority requires separate reconciliation; do not replace source files to make validation pass.

Source files remain unchanged. Exact source preimages, source hashes and complete snapshots are retained. No import command was run against customer history as part of this implementation.

## `/products` live evidence

PCM4 Nucleus Edge, Nucleus Codebook SDK and VeriGate expose a read-only, administrator-authorized panel. It polls every 30 seconds, bounds requests to 10 seconds, expires snapshots within 60 seconds and clears scoped results on logout, account/session changes or failed refresh.

The panel keeps these facts separate:

- NC2 software baseline.
- Current Codebook lifecycle and independent review eligibility.
- Owner-scoped installation receipt history and its recorded outcome.
- Recent relay transport check-in.
- Installation-level historical receipt-bound acknowledgements.

Local platform subjects do not join cloud installation history merely by sharing an email address. Missing sources remain explicitly unavailable without hiding other sources.

Neither an eligible review, transport connection, historical installation receipt nor acknowledgement count establishes current hardware acceptance or receiver custody. The aggregate never declares production accepted.

## Verification

```sh
bash scripts/qualification/catalog-runtime-checks.sh
```

This uses synthetic fixtures and disposable PostgreSQL. It is software qualification only, not a signed release, actual customer installation, independent native-hardware acceptance or proof of receiver custody.
