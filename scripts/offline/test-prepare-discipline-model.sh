#!/usr/bin/env bash
# Negative-path contract tests for the discipline model preparation launcher.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$TMP/bin"
cat > "$TMP/bin/ollama" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${MOCK_OLLAMA_LOG:-/dev/null}"
exit 0
MOCK
chmod +x "$TMP/bin/ollama"
cat > "$TMP/bin/uname" <<'MOCK'
#!/usr/bin/env bash
if [[ "${1:-}" == "-s" ]]; then printf 'Darwin\n'; else printf 'arm64\n'; fi
MOCK
chmod +x "$TMP/bin/uname"
cat > "$TMP/bin/python3" <<'MOCK'
#!/usr/bin/env bash
out=""
model=""
while [[ $# -gt 0 ]]; do
  if [[ "$1" == "--adapter-path" ]]; then out="$2"; shift 2
  elif [[ "$1" == "--model" ]]; then model="$2"; shift 2
  else shift
  fi
done
[[ -n "$out" && -n "$model" ]] || exit 1
printf '%s\n' "$model" > "${MOCK_MLX_MODEL_LOG:-/dev/null}"
if [[ -n "${ORIGINAL_MODEL_PATH:-}" ]]; then printf 'mutated-original-after-staging\n' > "$ORIGINAL_MODEL_PATH"; fi
grep -q 'approved-model-fixture' "$model" || exit 2
mkdir -p "$out"
printf 'mock-mlx-adapter-weights\n' > "$out/adapters.safetensors"
MOCK
chmod +x "$TMP/bin/python3"
printf 'approved-model-fixture\n' > "$TMP/model.gguf"
node - "$TMP/receipt-key.pem" "$TMP/key-fingerprint" <<'NODE'
const fs=require("fs"),crypto=require("crypto");
const {privateKey}=crypto.generateKeyPairSync("ed25519");
fs.writeFileSync(process.argv[2],privateKey.export({type:"pkcs8",format:"pem"}),{mode:0o600});
const der=crypto.createPublicKey(privateKey).export({type:"spki",format:"der"});
fs.writeFileSync(process.argv[3],`sha256:${crypto.createHash("sha256").update(der).digest("hex")}`);
NODE

run_expect_failure() {
  local expected="$1"
  shift
  if PATH="$TMP/bin:$PATH" bash "$ROOT/scripts/offline/prepare-discipline-model.sh" "$@" >"$TMP/out" 2>"$TMP/err"; then
    echo "FAIL: command unexpectedly succeeded" >&2
    cat "$TMP/out" "$TMP/err" >&2
    exit 1
  fi
  grep -qi "$expected" "$TMP/err" || {
    echo "FAIL: expected error matching '$expected'" >&2
    cat "$TMP/err" >&2
    exit 1
  }
}

COMMON=(
  --preparation-id smp_shell_test
  --discipline nuclear-project-controls
  --model-id llama3.1-8b
  --model llama3.1:8b
  --plan-ticket test-ticket
  --receipt-signing-key "$TMP/receipt-key.pem"
  --regulation-pack doe-evms
  --guidance-id doe-std-7101
  --output "$TMP/receipt.json"
)

run_expect_failure "SHA-256 mismatch" \
  "${COMMON[@]}" --mode offline --training-mode context \
  --model-path "$TMP/model.gguf" --model-sha256 "$(printf '0%.0s' {1..64})"

run_expect_failure "verified local assets" \
  "${COMMON[@]}" --mode online --training-mode lora

run_expect_failure "Catalog validation failed" \
  --preparation-id smp_shell_test --discipline nuclear-project-controls \
  --model-id unapproved --model unapproved:latest \
  --plan-ticket test-ticket \
  --receipt-signing-key "$TMP/receipt-key.pem" \
  --mode offline --training-mode context --regulation-pack doe-evms \
  --guidance-id doe-std-7101 \
  --model-path "$TMP/model.gguf" --model-sha256 "$(printf '0%.0s' {1..64})" \
  --output "$TMP/receipt.json"

mkdir -p "$TMP/lora"
printf '{"prompt":"a","completion":"b"}\n' > "$TMP/lora/train.jsonl"
printf '{"prompt":"c","completion":"d"}\n' > "$TMP/lora/valid.jsonl"
printf '{"approved":true,"sourceScopeDigest":"invalid","corpusSha256":"invalid"}\n' > "$TMP/corpus.json"
printf '{"passed":true}\n' > "$TMP/evaluation.json"
run_expect_failure "training corpus SHA-256 mismatch" \
  "${COMMON[@]}" --mode offline --training-mode lora \
  --model-path "$TMP/model.gguf" --model-sha256 "$(sha256sum "$TMP/model.gguf" | awk '{print $1}')" \
  --lora-data "$TMP/lora" --approved-corpus-metadata "$TMP/corpus.json" \
  --evaluation-metadata "$TMP/evaluation.json" \
  --expected-corpus-sha256 "$(printf '0%.0s' {1..64})" \
  --corpus-metadata-sha256 "$(sha256sum "$TMP/corpus.json" | awk '{print $1}')" \
  --evaluation-metadata-sha256 "$(sha256sum "$TMP/evaluation.json" | awk '{print $1}')"

SOURCE_SCOPE_DIGEST="$(node - "$ROOT/artifacts/api-server/src/data/sovereign-package-manifest.json" <<'NODE'
const fs=require("fs"),crypto=require("crypto"),m=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const d=m.disciplines.find(v=>v.id==="nuclear-project-controls");
const p=m.regulationPacks.find(v=>v.id==="doe-evms");
const scope={manifestVersion:m.manifestVersion,disciplineId:d.id,guidance:d.guidance.filter(v=>v.id==="doe-std-7101"),packs:[{
 id:p.id,version:p.version,status:p.status,source:p.source,metadataSha256:p.metadataSha256,
 contentSha256:p.contentSha256,supersession:p.supersession
}],exclusions:d.exclusions};
const c=v=>Array.isArray(v)?`[${v.map(c).join(",")}]`:v&&typeof v==="object"?`{${Object.keys(v).sort().map(k=>`${JSON.stringify(k)}:${c(v[k])}`).join(",")}}`:JSON.stringify(v);
process.stdout.write(`sha256:${crypto.createHash("sha256").update(c(scope)).digest("hex")}`);
NODE
)"
CORPUS_DIGEST="$(node - "$TMP/lora" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto"),h=crypto.createHash("sha256");
for(const n of ["train.jsonl","valid.jsonl"]){const b=fs.readFileSync(path.join(process.argv[2],n));h.update(`${n}\0${b.length}\0`);h.update(b)}
process.stdout.write(h.digest("hex"));
NODE
)"
printf '{"approved":true,"sourceScopeDigest":"%s","corpusSha256":"%s"}\n' "$SOURCE_SCOPE_DIGEST" "$CORPUS_DIGEST" > "$TMP/corpus-valid.json"
printf '{"passed":true,"reportId":"eval-shell"}\n' > "$TMP/evaluation-valid.json"
CORPUS_META_SHA="$(sha256sum "$TMP/corpus-valid.json" | awk '{print $1}')"
EVAL_META_SHA="$(sha256sum "$TMP/evaluation-valid.json" | awk '{print $1}')"
PLAN_TICKET="$(node - "$SOURCE_SCOPE_DIGEST" "$CORPUS_DIGEST" "$CORPUS_META_SHA" "$EVAL_META_SHA" "$(cat "$TMP/key-fingerprint")" <<'NODE'
const payload={preparationId:"smp_shell_success",sourceScopeDigest:process.argv[2],corpusSha256:process.argv[3],
 corpusMetadataSha256:process.argv[4],evaluationMetadataSha256:process.argv[5],receiptKeyFingerprint:process.argv[6],targetId:"smt_shell_target"};
process.stdout.write(`${Buffer.from(JSON.stringify(payload)).toString("base64url")}.test-signature`);
NODE
)"
: > "$TMP/ollama.log"
: > "$TMP/mlx-model.log"
PATH="$TMP/bin:$PATH" MOCK_OLLAMA_LOG="$TMP/ollama.log" MOCK_MLX_MODEL_LOG="$TMP/mlx-model.log" ORIGINAL_MODEL_PATH="$TMP/model.gguf" \
  bash "$ROOT/scripts/offline/prepare-discipline-model.sh" \
  --preparation-id smp_shell_success --discipline nuclear-project-controls \
  --model-id llama3.1-8b --model llama3.1:8b --mode offline --training-mode lora \
  --plan-ticket "$PLAN_TICKET" --receipt-signing-key "$TMP/receipt-key.pem" \
  --regulation-pack doe-evms --guidance-id doe-std-7101 \
  --model-path "$TMP/model.gguf" --model-sha256 "$(sha256sum "$TMP/model.gguf" | awk '{print $1}')" \
  --lora-data "$TMP/lora" --approved-corpus-metadata "$TMP/corpus-valid.json" \
  --evaluation-metadata "$TMP/evaluation-valid.json" --expected-corpus-sha256 "$CORPUS_DIGEST" \
  --corpus-metadata-sha256 "$CORPUS_META_SHA" --evaluation-metadata-sha256 "$EVAL_META_SHA" \
  --output "$TMP/success-receipt.json"
[[ ! -s "$TMP/ollama.log" ]] || { echo "FAIL: LoRA path invoked Ollama" >&2; exit 1; }
grep -q '/verified-base-model$' "$TMP/mlx-model.log" || { echo "FAIL: MLX did not receive the staged base-model path" >&2; exit 1; }
grep -q 'mutated-original-after-staging' "$TMP/model.gguf" || { echo "FAIL: original model mutation probe did not run" >&2; exit 1; }
node - "$TMP/success-receipt.json" <<'NODE'
const fs=require("fs"),r=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
if(r.state!=="TRAINED"||!/^[a-f0-9]{64}$/.test(r.adapterOutputSha256)||r.targetId!=="smt_shell_target") process.exit(1);
NODE

echo "discipline model preparation negative-path checks: PASS"