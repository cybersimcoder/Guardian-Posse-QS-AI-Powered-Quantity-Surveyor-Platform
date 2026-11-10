# Pi frontend build freshness

Guardian QS and GP Grid production build commands now emit `pi-web-build.json`
only after successful compilation and post-build metadata creation. The marker
binds the app, exact Pi base path, source/dependency input digest and complete
frontend output digest. Inputs are checked again after compilation; mid-build
source drift prevents issuance. Starting another build removes the old marker.

The input inventory covers each app's source, public files, build scripts,
entrypoint, package, Vite and TypeScript configuration; shared libraries; root
package/lock/workspace/TypeScript configuration; and the digest implementation.
Dependency-store directories, Git/cache directories and TypeScript incremental
state are excluded. QS's existing fixed `public/kojie-tools` alias is explicitly
checked and its target public directory is hashed; arbitrary symlinks are not
followed. QS also binds the Kojie Tools source tree it directly compiles, that
package's configuration, and both Brown Federal HTML entrypoints. File paths
and exact bytes determine identity, not times.
The complete output tree is bound except for the marker itself.

The Pi bundle endpoint verifies both frontends before constructing or reusing
an archive. Their exact combined identity is retained beside the archive; a
valid new frontend generation invalidates an old cached archive. Frontend
identity is checked again before publishing a completed archive. Missing or
malformed markers, wrong bases, missing or changed source/output bytes and
symlinks fail closed. There is no timestamp-only fallback and no retrofit
command that blesses preexisting build output.

Build from the repository root in this order:

```sh
BASE_PATH=/ pnpm --filter @workspace/guardian-qs run build
BASE_PATH=/guardianposse-grid/ PORT=8081 pnpm --filter @workspace/guardianposse-grid run build
pnpm --filter @workspace/api-server run build
pnpm run sovereign:integrity
bash scripts/check-pi-bundle-freshness.sh
```

Shared libraries must already be built. Library or source changes after these
builds require rebuilding the affected frontends. Identical-byte checkouts and
timestamp changes alone no longer invalidate them. Existing API build-input
verification, API/governance archive-cache checks and delivery inventory checks
remain in place.

These are unsigned build-integrity checks. They do not authenticate a publisher,
provide a release signature, attest native hardware, install an update, change
LSOA corpus approval or certify compliance.
