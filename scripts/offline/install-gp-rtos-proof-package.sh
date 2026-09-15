#!/usr/bin/env bash
# Offline-only installer for the GP-RTOS + PCM^RTOS POSIX proof package.
# This deliberately does not read or modify the Sovereign Package manifest.
set -euo pipefail

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
usage() {
  cat <<'EOF'
Usage: install-gp-rtos-proof-package.sh --archive FILE [options]
  --sha256 HEX             Expected archive SHA-256 (otherwise FILE.sha256)
  --signature FILE         Detached Ed25519 signature over the archive
  --trust-key FILE         Independently pinned Ed25519 public key
  --expected-key-id HEX    SHA-256 of the public key's DER encoding
  --acknowledge-limitations
                           Required for activation; records explicit acceptance
  --root DIR               Installation root (default: /opt/gp-rtos-proof)
  --version NAME           Release directory version (default: archive SHA-256)
  --dry-run                Validate local archive and print a non-ready plan
  --verify-install         Verify the installed current release only
  --rollback               Atomically reactivate the previously active release
  --uninstall              Deactivate the package; immutable releases are retained
EOF
}

ARCHIVE="" EXPECTED="" SIGNATURE="" TRUST_KEY="" EXPECTED_KEY_ID=""
ROOT="${GP_RTOS_PREMIUM_ROOT:-/opt/gp-rtos-proof}" VERSION=""
DRY_RUN=0 VERIFY_ONLY=0 ROLLBACK=0 UNINSTALL=0 ACK_LIMITATIONS=0
while (($#)); do
  case "$1" in
    --archive) ARCHIVE="${2:-}"; shift 2 ;;
    --archive=*) ARCHIVE="${1#*=}"; shift ;;
    --sha256) EXPECTED="${2:-}"; shift 2 ;;
    --sha256=*) EXPECTED="${1#*=}"; shift ;;
    --signature) SIGNATURE="${2:-}"; shift 2 ;;
    --signature=*) SIGNATURE="${1#*=}"; shift ;;
    --trust-key) TRUST_KEY="${2:-}"; shift 2 ;;
    --trust-key=*) TRUST_KEY="${1#*=}"; shift ;;
    --expected-key-id) EXPECTED_KEY_ID="${2:-}"; shift 2 ;;
    --expected-key-id=*) EXPECTED_KEY_ID="${1#*=}"; shift ;;
    --acknowledge-limitations) ACK_LIMITATIONS=1; shift ;;
    --root) ROOT="${2:-}"; shift 2 ;;
    --root=*) ROOT="${1#*=}"; shift ;;
    --version) VERSION="${2:-}"; shift 2 ;;
    --version=*) VERSION="${1#*=}"; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --verify-install) VERIFY_ONLY=1; shift ;;
    --rollback) ROLLBACK=1; shift ;;
    --uninstall) UNINSTALL=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown option: $1" ;;
  esac
done
(( VERIFY_ONLY + ROLLBACK + UNINSTALL <= 1 )) || die "choose only one lifecycle action"
command -v sha256sum >/dev/null || die "sha256sum is required"
command -v tar >/dev/null || die "tar is required"
command -v make >/dev/null || die "make is required"
command -v node >/dev/null || die "node is required for receipt validation"
command -v openssl >/dev/null || die "openssl is required for publisher signature validation"
[[ "$(uname -s)" == Linux ]] || die "Linux is required"
[[ "$(uname -m)" == x86_64 || "$(uname -m)" == aarch64 ]] || die "only Linux x86_64 and aarch64 are supported"

emit() {
  node - "$@" <<'NODE'
const [state, root, version, archive, hash, detail, signatureVerified, publisherKeyId, acknowledged] = process.argv.slice(2);
console.log(JSON.stringify({
  schema:"gp-rtos-pcm-proof-readiness-v1", status:state,
  readiness:state==="passed"?"POSIX_PROOF_READY":"NOT_READY",
  targetRtosReady:false, certification:false,
  archiveSignatureVerified:signatureVerified==="true",
  signatureAlgorithm:signatureVerified==="true"?"Ed25519":null,
  publisherKeyId:publisherKeyId||null,
  limitationsAcknowledged:acknowledged==="true",
  root, version, archive:archive||null, archiveSha256:hash||null,
  limitations:[
    "POSIX simulator proof on the Linux build host; not licensed vendor RTOS.",
    "Not on-target execution and does not establish WCET or footprint.",
    "Not certified; publisher signature authenticates release bytes but is not a certification."
  ], detail
}, null, 2));
NODE
}
verify_harness_receipt() {
  local receipt="$1"
  node - "$receipt" <<'NODE'
const fs=require("fs");
const r=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const ok=Array.isArray(r.receipts) && r.receipts.length===5 &&
  r.receipts.every(x=>x && x.roundtripValid===true) &&
  r.summary && r.summary.payloads===5 && r.summary.pass===5 &&
  r.summary.fail===0 && r.summary.result==="PASS" &&
  typeof r.honesty==="string" && /POSIX/i.test(r.honesty) &&
  /(NOT on-target|not on-target)/.test(r.honesty) && /WCET/i.test(r.honesty) &&
  /(NOT cert|not cert)/i.test(r.honesty);
if (!ok) throw Error("harness receipt must contain exactly five passing payloads and explicit POSIX/on-target/WCET/certification honesty fields");
NODE
}
verify_static_bundle() {
  local release="$1"
  local inventory="$release/native/gp-rtos-harness/ai-governance-static-inventory.json"
  local page="$release/artifacts/ai-governance-evidence/dist/public/index.html"
  [[ -f "$inventory" && -f "$page" ]] || die "bundled AI Governance static artifact or inventory is missing"
  node - "$inventory" "$page" <<'NODE'
const fs=require("fs");
const inventory=JSON.parse(fs.readFileSync(process.argv[2],"utf8")), page=fs.readFileSync(process.argv[3],"utf8");
if (inventory.schema!=="gp-rtos-ai-governance-static-inventory-v1" ||
 !Array.isArray(inventory.requiredEvidenceClasses) ||
 !inventory.requiredEvidenceClasses.every(x=>page.includes(x))) throw Error("AI Governance inventory does not match static artifact");
NODE
}
verify_release_manifest() {
  local release="$1"
  local expected_version="${2:-}"
  node - "$release" "$expected_version" <<'NODE'
const crypto=require("crypto"), fs=require("fs"), path=require("path");
const [root,expectedVersion]=process.argv.slice(2);
const manifestPath=path.join(root,"package/release-manifest.json");
const sbomPath=path.join(root,"package/sbom.spdx.json");
if(!fs.existsSync(manifestPath)||!fs.existsSync(sbomPath)) throw Error("release manifest or SPDX SBOM is missing");
const manifest=JSON.parse(fs.readFileSync(manifestPath,"utf8"));
if(manifest.schema!=="gp.rtos-pcm.release-manifest.v1" ||
    manifest.packageId!=="gp-rtos-pcm-premium" ||
    manifest.algorithm!=="sha256" ||
    manifest.archiveSignatureProfile!=="external-detached-ed25519" ||
   (expectedVersion && manifest.version!==expectedVersion) ||
   !Array.isArray(manifest.files)) throw Error("release manifest contract is invalid");
const sbom=JSON.parse(fs.readFileSync(sbomPath,"utf8"));
if(sbom.spdxVersion!=="SPDX-2.3" || sbom.SPDXID!=="SPDXRef-DOCUMENT" ||
   !Array.isArray(sbom.packages) || !sbom.packages.some(x=>x.SPDXID==="SPDXRef-FreeRTOS" && x.licenseDeclared==="MIT")) {
  throw Error("SPDX SBOM contract is invalid");
}
const expected=new Map();
for(const row of manifest.files) {
  if(!row || typeof row.path!=="string" || row.path.startsWith("/") ||
     row.path.split("/").includes("..") || !/^[a-f0-9]{64}$/.test(row.sha256||"") ||
     !Number.isSafeInteger(row.size) || row.size<0 || expected.has(row.path)) {
    throw Error("release manifest contains an unsafe or duplicate file entry");
  }
  expected.set(row.path,row);
}
const actual=[];
function visit(directory) {
  for(const entry of fs.readdirSync(directory,{withFileTypes:true})) {
    const absolute=path.join(directory,entry.name);
    if(entry.isDirectory()) visit(absolute);
    else if(entry.isFile()) {
      const relative=path.relative(root,absolute).split(path.sep).join("/");
      if(relative==="package/release-manifest.json" ||
         relative==="readiness-receipt.json" ||
         relative.startsWith("native/gp-rtos-harness/build/")) continue;
      actual.push(relative);
    } else {
      throw Error(`unsupported installed entry: ${path.relative(root,absolute)}`);
    }
  }
}
visit(root);
actual.sort();
const declared=[...expected.keys()].sort();
if(JSON.stringify(actual)!==JSON.stringify(declared)) throw Error("installed payload file set differs from release manifest");
for(const relative of actual) {
  const bytes=fs.readFileSync(path.join(root,relative)), row=expected.get(relative);
  const digest=crypto.createHash("sha256").update(bytes).digest("hex");
  if(bytes.length!==row.size || digest!==row.sha256) throw Error(`payload integrity mismatch: ${relative}`);
}
NODE
}
verify_installed() {
  local current="$ROOT/current"
  [[ -L "$current" ]] || die "no current release symlink at $current"
  local release; release="$(readlink -f "$current")"
  [[ "$release" == "$ROOT/releases/"* ]] || die "current symlink escapes releases"
  [[ -f "$release/readiness-receipt.json" ]] || die "installed readiness receipt is missing"
  verify_release_manifest "$release" "$(basename "$release")"
  verify_static_bundle "$release"
  verify_harness_receipt "$release/native/gp-rtos-harness/build/gp-rtos-run.json"
  node - "$release/readiness-receipt.json" <<'NODE'
const fs=require("fs"), r=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
 if(r.readiness!=="POSIX_PROOF_READY" || r.targetRtosReady!==false ||
  r.certification!==false || r.archiveSignatureVerified!==true ||
  r.signatureAlgorithm!=="Ed25519" || !/^[a-f0-9]{64}$/.test(r.publisherKeyId||"") ||
  r.limitationsAcknowledged!==true ||
  r.status!=="passed") throw Error("installed readiness receipt violates proof honesty contract");
NODE
  local publisher_key_id
  publisher_key_id="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).publisherKeyId' "$release/readiness-receipt.json")"
  emit passed "$ROOT" "$(basename "$release")" "" "" "installed POSIX proof verified" true "$publisher_key_id" true
}

if ((VERIFY_ONLY)); then
  [[ -z "$ARCHIVE" && -z "$EXPECTED" && -z "$VERSION" && -z "$SIGNATURE" &&
     -z "$TRUST_KEY" && -z "$EXPECTED_KEY_ID" && "$ACK_LIMITATIONS" -eq 0 ]] ||
    die "--verify-install does not accept install-media options"
  verify_installed
  exit 0
fi
if ((ROLLBACK || UNINSTALL)); then
  [[ -z "$ARCHIVE" && -z "$EXPECTED" && -z "$VERSION" && -z "$SIGNATURE" &&
     -z "$TRUST_KEY" && -z "$EXPECTED_KEY_ID" && "$ACK_LIMITATIONS" -eq 0 ]] ||
    die "lifecycle actions do not accept install-media options"
  mkdir -p "$ROOT"
  exec 9>"$ROOT/.install.lock"
  command -v flock >/dev/null || die "flock is required"
  flock -n 9 || die "another GP-RTOS proof installation is running"
  if ((UNINSTALL)); then
    rm -f "$ROOT/current"
    emit uninstalled "$ROOT" "" "" "" "active package link removed; immutable release files retained" false "" false
    exit 0
  fi
  [[ -L "$ROOT/current" && -L "$ROOT/previous" ]] || die "current and previous releases are required for rollback"
  CURRENT_RELEASE="$(readlink -f "$ROOT/current")"
  PREVIOUS_RELEASE="$(readlink -f "$ROOT/previous")"
  [[ "$CURRENT_RELEASE" == "$ROOT/releases/"* && "$PREVIOUS_RELEASE" == "$ROOT/releases/"* ]] ||
    die "rollback link escapes releases"
  [[ "$CURRENT_RELEASE" != "$PREVIOUS_RELEASE" ]] || die "previous release equals current release"
  OLD_CURRENT="$(basename "$CURRENT_RELEASE")"
  PREVIOUS_VERSION="$(basename "$PREVIOUS_RELEASE")"
  NEW_LINK="$ROOT/.current.rollback.$$"
  ln -s "releases/$PREVIOUS_VERSION" "$NEW_LINK"
  mv -Tf "$NEW_LINK" "$ROOT/current"
  NEW_PREVIOUS="$ROOT/.previous.rollback.$$"
  ln -s "releases/$OLD_CURRENT" "$NEW_PREVIOUS"
  mv -Tf "$NEW_PREVIOUS" "$ROOT/previous"
  verify_installed >/dev/null
  ROLLBACK_KEY_ID="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).publisherKeyId' "$ROOT/current/readiness-receipt.json")"
  emit passed "$ROOT" "$PREVIOUS_VERSION" "" "" "previous immutable release reactivated; no firmware or device state changed" true "$ROLLBACK_KEY_ID" true
  exit 0
fi
[[ -n "$ARCHIVE" && -f "$ARCHIVE" ]] || die "--archive must name a local readable archive"
[[ -n "$SIGNATURE" && -f "$SIGNATURE" ]] || die "--signature must name the detached release signature"
[[ -n "$TRUST_KEY" && -f "$TRUST_KEY" ]] || die "--trust-key must name an independently pinned public key"
EXPECTED_KEY_ID="${EXPECTED_KEY_ID,,}"
[[ "$EXPECTED_KEY_ID" =~ ^[a-f0-9]{64}$ ]] || die "--expected-key-id must be an exact SHA-256 key ID"
case "$ARCHIVE" in /*) ;; *) ARCHIVE="$(cd "$(dirname "$ARCHIVE")" && pwd)/$(basename "$ARCHIVE")";; esac
ACTUAL="$(sha256sum "$ARCHIVE" | awk '{print tolower($1)}')"
if [[ -z "$EXPECTED" && -f "$ARCHIVE.sha256" ]]; then EXPECTED="$(awk 'NR==1 {print $1}' "$ARCHIVE.sha256")"; fi
EXPECTED="${EXPECTED,,}"
[[ "$EXPECTED" =~ ^[a-f0-9]{64}$ ]] || die "provide an exact --sha256 or a valid $ARCHIVE.sha256 sidecar"
[[ "$ACTUAL" == "$EXPECTED" ]] || die "archive SHA-256 mismatch"
ACTUAL_KEY_ID="$(openssl pkey -pubin -in "$TRUST_KEY" -outform DER 2>/dev/null | sha256sum | awk '{print $1}')"
[[ "$ACTUAL_KEY_ID" == "$EXPECTED_KEY_ID" ]] || die "publisher trust-key ID mismatch"
openssl pkeyutl -verify -pubin -inkey "$TRUST_KEY" -rawin -in "$ARCHIVE" -sigfile "$SIGNATURE" >/dev/null 2>&1 ||
  die "publisher Ed25519 signature verification failed"
VERSION="${VERSION:-$ACTUAL}"
[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,128}$ ]] || die "unsafe release version"

# Check every member before extraction. Links are refused so a later member
# cannot write outside staging through a pre-existing archive symlink.
while IFS= read -r member; do
  [[ -n "$member" ]] || continue
  [[ "$member" != /* && "$member" != ../* && "$member" != *"/../"* && "$member" != ".." ]] ||
    die "unsafe archive member: $member"
done < <(tar -tf "$ARCHIVE")
if tar -tvf "$ARCHIVE" | awk 'substr($0,1,1)=="l" || substr($0,1,1)=="h"{found=1} END{exit(found?0:1)}'; then
  die "archive links are not permitted"
fi
if ((DRY_RUN)); then
  DRY_STAGE="$(mktemp -d)"
  trap 'rm -rf "$DRY_STAGE"' EXIT
  tar -xf "$ARCHIVE" -C "$DRY_STAGE" --no-same-owner --no-same-permissions
  find "$DRY_STAGE" -type l -o -type f -perm /6000 | grep -q . &&
    die "unsafe extracted link or privileged permission"
  verify_release_manifest "$DRY_STAGE" "$VERSION"
  verify_static_bundle "$DRY_STAGE"
  rm -rf "$DRY_STAGE"
  trap - EXIT
  emit dry-run "$ROOT" "$VERSION" "$ARCHIVE" "$ACTUAL" "publisher signature, archive hash, exact payload manifest, SPDX SBOM, and static evidence bundle verified; limitations not accepted and nothing activated" true "$EXPECTED_KEY_ID" false
  exit 0
fi
(( ACK_LIMITATIONS )) || die "--acknowledge-limitations is required before activation"

mkdir -p "$ROOT/releases"
exec 9>"$ROOT/.install.lock"
command -v flock >/dev/null || die "flock is required"
flock -n 9 || die "another GP-RTOS proof installation is running"
RELEASE="$ROOT/releases/$VERSION"
if [[ -e "$RELEASE" ]]; then
  [[ -d "$RELEASE" && -f "$RELEASE/readiness-receipt.json" ]] || die "release path already exists but is invalid: $RELEASE"
  node - "$RELEASE/readiness-receipt.json" "$ACTUAL" "$VERSION" <<'NODE'
const fs=require("fs");
const [file,hash,version]=process.argv.slice(2), r=JSON.parse(fs.readFileSync(file,"utf8"));
if(r.archiveSha256!==hash || r.version!==version || r.status!=="passed") {
  throw Error("existing release does not match the exact archive hash and version");
}
NODE
  verify_static_bundle "$RELEASE"
  verify_release_manifest "$RELEASE" "$VERSION"
  verify_harness_receipt "$RELEASE/native/gp-rtos-harness/build/gp-rtos-run.json"
  NEW_LINK="$ROOT/.current.${VERSION}.$$"
  ln -s "releases/$VERSION" "$NEW_LINK"
  mv -Tf "$NEW_LINK" "$ROOT/current"
  emit passed "$ROOT" "$VERSION" "$ARCHIVE" "$ACTUAL" "exact release already installed; current link verified and activated idempotently" true "$EXPECTED_KEY_ID" true
  exit 0
fi
STAGE="$(mktemp -d "$ROOT/releases/.${VERSION}.staging.XXXXXX")"
cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT
tar -xf "$ARCHIVE" -C "$STAGE" --no-same-owner --no-same-permissions
[[ ! -e "$STAGE/native/gp-rtos-harness" ]] && die "archive lacks native/gp-rtos-harness"
find "$STAGE" -type l -o -type f -perm /6000 | grep -q . && die "unsafe extracted link or privileged permission"
verify_release_manifest "$STAGE" "$VERSION"
verify_static_bundle "$STAGE"
( cd "$STAGE/native/gp-rtos-harness" && make clean all run )
verify_harness_receipt "$STAGE/native/gp-rtos-harness/build/gp-rtos-run.json"
node - "$STAGE/readiness-receipt.json" "$ROOT" "$VERSION" "$ARCHIVE" "$ACTUAL" "$EXPECTED_KEY_ID" <<'NODE'
const fs=require("fs");
const [out,root,version,archive,hash,publisherKeyId]=process.argv.slice(2);
fs.writeFileSync(out,JSON.stringify({
 schema:"gp-rtos-pcm-proof-readiness-v1",status:"passed",readiness:"POSIX_PROOF_READY",
  targetRtosReady:false,certification:false,archiveSignatureVerified:true,
  signatureAlgorithm:"Ed25519",publisherKeyId,limitationsAcknowledged:true,
  root,version,archive,archiveSha256:hash,
 harnessReceipt:"native/gp-rtos-harness/build/gp-rtos-run.json",
  releaseManifest:"package/release-manifest.json",
  sbom:"package/sbom.spdx.json",
 governanceStaticArtifact:"artifacts/ai-governance-evidence/dist/public/index.html",
 governanceInventory:"native/gp-rtos-harness/ai-governance-static-inventory.json",
  limitations:["POSIX simulator proof on Linux build host; not licensed vendor RTOS.","Not on-target execution and does not establish WCET or footprint.","Not certified; publisher signature authenticates release bytes but is not a certification."]
},null,2)+"\n");
NODE
chmod -R a-w "$STAGE"
mv "$STAGE" "$RELEASE"
trap - EXIT
# The only mutation of current occurs after every extraction, build, and probe.
if [[ -L "$ROOT/current" ]]; then
  OLD_RELEASE="$(readlink -f "$ROOT/current")"
  [[ "$OLD_RELEASE" == "$ROOT/releases/"* ]] || die "current symlink escapes releases"
  OLD_VERSION="$(basename "$OLD_RELEASE")"
  PREVIOUS_LINK="$ROOT/.previous.${OLD_VERSION}.$$"
  ln -s "releases/$OLD_VERSION" "$PREVIOUS_LINK"
  mv -Tf "$PREVIOUS_LINK" "$ROOT/previous"
fi
NEW_LINK="$ROOT/.current.${VERSION}.$$"
ln -s "releases/$VERSION" "$NEW_LINK"
mv -Tf "$NEW_LINK" "$ROOT/current"
emit passed "$ROOT" "$VERSION" "$ARCHIVE" "$ACTUAL" "archive staged immutably and POSIX proof probes passed" true "$EXPECTED_KEY_ID" true