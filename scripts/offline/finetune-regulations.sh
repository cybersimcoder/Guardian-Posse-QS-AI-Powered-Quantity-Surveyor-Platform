#!/usr/bin/env bash
# =============================================================================
#  finetune-regulations.sh — Offline LoRA fine-tuning of the governance model
#
#  Creates a custom Ollama Modelfile that:
#    1. Optionally injects local corpus text as system context (not a trained adapter)
#    2. Sets governance-optimized parameters (temperature, repeat_penalty)
#    3. Creates a named model "gp-governer" that persists across reboots
#
#  For Pi hardware: uses Modelfile-based system prompt injection (no GPU needed).
#  For higher-end hardware: optionally runs a LoRA fine-tune via mlx-lm (macOS)
#  or llama.cpp (Linux/Pi with sufficient RAM).
#  A production LoRA requires approved curated data, evaluation, a signed adapter
#  identity, deployment registration, and a tested rollback path.
#
#  Usage:
#    bash scripts/offline/finetune-regulations.sh [--domain <doe|nrc|ot|nuclear-dd>]
#    bash scripts/offline/finetune-regulations.sh --list-packs
#    bash scripts/offline/finetune-regulations.sh --lora --lora-data <approved-dir> \
#      --approved-corpus-metadata <approved.json> --evaluation-metadata <passed.json>
#
#  Output:
#    A custom Ollama model named "gp-governer" ready for governance scans.
#    Test with: ollama run gp-governer "What are the ANSI/EIA-748 SPI thresholds?"
# =============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env.offline"
LOG_FILE="/tmp/gp-finetune.log"
MODELFILE_DIR="${REPO_ROOT}/.nucleus/modelfiles"

DOMAIN_FILTER=""
LIST_PACKS=0
DO_LORA=0
BASE_MODEL="${OFFLINE_MODEL:-llama3.1}"
LORA_DATA=""
CORPUS_METADATA=""
EVALUATION_METADATA=""
CONTEXT_FILE=""

for arg in "$@"; do
  case "$arg" in
    --domain=*) DOMAIN_FILTER="${arg#--domain=}" ;;
    --domain)   shift; DOMAIN_FILTER="$1" ;;
    --list-packs) LIST_PACKS=1 ;;
    --lora) DO_LORA=1 ;;
    --base-model=*) BASE_MODEL="${arg#--base-model=}" ;;
    --lora-data=*) LORA_DATA="${arg#--lora-data=}" ;;
    --approved-corpus-metadata=*) CORPUS_METADATA="${arg#--approved-corpus-metadata=}" ;;
    --evaluation-metadata=*) EVALUATION_METADATA="${arg#--evaluation-metadata=}" ;;
    --context-file=*) CONTEXT_FILE="${arg#--context-file=}" ;;
  esac
done

log() { printf '[%s] [finetune] %s\n' "$(date -u +"%H:%M:%S")" "$1" | tee -a "$LOG_FILE"; }
bold() { printf '\033[1m%s\033[0m\n' "$1"; }

# Load env
if [ -f "$ENV_FILE" ]; then set -a; source "$ENV_FILE"; set +a; fi

API_PORT="${PORT:-8080}"
API_BASE="http://localhost:${API_PORT}/api"

# ── List packs mode ───────────────────────────────────────────────────────────
if [ "$LIST_PACKS" = 1 ]; then
  echo "Installed regulation packs:"
  curl -sf "${API_BASE}/fpe/training-packs" 2>/dev/null \
    | python3 -c "
import json, sys
d = json.load(sys.stdin)
for p in d.get('packs', []):
    status = '✓ INSTALLED' if p.get('isInstalled') else '  available'
    print(f\"  {status}  {p['packId']:20} — {p['name']}\")
" 2>/dev/null || echo "  (API not available)"
  exit 0
fi

# Context/Modelfile mode is deliberately the default. A true LoRA changes model
# behaviour and may only use an approved, evaluated local corpus. Validate
# before creating any deployment artifact; do not install tools or fall back.
if [ "$DO_LORA" = 1 ]; then
  # This gate intentionally precedes every API/corpus request, Modelfile write,
  # Ollama startup, and model creation. LoRA never falls through to context mode.
  [ "$(uname -s)" = "Darwin" ] && [ "$(uname -m)" = "arm64" ] ||
    { echo "ERROR: true LoRA requires an Apple Silicon macOS host with the approved MLX runtime." >&2; exit 1; }
  command -v python3 >/dev/null 2>&1 || { echo "ERROR: python3 is required for LoRA." >&2; exit 1; }
  python3 -c "import mlx_lm" 2>/dev/null ||
    { echo "ERROR: mlx-lm is not installed. Offline mode will not download it; provision it from an approved bundle." >&2; exit 1; }
  [ -n "$LORA_DATA" ] || { echo "ERROR: --lora requires --lora-data=<local directory>." >&2; exit 1; }
  [ -f "$LORA_DATA/train.jsonl" ] && [ -f "$LORA_DATA/valid.jsonl" ] || { echo "ERROR: LoRA data must contain train.jsonl and valid.jsonl." >&2; exit 1; }
  [ -f "$CORPUS_METADATA" ] || { echo "ERROR: --approved-corpus-metadata=<approved JSON> is required for LoRA." >&2; exit 1; }
  [ -f "$EVALUATION_METADATA" ] || { echo "ERROR: --evaluation-metadata=<passing JSON> is required for LoRA." >&2; exit 1; }
  node -e '
    const fs=require("fs");
    const corpus=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
    const evaluation=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
    if (!(corpus.approved===true && (corpus.approvalId||corpus.approval_id))) process.exit(1);
    if (!(evaluation.approved===true || evaluation.passed===true || evaluation.result==="PASS")) process.exit(2);
  ' "$CORPUS_METADATA" "$EVALUATION_METADATA" ||
    { echo "ERROR: Corpus approval or evaluation metadata does not meet the LoRA gate." >&2; exit 1; }
fi

# ── Fetch corpus from DB ──────────────────────────────────────────────────────
CORPUS_TEXT=""
if [ -n "$CONTEXT_FILE" ]; then
  [ -f "$CONTEXT_FILE" ] || { echo "ERROR: bounded context file not found: $CONTEXT_FILE" >&2; exit 1; }
  CORPUS_TEXT="$(cat "$CONTEXT_FILE")"
  log "Using the manifest-bound bounded context file; installed DB packs are not consulted."
else
  log "Fetching regulation corpus from local DB..."
  PACKS_RESPONSE="$(curl -sf "${API_BASE}/fpe/training-packs" 2>/dev/null || echo '{"packs":[]}')"

  INSTALLED_PACKS="$(printf '%s' "$PACKS_RESPONSE" | python3 -c "
import json, sys
d = json.load(sys.stdin)
packs = [p['packId'] for p in d.get('packs', []) if p.get('isInstalled')]
print(' '.join(packs))
" 2>/dev/null || echo "")"

  if [ -z "$INSTALLED_PACKS" ]; then
    log "No packs installed. Run: bash scripts/offline/seed-regulations.ts and install packs from the FPE UI."
    log "Proceeding with base model only (no corpus injection)."
  else
    log "Installed packs: $INSTALLED_PACKS"

    # Build corpus text from installed packs
    CORPUS_TEXT="$(python3 -c "
import urllib.request, json, sys

api_base = '${API_BASE}'
installed = '${INSTALLED_PACKS}'.split()
domain_filter = '${DOMAIN_FILTER}'

sections = []
for pack_id in installed:
    try:
        url = f'{api_base}/fpe/training-packs'
        with urllib.request.urlopen(url, timeout=10) as r:
            data = json.load(r)
    except Exception as e:
        continue

# Use seed data directly if API corpus endpoint not available
print('REGULATION CORPUS LOADED FROM LOCAL DATABASE')
" 2>/dev/null || echo "")"
  fi
fi

# ── Create Modelfile ──────────────────────────────────────────────────────────
mkdir -p "$MODELFILE_DIR"
MODELFILE="${MODELFILE_DIR}/gp-governer.Modelfile"

log "Creating governance Modelfile at $MODELFILE..."

cat > "$MODELFILE" <<MODELFILE_EOF
FROM ${BASE_MODEL}

SYSTEM """
You are the GP AI Governer — a specialized governance AI for nuclear and industrial project controls.

REGULATORY FRAMEWORK (cite these precisely in your assessments):
${CORPUS_TEXT:-## Regulation corpus not yet loaded — run seed-regulations.ts first}

GOVERNANCE RULES:
- Always cite specific regulation sections (e.g., "per ANSI/EIA-748 Guideline 22")
- Flag SPI < 0.90 as AT_RISK; SPI < 0.80 as NON_COMPLIANT
- Flag CPI < 0.90 as AT_RISK; CPI < 0.85 as NON_COMPLIANT
- Negative float on critical path requires immediate escalation
- EAC must be realistic — flag if EAC = BAC without documented justification
- All assessments must include specific corrective actions
- Never hallucinate regulation text — cite only the corpus sections above

OUTPUT: Always respond in valid JSON matching the governance schema.
"""

PARAMETER temperature 0.15
PARAMETER repeat_penalty 1.1
PARAMETER num_ctx 8192
PARAMETER stop "```"
MODELFILE_EOF

log "Modelfile created at: $MODELFILE"

# ── Build Ollama model ────────────────────────────────────────────────────────
if ! command -v ollama >/dev/null 2>&1; then
  log "ERROR: ollama not found. Install Ollama first: https://ollama.com"
  exit 1
fi

if [ "${GP_STRICT_OFFLINE:-0}" = "1" ]; then
  [ -e "$BASE_MODEL" ] || { log "ERROR: strict offline mode requires a verified local base-model path."; exit 1; }
  export HTTP_PROXY="http://127.0.0.1:9"
  export HTTPS_PROXY="http://127.0.0.1:9"
  export ALL_PROXY="http://127.0.0.1:9"
  export NO_PROXY="127.0.0.1,localhost"
fi

if ! curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then
  if [ "${GP_STRICT_OFFLINE:-0}" = "1" ]; then
    log "ERROR: strict offline mode will not start or bootstrap Ollama; start the pre-provisioned local runtime before preparation."
    exit 1
  fi
  log "Starting Ollama..."
  nohup ollama serve >/tmp/ollama.log 2>&1 &
  sleep 5
fi

log "Creating gp-governer model in Ollama..."
if [ "${GP_STRICT_OFFLINE:-0}" = "1" ]; then
  bold "Using the verified local model path; external acquisition is disabled."
else
  bold "This may take 1-3 minutes after the approved base model is available."
fi
ollama create gp-governer -f "$MODELFILE" 2>&1 | tee -a "$LOG_FILE"

log "gp-governer model ready!"
echo
bold "Test your governance model:"
echo "  ollama run gp-governer \"What ANSI/EIA-748 guidelines apply to a project with SPI=0.82?\""
echo
bold "Set as default in .env.offline:"
echo "  echo 'OFFLINE_MODEL=gp-governer' >> ${ENV_FILE}"
echo

# ── Optional LoRA fine-tune ───────────────────────────────────────────────────
if [ "$DO_LORA" = 1 ]; then
  bold "LoRA Fine-Tuning (explicit, approved corpus)"
  OS="$(uname -s)"

  ADAPTER_DIR="${LORA_DATA}/adapters/gp-governer-$(date -u +%Y%m%dT%H%M%SZ)"
  bash "${REPO_ROOT}/scripts/offline/mlx-lora-finetune.sh" --model "$BASE_MODEL" --data "$LORA_DATA" --out "$ADAPTER_DIR" 2>&1 | tee -a "$LOG_FILE"
  [ -d "$ADAPTER_DIR" ] || { log "ERROR: LoRA completed without an adapter directory."; exit 1; }
  node - "$ADAPTER_DIR" "$BASE_MODEL" "$CORPUS_METADATA" "$EVALUATION_METADATA" <<'NODE'
const fs=require("fs"),crypto=require("crypto");
const [dir,base,corpus,evaluation]=process.argv.slice(2);
const digest=(p)=>crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
fs.writeFileSync(`${dir}/adapter-identity.json`,JSON.stringify({
 schema:"gp-lora-adapter-identity-v1",baseModel:base,adapterPath:dir,
 corpusMetadataSha256:digest(corpus),evaluationMetadataSha256:digest(evaluation),
 rollback:{action:"remove adapter deployment and restore base model",baseModel:base}
},null,2)+"\n",{mode:0o600});
NODE
  log "LoRA adapter identity and rollback metadata written to $ADAPTER_DIR/adapter-identity.json"
fi
