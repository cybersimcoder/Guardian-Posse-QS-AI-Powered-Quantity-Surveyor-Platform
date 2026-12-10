#!/usr/bin/env bash
# Assemble the customer-downloadable VeriGate Edge Evaluation Runtime kit.
#
# This is a packaging script only.  The payload is the existing synthetic edge
# verifier; no decoder, media, API, or production authentication service is
# added here.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-0.1.0}"
[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }

PACKAGE_ID="verigate-edge-evaluation-runtime"
KIT_NAME="${PACKAGE_ID}-${VERSION}-linux"
RELEASE_OUT="$ROOT/releases/install-kits"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
KIT_ROOT="$STAGE/$KIT_NAME"
mkdir -p "$KIT_ROOT/bin" "$KIT_ROOT/lib" "$KIT_ROOT/examples" "$KIT_ROOT/package" "$KIT_ROOT/share"

ESBUILD="${ESBUILD_BIN:-}"
if [[ -z "$ESBUILD" ]]; then
  for candidate in \
    "$ROOT/node_modules/.bin/esbuild" \
    "$ROOT/artifacts/api-server/node_modules/.bin/esbuild" \
    "$ROOT/artifacts/guardianposse-grid/node_modules/.bin/esbuild"; do
    if [[ -x "$candidate" ]]; then ESBUILD="$candidate"; break; fi
  done
fi
[[ -x "$ESBUILD" ]] || {
  command -v esbuild >/dev/null 2>&1 && ESBUILD="$(command -v esbuild)" ||
    { echo "esbuild is required to produce the standalone Node 20+ bundle" >&2; exit 1; }
}

# Synthetic scenario generation uses timestamps for IDs. Freeze the clock in
# the shipped entry point so repeated scenario invocations have identical
# verdict/confidence/inputHash (latency remains host-measured telemetry).
ENTRY="$ROOT/scripts/.verigate-edge-entry.ts"
cat >"$ENTRY" <<EOF
const RealDate = Date;
const EVALUATION_EPOCH = 1735689600000;
class DeterministicDate extends RealDate {
  constructor(value?: string | number | Date) {
    super(arguments.length === 0 ? EVALUATION_EPOCH : value as string | number);
  }
  static now(): number { return EVALUATION_EPOCH; }
}
globalThis.Date = DeterministicDate;
await import("${ROOT}/lib/verigate-edge/src/cli.ts");
EOF
"$ESBUILD" "$ENTRY" \
  --bundle --platform=node --target=node20 --format=esm \
  --outfile="$KIT_ROOT/lib/verigate-edge-cli.mjs" >/dev/null
rm -f "$ENTRY"

cat >"$KIT_ROOT/bin/verigate-edge" <<'EOF'
#!/usr/bin/env bash
# The installer creates trusted-release.json only after independent signature
# verification.  Do not bypass this gate by invoking the bundled .mjs directly.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[[ -f "$HERE/share/trusted-release.json" ]] || {
  echo "ERROR: this release is not trusted; verify the detached Ed25519 signature with an independently pinned key and install it first" >&2
  exit 2
}
exec node "$HERE/lib/verigate-edge-cli.mjs" "$@"
EOF
chmod 755 "$KIT_ROOT/bin/verigate-edge"
cp "$ROOT/scripts/offline/install-verigate-edge-evaluation-runtime.sh" \
  "$KIT_ROOT/$KIT_NAME-install.sh"
chmod 755 "$KIT_ROOT/$KIT_NAME-install.sh"

cat >"$KIT_ROOT/LIMITATIONS.md" <<EOF
# VeriGate Edge Evaluation Runtime $VERSION — limitations

This is the implemented synthetic R&D edge verifier only. It runs five
deterministic evaluation checks over synthetic decoded envelopes:

1. codebook known
2. schema shape
3. range bounds
4. codebook-version drift
5. self-checksum corruption

The resulting verdict is \`verified\`, \`caveated\`, or \`rejected\`. The receipt
contains a non-keyed SHA-256 input/receipt digest for tamper evidence, not
authentication. It is not a publisher signature and must not be treated as
proof of origin.

This kit deliberately does **not** provide media sealing, a production API or
authentication service, a real decoder, fitted calibration, a latency
guarantee, certification, or compliance. Telemetry and scenarios are synthetic
R&D fixtures. The measured latency field is host observation only.
EOF

cat >"$KIT_ROOT/INSTALL.md" <<EOF
# VeriGate Edge Evaluation Runtime $VERSION — Linux x86_64/aarch64 kit

## Trust boundary (required)

The archive has an external detached Ed25519 signature. The release authority
is dedicated to VeriGate and is distinct from the GP_RTOS release authority.
The private signing key is never included in this kit. Obtain the public key
and its SHA-256 key ID through an independently pinned release notice or trust
registry. A key downloaded beside this archive is not independent proof of
publisher identity.

The bundled \`bin/verigate-edge\` refuses to run until the installer has
validated that detached signature with the independently pinned key.

## Host requirements

- Linux x86_64 or aarch64
- Node.js 20 or newer, Bash, tar, sha256sum, and OpenSSL
- No network, database, API, decoder, or operating-system package installation
  is required

## Verify the installer before executing it

Do not execute the downloaded installer until its detached Ed25519 signature has
been verified with the independently pinned publisher key:

\`\`\`bash
sha256sum -c $KIT_NAME-install.sh.sha256
openssl pkeyutl -verify -pubin \\
  -inkey /absolute/path/to/independently-pinned-verigate-release-key.pub.pem \\
  -rawin -in $KIT_NAME-install.sh \\
  -sigfile $KIT_NAME-install.sh.sig
\`\`\`

An installer checksum obtained beside the installer detects transfer errors; it
does not authenticate the publisher. Publisher authentication depends on the
detached signature and independently pinned key.

## Verify, install, and accept

Run these commands from the directory containing the kit and its sidecars:

\`\`\`bash
sha256sum -c ${KIT_NAME}.kit.sha256
bash $KIT_NAME-install.sh \\
  --archive ${KIT_NAME}.kit \\
  --signature ${KIT_NAME}.kit.sig \\
  --trust-key /absolute/path/to/independently-pinned-verigate-release-key.pub.pem \\
  --expected-key-id \$(cat ${KIT_NAME}.kit.key-id) \\
  --version $VERSION \\
  --dry-run

bash $KIT_NAME-install.sh \\
  --archive ${KIT_NAME}.kit \\
  --signature ${KIT_NAME}.kit.sig \\
  --trust-key /absolute/path/to/independently-pinned-verigate-release-key.pub.pem \\
  --expected-key-id \$(cat ${KIT_NAME}.kit.key-id) \\
  --version $VERSION \\
  --root "\$HOME/.local/verigate-edge" \\
  --acknowledge-limitations
\$HOME/.local/verigate-edge/current/bin/verigate-edge clean
\`\`\`

Dry-run verifies the archive SHA-256, detached signature, exact release
manifest, SPDX 2.3 SBOM, and acceptance scenarios without activating a
release. Activation requires the explicit limitations acknowledgement.

## Deterministic acceptance scenarios

\`\`\`bash
\$HOME/.local/verigate-edge/current/acceptance.sh
\`\`\`

Acceptance requires clean = VERIFIED, drifted = CAVEATED, corrupted =
REJECTED, and injected = REJECTED. Replaying the same envelope must reproduce
the same verdict, confidence, and inputHash. Receipt latency and issued-at
timestamps are intentionally not determinism claims.

## Scope exclusions

See [LIMITATIONS.md](LIMITATIONS.md). This kit has no media sealing, production
API/authentication service, real decoder, fitted calibration, latency guarantee,
certification, or compliance claim.
EOF

# Produce fixed envelope fixtures once. The verifier then receives exactly the
# same bytes on every acceptance replay, while the normal scenario convenience
# command remains available for interactive exploration.
TSX="${TSX_BIN:-$ROOT/lib/verigate-edge/node_modules/.bin/tsx}"
[[ -x "$TSX" ]] || { echo "tsx is required to create synthetic acceptance fixtures" >&2; exit 1; }
GEN="$STAGE/generate-fixtures.ts"
cat >"$GEN" <<EOF
import { mkdirSync, writeFileSync } from "node:fs";
import { makeTrack } from "${ROOT}/lib/verigate-edge/src/synthetic.ts";
const RealDate = Date;
const EVALUATION_EPOCH = 1735689600000;
class DeterministicDate extends RealDate {
  constructor(value?: string | number | Date) {
    super(arguments.length === 0 ? EVALUATION_EPOCH : value as string | number);
  }
  static now(): number { return EVALUATION_EPOCH; }
}
globalThis.Date = DeterministicDate;
const out = "${KIT_ROOT}/examples";
mkdirSync(out, { recursive: true });
for (const kind of ["clean", "drifted", "corrupted", "injected"] as const) {
  writeFileSync(\`\${out}/\${kind}.json\`, JSON.stringify(makeTrack(kind), null, 2) + "\\n");
}
EOF
"$TSX" "$GEN"

cat >"$KIT_ROOT/acceptance.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLI="$ROOT/bin/verigate-edge"
[[ -f "$ROOT/share/trusted-release.json" ]] || {
  echo "ERROR: acceptance requires a signature-verified installation" >&2
  exit 2
}
failures=0
check() {
  local kind="$1" expected="$2"
  local first second verdict verdict_2 confidence confidence_2 input_hash input_hash_2
  first="$(cat "$ROOT/examples/$kind.json" | "$CLI" --json -)"
  second="$(cat "$ROOT/examples/$kind.json" | "$CLI" --json -)"
  read -r verdict confidence input_hash < <(node -e 'const r=JSON.parse(process.argv[1]); console.log(r.verdict, r.confidence, r.inputHash)' "$first")
  read -r verdict_2 confidence_2 input_hash_2 < <(node -e 'const r=JSON.parse(process.argv[1]); console.log(r.verdict, r.confidence, r.inputHash)' "$second")
  if [[ "$verdict" != "$expected" || "$verdict" != "$verdict_2" ||
        ! "$confidence" =~ ^[0-9]+$ || "$confidence" != "$confidence_2" ||
        ! "$input_hash" =~ ^[0-9a-f]{64}$ || "$input_hash" != "$input_hash_2" ]]; then
    echo "FAIL $kind verdict=$verdict confidence=$confidence inputHash=$input_hash" >&2
    failures=$((failures + 1))
  else
    echo "PASS $kind verdict=$verdict confidence=$confidence inputHash=$input_hash"
  fi
}
check clean verified
check drifted caveated
check corrupted rejected
check injected rejected
(( failures == 0 )) || exit 1
EOF
chmod 755 "$KIT_ROOT/acceptance.sh"

# Build an SPDX 2.3 SBOM and exact payload manifest. Metadata files are
# intentionally excluded from their own inventory to avoid a self-referential
# hash; the manifest declares that rule explicitly.
node - "$KIT_ROOT" "$VERSION" "$PACKAGE_ID" <<'NODE'
const crypto = require("crypto"), fs = require("fs"), path = require("path");
const [root, version, packageId] = process.argv.slice(2);
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(absolute);
    else if (entry.isFile()) {
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      if (relative !== "package/release-manifest.json" && relative !== "package/sbom.spdx.json")
        files.push({ path: relative, sha256: crypto.createHash("sha256").update(fs.readFileSync(absolute)).digest("hex"), size: fs.statSync(absolute).size, mode: (fs.statSync(absolute).mode & 0o777).toString(8) });
    } else throw new Error(`unsupported kit member: ${absolute}`);
  }
}
walk(root);
files.sort((a,b) => a.path.localeCompare(b.path));
const manifest = {
  schema: "verigate.edge.release-manifest.v1",
  packageId, version, platform: "linux",
  architectures: ["x86_64", "aarch64"],
  runtime: "node>=20",
  sourceScope: "synthetic-r-and-d-edge-verifier-only",
  algorithm: "sha256",
  archiveSignatureProfile: "external-detached-ed25519",
  metadataHashRule: "package/release-manifest.json and package/sbom.spdx.json are metadata and are not self-inventoried",
  checks: ["codebook.known", "schema.shape", "range.bounds", "drift.version", "corruption.checksum"],
  verdicts: ["verified", "caveated", "rejected"],
  files,
};
const sbomFiles = files.map((f, i) => ({
  SPDXID: `SPDXRef-File-${i + 1}`, fileName: f.path,
  checksums: [{ algorithm: "SHA256", checksumValue: f.sha256 }],
  licenseConcluded: "MIT", copyrightText: "NOASSERTION",
}));
const sbom = {
  spdxVersion: "SPDX-2.3", SPDXID: "SPDXRef-DOCUMENT",
  name: `${packageId}-${version}`, dataLicense: "CC0-1.0",
  documentNamespace: `https://guardianposse.com/spdx/${packageId}-${version}`,
  creationInfo: { created: "1970-01-01T00:00:00Z", creators: ["Organization: Guardian Posse", "Tool: build-verigate-edge-kit.sh"] },
  packages: [{
    SPDXID: "SPDXRef-Package-VeriGateEdge", name: packageId, versionInfo: version,
    downloadLocation: "NOASSERTION", filesAnalyzed: true,
    licenseConcluded: "MIT", licenseDeclared: "MIT", copyrightText: "NOASSERTION",
  }],
  files: sbomFiles,
};
fs.writeFileSync(path.join(root, "package/release-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
fs.writeFileSync(path.join(root, "package/sbom.spdx.json"), JSON.stringify(sbom, null, 2) + "\n");
NODE

mkdir -p "$RELEASE_OUT"
KIT="$RELEASE_OUT/$KIT_NAME.tar.gz"
# Suppress gzip's current-time header as well as normalizing tar metadata.
python3 "$ROOT/scripts/release-content-gate.py" "$KIT_ROOT"
tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner \
  --use-compress-program='gzip -n' \
  -C "$STAGE" -cf "$KIT" "$KIT_NAME"
python3 "$ROOT/scripts/release-content-gate.py" "$KIT"
(cd "$RELEASE_OUT" && sha256sum "$(basename "$KIT")" >"$(basename "$KIT").sha256")
cp "$ROOT/scripts/offline/install-verigate-edge-evaluation-runtime.sh" "$RELEASE_OUT/$KIT_NAME-install.sh"
cp "$KIT_ROOT/INSTALL.md" "$RELEASE_OUT/$KIT_NAME-INSTALL.md"
(
  cd "$RELEASE_OUT"
  sha256sum "$KIT_NAME-install.sh" >"$KIT_NAME-install.sh.sha256"
  sha256sum "$KIT_NAME-INSTALL.md" >"$KIT_NAME-INSTALL.md.sha256"
)
echo "built unsigned release set in $RELEASE_OUT; nothing was published"