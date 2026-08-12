#!/usr/bin/env bash
# ============================================================
# C2EI-CR — Pi Inference Client (GP-#2024)
# FAM-C2E: C2 Edge Sovereignty Suite
#
# Runs on each Raspberry Pi node. Routes inference requests
# through the C2 Edge (Mac Mini) to its local Ollama instance,
# which runs larger models than the Pi can host directly.
#
# Usage:
#   bash pi-inference-client.sh "What is the capital of France?"
#   bash pi-inference-client.sh --model llama3.2 "Summarise NRC 10 CFR 50.59"
#   bash pi-inference-client.sh --chat                 # interactive chat loop
#   echo "Prompt here" | bash pi-inference-client.sh --stdin
#
# Env vars (or .env.offline):
#   GP_EDGE_URL     — Edge api-server, e.g. http://mac-mini.local:3001
#   GP_API_KEY      — shared Pi/Edge API key
#   GP_PI_NODE_ID   — this Pi's node ID (defaults to hostname -s)
#   GP_EDGE_MODEL   — default Ollama model (default: llama3.2)
# ============================================================
set -uo pipefail

VERSION="1.0.0"
GP_NUMBER="GP-#2024"

EDGE_URL="${GP_EDGE_URL:-}"
API_KEY="${GP_API_KEY:-}"
NODE_ID="${GP_PI_NODE_ID:-$(hostname -s)}"
MODEL="${GP_EDGE_MODEL:-llama3.2}"
MODE="prompt"           # prompt | chat | stdin
TIMEOUT=120

RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'; BLUE='\033[0;34m'; CYAN='\033[0;36m'; NC='\033[0m'
ok()   { echo -e "${GREEN}[OK]${NC}    $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC}  $1"; }
fail() { echo -e "${RED}[FAIL]${NC}  $1"; }
info() { echo -e "${BLUE}[INFO]${NC}  $1"; }

# ── Argument parsing ──────────────────────────────────────────────────────────
PROMPT=""
parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --edge-url)  EDGE_URL="$2"; shift 2 ;;
      --api-key)   API_KEY="$2";  shift 2 ;;
      --node-id)   NODE_ID="$2";  shift 2 ;;
      --model|-m)  MODEL="$2";    shift 2 ;;
      --chat)      MODE="chat";   shift ;;
      --stdin)     MODE="stdin";  shift ;;
      --timeout)   TIMEOUT="$2";  shift 2 ;;
      --*)         echo "Unknown option: $1"; exit 1 ;;
      *)           PROMPT="${PROMPT}${PROMPT:+ }$1"; shift ;;
    esac
  done
}

load_env() {
  for ENV_FILE in /opt/gp/.env.offline /etc/gp/.env.offline ~/.env.offline; do
    [[ -f "$ENV_FILE" ]] && source "$ENV_FILE" 2>/dev/null && break
  done
  EDGE_URL="${GP_EDGE_URL:-$EDGE_URL}"
  API_KEY="${GP_API_KEY:-$API_KEY}"
  NODE_ID="${GP_PI_NODE_ID:-$NODE_ID}"
  MODEL="${GP_EDGE_MODEL:-$MODEL}"
}

validate_config() {
  [[ -z "$EDGE_URL" ]] && { fail "GP_EDGE_URL not set — pass --edge-url or set in .env.offline"; exit 1; }
  [[ -z "$API_KEY" ]] && { fail "GP_API_KEY not set — pass --api-key or set in .env.offline"; exit 1; }
}

# ── Core relay call ───────────────────────────────────────────────────────────
relay_prompt() {
  local PROMPT_TEXT="$1"
  local PAYLOAD
  PAYLOAD=$(python3 -c "
import json,sys
print(json.dumps({
  'nodeId':  '${NODE_ID}',
  'model':   '${MODEL}',
  'prompt':  sys.argv[1],
}))" "$PROMPT_TEXT" 2>/dev/null)

  local RESP
  RESP=$(curl -s --max-time "$TIMEOUT" \
    -X POST \
    -H "Authorization: Bearer ${API_KEY}" \
    -H "X-Api-Key: ${API_KEY}" \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD" \
    "${EDGE_URL}/api/c2edge/inference/relay" 2>/dev/null || echo '{"error":"unreachable"}')

  local OK
  OK=$(echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('ok',''))" 2>/dev/null || echo "")

  if [[ "$OK" == "True" ]] || [[ "$OK" == "true" ]]; then
    echo "$RESP" | python3 -c "
import json,sys
d=json.load(sys.stdin)
r=d.get('response','')
if isinstance(r, dict):
    # chat response shape: {role, content}
    print(r.get('content',''))
else:
    print(r)" 2>/dev/null
    return 0
  else
    local ERR
    ERR=$(echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('error','unknown'))" 2>/dev/null || echo "unknown")
    warn "Inference relay failed: ${ERR}"
    if [[ "$ERR" == "ollama_unreachable" ]]; then
      warn "Ollama may not be running on the Edge Mac Mini."
      warn "SSH to Edge and run: ollama serve"
    fi
    return 1
  fi
}

relay_chat() {
  # Multi-turn chat via messages array — accumulates history in memory
  local MESSAGES="[]"
  echo ""
  echo -e "${BLUE}╔═══════════════════════════════════════════════╗${NC}"
  echo -e "${BLUE}║  C2EI-CR — Edge Inference Chat               ║${NC}"
  echo -e "${BLUE}║  Model: ${MODEL}   Node: ${NODE_ID}         ║${NC}"
  echo -e "${BLUE}║  Type 'exit' or Ctrl-D to quit               ║${NC}"
  echo -e "${BLUE}╚═══════════════════════════════════════════════╝${NC}"
  echo ""

  while true; do
    echo -ne "${CYAN}You > ${NC}"
    local USER_INPUT
    read -r USER_INPUT || { echo ""; info "Chat ended"; break; }
    [[ "$USER_INPUT" == "exit" ]] && { info "Chat ended"; break; }
    [[ -z "$USER_INPUT" ]] && continue

    # Append user message
    MESSAGES=$(python3 -c "
import json,sys
msgs=json.loads(sys.argv[1])
msgs.append({'role':'user','content':sys.argv[2]})
print(json.dumps(msgs))" "$MESSAGES" "$USER_INPUT" 2>/dev/null || echo "$MESSAGES")

    local PAYLOAD
    PAYLOAD=$(python3 -c "
import json,sys
print(json.dumps({
  'nodeId':   '${NODE_ID}',
  'model':    '${MODEL}',
  'messages': json.loads(sys.argv[1]),
}))" "$MESSAGES" 2>/dev/null)

    local RESP
    RESP=$(curl -s --max-time "$TIMEOUT" \
      -X POST \
      -H "Authorization: Bearer ${API_KEY}" \
      -H "X-Api-Key: ${API_KEY}" \
      -H "Content-Type: application/json" \
      -d "$PAYLOAD" \
      "${EDGE_URL}/api/c2edge/inference/relay" 2>/dev/null || echo '{"error":"unreachable"}')

    local REPLY
    REPLY=$(echo "$RESP" | python3 -c "
import json,sys
d=json.load(sys.stdin)
if not d.get('ok'): print('[ERROR] '+d.get('error','unknown')); sys.exit(1)
r=d.get('response','')
if isinstance(r,dict): print(r.get('content',''))
else: print(r)" 2>/dev/null || echo "[relay error]")

    echo ""
    echo -e "${GREEN}Edge > ${NC}${REPLY}"
    echo ""

    # Append assistant message for context
    MESSAGES=$(python3 -c "
import json,sys
msgs=json.loads(sys.argv[1])
msgs.append({'role':'assistant','content':sys.argv[2]})
print(json.dumps(msgs))" "$MESSAGES" "$REPLY" 2>/dev/null || echo "$MESSAGES")
  done
}

# ── List available models on the Edge ────────────────────────────────────────
list_models() {
  info "Querying Edge model registry (C2EI-CR)..."
  local RESP
  RESP=$(curl -s --max-time 10 \
    -H "Authorization: Bearer ${API_KEY}" \
    -H "X-Api-Key: ${API_KEY}" \
    "${EDGE_URL}/api/c2edge/inference/models" 2>/dev/null || echo '{"error":"unreachable"}')

  echo "$RESP" | python3 -c "
import json,sys
d=json.load(sys.stdin)
edges=d.get('edges',[])
if not edges:
    print('  No model registry entries yet — ensure c2edge-daemon is running on the Edge.')
    sys.exit(0)
for e in edges:
    payload=e.get('payload',{})
    if isinstance(payload,str):
        try: payload=json.loads(payload)
        except: pass
    models=payload.get('models',[]) if isinstance(payload,dict) else []
    names=[m.get('name','?') for m in models]
    print(f\"  Edge {e.get('node_id','?')}: {', '.join(names) if names else '(no models registered)'}\")" 2>/dev/null || \
    warn "Could not parse model registry"
}

# ── Main ──────────────────────────────────────────────────────────────────────
main() {
  parse_args "$@"
  load_env
  validate_config

  case "$MODE" in
    chat)
      relay_chat
      ;;
    stdin)
      PROMPT=$(cat)
      [[ -z "$PROMPT" ]] && { fail "stdin was empty"; exit 1; }
      info "Relaying stdin prompt (${#PROMPT} chars) via C2 Edge..."
      relay_prompt "$PROMPT"
      ;;
    prompt)
      if [[ -z "$PROMPT" ]]; then
        echo ""
        echo -e "${BLUE}C2EI-CR — Edge Inference Relay Client  ${VERSION}${NC}"
        echo -e "  ${GP_NUMBER} · Model: ${MODEL} · Node: ${NODE_ID}"
        echo -e "  Edge: ${EDGE_URL}"
        echo ""
        echo "Available models on Edge:"
        list_models
        echo ""
        echo "Usage:"
        echo "  bash pi-inference-client.sh \"Your prompt here\""
        echo "  bash pi-inference-client.sh --chat"
        echo "  bash pi-inference-client.sh --model mistral \"Prompt\""
        exit 0
      fi
      info "Relaying to Edge model ${MODEL} via C2EI-CR..."
      relay_prompt "$PROMPT"
      ;;
  esac
}

trap 'echo ""; exit 0' SIGTERM SIGINT

main "$@"
