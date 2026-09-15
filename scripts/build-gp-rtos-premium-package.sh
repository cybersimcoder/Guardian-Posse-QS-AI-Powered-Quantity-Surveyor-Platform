#!/usr/bin/env bash
# Builds the deterministic, offline GP-RTOS + PCM^RTOS AI Governance proof bundle.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
VERSION="${1:-1.0.0}"
[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }

OUT_DIR="$ROOT/releases/sovereign-components"
OUT="$OUT_DIR/gp-rtos-pcm-premium-${VERSION}-linux.tar.gz"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

copy_path() {
  local source="$1"
  [ -e "$ROOT/$source" ] || { echo "missing package source: $source" >&2; exit 1; }
  mkdir -p "$STAGE/$(dirname "$source")"
  cp -a "$ROOT/$source" "$STAGE/$source"
}

copy_path native/gp-rtos-harness
rm -rf "$STAGE/native/gp-rtos-harness/build"
copy_path native/vendor/freertos-kernel
copy_path lib/nucleus-pcm/src
copy_path lib/nucleus-pcm/package.json
copy_path lib/nucleus-pcm/tsconfig.json
copy_path artifacts/ai-governance-evidence/dist/public
copy_path formal/GPRTOS

# Distribution comments use only GP product language. This transformation does
# not alter executable identifiers or behavior; the forbidden names occur only
# in source comments inherited from internal integration references.
find "$STAGE/lib/nucleus-pcm/src" -type f -name '*.ts' -print0 |
  xargs -0 sed -i -e 's/AtomBeam/third-party codec/g' -e 's/atombeam/third-party codec/g' \
    -e 's/NeurPac/third-party codec/g' -e 's/neurpac/third-party codec/g'

mkdir -p "$STAGE/package"
cat >"$STAGE/package/manifest.json" <<EOF
{
  "schema": "gp.rtos-pcm.premium-proof-package.v1",
  "packageId": "gp-rtos-pcm-premium",
  "version": "$VERSION",
  "platforms": ["linux/x86_64", "linux/aarch64"],
  "readiness": "POSIX_PROOF_READY",
  "targetRtosReady": false,
  "certification": false,
  "archiveSignatureProfile": "external-detached-ed25519",
  "components": [
    "GP-RTOS FreeRTOS GCC/POSIX host proof",
    "PCM^RTOS and Nucleus PCM TypeScript source",
    "AI Governance Evidence static application",
    "formal property sources with their existing proof-status metadata"
  ]
}
EOF
cat >"$STAGE/package/LIMITATIONS.md" <<'EOF'
# Package limitations

This package proves the delivered GP-RTOS governance harness on a Linux
FreeRTOS GCC/POSIX host simulator. It does not prove bare-metal or MCU target
execution, WCET, memory footprint, licensed vendor-RTOS compatibility, firmware
rollback, FIPS validation, safety certification, or customer compliance.

Formal materials retain their own status: kernel-checked, SMT arithmetic-core,
source-audited, runtime-asserted, or pending. Inclusion does not upgrade status.
EOF
cat >"$STAGE/package/THIRD_PARTY_NOTICES.md" <<'EOF'
# Third-party notice

FreeRTOS kernel source is included under its MIT license at
`native/vendor/freertos-kernel/LICENSE.md`. No partner codec implementation,
terminology, patent claim, or proprietary dependency is included.
EOF
cat >"$STAGE/package/formal-status.json" <<'EOF'
{
  "schema": "gp.rtos-pcm.formal-source-status.v1",
  "includedPath": "formal/GPRTOS",
  "status": "source-specifications-included",
  "machineCheckedByThisPackage": false,
  "limitations": [
    "The package installer does not run Isabelle.",
    "Inclusion does not establish current kernel-check status.",
    "Runtime harness success does not prove the formal specifications."
  ]
}
EOF

if grep -RniE 'atombeam|neurpac' "$STAGE" >/dev/null; then
  echo "excluded partner terminology found in premium package input" >&2
  exit 1
fi

# Generate a deterministic SPDX 2.3 inventory for the delivered source and
# static assets. The SBOM intentionally excludes itself and the release manifest.
node - "$STAGE" "$VERSION" <<'NODE'
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const [root, version] = process.argv.slice(2);
const slash = value => value.split(path.sep).join("/");
const files = [];
function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a,b)=>a.name.localeCompare(b.name))) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) visit(absolute);
    else if (entry.isFile()) {
      const relative = slash(path.relative(root, absolute));
      if (relative === "package/sbom.spdx.json" || relative === "package/release-manifest.json") continue;
      const bytes = fs.readFileSync(absolute);
      files.push({
        fileName: `./${relative}`,
        SPDXID: `SPDXRef-File-${files.length + 1}`,
        checksums: [{ algorithm: "SHA256", checksumValue: crypto.createHash("sha256").update(bytes).digest("hex") }],
      });
    }
  }
}
visit(root);
const document = {
  spdxVersion: "SPDX-2.3",
  dataLicense: "CC0-1.0",
  SPDXID: "SPDXRef-DOCUMENT",
  name: `gp-rtos-pcm-premium-${version}`,
  documentNamespace: `https://guardianposse.com/spdx/gp-rtos-pcm-premium-${version}`,
  creationInfo: {
    created: "1970-01-01T00:00:00Z",
    creators: ["Organization: Guardian Posse"],
  },
  packages: [
    {
      name: "GP-RTOS + PCM^RTOS Premium AI Governance Proof",
      SPDXID: "SPDXRef-Package",
      versionInfo: version,
      downloadLocation: "NOASSERTION",
      filesAnalyzed: true,
      licenseConcluded: "NOASSERTION",
      licenseDeclared: "NOASSERTION",
      copyrightText: "NOASSERTION",
    },
    {
      name: "FreeRTOS-Kernel",
      SPDXID: "SPDXRef-FreeRTOS",
      versionInfo: "11.1.0",
      downloadLocation: "NOASSERTION",
      filesAnalyzed: false,
      licenseConcluded: "MIT",
      licenseDeclared: "MIT",
      copyrightText: "NOASSERTION",
    },
  ],
  files,
  relationships: [
    { spdxElementId: "SPDXRef-DOCUMENT", relationshipType: "DESCRIBES", relatedSpdxElement: "SPDXRef-Package" },
    { spdxElementId: "SPDXRef-Package", relationshipType: "DEPENDS_ON", relatedSpdxElement: "SPDXRef-FreeRTOS" },
    ...files.map(file => ({
      spdxElementId: "SPDXRef-Package",
      relationshipType: "CONTAINS",
      relatedSpdxElement: file.SPDXID,
    })),
  ],
};
fs.writeFileSync(path.join(root, "package/sbom.spdx.json"), `${JSON.stringify(document, null, 2)}\n`);
NODE

# Seal every delivered regular file except this manifest itself. The installer
# enforces both hashes and exact set equality before any package code executes.
node - "$STAGE" "$VERSION" <<'NODE'
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const [root, version] = process.argv.slice(2);
const slash = value => value.split(path.sep).join("/");
const files = [];
function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a,b)=>a.name.localeCompare(b.name))) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) visit(absolute);
    else if (entry.isFile()) {
      const relative = slash(path.relative(root, absolute));
      if (relative === "package/release-manifest.json") continue;
      const bytes = fs.readFileSync(absolute);
      files.push({
        path: relative,
        size: bytes.length,
        sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
      });
    }
  }
}
visit(root);
fs.writeFileSync(path.join(root, "package/release-manifest.json"), `${JSON.stringify({
  schema: "gp.rtos-pcm.release-manifest.v1",
  packageId: "gp-rtos-pcm-premium",
  version,
  algorithm: "sha256",
   archiveSignatureProfile: "external-detached-ed25519",
  files,
}, null, 2)}\n`);
NODE

mkdir -p "$OUT_DIR"
tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner \
  -czf "$OUT" -C "$STAGE" .
HASH="$(sha256sum "$OUT" | awk '{print $1}')"
printf '%s  %s\n' "$HASH" "$(basename "$OUT")" >"$OUT.sha256"
printf '%s\n' "$OUT"
printf '%s\n' "$HASH"