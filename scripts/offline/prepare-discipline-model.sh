#!/usr/bin/env bash
# Prepare an approved local model for one bounded Guardian Posse discipline.
# Context mode creates an Ollama Modelfile-derived model; it does not change
# weights. LoRA mode delegates to the Apple Silicon MLX workflow and never
# falls back to context customization.

set -euo pipefail
umask 077

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MANIFEST="${REPO_ROOT}/artifacts/api-server/src/data/sovereign-package-manifest.json"

PREPARATION_ID=""
DISCIPLINE=""
MODEL_ID=""
MODEL=""
MODE=""
TRAINING_MODE=""
MODEL_PATH=""
MODEL_SHA256=""
OUTPUT=""
PLAN_TICKET=""
PLAN_TICKET_FILE=""
PLAN_TICKET_STDIN=false
RECEIPT_SIGNING_KEY=""
LORA_DATA=""
CORPUS_METADATA=""
EVALUATION_METADATA=""
EXPECTED_CORPUS_SHA256=""
CORPUS_METADATA_SHA256=""
EVALUATION_METADATA_SHA256=""
ACTUAL_CORPUS_SHA256=""
ADAPTER_OUTPUT_SHA256=""
REGULATION_PACKS=()
GUIDANCE_IDS=()

fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }
hash_path() {
  node - "$1" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const root=path.resolve(process.argv[2]);
const hash=crypto.createHash("sha256");
if(fs.lstatSync(root).isFile()){
  const fd=fs.openSync(root,"r"), b=Buffer.allocUnsafe(1024*1024); try { let n; while((n=fs.readSync(fd,b,0,b.length,null))>0) hash.update(b.subarray(0,n)); } finally { fs.closeSync(fd); }
  process.stdout.write(hash.digest("hex"));
  process.exit(0);
}
const walk=(p)=>{
  const stat=fs.lstatSync(p);
  if(stat.isSymbolicLink()) throw new Error(`symbolic link is not permitted in model asset: ${p}`);
  if(stat.isDirectory()){
    for(const name of fs.readdirSync(p).sort()) walk(path.join(p,name));
    return;
  }
  const rel=path.relative(root,p)||path.basename(p);
  hash.update(`${rel}\0${stat.size}\0`);
  const fd=fs.openSync(p,"r"), b=Buffer.allocUnsafe(1024*1024); try { let n; while((n=fs.readSync(fd,b,0,b.length,null))>0) hash.update(b.subarray(0,n)); } finally { fs.closeSync(fd); }
};
walk(root);
process.stdout.write(hash.digest("hex"));
NODE
}
hash_training_corpus() {
  node - "$1" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const dir=process.argv[2], hash=crypto.createHash("sha256");
for(const name of ["train.jsonl","valid.jsonl"]){
  const file=path.join(dir,name), size=fs.statSync(file).size;
  hash.update(`${name}\0${size}\0`);
  const fd=fs.openSync(file,"r"), b=Buffer.allocUnsafe(1024*1024);
  try { let n; while((n=fs.readSync(fd,b,0,b.length,null))>0) hash.update(b.subarray(0,n)); } finally { fs.closeSync(fd); }
}
process.stdout.write(hash.digest("hex"));
NODE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --preparation-id) PREPARATION_ID="$2"; shift 2 ;;
    --discipline) DISCIPLINE="$2"; shift 2 ;;
    --model-id) MODEL_ID="$2"; shift 2 ;;
    --model) MODEL="$2"; shift 2 ;;
    --mode) MODE="$2"; shift 2 ;;
    --training-mode) TRAINING_MODE="$2"; shift 2 ;;
    --model-path) MODEL_PATH="$2"; shift 2 ;;
    --model-sha256) MODEL_SHA256="$2"; shift 2 ;;
    --regulation-pack) REGULATION_PACKS+=("$2"); shift 2 ;;
    --guidance-id) GUIDANCE_IDS+=("$2"); shift 2 ;;
    --lora-data) LORA_DATA="$2"; shift 2 ;;
    --approved-corpus-metadata) CORPUS_METADATA="$2"; shift 2 ;;
    --evaluation-metadata) EVALUATION_METADATA="$2"; shift 2 ;;
    --expected-corpus-sha256) EXPECTED_CORPUS_SHA256="$2"; shift 2 ;;
    --corpus-metadata-sha256) CORPUS_METADATA_SHA256="$2"; shift 2 ;;
    --evaluation-metadata-sha256) EVALUATION_METADATA_SHA256="$2"; shift 2 ;;
    --output) OUTPUT="$2"; shift 2 ;;
    --plan-ticket) PLAN_TICKET="$2"; shift 2 ;;
    --plan-ticket-file) PLAN_TICKET_FILE="$2"; shift 2 ;;
    --plan-ticket-stdin) PLAN_TICKET_STDIN=true; shift ;;
    --receipt-signing-key) RECEIPT_SIGNING_KEY="$2"; shift 2 ;;
    -h|--help)
      cat <<'HELP'
Usage:
  prepare-discipline-model.sh --preparation-id ID --discipline ID --model-id ID \
    --model REF --mode online|offline --training-mode context|lora \
    --regulation-pack ID [--regulation-pack ID] --output receipt.json

Offline additionally requires --model-path FILE --model-sha256 HEX.
LoRA additionally requires --lora-data DIR --approved-corpus-metadata FILE
and --evaluation-metadata FILE.
The signed ticket may be supplied by --plan-ticket TOKEN, a mode-0600
--plan-ticket-file FILE, or --plan-ticket-stdin (one line via stdin).
HELP
      exit 0
      ;;
    *) fail "Unknown argument: $1" ;;
  esac
done

if [[ "$PLAN_TICKET_STDIN" == true ]]; then
  [[ -z "$PLAN_TICKET" && -z "$PLAN_TICKET_FILE" ]] || fail "choose only one plan ticket input"
  IFS= read -r PLAN_TICKET || fail "plan ticket stdin is missing"
elif [[ -n "$PLAN_TICKET_FILE" ]]; then
  [[ -f "$PLAN_TICKET_FILE" && ! -L "$PLAN_TICKET_FILE" ]] || fail "plan ticket file is missing or is a symlink"
  if [[ "$(uname -s)" == "Darwin" ]]; then TICKET_MODE="$(stat -f '%Lp' "$PLAN_TICKET_FILE")"
  else TICKET_MODE="$(stat -c '%a' "$PLAN_TICKET_FILE")"; fi
  [[ "$TICKET_MODE" == "600" ]] || fail "plan ticket file must be mode 0600"
  PLAN_TICKET="$(cat "$PLAN_TICKET_FILE")"
fi

[[ -n "$PREPARATION_ID" && -n "$DISCIPLINE" && -n "$MODEL" && -n "$MODE" && -n "$TRAINING_MODE" && -n "$OUTPUT" && -n "$PLAN_TICKET" && -n "$RECEIPT_SIGNING_KEY" ]] ||
  fail "preparation-id, discipline, model, mode, training-mode, plan-ticket, receipt-signing-key, and output are required"
[[ "$MODE" == "online" || "$MODE" == "offline" ]] || fail "mode must be online or offline"
[[ "$TRAINING_MODE" == "context" || "$TRAINING_MODE" == "lora" ]] || fail "training-mode must be context or lora"
[[ "$TRAINING_MODE" != "lora" || "$MODE" == "offline" ]] || fail "actual LoRA requires verified local assets on the approved MLX target"
[[ ${#REGULATION_PACKS[@]} -gt 0 ]] || fail "At least one regulation-pack is required"
[[ ${#GUIDANCE_IDS[@]} -gt 0 ]] || fail "At least one guidance-id is required"
have node || fail "node is required to validate the approved catalog and write the receipt"
[[ "$TRAINING_MODE" != "context" ]] || have ollama || fail "ollama is required for context/Modelfile customization"

CATALOG_RESULT="$(
  node - "$MANIFEST" "$DISCIPLINE" "$MODEL" "$(IFS=,; echo "${REGULATION_PACKS[*]}")" "$(IFS=,; echo "${GUIDANCE_IDS[*]}")" <<'NODE'
const fs = require("fs");
const [manifestPath, disciplineId, modelRef, packCsv, guidanceCsv] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const packs = packCsv.split(",").filter(Boolean);
const guidanceIds = guidanceCsv.split(",").filter(Boolean);
const discipline = manifest.disciplines.find((item) => item.id === disciplineId);
const model = manifest.models.find((item) => item.modelRef === modelRef && item.allowlisted === true);
if (!discipline) throw new Error("discipline is not in the approved catalog");
if (!model) throw new Error("model reference is not in the approved catalog");
if (packs.some((id) => !discipline.regulationPackIds.includes(id))) {
  throw new Error("one or more regulation packs are outside the selected discipline");
}
if (guidanceIds.some((id) => !discipline.guidance.some((item) => item.id === id))) {
  throw new Error("one or more guidance sources are outside the selected discipline");
}
process.stdout.write(`${model.id}\n${manifest.manifestVersion}\n`);
NODE
)" || fail "Catalog validation failed"

if [[ -z "$MODEL_ID" ]]; then MODEL_ID="$(printf '%s\n' "$CATALOG_RESULT" | sed -n '1p')"; fi
CATALOG_MODEL_ID="$(printf '%s\n' "$CATALOG_RESULT" | sed -n '1p')"
MANIFEST_VERSION="$(printf '%s\n' "$CATALOG_RESULT" | sed -n '2p')"
[[ "$MODEL_ID" == "$CATALOG_MODEL_ID" ]] || fail "model-id does not match the approved model reference"

MODEL_SHA_VALUE=""
RUNTIME_DIGEST=""
INTEGRITY_SCOPE=""

if [[ "$MODE" == "offline" ]]; then
  [[ -n "$MODEL_PATH" && -e "$MODEL_PATH" ]] || fail "offline mode requires an existing --model-path file or directory"
  [[ "$MODEL_SHA256" =~ ^[A-Fa-f0-9]{64}$ ]] || fail "offline mode requires a 64-character --model-sha256"
  MODEL_SHA_VALUE="$(hash_path "$MODEL_PATH")"
  [[ "${MODEL_SHA_VALUE,,}" == "${MODEL_SHA256,,}" ]] || fail "model SHA-256 mismatch; refusing unverified bytes"
  INTEGRITY_SCOPE="file-sha256"
  export GP_STRICT_OFFLINE=1
  BASE_MODEL="$MODEL_PATH"
  [[ "$TRAINING_MODE" != "context" || -f "$MODEL_PATH" ]] || fail "offline context mode requires one Ollama-importable model file; directories are supported only for MLX LoRA"
else
  # No URL is accepted. The approved catalog model reference is the only
  # acquisition input, so arbitrary registries cannot be injected.
  ollama pull "$MODEL"
  SHOW_JSON="$(curl -sf --max-time 10 http://127.0.0.1:11434/api/show -d "{\"model\":\"${MODEL}\"}")" ||
    fail "Ollama could not return the local runtime manifest after pull"
  RUNTIME_DIGEST="sha256:$(printf '%s' "$SHOW_JSON" | node -e '
    const crypto=require("crypto"); let data="";
    process.stdin.on("data",c=>data+=c).on("end",()=>{
      const sort=v=>Array.isArray(v)?v.map(sort):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v;
      process.stdout.write(crypto.createHash("sha256").update(JSON.stringify(sort(JSON.parse(data)))).digest("hex"));
    });')"
  INTEGRITY_SCOPE="ollama-runtime-manifest-digest"
  BASE_MODEL="$MODEL"
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT
CONTEXT_FILE="$WORK_DIR/bounded-context.txt"
SCOPE_FILE="$WORK_DIR/source-scope.json"

node - "$MANIFEST" "$REPO_ROOT/scripts/offline/seed-regulations.ts" "$DISCIPLINE" \
  "$(IFS=,; echo "${REGULATION_PACKS[*]}")" "$(IFS=,; echo "${GUIDANCE_IDS[*]}")" \
  "$CONTEXT_FILE" "$SCOPE_FILE" <<'NODE'
const fs=require("fs"),vm=require("vm"),crypto=require("crypto");
const [manifestPath,seedPath,disciplineId,packCsv,guidanceCsv,contextPath,scopePath]=process.argv.slice(2);
const manifest=JSON.parse(fs.readFileSync(manifestPath,"utf8"));
const discipline=manifest.disciplines.find(item=>item.id===disciplineId);
const packIds=packCsv.split(",").filter(Boolean);
const guidanceIds=guidanceCsv.split(",").filter(Boolean);
let source=fs.readFileSync(seedPath,"utf8");
let body=source.slice(source.indexOf("const PACKS ="),source.indexOf("// ── Main seed function"));
body=body.replace(/const CORPUS:\s*\{[\s\S]*?\}\[\]\s*=/,"const CORPUS =");
const box={}; vm.createContext(box);
vm.runInContext(`${body};globalThis.CORPUS_OUT=CORPUS;`,box);
const canonical=v=>Array.isArray(v)?`[${v.map(canonical).join(",")}]`:v&&typeof v==="object"
  ?`{${Object.keys(v).sort().map(k=>`${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`
  :JSON.stringify(v);
const sha=v=>crypto.createHash("sha256").update(v).digest("hex");
const packs=packIds.map(id=>{
  const pack=manifest.regulationPacks.find(item=>item.id===id);
  if(!pack||!pack.contentSha256) throw new Error(`missing manifest corpus digest for ${id}`);
  const entries=box.CORPUS_OUT.filter(entry=>entry.packId===id);
  const actual=sha(canonical(entries));
  if(actual!==pack.contentSha256) throw new Error(`curated corpus drift for ${id}: ${actual} != ${pack.contentSha256}`);
  return {
    id:pack.id,version:pack.version,status:pack.status,source:pack.source,
    metadataSha256:pack.metadataSha256,contentSha256:pack.contentSha256,
    supersession:pack.supersession,entries
  };
});
const sourceScope={
  manifestVersion:manifest.manifestVersion,
  disciplineId:discipline.id,
  guidance:discipline.guidance.filter(item=>guidanceIds.includes(item.id)),
  packs:packs.map(({entries,...pack})=>pack),
  exclusions:discipline.exclusions
};
const sourceScopeDigest=`sha256:${sha(canonical(sourceScope))}`;
const lines=[
  "BOUNDED CURATED REFERENCE CONTEXT — NOT A COMPLETE OR AUTHORITATIVE REGULATORY LIBRARY",
  `Discipline: ${discipline.name} (${discipline.id})`,
  `Manifest: ${manifest.manifestVersion}`,
  `Source-scope digest: ${sourceScopeDigest}`,
  "",
  "EXCLUSIONS:",
  ...discipline.exclusions.map(value=>`- ${value}`),
  "",
  "GUIDANCE IDENTITIES:",
  ...sourceScope.guidance.map(value=>`- ${value.title} | ${value.publisher} | ${value.version} | ${value.status}`),
  "",
  "CURATED EXCERPTS:"
];
for(const pack of packs){
  lines.push(`\n## ${pack.id} v${pack.version} | ${pack.source} | corpus-sha256:${pack.contentSha256}`);
  lines.push(`Supersession warning: ${pack.supersession}`);
  for(const entry of pack.entries){
    lines.push(`\n[${entry.framework} ${entry.section}] ${entry.title}\n${entry.content}`);
  }
}
const context=lines.join("\n")+"\n";
fs.writeFileSync(contextPath,context,{mode:0o600});
fs.writeFileSync(scopePath,JSON.stringify({
  sourceScopeDigest,
  sourcePackContentHashes:Object.fromEntries(packs.map(pack=>[pack.id,pack.contentSha256])),
  contextContentDigest:`sha256:${sha(context)}`
},null,2)+"\n",{mode:0o600});
NODE

SOURCE_SCOPE_DIGEST="$(node -e 'const v=require(process.argv[1]);process.stdout.write(v.sourceScopeDigest)' "$SCOPE_FILE")"
SOURCE_PACK_HASHES="$(node -e 'const v=require(process.argv[1]);process.stdout.write(JSON.stringify(v.sourcePackContentHashes))' "$SCOPE_FILE")"
CONTEXT_CONTENT_DIGEST="$(node -e 'const v=require(process.argv[1]);process.stdout.write(v.contextContentDigest)' "$SCOPE_FILE")"
[[ -f "$RECEIPT_SIGNING_KEY" ]] || fail "target Ed25519 receipt signing key not found"

ADAPTER_IDENTITY=""
if [[ "$TRAINING_MODE" == "context" ]]; then
  # This path is deliberately named customization, never training.
  OFFLINE_MODEL="$BASE_MODEL" bash "${REPO_ROOT}/scripts/offline/finetune-regulations.sh" "--base-model=${BASE_MODEL}" "--context-file=${CONTEXT_FILE}"
  STATE="CUSTOMIZED"
else
  [[ "$(uname -s)" == "Darwin" && "$(uname -m)" == "arm64" ]] ||
    fail "actual LoRA requires Apple Silicon macOS"
  if [[ -f "$BASE_MODEL" ]]; then
    VERIFIED_BASE_MODEL="$WORK_DIR/verified-base-model"
    cp "$BASE_MODEL" "$VERIFIED_BASE_MODEL"
    chmod 400 "$VERIFIED_BASE_MODEL"
  else
    VERIFIED_BASE_MODEL="$WORK_DIR/verified-base-model"
    mkdir -p "$VERIFIED_BASE_MODEL"
    cp -R "$BASE_MODEL"/. "$VERIFIED_BASE_MODEL"/
    find "$VERIFIED_BASE_MODEL" -type d -exec chmod 500 {} +
    find "$VERIFIED_BASE_MODEL" -type f -exec chmod 400 {} +
  fi
  [[ "$(hash_path "$VERIFIED_BASE_MODEL")" == "$MODEL_SHA_VALUE" ]] ||
    fail "staged base-model digest does not match the verified source asset"
  BASE_MODEL="$VERIFIED_BASE_MODEL"
  [[ -d "$LORA_DATA" && -f "$LORA_DATA/train.jsonl" && -f "$LORA_DATA/valid.jsonl" ]] ||
    fail "LoRA requires approved train.jsonl and valid.jsonl files"
  [[ -f "$CORPUS_METADATA" && -f "$EVALUATION_METADATA" ]] ||
    fail "LoRA requires corpus approval and passing evaluation metadata files"
  [[ "$EXPECTED_CORPUS_SHA256" =~ ^[A-Fa-f0-9]{64}$ && "$CORPUS_METADATA_SHA256" =~ ^[A-Fa-f0-9]{64}$ && "$EVALUATION_METADATA_SHA256" =~ ^[A-Fa-f0-9]{64}$ ]] ||
    fail "LoRA requires expected corpus, corpus-metadata, and evaluation-metadata SHA-256 values"
  [[ "$(hash_path "$CORPUS_METADATA")" == "${CORPUS_METADATA_SHA256,,}" ]] ||
    fail "approved corpus metadata file SHA-256 mismatch"
  [[ "$(hash_path "$EVALUATION_METADATA")" == "${EVALUATION_METADATA_SHA256,,}" ]] ||
    fail "evaluation metadata file SHA-256 mismatch"
  VERIFIED_LORA_DATA="$WORK_DIR/verified-lora-data"
  mkdir -p "$VERIFIED_LORA_DATA"
  cp "$LORA_DATA/train.jsonl" "$VERIFIED_LORA_DATA/train.jsonl"
  cp "$LORA_DATA/valid.jsonl" "$VERIFIED_LORA_DATA/valid.jsonl"
  chmod 400 "$VERIFIED_LORA_DATA/train.jsonl" "$VERIFIED_LORA_DATA/valid.jsonl"
  ACTUAL_CORPUS_SHA256="$(hash_training_corpus "$VERIFIED_LORA_DATA")"
  [[ "$ACTUAL_CORPUS_SHA256" == "${EXPECTED_CORPUS_SHA256,,}" ]] ||
    fail "approved LoRA training corpus SHA-256 mismatch"
  node - "$CORPUS_METADATA" "$EVALUATION_METADATA" "$SOURCE_SCOPE_DIGEST" "$ACTUAL_CORPUS_SHA256" <<'NODE' || fail "approval metadata is not bound to the selected source scope and exact training corpus"
const fs=require("fs");
const [corpusPath,evaluationPath,scopeDigest,corpusDigest]=process.argv.slice(2);
const corpus=JSON.parse(fs.readFileSync(corpusPath,"utf8"));
const evaluation=JSON.parse(fs.readFileSync(evaluationPath,"utf8"));
if(corpus.approved!==true||corpus.sourceScopeDigest!==scopeDigest||corpus.corpusSha256!==corpusDigest||evaluation.passed!==true) process.exit(1);
NODE
  GENERATED_DIR="$VERIFIED_LORA_DATA/adapters/gp-governer-$(date -u +%Y%m%dT%H%M%SZ)-$$"
  bash "${REPO_ROOT}/scripts/offline/mlx-lora-finetune.sh" \
    --model "$BASE_MODEL" --data "$VERIFIED_LORA_DATA" --out "$GENERATED_DIR"
  [[ -d "$GENERATED_DIR" ]] || fail "MLX LoRA completed without an adapter directory"
  GENERATED_IDENTITY="$GENERATED_DIR/adapter-identity.json"
  node - "$GENERATED_IDENTITY" "$MODEL_PATH" "$MODEL_SHA_VALUE" "$SOURCE_SCOPE_DIGEST" "$ACTUAL_CORPUS_SHA256" "$CORPUS_METADATA_SHA256" "$EVALUATION_METADATA_SHA256" <<'NODE'
const fs=require("fs");
const [output,baseModel,baseModelSha256,sourceScopeDigest,trainingCorpusSha256,corpusMetadataSha256,evaluationMetadataSha256]=process.argv.slice(2);
fs.writeFileSync(output,JSON.stringify({
  schema:"gp-lora-adapter-identity-v2",
  baseModel,baseModelSha256,sourceScopeDigest,trainingCorpusSha256,corpusMetadataSha256,evaluationMetadataSha256,
  rollback:{action:"remove adapter deployment and restore the verified base model by digest",baseModel,baseModelSha256}
},null,2)+"\n",{mode:0o600});
NODE
  ADAPTER_OUTPUT_SHA256="$(hash_path "$GENERATED_DIR")"
  mkdir -p "$LORA_DATA/adapters"
  cp -R "$GENERATED_DIR" "$LORA_DATA/adapters/"
  ADAPTER_IDENTITY="$LORA_DATA/adapters/$(basename "$GENERATED_DIR")/adapter-identity.json"
  [[ "$(hash_path "$(dirname "$ADAPTER_IDENTITY")")" == "$ADAPTER_OUTPUT_SHA256" ]] ||
    fail "copied adapter output digest mismatch"
  STATE="TRAINED"
fi

mkdir -p "$(dirname "$OUTPUT")"
node - "$OUTPUT" "$PREPARATION_ID" "$DISCIPLINE" "$MODEL_ID" "$MODE" "$TRAINING_MODE" "$STATE" \
  "$INTEGRITY_SCOPE" "$MODEL_SHA_VALUE" "$RUNTIME_DIGEST" "$SOURCE_SCOPE_DIGEST" "$ADAPTER_IDENTITY" \
  "$SOURCE_PACK_HASHES" "$CONTEXT_CONTENT_DIGEST" "$PLAN_TICKET" "$RECEIPT_SIGNING_KEY" \
  "$ACTUAL_CORPUS_SHA256" "$CORPUS_METADATA_SHA256" "$EVALUATION_METADATA_SHA256" "$ADAPTER_OUTPUT_SHA256" "${REGULATION_PACKS[@]}" <<'NODE'
const fs=require("fs"), crypto=require("crypto");
const [output, preparationId, disciplineId, modelId, mode, trainingMode, state, integrityScope,
  modelSha256, runtimeDigest, sourceScopeDigest, adapterIdentity, sourcePackHashesJson, contextContentDigest, planTicket, signingKeyPath,
  trainingCorpusSha256, corpusMetadataSha256, evaluationMetadataSha256, adapterOutputSha256, ...sourcePackIds] = process.argv.slice(2);
const canonical=v=>Array.isArray(v)?`[${v.map(canonical).join(",")}]`:v&&typeof v==="object"
  ?`{${Object.keys(v).sort().map(k=>`${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`
  :JSON.stringify(v);
const privateKey=crypto.createPrivateKey(fs.readFileSync(signingKeyPath,"utf8"));
if(privateKey.asymmetricKeyType!=="ed25519") throw new Error("receipt signing key must be Ed25519");
const publicDer=crypto.createPublicKey(privateKey).export({type:"spki",format:"der"});
const keyFingerprint=`sha256:${crypto.createHash("sha256").update(publicDer).digest("hex")}`;
const ticketPayload=JSON.parse(Buffer.from(planTicket.split(".")[0],"base64url").toString("utf8"));
if(
  ticketPayload.preparationId!==preparationId
  ||ticketPayload.sourceScopeDigest!==sourceScopeDigest
  ||ticketPayload.receiptKeyFingerprint!==keyFingerprint
  ||(trainingMode==="lora"&&(
    ticketPayload.corpusSha256!==trainingCorpusSha256
    ||ticketPayload.corpusMetadataSha256!==corpusMetadataSha256
    ||ticketPayload.evaluationMetadataSha256!==evaluationMetadataSha256
  ))
){
  throw new Error("receipt signing key or source scope does not match the server-issued plan");
}
const receipt = {
  schema:"gp.sovereign-model-preparation.receipt.v1",
  preparationId, disciplineId, modelId, mode, trainingMode, state,
  sourcePackIds, sourceScopeDigest,
  sourcePackContentHashes:JSON.parse(sourcePackHashesJson),
  ...(trainingMode==="context" ? {contextContentDigest} : {boundedReferenceContextDigest:contextContentDigest}),
  planTicket,
  targetId:ticketPayload.targetId,
  ...(trainingMode==="lora" ? {trainingCorpusSha256,corpusMetadataSha256,evaluationMetadataSha256,adapterOutputSha256} : {}),
  receiptSignature:null,
  integrity:{status:"verified",scope:integrityScope},
  ...(modelSha256 ? {modelSha256} : {}),
  ...(runtimeDigest ? {runtimeDigest} : {}),
  customization: trainingMode==="context"
    ? {kind:"ollama-modelfile",trainedWeights:false,modelRef:"gp-governer"}
    : {kind:"mlx-lora",trainedWeights:true,adapterIdentity},
  gates:{
    hardware:"passed",storage:"passed",runtime:"passed",
    networkMode:mode==="offline"?"offline-mode-enforced":"approved-online-acquisition",
    corpusApproval:trainingMode==="lora"?"passed":"not-required",
    evaluation:trainingMode==="lora"?"passed":"not-required"
  },
  rollback:{
    command:trainingMode==="context"
      ? "ollama rm gp-governer"
      : `Remove the adapter deployment identified by ${adapterIdentity} and restore the approved base model.`,
    tested:false
  },
  completedAt:new Date().toISOString(),
  receiptDigest:null
};
receipt.receiptDigest=`sha256:${crypto.createHash("sha256").update(canonical(receipt)).digest("hex")}`;
receipt.receiptSignature={
  algorithm:"Ed25519",
  keyFingerprint,
  signature:crypto.sign(null,Buffer.from(canonical(receipt)),privateKey).toString("base64")
};
fs.writeFileSync(output,JSON.stringify(receipt,null,2)+"\n",{mode:0o600});
NODE

printf 'Preparation complete: %s\n' "$OUTPUT"