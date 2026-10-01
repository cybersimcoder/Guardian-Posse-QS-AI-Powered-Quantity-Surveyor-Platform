#!/usr/bin/env bash
# Install an assembled Sovereign Package without treating this script as a
# second package manifest.  The API-owned manifest is the package definition.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${SOVEREIGN_REPO_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
MANIFEST="$REPO_ROOT/artifacts/api-server/src/data/sovereign-package-manifest.json"
MODE=""
PLAN_ONLY=0
SKIP_START=0
NON_INTERACTIVE=0
TRAINING_MODE="context"
NETWORKING_MODE="none" NETWORK_TARGET="" NETWORK_OPERATOR_APPROVAL=0 NETWORK_ROLLBACK_ACKNOWLEDGMENT=0
LORA_DATA="" LORA_CORPUS_METADATA="" LORA_EVALUATION_METADATA=""
declare -a COMPONENTS=() REGULATION_PACKS=() SECRET_REFS=()

usage() {
  cat <<'EOF'
Usage: bash scripts/offline/install-sovereign-package.sh --mode offline [options]
  --component ID              Include a manifest component and its dependencies (repeatable)
  --module ID                 Alias for --component (repeatable)
  --regulation-pack ID        Select a declared regulation pack (repeatable)
  --secret-ref NAME=REF       Operator-supplied vault/KMS reference; never a secret value
  --secret-ref-file FILE      Read NAME=REF entries from a protected local file
  --training-mode context|lora  Context/Modelfile is the default; LoRA is explicit
  --lora-data DIR             Approved local LoRA corpus (required with --training-mode lora)
  --approved-corpus-metadata FILE  Approved corpus metadata JSON (LoRA only)
  --evaluation-metadata FILE  Passing evaluation metadata JSON (LoRA only)
  --networking-mode MODE      none (default), discovery (read-only), or configure
  --network-target NAME       Named target required when --networking-mode configure
  --operator-approval         Required acknowledgement for network configuration
  --rollback-acknowledgment   Required acknowledgement that network rollback is operator-owned
  --plan-only                 Validate and print a deterministic plan; make no changes
  --skip-start                Do not start services or perform live probes
  --non-interactive           Never prompt (required for automation)
EOF
}
die() { printf 'ERROR: %s\n' "$1" >&2; exit 1; }
while (($#)); do
  case "$1" in
    --mode) MODE="${2:-}"; shift 2 ;;
    --mode=*) MODE="${1#*=}"; shift ;;
    --component|--module) COMPONENTS+=("${2:-}"); shift 2 ;;
    --component=*|--module=*) COMPONENTS+=("${1#*=}"); shift ;;
    --regulation-pack) REGULATION_PACKS+=("${2:-}"); shift 2 ;;
    --regulation-pack=*) REGULATION_PACKS+=("${1#*=}"); shift ;;
    --secret-ref) SECRET_REFS+=("${2:-}"); shift 2 ;;
    --secret-ref=*) SECRET_REFS+=("${1#*=}"); shift ;;
    --secret-ref-file)
      [ -f "${2:-}" ] || die "Secret reference file is missing."
      while IFS= read -r ref; do [ -z "$ref" ] || SECRET_REFS+=("$ref"); done <"$2"
      shift 2
      ;;
    --training-mode) TRAINING_MODE="${2:-}"; shift 2 ;;
    --training-mode=*) TRAINING_MODE="${1#*=}"; shift ;;
    --lora-data) LORA_DATA="${2:-}"; shift 2 ;;
    --lora-data=*) LORA_DATA="${1#*=}"; shift ;;
    --approved-corpus-metadata) LORA_CORPUS_METADATA="${2:-}"; shift 2 ;;
    --approved-corpus-metadata=*) LORA_CORPUS_METADATA="${1#*=}"; shift ;;
    --evaluation-metadata) LORA_EVALUATION_METADATA="${2:-}"; shift 2 ;;
    --evaluation-metadata=*) LORA_EVALUATION_METADATA="${1#*=}"; shift ;;
    --networking-mode) NETWORKING_MODE="${2:-}"; shift 2 ;;
    --networking-mode=*) NETWORKING_MODE="${1#*=}"; shift ;;
    --network-target) NETWORK_TARGET="${2:-}"; shift 2 ;;
    --network-target=*) NETWORK_TARGET="${1#*=}"; shift ;;
    --operator-approval) NETWORK_OPERATOR_APPROVAL=1; shift ;;
    --rollback-acknowledgment) NETWORK_ROLLBACK_ACKNOWLEDGMENT=1; shift ;;
    --plan-only) PLAN_ONLY=1; shift ;;
    --skip-start) SKIP_START=1; shift ;;
    --non-interactive) NON_INTERACTIVE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "Unknown option: $1" ;;
  esac
done

[ "$MODE" = offline ] || die "Only --mode offline is supported; this orchestrator never enables network installation."
export GP_STRICT_OFFLINE=1
[[ "$TRAINING_MODE" == context || "$TRAINING_MODE" == lora ]] || die "--training-mode must be context or lora."
[ "$NETWORKING_MODE" = none ] || [ "$NETWORKING_MODE" = discovery ] || [ "$NETWORKING_MODE" = configure ] ||
  die "--networking-mode must be none, discovery, or configure."
if [ "$NETWORKING_MODE" = configure ]; then
  [[ "$NETWORK_TARGET" =~ ^[A-Za-z0-9][A-Za-z0-9._:-]{0,252}$ ]] || die "--network-target must name one target when configuring networking."
  [ "$NETWORK_OPERATOR_APPROVAL" = 1 ] || die "--networking-mode configure requires --operator-approval."
  [ "$NETWORK_ROLLBACK_ACKNOWLEDGMENT" = 1 ] || die "--networking-mode configure requires --rollback-acknowledgment."
fi
export SOVEREIGN_NETWORKING_MODE="$NETWORKING_MODE" SOVEREIGN_NETWORK_TARGET="$NETWORK_TARGET"
export SOVEREIGN_NETWORK_OPERATOR_APPROVAL="$NETWORK_OPERATOR_APPROVAL" SOVEREIGN_NETWORK_ROLLBACK_ACKNOWLEDGMENT="$NETWORK_ROLLBACK_ACKNOWLEDGMENT"
[ "$TRAINING_MODE" != lora ] || { [ -n "$LORA_DATA" ] && [ -n "$LORA_CORPUS_METADATA" ] && [ -n "$LORA_EVALUATION_METADATA" ]; } ||
  die "LoRA requires --lora-data, --approved-corpus-metadata, and --evaluation-metadata."
[ -f "$MANIFEST" ] || die "Package manifest is missing: $MANIFEST"
command -v node >/dev/null 2>&1 || die "Node.js is required to read the package manifest."

# Normalise the intentionally API-owned schema to a small, stable plan.  Both
# object and string declarations are accepted so backend manifest evolution does
# not cause this launcher to invent a package definition.
plan_json="$(node - "$MANIFEST" "$MODE" "$TRAINING_MODE" "$(IFS=,; echo "${COMPONENTS[*]}")" "$(IFS=,; echo "${REGULATION_PACKS[*]}")" "$(uname -s)" "$(uname -m)" <<'NODE'
const fs=require("fs");
const [file, mode, training, componentCsv, packCsv, unameOs, unameArch]=process.argv.slice(2);
const m=JSON.parse(fs.readFileSync(file,"utf8"));
const list=(v)=>Array.isArray(v)?v:[];
const named=(v)=>typeof v==="string"?{id:v}:{...v};
const id=(x)=>x.id||x.name||x.moduleId||x.packId;
const components=list(m.components).map(named);
if (!m.manifestVersion || !components.length) throw Error("manifestVersion and components are required");
const packs=list(m.regulationPacks).map(named);
const selected=(componentCsv?componentCsv.split(","):[]).filter(Boolean);
const selectedPacks=(packCsv?packCsv.split(","):[]).filter(Boolean);
for (const x of selected) if (!components.some(y=>id(y)===x)) throw Error(`component not declared: ${x}`);
for (const x of selectedPacks) if (!packs.some(y=>id(y)===x)) throw Error(`regulation pack not declared: ${x}`);
const byId=new Map(components.map(c=>[id(c),c]));
const aliases={linux:["linux"],darwin:["macos","darwin","mac"],arm64:["arm64","aarch64"],x86_64:["x86_64","amd64"]};
const platformCandidates=aliases[String(unameOs).toLowerCase()]||[String(unameOs).toLowerCase()];
const archCandidates=aliases[String(unameArch).toLowerCase()]||[String(unameArch).toLowerCase()];
const platforms=list(m.platforms).map(named);
const platform=platforms.find(p=>platformCandidates.includes(String(id(p)).toLowerCase()));
if (!platform) throw Error(`unsupported OS: ${unameOs}`);
const platformArchitectures=list(platform.architectures).map(named);
const architecture=(platformArchitectures.length ? platformArchitectures : list(m.architecture)).map(named)
  .find(a=>archCandidates.includes(String(id(a)).toLowerCase()));
if (!architecture) throw Error(`unsupported architecture: ${unameArch}`);
const matrix=m.supportMatrix?.[`${id(platform)}/${id(architecture)}`];
const defaultNativeServiceIds=list(matrix?.nativeServiceComponentIds);
const targetKey=`${id(platform)}/${id(architecture)}`;
const conditionalRequired=components
  .filter(c=>list(c.requiredOnTargets).includes(targetKey))
  .map(id);
for(const componentId of conditionalRequired) {
  if(!defaultNativeServiceIds.includes(componentId)) {
    throw Error(`conditionally required component is not supported as a native service on ${targetKey}: ${componentId}`);
  }
}
// Explicit picks narrow ordinary optional components, but never remove
// manifest-declared target requirements. SpiderClaw is mandatory on supported
// Linux ARM64, while remaining optional on other targets (including Mac Hub).
const roots=[
  ...(selected.length ? selected : components.filter(c=>!c.optional).map(id)),
  ...conditionalRequired
];
const included=new Set(), visiting=new Set();
const add=(componentId)=>{
  if (included.has(componentId)) return;
  if (visiting.has(componentId)) throw Error(`component dependency cycle at: ${componentId}`);
  const c=byId.get(componentId); if (!c) throw Error(`component dependency not declared: ${componentId}`);
  visiting.add(componentId);
  for (const dependency of list(c.dependencies)) add(dependency);
  visiting.delete(componentId); included.add(componentId);
};
roots.forEach(add);
const matrixShared=new Set(list(matrix?.sharedRuntimeComponentIds));
const matrixSeparate=new Set(list(matrix?.separateDesktopComponentIds));
const matrixUnsupported=new Set(list(matrix?.unsupportedComponentIds));
for (const componentId of included) {
  const c=byId.get(componentId);
  if (matrixUnsupported.has(componentId)) throw Error(`component unsupported by target support matrix: ${componentId}`);
  const cPlatforms=list(c.platforms).map(x=>String(id(named(x))).toLowerCase());
  const cArchitectures=list(c.architectures||c.architecture).map(x=>String(id(named(x))).toLowerCase());
  if (cPlatforms.length && !cPlatforms.some(x=>platformCandidates.includes(x)) && !matrixShared.has(componentId) && !matrixSeparate.has(componentId)) throw Error(`component unsupported on platform: ${componentId}`);
  if (cArchitectures.length && !cArchitectures.some(x=>archCandidates.includes(x))) throw Error(`component unsupported on architecture: ${componentId}`);
}
const required=[];
for(const componentId of included) required.push(...list(byId.get(componentId).secretReferences));
process.stdout.write(JSON.stringify({
 manifestVersion:m.manifestVersion, packageId:m.packageId||m.id||"sovereign-package", version:m.version||m.releaseVersion||"unknown",
 platformId:id(platform), architectureId:id(architecture), minDiskGb:Number(m.minimumDiskGb||0),
 requiredTools:list(m.requiredTools), includedComponentIds:[...included].sort(), regulationPacks:selectedPacks.sort(),
 requiredSecretRefs:[...new Set(required.map(x=>typeof x==="string"?x:(x.name||x.id)))].filter(Boolean).sort(), training
}));
NODE
)" || die "Manifest validation failed."

plan_get() { node -e 'const p=JSON.parse(process.argv[1]); const v=process.argv[2].split(".").reduce((o,k)=>o&&o[k],p); process.stdout.write(typeof v==="string"?v:JSON.stringify(v));' "$plan_json" "$1"; }
plan_has_component() { node -e 'process.exit(JSON.parse(process.argv[1]).includedComponentIds.includes(process.argv[2])?0:1)' "$plan_json" "$1"; }
OS="$(uname -s)"; ARCH="$(uname -m)"
mapfile -t REQUIRED_TOOLS < <(node -e 'for (const x of JSON.parse(process.argv[1]).requiredTools) process.stdout.write((typeof x==="string"?x:(x.name||x.command||"")) + "\n")' "$plan_json")
for tool in "${REQUIRED_TOOLS[@]}"; do [ -n "$tool" ] && command -v "$tool" >/dev/null 2>&1 || die "Required tool unavailable: $tool"; done
MIN_DISK="$(plan_get minDiskGb)"
if [ "$MIN_DISK" -gt 0 ] && [ "$(df -Pk "$REPO_ROOT" | awk 'NR==2{print int($4/1024/1024)}')" -lt "$MIN_DISK" ]; then
  die "Insufficient free disk space for manifest minimum (${MIN_DISK} GiB)."
fi

CONFIG_DIR="${SOVEREIGN_CONFIG_DIR:-$REPO_ROOT/.guardian-posse}"
CONFIG_TEMPLATE="$CONFIG_DIR/sovereign-package.env.template"
RECEIPT="${SOVEREIGN_RECEIPT_PATH:-$CONFIG_DIR/sovereign-installation-receipt.json}"
ROLE_GUARD_ROOT="/"
role_guard_path() {
  local path="${1#/}"
  if [ "$ROLE_GUARD_ROOT" = "/" ]; then printf '/%s' "$path"; else printf '%s/%s' "${ROLE_GUARD_ROOT%/}" "$path"; fi
}
require_fresh_spiderclaw_host() {
  local marker path spider_root="${SOVEREIGN_SPIDERCLAW_PACKAGE_ROOT:-/opt/spiderclaw-package}"
  [[ "$ROLE_GUARD_ROOT" = /* && -d "$ROLE_GUARD_ROOT" ]] ||
    die "SpiderClaw role guard root must be an existing absolute directory."
  [[ "$spider_root" =~ ^/[A-Za-z0-9._/-]+$ ]] ||
    die "SOVEREIGN_SPIDERCLAW_PACKAGE_ROOT must be an absolute systemd-safe path."
  local -a markers=(
    /etc/systemd/system/spiderclaw.service
    /etc/systemd/system/spiderclaw.service.d
    /usr/lib/systemd/system/spiderclaw.service
    /lib/systemd/system/spiderclaw.service
    /etc/spiderclaw
    /var/lib/spiderclaw
    /opt/spiderclaw
    /etc/systemd/system/guardian-posse.service
    /etc/systemd/system/gp-hub.service
    /etc/systemd/system/sovereignpi-pi2.service
    /etc/systemd/system/gp-pcap-watcher.service
    /etc/sovereignpi-pi2
    /var/lib/sovereignpi-pi2
  )
  markers+=("${spider_root%/}/current" "${spider_root%/}/releases")
  for marker in "${markers[@]}"; do
    path="$(role_guard_path "$marker")"
    if [ -e "$path" ] || [ -L "$path" ]; then
      die "Existing operational role state detected at $path. SpiderClaw package activation is fresh-host only until strict owner-bound dedicated-service continuity evidence is available; no package mutation was made."
    fi
  done
  if [ -e "$CONFIG_DIR" ] || [ -L "$CONFIG_DIR" ]; then
    die "Existing Sovereign Package configuration/receipt state detected at $CONFIG_DIR. Refusing to overwrite an existing operational role without strict owner-bound continuity evidence; no package mutation was made."
  fi
  # A listener without a matching, owner-bound service identity is an
  # unclassified operational host, not a collision that a different port fixes.
  if [ "$ROLE_GUARD_ROOT" = "/" ] && command -v ss >/dev/null 2>&1 &&
     ss -H -ltn 2>/dev/null | awk '$4 ~ /:(8080|18080)$/ { found=1 } END { exit !found }'; then
    die "An unclassified service already listens on SpiderClaw package ports 8080/18080. Refusing role/unit/identity takeover; no package mutation was made."
  fi
}
required_refs="$(plan_get requiredSecretRefs)"
declare -A PROVIDED=()
for entry in "${SECRET_REFS[@]}"; do
  [[ "$entry" == *=* && -n "${entry%%=*}" && -n "${entry#*=}" ]] || die "--secret-ref must be NAME=VAULT_OR_KMS_REFERENCE."
  # A reference, not a raw secret. Do not echo either portion.
  [[ "${entry#*=}" == *://* || "${entry#*=}" == \${* || "${entry#*=}" == *"_REF"* ]] || die "Secret input must be a vault/KMS/environment reference, not a value."
  PROVIDED["${entry%%=*}"]=1
done
mapfile -t REQUIRED_REFS < <(node -e 'for (const ref of JSON.parse(process.argv[1]).requiredSecretRefs) process.stdout.write(ref + "\n")' "$plan_json")
for ref in "${REQUIRED_REFS[@]}"; do [ "${PROVIDED[$ref]:-}" = 1 ] || die "Required operator secret reference is missing: $ref"; done

echo "Sovereign Package plan: $(plan_get packageId) $(plan_get version)"
echo "Manifest version: $(plan_get manifestVersion)"
echo "Mode: offline; platform: $(plan_get platformId)/$(plan_get architectureId); training: $TRAINING_MODE"
echo "Networking mode: $NETWORKING_MODE${NETWORK_TARGET:+; target: $NETWORK_TARGET}"
echo "Included components: $(plan_get includedComponentIds); regulation packs: $(plan_get regulationPacks)"
echo "Stages are selected from included components."
[ "$PLAN_ONLY" = 1 ] && exit 0

[ "$(id -u)" -eq 0 ] || die "Package execution requires root/admin privileges (plan-only is unprivileged)."
if [ "$OS" = Linux ] && plan_has_component spiderclaw; then
  require_fresh_spiderclaw_host
fi
mkdir -p "$CONFIG_DIR"
chmod 700 "$CONFIG_DIR"
exec 9>"$CONFIG_DIR/.sovereign-package.lock"
command -v flock >/dev/null 2>&1 || die "flock is required to serialize package execution."
flock -n 9 || die "Another Sovereign Package execution is already running."
INTEGRITY_FILE="$(mktemp "$CONFIG_DIR/.sovereign-component-integrity.XXXXXX.json")"
# Verify every manifest-declared delivered artifact. This does not claim that a
# running service is signed.
if ! node - "$MANIFEST" "$plan_json" "$REPO_ROOT" "$INTEGRITY_FILE" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const [manifestFile,planFile,root,out]=process.argv.slice(2);
const m=JSON.parse(fs.readFileSync(manifestFile,"utf8")), p=JSON.parse(planFile);
const sharedPath=typeof m.sharedRuntimeDeliveryIntegrityPath==="string"?path.resolve(root,m.sharedRuntimeDeliveryIntegrityPath):null;
let shared=null;
if(sharedPath) {
  if(!fs.existsSync(sharedPath)) throw new Error("Shared runtime integrity record is unavailable");
  const sharedBytes=fs.readFileSync(sharedPath);
  const sharedHash=crypto.createHash("sha256").update(sharedBytes).digest("hex");
  if(!/^[a-f0-9]{64}$/.test(m.sharedRuntimeDeliveryIntegritySha256||"")||sharedHash!==m.sharedRuntimeDeliveryIntegritySha256) {
    throw new Error("Shared runtime integrity record does not match the manifest trust root");
  }
  shared=JSON.parse(sharedBytes);
}
const included=new Set(p.includedComponentIds), evidence=[]; let valid=true;
for (const c of m.components||[]) if(included.has(c.id)) {
  const usesShared=Array.isArray(shared?.componentIds)&&shared.componentIds.includes(c.id);
  const componentArtifacts=Array.isArray(c.deliveryIntegrity?.artifacts)?c.deliveryIntegrity.artifacts:[];
  // Native-service delivery is code, not a legacy archive triplet.  Verify its
  // controller, sourced contract, target adapter, and runtime artifact exactly
  // as declared by the API-owned manifest.
  const componentOnly=c.id==="spiderclaw" ? componentArtifacts : [];
  const d=usesShared?{...shared,artifacts:[...(shared.artifacts||[]),...componentOnly]}:(c.deliveryIntegrity||{});
  const artifacts=(Array.isArray(d.artifacts)?d.artifacts:[]).filter(artifact =>
    (!artifact.platform || artifact.platform===p.platformId) &&
    (!artifact.architecture || artifact.architecture===p.architectureId)
  );
  if(!artifacts.length) { valid=false; evidence.push({componentId:c.id,kind:null,path:null,integrityScope:d.integrityScope||null,expectedSha256:null,actualSha256:null,status:"failed",detail:"missing deliveryIntegrity.artifacts declaration",signature:null}); continue; }
  for(const artifact of artifacts) {
    const source=artifact.path, expected=artifact.sha256;
    let actual=null,status="failed",detail="";
    if(typeof source!=="string" || !source || typeof expected!=="string" || !/^[a-f0-9]{64}$/i.test(expected)) {
      detail="missing or invalid delivered artifact integrity declaration";
    } else {
      const target=path.resolve(root,source), relative=path.relative(root,target);
      if(relative.startsWith(".."+path.sep)||relative===".."||path.isAbsolute(relative)) detail="artifact path escapes repository";
      else if(!fs.existsSync(target)||!fs.statSync(target).isFile()) detail="declared delivered artifact is missing";
      else { actual=crypto.createHash("sha256").update(fs.readFileSync(target)).digest("hex"); status=actual===expected.toLowerCase()?"passed":"failed"; detail=status==="passed"?"declared artifact hash matched":"declared artifact hash mismatch"; }
    }
    if(status!=="passed") valid=false;
    evidence.push({componentId:c.id,kind:artifact.kind||null,path:source||null,integrityScope:d.integrityScope||null,expectedSha256:expected||null,actualSha256:actual,status,detail,signature:artifact.signature||null});
  }
}
fs.writeFileSync(out,JSON.stringify(evidence));
process.exit(valid?0:1);
NODE
then
  # Preserve failure evidence without running any installer or readiness probe.
  node - "$RECEIPT" "$plan_json" "$MANIFEST" "$INTEGRITY_FILE" <<'NODE'
const fs=require("fs"),crypto=require("crypto"); const [out,planFile,manifest,evidenceFile]=process.argv.slice(2);
const p=JSON.parse(planFile), componentSources=JSON.parse(fs.readFileSync(evidenceFile));
const sha=f=>"sha256:"+crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
fs.writeFileSync(out,JSON.stringify({schema:"sovereign-installation-receipt-v1",manifestVersion:p.manifestVersion,packageId:p.packageId,version:p.version,mode:"offline",
  includedComponentIds:p.includedComponentIds,networking:{mode:process.env.SOVEREIGN_NETWORKING_MODE||"none",target:process.env.SOVEREIGN_NETWORK_TARGET||null,operatorApproval:process.env.SOVEREIGN_NETWORK_OPERATOR_APPROVAL==="1",rollbackAcknowledgment:process.env.SOVEREIGN_NETWORK_ROLLBACK_ACKNOWLEDGMENT==="1",deviceChangesApplied:false},networkDeviceChanges:false,secretValuesStored:false,stages:[],readinessProbes:[],
 integrity:{manifestSha256:sha(manifest),artifacts:componentSources,verified:false},signed:false,
 signatureReason:"No real package receipt signature was provided.",state:"NOT_READY",
 reason:"Declared component delivered-artifact integrity verification failed; no stages were run."},null,2)+"\n",{mode:0o600});
NODE
  rm -f "$INTEGRITY_FILE"
  die "Component delivered-artifact integrity verification failed; no installer was run. See $RECEIPT."
fi
tmp_template="$(mktemp "$CONFIG_DIR/.sovereign-template.XXXXXX")"
{
  echo "# Non-secret template generated from sovereign-package-manifest.json"
  echo "# Put vault/KMS/environment references here; never put secret values in this file."
  for ref in "${REQUIRED_REFS[@]}"; do printf '%s_REF=\n' "$ref"; done
} >"$tmp_template"
if [ ! -f "$CONFIG_TEMPLATE" ] || ! cmp -s "$tmp_template" "$CONFIG_TEMPLATE"; then mv "$tmp_template" "$CONFIG_TEMPLATE"; chmod 600 "$CONFIG_TEMPLATE"; else rm -f "$tmp_template"; fi

# Existing installers own implementation.  Strict mode blocks their download
# branches; preflight makes the error deterministic before they are called.
has_component() { node -e 'process.exit(JSON.parse(process.argv[1]).includedComponentIds.includes(process.argv[2])?0:1)' "$plan_json" "$1"; }
SERVER_COMPONENTS=(verigate ai-governance-govrnd evidence-tracking regulatory-intelligence audit-siem-export)
RUN_BASE=0
for id in "${SERVER_COMPONENTS[@]}"; do has_component "$id" && RUN_BASE=1; done
RUN_CODEBOOKS=0; has_component nucleus-codebooks && RUN_CODEBOOKS=1
RUN_MEZA=0; has_component gp-meza-critical-demo && RUN_MEZA=1
RUN_MINT_TELEMETRY=0; has_component mint-pi-network-telemetry && RUN_MINT_TELEMETRY=1
RUN_RTOS_PREMIUM=0; has_component gp-rtos-pcm-premium && RUN_RTOS_PREMIUM=1
RUN_CALCULATOR=0; has_component calculator-runtime && RUN_CALCULATOR=1
RUN_PROJECT_CONTROLS=0; has_component project-controls && RUN_PROJECT_CONTROLS=1
RUN_QUADRADISIC=0; has_component quadradisic-governor && RUN_QUADRADISIC=1
RUN_KOJIE_TOOLS=0; has_component kojie-tools-calculator-library && [ "$RUN_CALCULATOR" = 0 ] && RUN_KOJIE_TOOLS=1
RUN_VERIFIED_LEGAL=0; has_component verified-legal-ai && RUN_VERIFIED_LEGAL=1
RUN_TALENT_SCOUT=0; has_component kojie-talent-scout && RUN_TALENT_SCOUT=1
[ "$TRAINING_MODE" != lora ] || die "The selected manifest components declare no training capability; LoRA is not installed by this package."
if [ "$RUN_BASE" = 1 ]; then
  [ -d "$REPO_ROOT/node_modules" ] || die "Strict offline prerequisite missing: verified node_modules bundle."
  command -v psql >/dev/null 2>&1 || die "Strict offline prerequisite missing: PostgreSQL client/runtime."
  command -v ollama >/dev/null 2>&1 || die "Strict offline prerequisite missing: Ollama runtime."
  ollama list 2>/dev/null | awk '{print $1}' | grep -q "^${OFFLINE_MODEL:-llama3.1}" ||
    die "Strict offline prerequisite missing: local Ollama model '${OFFLINE_MODEL:-llama3.1}'."
fi
STAGES_FILE="$(mktemp "$CONFIG_DIR/.sovereign-stages.XXXXXX")"
MEZA_REPORT_FILE="$(mktemp "$CONFIG_DIR/.gp-meza-critical-demo.XXXXXX.json")"
trap 'rm -f "$STAGES_FILE" "$MEZA_REPORT_FILE"' EXIT
STAGED_COMPONENTS=(
  mint-home-networking-appliance
  mint-industrial-network-gateway
  gp-rtos-posix-proof-runtime
)
for id in "${STAGED_COMPONENTS[@]}"; do
  # Calculator Runtime carries the complete verified calculator SPA itself; its
  # library dependency must not be restaged as a separate shared/API component.
  if has_component "$id" && ! { [ "$id" = kojie-tools-calculator-library ] && [ "$RUN_CALCULATOR" = 1 ]; }; then
    printf '%s\tpending\tverified archive staged only; no host activation or live readiness is claimed\n' "$id" >>"$STAGES_FILE"
  fi
done
for standalone in verified-legal-ai kojie-talent-scout; do
  run=0; [ "$standalone" = verified-legal-ai ] && run="$RUN_VERIFIED_LEGAL"; [ "$standalone" = kojie-talent-scout ] && run="$RUN_TALENT_SCOUT"
  [ "$run" = 1 ] || continue
  standalone_status=failed; standalone_detail="standalone product installer failed"
  standalone_args=("$standalone")
  if [ "$SKIP_START" = 1 ]; then
    standalone_status=pending; standalone_detail="standalone product is not activated because --skip-start was requested; readiness remains NOT_READY"
  elif bash "$REPO_ROOT/scripts/product-packages/install-product-linux.sh" "${standalone_args[@]}"; then
    standalone_status=passed; standalone_detail="immutable loopback product activated; its own /__gp/readiness remains authoritative for configured shared API readiness"
  fi
  printf '%s\t%s\t%s\n' "$standalone" "$standalone_status" "$standalone_detail" >>"$STAGES_FILE"
done
if [ "$RUN_CALCULATOR" = 1 ]; then
  echo "SOVEREIGN_COMPONENT_START:calculator-runtime"
  calculator_status=failed
  calculator_detail="standalone Calculator Runtime installer failed"
  calculator_args=(--mode offline --root "${CALCULATOR_RUNTIME_ROOT:-/opt/calculator-runtime}" --port "${CALCULATOR_PORT:-8787}")
  [ "${CALCULATOR_RUNTIME_MODE:-offline}" = offline ] || die "Sovereign Package offline execution cannot enable Calculator Runtime online mode."
  [ "$SKIP_START" = 1 ] && calculator_args+=(--skip-start)
  if bash "$SCRIPT_DIR/install-calculator-runtime.sh" "${calculator_args[@]}"; then
    if [ "$SKIP_START" = 1 ]; then
      calculator_status=pending
      calculator_detail="standalone native calculator runtime archive verified and candidate-probed; service activation was skipped and readiness remains NOT_READY"
    else
      calculator_status=passed
      calculator_detail="standalone native calculator runtime archive verified, activated, and candidate-probed; inventory backend classification remains unverified"
    fi
  fi
  printf 'calculator-runtime\t%s\t%s\n' "$calculator_status" "$calculator_detail" >>"$STAGES_FILE"
fi
if [ "$RUN_PROJECT_CONTROLS" = 1 ]; then
  echo "SOVEREIGN_COMPONENT_START:project-controls"
  fpe_status=failed
  fpe_detail="standalone Forward Plan Engine installer failed"
  fpe_args=(--root "${FPE_RUNTIME_ROOT:-/opt/forward-plan-engine}" --port "${FPE_PORT:-8790}")
  [ "$SKIP_START" = 1 ] && fpe_args+=(--skip-start)
  # The plan dependency resolver installs Calculator Runtime first. FPE never
  # invokes the Kojie installer: Calculator Runtime is its sole calculator host.
  if bash "$SCRIPT_DIR/install-forward-plan-engine.sh" "${fpe_args[@]}"; then
    if [ "$SKIP_START" = 1 ]; then
      fpe_status=pending
      fpe_detail="FPE archive and static shell candidate verified; activation skipped, therefore NOT_READY"
    else
      fpe_status=passed
      fpe_detail="FPE shell activated; /__gp/readiness remains STAGED until its explicit API dependency is configured and live"
    fi
  fi
  printf 'project-controls\t%s\t%s\n' "$fpe_status" "$fpe_detail" >>"$STAGES_FILE"
fi
if [ "$RUN_KOJIE_TOOLS" = 1 ]; then
  echo "SOVEREIGN_COMPONENT_START:kojie-tools-calculator-library"
  kojie_status=failed
  kojie_detail="dedicated Kojie Tools Calculator Library installation failed"
  kojie_args=(--root "${KOJIE_PACKAGE_ROOT:-/opt/kojie-tools-calculator-library}" --port "${KOJIE_PORT:-8092}")
  [ "$SKIP_START" = 1 ] && kojie_args+=(--skip-start)
  if bash "$SCRIPT_DIR/install-kojie-tools-calculator-library.sh" "${kojie_args[@]}"; then
    if [ "$SKIP_START" = 1 ]; then
      kojie_status=pending
      kojie_detail="verified immutable static library staged; service activation skipped and readiness remains NOT_READY"
    else
      kojie_status=passed
      kojie_detail="verified 299-route static library activated on loopback; backend dependency classification remains unverified"
    fi
  fi
  printf 'kojie-tools-calculator-library\t%s\t%s\n' "$kojie_status" "$kojie_detail" >>"$STAGES_FILE"
fi
if [ "$RUN_QUADRADISIC" = 1 ]; then
  echo "SOVEREIGN_COMPONENT_START:quadradisic-governor"
  qgx_status=failed
  qgx_detail="dedicated Quadradisic Governor package installation failed"
  qgx_args=(--root "${QGX_PACKAGE_ROOT:-/opt/quadradisic-governor}" --port "${QGX_PORT:-8091}")
  [ "$SKIP_START" = 1 ] && qgx_args+=(--skip-start)
  [ -z "${QGX_ENV_FILE:-}" ] || qgx_args+=(--env-file "$QGX_ENV_FILE")
  if bash "$SCRIPT_DIR/install-quadradisic-governor.sh" "${qgx_args[@]}"; then
    if [ "$SKIP_START" = 1 ]; then
      qgx_status=pending
      qgx_detail="verified immutable Quadradisic runtime staged; live authenticated database and chain readiness skipped"
    else
      qgx_status=passed
      qgx_detail="dedicated Quadradisic runtime activated with live authenticated audit-key and governance-chain readiness"
    fi
  fi
  printf 'quadradisic-governor\t%s\t%s\n' "$qgx_status" "$qgx_detail" >>"$STAGES_FILE"
fi
if [ "$RUN_BASE" = 1 ]; then
  for id in "${SERVER_COMPONENTS[@]}"; do has_component "$id" && echo "SOVEREIGN_COMPONENT_START:$id"; done
  echo "Running local API package installer"
  base_status=failed
  [ -f "$SCRIPT_DIR/install.sh" ] &&
    GP_STRICT_OFFLINE=1 bash "$SCRIPT_DIR/install.sh" --strict-offline --skip-start &&
    base_status=passed
  # A shared package install is not component activation. Inspect only artifacts
  # already verified above and emit concrete evidence for each bundled route.
  node - "$plan_json" "$INTEGRITY_FILE" "$REPO_ROOT" "$base_status" "$STAGES_FILE" <<'NODE'
const fs=require("fs"),path=require("path");
const [planFile,evidenceFile,root,baseStatus,out]=process.argv.slice(2);
const p=JSON.parse(planFile), evidence=JSON.parse(fs.readFileSync(evidenceFile));
const included=new Set(p.includedComponentIds), rows=[];
const artifacts=id=>evidence.filter(x=>x.componentId===id&&x.status==="passed");
const runtimeFiles=id=>artifacts(id).filter(x=>["api-runtime","api-bootstrap"].includes(x.kind)&&x.path);
const marker=(id,text)=>{
  for(const a of runtimeFiles(id)) {
    try { if(fs.readFileSync(path.resolve(root,a.path),"utf8").includes(text)) return a.path; } catch {}
  }
  return null;
};
const add=(id,checks)=>{
  if(!included.has(id)) return;
  if(baseStatus!=="passed") { rows.push([id,"failed","shared base installer failed; activation checks were not accepted"]); return; }
  const missing=checks.filter(x=>!x.ok), detail=checks.map(x=>`${x.name}=${x.ok?"verified:"+x.value:"missing"}`).join("; ");
  rows.push([id,missing.length?"failed":"passed",detail]);
};
let hit;
// Calculator Runtime is a native package with its own verified installer; it
// is intentionally not evidence for, or activated by, the shared API runtime.
hit=marker("verigate","relay-status");
add("verigate",[{name:"compiled-relay-status-marker",ok:!!hit,value:hit}]);
const govMarker=marker("ai-governance-govrnd","governance-feed");
const govWeb=artifacts("ai-governance-govrnd").find(x=>/^web-/.test(x.kind||""));
add("ai-governance-govrnd",[
  {name:"compiled-governance-feed-marker",ok:!!govMarker,value:govMarker},
  {name:"verified-web-artifact",ok:!!govWeb,value:govWeb&&govWeb.path}
]);
const evidenceEngine=artifacts("evidence-tracking").find(x=>/evidencehubengine/i.test(`${x.kind||""} ${x.path||""}`));
const evidenceMarker=marker("evidence-tracking","install-readiness")||marker("evidence-tracking","evidenceHubEngine");
add("evidence-tracking",[
  {name:"verified-evidenceHubEngine-artifact",ok:!!evidenceEngine,value:evidenceEngine&&evidenceEngine.path},
  {name:"compiled-readiness-registration-marker",ok:!!evidenceMarker,value:evidenceMarker}
]);
const regulatoryMarker=marker("regulatory-intelligence","reg-tracker/status");
add("regulatory-intelligence",[
  {name:"compiled-regulatory-status-marker",ok:!!regulatoryMarker,value:regulatoryMarker}
]);
const siemReadinessMarker=marker("audit-siem-export","log-agg/install-readiness");
const siemExportMarker=marker("audit-siem-export","log-agg/export/oscal");
add("audit-siem-export",[
  {name:"compiled-log-readiness-marker",ok:!!siemReadinessMarker,value:siemReadinessMarker},
  {name:"compiled-siem-export-marker",ok:!!siemExportMarker,value:siemExportMarker}
]);
fs.appendFileSync(out,rows.map(r=>r.join("\t")).join("\n")+(rows.length?"\n":""));
NODE
fi
if [ "$RUN_MEZA" = 1 ]; then
  echo "SOVEREIGN_COMPONENT_START:gp-meza-critical-demo"
  meza_status=failed
  meza_detail="GP-MEZA-01 through GP-MEZA-04 deterministic decision boundaries failed"
  if GP_STRICT_OFFLINE=1 node "$REPO_ROOT/lib/gp-meza-critical-demo/index.mjs" --output "$MEZA_REPORT_FILE"; then
    meza_status=passed
    meza_detail="4/4 GP-MEZA demonstrations produced verified hash-bound local-build receipts; target readiness remains unestablished"
  fi
  printf 'gp-meza-critical-demo\t%s\t%s\n' "$meza_status" "$meza_detail" >>"$STAGES_FILE"
fi
if [ "$RUN_RTOS_PREMIUM" = 1 ]; then
  echo "SOVEREIGN_COMPONENT_START:gp-rtos-pcm-premium"
  rtos_status=failed
  rtos_detail="GP-RTOS + PCM^RTOS premium proof package installation failed"
  if [ "$SKIP_START" = 1 ]; then
    rtos_status=pending
    rtos_detail="verified premium archive staged; POSIX proof execution skipped by operator"
  else
    rtos_archive="$REPO_ROOT/releases/sovereign-components/gp-rtos-pcm-premium-1.0.0-linux.tar.gz"
    rtos_hash="$(node - "$MANIFEST" <<'NODE'
const fs=require("fs"); const m=JSON.parse(fs.readFileSync(process.argv[2]));
const c=m.components.find(x=>x.id==="gp-rtos-pcm-premium");
const a=c?.deliveryIntegrity?.artifacts?.find(x=>x.kind==="gp-rtos-pcm-premium-package");
if(a?.sha256) process.stdout.write(a.sha256);
NODE
)"
    if bash "$SCRIPT_DIR/install-gp-rtos-proof-package.sh" \
      --archive "$rtos_archive" --sha256 "$rtos_hash" \
      --root "${GP_RTOS_PREMIUM_ROOT:-/opt/gp-rtos-proof}" --version 1.0.0 >/dev/null &&
       bash "$SCRIPT_DIR/install-gp-rtos-proof-package.sh" \
         --root "${GP_RTOS_PREMIUM_ROOT:-/opt/gp-rtos-proof}" --verify-install >/dev/null; then
      rtos_status=passed
      rtos_detail="verified premium archive activated with five-payload POSIX proof; target RTOS readiness and certification remain false"
    fi
  fi
  printf 'gp-rtos-pcm-premium\t%s\t%s\n' "$rtos_status" "$rtos_detail" >>"$STAGES_FILE"
fi
if [ "$RUN_CODEBOOKS" = 1 ]; then
  echo "SOVEREIGN_COMPONENT_START:nucleus-codebooks"
  echo "Running Nucleus codebook and local runtime provisioning"
  nucleus_status=failed
  if [ -f "$SCRIPT_DIR/build-codebook.sh" ] &&
     [ -f "$SCRIPT_DIR/provision-governed-nucleus-runtime.sh" ] &&
     GP_STRICT_OFFLINE=1 bash "$SCRIPT_DIR/build-codebook.sh" &&
     GP_STRICT_OFFLINE=1 bash "$SCRIPT_DIR/provision-governed-nucleus-runtime.sh"; then
    nucleus_status=passed
  fi
  printf 'nucleus-codebooks\t%s\tcodebook build and local governed Nucleus provisioning completed\n' "$nucleus_status" >>"$STAGES_FILE"
fi
# SpiderClaw is a native, separately supervised service.  It must never be
# folded into the API blue/green supervisor (nor into LSOA desktop handling).
if has_component spiderclaw; then
  echo "SOVEREIGN_COMPONENT_START:spiderclaw"
  if [ "$(uname -s)" = Linux ]; then
    spider_status=failed
    spider_detail="dedicated standalone SpiderClaw package installation failed"
    spider_port="${SPIDERCLAW_PORT:-8080}"
    # The shared API installer already owns its configured PORT. Keep the
    # distinct native SpiderClaw service on a separate, overridable listener.
    [ "$RUN_BASE" = 0 ] || [ -n "${SPIDERCLAW_PORT:-}" ] || spider_port=18080
    spider_args=(
      --archive "$REPO_ROOT/releases/sovereign-components/spiderclaw-1.0.0-linux.tar.gz"
      --sha256-file "$REPO_ROOT/releases/sovereign-components/spiderclaw-1.0.0-linux.tar.gz.sha256"
      --root "${SOVEREIGN_SPIDERCLAW_PACKAGE_ROOT:-/opt/spiderclaw-package}"
      --port "$spider_port"
      --model "${AI_LOCAL_MODEL:-llama3.2:3b}"
    )
    [ -z "${SPIDERCLAW_ENV_FILE:-}" ] || spider_args+=(--env-file "$SPIDERCLAW_ENV_FILE")
    [ "$SKIP_START" = 0 ] || spider_args+=(--skip-start)
    if bash "$SCRIPT_DIR/install-spiderclaw.sh" "${spider_args[@]}"; then
      if [ "$SKIP_START" = 1 ]; then
        spider_status=pending
        spider_detail="standalone archive verified and activated; service start skipped and readiness remains NOT_READY"
      else
        spider_status=passed
        spider_detail="standalone archive verified and service activation completed; governed installation acceptance remains NOT_READY pending signed action and owner-bound receipt evidence"
      fi
    fi
    printf 'spiderclaw\t%s\t%s\n' "$spider_status" "$spider_detail" >>"$STAGES_FILE"
  else
  SPIDER_CONTROLLER="$REPO_ROOT/scripts/spiderclaw-service/servicectl.sh"
  SPIDER_EXECUTABLE="$(node - "$INTEGRITY_FILE" "$REPO_ROOT" <<'NODE'
const fs=require("fs"),path=require("path"); const [evidenceFile,root]=process.argv.slice(2);
const runtime=JSON.parse(fs.readFileSync(evidenceFile)).find(x=>x.componentId==="spiderclaw"&&x.kind==="native-service-runtime"&&x.status==="passed");
if(runtime?.path) process.stdout.write(path.resolve(root,runtime.path));
NODE
)"
  [ -z "$SPIDER_EXECUTABLE" ] || chmod 755 "$SPIDER_EXECUTABLE"
  SPIDER_SERVICE_ROOT="${SOVEREIGN_SPIDERCLAW_SERVICE_ROOT:-}"
  spider_status=failed
  spider_detail=""
  if [ ! -x "$SPIDER_CONTROLLER" ]; then
    spider_detail="verified native service controller is unavailable"
  elif [ -z "$SPIDER_EXECUTABLE" ] || [ ! -x "$SPIDER_EXECUTABLE" ]; then
    spider_detail="verified target-native SpiderClaw runtime artifact is absent or not executable"
  else
    spider_env=(SPIDERCLAW_EXECUTABLE="$SPIDER_EXECUTABLE" SPIDERCLAW_PORT="${SPIDERCLAW_PORT:-8080}")
    [ -z "$SPIDER_SERVICE_ROOT" ] || spider_env+=(SPIDERCLAW_SERVICE_ROOT="$SPIDER_SERVICE_ROOT")
    if ! env "${spider_env[@]}" bash "$SPIDER_CONTROLLER" install; then
      spider_status=failed
      spider_detail="native service installation command failed"
    elif [ "$SKIP_START" = 1 ]; then
      spider_status=pending
      spider_detail="native service installed; start and live readiness probes skipped by operator"
    else
       if ! env "${spider_env[@]}" bash "$SPIDER_CONTROLLER" start; then
         spider_status=failed
         spider_detail="native service start command failed; live readiness is not established"
       elif spider_live="$(env "${spider_env[@]}" bash "$SPIDER_CONTROLLER" status 2>/dev/null)" &&
         grep -q '"ready":true' <<<"$spider_live"; then
         spider_status=passed
         spider_detail="native service manager reports the service active and live API/Ollama/model probes passed"
       else
         spider_status=failed
         spider_detail="native service is not active or did not pass live API/Ollama/model probes"
       fi
    fi
  fi
  printf 'spiderclaw\t%s\t%s\n' "$spider_status" "$spider_detail" >>"$STAGES_FILE"
  fi
fi
if [ "$RUN_MINT_TELEMETRY" = 1 ]; then
  echo "SOVEREIGN_COMPONENT_START:mint-pi-network-telemetry"
  mint_status=failed
  mint_detail="MINT-Pi telemetry installation failed"
  mint_args=(install)
  if [ "$SKIP_START" = 1 ]; then mint_args+=(--skip-start); fi
  if bash "$SCRIPT_DIR/install-mint-pi-telemetry.sh" "${mint_args[@]}"; then
    if [ "$SKIP_START" = 1 ]; then
      mint_status=pending
      mint_detail="bounded local telemetry service installed but start and live verification were skipped"
    else
      mint_status=passed
      mint_detail="bounded local telemetry service installed and verified without outbound access or network-device changes"
    fi
  fi
  printf 'mint-pi-network-telemetry\t%s\t%s\n' "$mint_status" "$mint_detail" >>"$STAGES_FILE"
fi
if has_component lsoa; then
  echo "SOVEREIGN_COMPONENT_START:lsoa"
  lsoa_status=failed
  lsoa_detail="no safe local desktop installer is mapped for this target"
  if [ "$(uname -s)" = Linux ] && [[ "$(uname -m)" == x86_64 || "$(uname -m)" == aarch64 ]] &&
     bash "$SCRIPT_DIR/install-lsoa-linux.sh" install; then
    lsoa_status=passed
    lsoa_detail="verified Linux $(uname -m) desktop archive installed with a user launcher and desktop startup entry"
  elif [ "$(uname -s)" = Darwin ] && [ "$(uname -m)" = arm64 ] &&
       bash "$SCRIPT_DIR/install-lsoa-macos.sh" install; then
    lsoa_status=passed
    lsoa_detail="verified macOS arm64 desktop archive installed as a user application with a command launcher"
  fi
  printf 'lsoa\t%s\t%s\n' "$lsoa_status" "$lsoa_detail" >>"$STAGES_FILE"
fi
# Networking is opt-in. Discovery runs the existing read-only probe only; this
# package intentionally contains no device/network configurator, so a requested
# configure operation is recorded as refused rather than misreported as applied.
case "$NETWORKING_MODE" in
  none) printf 'networking\tpassed\tno network discovery or configuration requested\n' >>"$STAGES_FILE" ;;
  discovery)
    network_probe="$SCRIPT_DIR/configure-network-demo.sh"
    if [ -x "$network_probe" ] && bash "$network_probe" --quiet >/dev/null 2>&1; then
      printf 'networking\tpassed\tread-only local network discovery completed; no device configuration was applied\n' >>"$STAGES_FILE"
    else
      printf 'networking\tfailed\tread-only local network discovery did not complete; no device configuration was applied\n' >>"$STAGES_FILE"
    fi
    ;;
  configure)
    printf 'networking\tfailed\tconfiguration for named target %s was approved and rollback acknowledged, but this native-service package has no network-device configurator; no changes were applied\n' "$NETWORK_TARGET" >>"$STAGES_FILE"
    ;;
esac
for id in $(node -e 'JSON.parse(process.argv[1]).includedComponentIds.forEach(x=>console.log(x))' "$plan_json"); do
  grep -q "^${id}" "$STAGES_FILE" 2>/dev/null || printf '%s\tpending\tno safe local installer is mapped; operator action required\n' "$id" >>"$STAGES_FILE"
done

LOCAL_API_PORT="${PORT:-}"
if ! [[ "$LOCAL_API_PORT" =~ ^[0-9]+$ ]]; then
  LOCAL_API_PORT="$(grep '^PORT=' "$REPO_ROOT/.env.offline" 2>/dev/null | head -1 | sed 's/^PORT=//' | tr -d '"' || true)"
fi
[[ "$LOCAL_API_PORT" =~ ^[0-9]+$ ]] || LOCAL_API_PORT=8080
start_pid=""
start_ready=0
ACTIVATION_FILE="$(mktemp "$CONFIG_DIR/.sovereign-activation.XXXXXX.json")"
RUNTIME_RUN_ID="${SOVEREIGN_RUN_ID:-spr_$(date +%s)_$$}"
RUNTIME_RELEASE_ID="${SOVEREIGN_RELEASE_ID:-spr_$(node -e 'const c=require("crypto");process.stdout.write(c.createHash("sha256").update(process.argv[1]).digest("hex").slice(0,32))' "$plan_json")}"
if [ "$SKIP_START" = 1 ]; then
  node - "$ACTIVATION_FILE" "$RUNTIME_RUN_ID" "$RUNTIME_RELEASE_ID" <<'NODE'
const fs=require("fs"); const [out,runId,releaseId]=process.argv.slice(2);
fs.writeFileSync(out,JSON.stringify({schema:"gp.sovereign-runtime-activation.v1",state:"pending",runId,releaseId,rollback:{outcome:"not_attempted",detail:"Activation skipped by operator."},activePort:null,ports:null},null,2));
NODE
  printf 'runtime-start\tpending\tsupervisor activation and all runtime probes skipped by operator\t\n' >>"$STAGES_FILE"
elif [ "$RUN_BASE" != 1 ] && [ "$RUN_CODEBOOKS" != 1 ]; then
  node - "$ACTIVATION_FILE" "$RUNTIME_RUN_ID" "$RUNTIME_RELEASE_ID" <<'NODE'
const fs=require("fs"); const [out,runId,releaseId]=process.argv.slice(2);
fs.writeFileSync(out,JSON.stringify({schema:"gp.sovereign-runtime-activation.v1",state:"not_applicable",runId,releaseId,rollback:{outcome:"not_applicable",detail:"Selected components do not use the shared runtime."},activePort:null,ports:null},null,2));
NODE
  printf 'runtime-start\tpassed\tshared runtime activation is not applicable to the separately packaged desktop component\t\n' >>"$STAGES_FILE"
else
  echo "Activating candidate runtime through the blue/green supervisor"
  if [ -f "$SCRIPT_DIR/sovereign-runtime-supervisor.sh" ]; then
    component_csv="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).includedComponentIds.filter(x=>!["spiderclaw","mint-pi-network-telemetry","gp-rtos-pcm-premium","lsoa","kojie-tools-calculator-library","verified-legal-ai","kojie-talent-scout","mint-home-networking-appliance","mint-industrial-network-gateway","gp-rtos-posix-proof-runtime"].includes(x)).join(","))' "$plan_json")"
    if GP_STRICT_OFFLINE=1 bash "$SCRIPT_DIR/sovereign-runtime-supervisor.sh" activate \
      --run-id "$RUNTIME_RUN_ID" --release-id "$RUNTIME_RELEASE_ID" \
      --control-port "$LOCAL_API_PORT" --result "$ACTIVATION_FILE" --components "$component_csv"; then
      start_ready=1
      LOCAL_API_PORT="$(node -e 'const x=require(process.argv[1]);process.stdout.write(String(x.activePort||""))' "$ACTIVATION_FILE")"
      start_pid="$(node -e 'const x=require(process.argv[1]);process.stdout.write(String(x.supervisorPid||""))' "$ACTIVATION_FILE")"
    fi
  fi
  if [ "$start_ready" = 1 ]; then
    printf 'runtime-start\tpassed\tcandidate proved the requested full-load identity before atomic cutover\t%s\n' "$start_pid" >>"$STAGES_FILE"
  else
    printf 'runtime-start\tfailed\tcandidate activation failed; supervisor preserved the previous runtime when present\t%s\n' "$start_pid" >>"$STAGES_FILE"
  fi
fi

PROBES_FILE="$(mktemp "$CONFIG_DIR/.sovereign-probes.XXXXXX.json")"
node - "$MANIFEST" "$plan_json" "$PROBES_FILE" "$SKIP_START" "$LOCAL_API_PORT" "$ACTIVATION_FILE" <<'NODE'
const fs=require("fs"), cp=require("child_process");
const [manifestFile,planFile,out,skipped,apiPort,activationFile]=process.argv.slice(2), m=JSON.parse(fs.readFileSync(manifestFile)), p=JSON.parse(planFile);
const activation=JSON.parse(fs.readFileSync(activationFile));
let authToken=process.env.SOVEREIGN_PROBE_AUTH_TOKEN||"";
if(!authToken && process.env.SOVEREIGN_PROBE_AUTH_TOKEN_FILE) {
  try { authToken=fs.readFileSync(process.env.SOVEREIGN_PROBE_AUTH_TOKEN_FILE,"utf8").trim(); } catch {}
}
const included=new Set(p.includedComponentIds), probes=[];
for(const c of m.components||[]) if(included.has(c.id)) for(const probe of c.readinessProbes||[]) {
  if(probe.platform && probe.platform!==p.platformId) continue;
  if(probe.architecture && probe.architecture!==p.architectureId) continue;
  let ok=false, detail="unknown probe";
  try {
    if(probe.type==="command" && probe.command==="node lib/gp-meza-critical-demo/index.mjs --verify-self") {
      cp.execFileSync(process.execPath,["lib/gp-meza-critical-demo/index.mjs","--verify-self"],{cwd:process.env.SOVEREIGN_REPO_ROOT||process.cwd(),stdio:"ignore",timeout:5000});
      ok=true; detail="approved deterministic GP-MEZA self-verification exited 0";
    }
    else if(skipped==="1") detail="probe pending: start/probes skipped";
    else if(probe.authRequired===true && !authToken) detail="probe pending: approved local authentication token unavailable";
     else if(probe.type==="command" && typeof probe.command==="string" &&
         /^(nucleus-codebook|lsoa-agent|bash scripts\/offline\/install-lsoa-(linux|macos)\.sh --verify-install|bash scripts\/offline\/install-mint-pi-telemetry\.sh --verify-install|bash scripts\/offline\/install-gp-rtos-proof-package\.sh --verify-install)(\s|$)/.test(probe.command) &&
        /^[a-zA-Z0-9_.:/= -]+$/.test(probe.command)) {
      cp.execSync(probe.command,{cwd:process.env.SOVEREIGN_REPO_ROOT||process.cwd(),stdio:"ignore",timeout:5000,shell:"/bin/bash"}); ok=true; detail="approved local command exited 0";
    }
    else if(probe.type==="http") {
      let target=null;
      if(typeof probe.path==="string" && /^\/[^/]/.test(probe.path)) target=`http://localhost:${apiPort}${probe.path}`;
      else if(typeof probe.url==="string") {
        const u=new URL(probe.url), local=["localhost","127.0.0.1","::1"].includes(u.hostname);
        if(local && activation.ports && u.port==="7340") u.port=String(activation.ports.nucleusEncoder);
        if(local && activation.ports && u.port==="7341") u.port=String(activation.ports.nucleusDecoder);
        if(local && !u.username && !u.password && ["http:","https:"].includes(u.protocol)) target=u.toString();
      }
      const expected=Number(probe.expectedStatus);
      if(!target) detail="HTTP probe rejected: only relative API paths or explicit localhost URLs are allowed";
      else if(!Number.isInteger(expected)||expected<100||expected>599) detail="HTTP probe rejected: invalid expectedStatus";
      else {
        const args=["-sS","-o","/dev/null","-w","%{http_code}","--connect-timeout","1","--max-time","3"];
        if(probe.authRequired===true) args.push("-H",`Authorization: Bearer ${authToken}`);
        args.push(target);
        const actual=Number(cp.execFileSync("curl",args,{encoding:"utf8"}).trim());
        ok=actual===expected; detail=ok?`local HTTP status ${actual} matched`:`local HTTP status ${actual} did not match expected ${expected}`;
      }
    } else detail="unsupported or unavailable probe";
  } catch { detail=probe.type==="command" ? "command unavailable or failed" : "local HTTP probe failed"; }
  // HTTP probes exercise the active local service. GP-MEZA's self-verifier is
  // an explicit local execution check. Installation-only desktop verification
  // is retained as evidence, but is not represented as live service evidence.
  const live=probe.type==="http"||c.id==="gp-meza-critical-demo";
  probes.push({componentId:c.id,type:probe.type||"unknown",probe,ready:ok,live,detail});
}
probes.unshift({componentId:"runtime-activation",type:"supervisor-identity",ready:["ready","not_applicable"].includes(activation.state),live:true,
  runId:activation.runId,releaseId:activation.releaseId,
  detail:activation.state==="ready"?"Supervisor proved the requested run/release identity before cutover.":`Supervisor activation state: ${activation.state}`});
fs.writeFileSync(out,JSON.stringify(probes));
NODE
node --input-type=module - "$RECEIPT" "$plan_json" "$MANIFEST" "$STAGES_FILE" "$PROBES_FILE" "$INTEGRITY_FILE" "$ACTIVATION_FILE" "$MEZA_REPORT_FILE" "$REPO_ROOT/lib/gp-meza-critical-demo/index.mjs" <<'NODE'
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
const [out,planFile,manifest,stagesFile,probesFile,evidenceFile,activationFile,mezaFile,mezaModule]=process.argv.slice(2);
const p=JSON.parse(planFile), sha=(f)=>"sha256:"+crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const stages=fs.readFileSync(stagesFile,"utf8").trim().split("\n").filter(Boolean).map(x=>{const [id,status,detail,pid]=x.split("\t");return{id,status,detail,pid:pid?Number(pid):null};});
const probes=JSON.parse(fs.readFileSync(probesFile)), activation=JSON.parse(fs.readFileSync(activationFile));
const meza=fs.existsSync(mezaFile)&&fs.statSync(mezaFile).size?JSON.parse(fs.readFileSync(mezaFile,"utf8")):null;
const mezaRequired=p.includedComponentIds.includes("gp-meza-critical-demo");
const verifyReport=mezaRequired
  ? (await import(pathToFileURL(path.resolve(mezaModule)).href)).verifyReport
  : ()=>false;
const expected=new Map([["GP-MEZA-01","EXECUTABLE"],["GP-MEZA-02","ACCEPTED"],["GP-MEZA-03","AGREED"],["GP-MEZA-04","COMPOSED"]]);
const mezaReady=!mezaRequired||(meza?.passed===true&&verifyReport(meza)&&Array.isArray(meza.receipts)&&meza.receipts.length===expected.size&&meza.receipts.every(x=>expected.get(x.candidateId)===x.decision));
const included=[...new Set(p.includedComponentIds.filter(x=>typeof x==="string"&&x.length))];
const spiderclawIncluded=included.includes("spiderclaw");
const governedAcceptanceReady=!spiderclawIncluded;
const componentLiveReady=included.length>0&&included.every(componentId=>
  probes.some(probe=>probe.componentId===componentId&&probe.ready===true&&probe.live===true));
const ready=stages.every(x=>x.status==="passed")&&componentLiveReady&&["ready","not_applicable"].includes(activation.state)&&mezaReady&&governedAcceptanceReady;
const r={schema:"sovereign-installation-receipt-v1",manifestVersion:p.manifestVersion,packageId:p.packageId,version:p.version,mode:"offline",
  runId:activation.runId,runtimeReleaseId:activation.releaseId,activation,gpMezaCriticalDemonstration:meza,
  governedAcceptance:spiderclawIncluded
    ? {required:true,status:"NOT_READY",governedAction:"NOT_READY: installation did not execute a signed operator-authorized action",ownerBoundReceiptRelay:"NOT_READY: no owner-bound receipt relay acknowledgement was verified"}
    : {required:false,status:"NOT_REQUIRED"},
 includedComponentIds:p.includedComponentIds,regulationPacks:p.regulationPacks,networking:{mode:process.env.SOVEREIGN_NETWORKING_MODE||"none",target:process.env.SOVEREIGN_NETWORK_TARGET||null,operatorApproval:process.env.SOVEREIGN_NETWORK_OPERATOR_APPROVAL==="1",rollbackAcknowledgment:process.env.SOVEREIGN_NETWORK_ROLLBACK_ACKNOWLEDGMENT==="1",deviceChangesApplied:false},networkDeviceChanges:false,secretValuesStored:false,
 stages,readinessProbes:probes,integrity:{manifestSha256:sha(manifest),artifacts:JSON.parse(fs.readFileSync(evidenceFile)),receiptConfigTemplateSha256:fs.existsSync(path.join(path.dirname(out),"sovereign-package.env.template"))?sha(path.join(path.dirname(out),"sovereign-package.env.template")):null,verified:true},
  signed:false,signatureReason:"No real package receipt signature was provided.",state:ready?"READY":"NOT_READY",
    reason:ready?"Every selected component has distinct successful live local evidence.":spiderclawIncluded&&!governedAcceptanceReady?"SpiderClaw local runtime evidence is not a signed governed action or owner-bound receipt relay acknowledgement; governed installation acceptance remains NOT_READY.":"One or more selected components lacks successful live component-specific evidence, or a stage failed."};
fs.writeFileSync(out,JSON.stringify(r,null,2)+"\n",{mode:0o600});
NODE
rm -f "$INTEGRITY_FILE"
rm -f "$ACTIVATION_FILE"
echo "Installation receipt: $RECEIPT"