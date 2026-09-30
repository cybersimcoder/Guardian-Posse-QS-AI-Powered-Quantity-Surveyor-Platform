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
  local ENV_FILE="${GP_PI_LOG_PUSH_CONFIG:-}"
  if [[ -z "$ENV_FILE" ]]; then
    for candidate in /etc/gp-c2edge/pi-log-push.env /opt/gp/.env.offline /etc/gp/.env.offline "${HOME}/.env.offline"; do
      if [[ -e "$candidate" || -L "$candidate" ]]; then ENV_FILE="$candidate"; break; fi
    done
  fi
  [[ -n "$ENV_FILE" ]] || return 0
  [[ ! -L "$ENV_FILE" && -f "$ENV_FILE" && -r "$ENV_FILE" ]] ||
    { fail "Runtime config must be a readable regular file, not a symlink."; exit 1; }
  local owner mode expected
  if [[ "$(uname -s)" == Darwin ]]; then
    owner="$(stat -f '%u' "$ENV_FILE" 2>/dev/null || echo invalid)"
    mode="$(stat -f '%Lp' "$ENV_FILE" 2>/dev/null || echo 777)"
  else
    owner="$(stat -c '%u' "$ENV_FILE" 2>/dev/null || echo invalid)"
    mode="$(stat -c '%a' "$ENV_FILE" 2>/dev/null || echo 777)"
  fi
  expected="$(id -u)"
  [[ "$owner" == "$expected" || "$owner" == 0 ]] ||
    { fail "Runtime config must be owned by root or the invoking account."; exit 1; }
  (( (8#${mode} & 077) == 0 )) ||
    { fail "Runtime config must not be accessible to group or other users."; exit 1; }
  local encoded
  encoded="$(python3 - "$ENV_FILE" <<'PY'
import base64, re, shlex, sys

wanted = ("GP_EDGE_URL", "GP_API_KEY", "GP_PI_NODE_ID", "GP_EDGE_MODEL")
values = {}
try:
    with open(sys.argv[1], encoding="utf-8") as stream:
        for raw in stream:
            line = raw.rstrip("\n")
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            match = re.fullmatch(r"(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)", line)
            if not match:
                continue
            key, raw_value = match.groups()
            if key not in wanted:
                continue
            if key in values:
                raise ValueError()
            parts = shlex.split(raw_value, comments=False, posix=True)
            if len(parts) != 1:
                raise ValueError()
            value = parts[0]
            if any(ord(ch) < 32 or ord(ch) == 127 for ch in value) or "$" in value or "`" in value:
                raise ValueError()
            values[key] = value
    for key in wanted:
        print(base64.b64encode(values.get(key, "").encode()).decode())
except Exception:
    print("Invalid literal Pi inference configuration; refusing to run.", file=sys.stderr)
    sys.exit(1)
PY
  )" || exit 1
  local edge_b64 api_b64 node_b64 model_b64
  {
    IFS= read -r edge_b64
    IFS= read -r api_b64
    IFS= read -r node_b64
    IFS= read -r model_b64
  } <<< "$encoded"
  [[ -n "$EDGE_URL" ]] || EDGE_URL="$(printf '%s' "$edge_b64" | base64 -d)"
  [[ -n "$API_KEY" ]] || API_KEY="$(printf '%s' "$api_b64" | base64 -d)"
  [[ -n "${GP_PI_NODE_ID:-}" ]] || NODE_ID="$(printf '%s' "$node_b64" | base64 -d)"
  [[ -n "${GP_EDGE_MODEL:-}" ]] || MODEL="$(printf '%s' "$model_b64" | base64 -d)"
}

validate_config() {
  [[ -z "$EDGE_URL" ]] && { fail "GP_EDGE_URL not set — pass --edge-url or set in .env.offline"; exit 1; }
  [[ -z "$API_KEY" ]] && { fail "GP_API_KEY not set — pass --api-key or set in .env.offline"; exit 1; }
  python3 - "$EDGE_URL" "$NODE_ID" "$API_KEY" "$MODEL" "$TIMEOUT" <<'PY' || {
import ipaddress, re, sys
from urllib.parse import urlsplit
raw_url, node_id, api_key, model, timeout = sys.argv[1:]
try:
    url = urlsplit(raw_url)
    if (url.scheme not in ("http", "https") or not url.hostname or url.username or url.password
            or url.query or url.fragment or any(c.isspace() or ord(c) < 32 for c in raw_url)):
        raise ValueError()
    loopback = url.hostname.lower() == "localhost"
    try:
        loopback = loopback or ipaddress.ip_address(url.hostname).is_loopback
    except ValueError:
        pass
    if url.scheme == "http" and not loopback:
        raise ValueError()
except Exception:
    raise SystemExit(1)
if (not re.fullmatch(r"[A-Za-z0-9._-]{1,64}", node_id)
        or not re.fullmatch(r"[A-Za-z0-9._:/-]{1,100}", model)
        or not api_key or any(ord(c) < 32 or ord(c) == 127 for c in api_key)
        or not timeout.isdecimal() or not 1 <= int(timeout) <= 600):
    raise SystemExit(1)
PY
    fail "Invalid Pi inference node ID, model, credential, or timeout."
    exit 1
  }
}

# ── Core relay call ───────────────────────────────────────────────────────────
relay_prompt() {
  local PROMPT_TEXT="$1"
  local PAYLOAD
  PAYLOAD=$(python3 - "$NODE_ID" "$MODEL" "$PROMPT_TEXT" <<'PY'
import json, sys
print(json.dumps({"nodeId": sys.argv[1], "model": sys.argv[2], "prompt": sys.argv[3]}))
PY
  )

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
    ERR=$(echo "$RESP" | python3 -c "
import json,sys
try:
    error=json.load(sys.stdin).get('error','unknown')
except Exception:
    error='unknown'
print(error if error in {'ollama_unreachable','invalid_model','timeout','upstream_error'} else 'remote_error')" 2>/dev/null || echo "remote_error")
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
    PAYLOAD=$(python3 - "$NODE_ID" "$MODEL" "$MESSAGES" <<'PY'
import json, sys
print(json.dumps({"nodeId": sys.argv[1], "model": sys.argv[2], "messages": json.loads(sys.argv[3])}))
PY
    )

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
if not d.get('ok'):
    error=d.get('error','unknown')
    error=error if error in {'ollama_unreachable','invalid_model','timeout','upstream_error'} else 'remote_error'
    print('[ERROR] '+error)
    sys.exit(1)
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
  load_env
  parse_args "$@"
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
