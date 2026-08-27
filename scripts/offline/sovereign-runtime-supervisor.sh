#!/usr/bin/env bash
# Blue/green activation boundary for the shared Sovereign Package runtime.
set -euo pipefail

ACTION="${1:-}"
shift || true
RUN_ID="" RELEASE_ID="" CONTROL_PORT="" RESULT_PATH="" COMPONENT_CSV=""
REPO_ROOT="${SOVEREIGN_REPO_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
STATE_DIR="${SOVEREIGN_RUNTIME_STATE_DIR:-$REPO_ROOT/.guardian-posse/runtime-supervisor}"
ACTIVE_FILE="$STATE_DIR/active.json"
LOCK_DIR="$STATE_DIR/.activation.lock"
A_API_PORT="${SOVEREIGN_LANE_A_API_PORT:-18080}"
A_ENCODER_PORT="${SOVEREIGN_LANE_A_ENCODER_PORT:-17340}"
A_DECODER_PORT="${SOVEREIGN_LANE_A_DECODER_PORT:-17341}"
A_WEB_PORT="${SOVEREIGN_LANE_A_WEB_PORT:-15173}"
B_API_PORT="${SOVEREIGN_LANE_B_API_PORT:-18081}"
B_ENCODER_PORT="${SOVEREIGN_LANE_B_ENCODER_PORT:-17342}"
B_DECODER_PORT="${SOVEREIGN_LANE_B_DECODER_PORT:-17343}"
B_WEB_PORT="${SOVEREIGN_LANE_B_WEB_PORT:-15174}"
STABLE_API_PORT="${SOVEREIGN_STABLE_API_PORT:-18100}"
STABLE_ENCODER_PORT="${SOVEREIGN_STABLE_ENCODER_PORT:-17400}"
STABLE_DECODER_PORT="${SOVEREIGN_STABLE_DECODER_PORT:-17401}"
STABLE_WEB_PORT="${SOVEREIGN_STABLE_WEB_PORT:-15200}"
PROXY_PID_FILE="$STATE_DIR/proxy.pid"

die() { printf 'ERROR: %s\n' "$1" >&2; exit 1; }
valid_id() { [[ "$1" =~ ^[A-Za-z0-9._:-]{1,160}$ ]]; }
port_free() {
  node - "$1" <<'NODE'
const net=require("net"),port=Number(process.argv[2]);
const socket=net.createConnection({host:"127.0.0.1",port});
const done=code=>{socket.destroy();process.exit(code)};
socket.setTimeout(500,()=>done(0));
socket.once("connect",()=>done(1));
socket.once("error",()=>done(0));
NODE
}
write_result() {
  local state="$1" outcome="$2" detail="$3" port="${4:-}" pid="${5:-}"
  [ -n "$RESULT_PATH" ] || return 0
  node - "$RESULT_PATH" "$state" "$outcome" "$detail" "$RUN_ID" "$RELEASE_ID" "$port" "$pid" "$COMPONENT_CSV" "${encoder_port:-}" "${decoder_port:-}" "${web_port:-}" <<'NODE'
const fs=require("fs"),path=require("path");
const [out,state,rollbackOutcome,detail,runId,releaseId,port,pid,components,encoder,decoder,web]=process.argv.slice(2);
fs.mkdirSync(path.dirname(out),{recursive:true});
const value={schema:"gp.sovereign-runtime-activation.v1",state,runId,releaseId,
  rollback:{outcome:rollbackOutcome,detail},activePort:port?Number(port):null,
  ports:port?{api:Number(port),nucleusEncoder:Number(encoder),nucleusDecoder:Number(decoder),web:Number(web)}:null,
  supervisorPid:pid?Number(pid):null,componentIds:components?components.split(",").filter(Boolean):[],
  recordedAt:new Date().toISOString()};
const tmp=`${out}.${process.pid}.tmp`; fs.writeFileSync(tmp,JSON.stringify(value,null,2)+"\n",{mode:0o600}); fs.renameSync(tmp,out);
NODE
}
terminate_candidate() {
  local pid="${1:-}"
  [ -n "$pid" ] || return 0
  kill -TERM "$pid" 2>/dev/null || true
  for _ in $(seq 1 5); do kill -0 "$pid" 2>/dev/null || return 0; sleep 1; done
  kill -KILL "$pid" 2>/dev/null || true
}
phase="precommit"; cancel_requested=0
on_term() {
  if [ "$phase" = "precommit" ]; then
    terminate_candidate "${candidate_pid:-}"
    exit 143
  fi
  cancel_requested=1
}

while (($#)); do
  case "$1" in
    --run-id) RUN_ID="${2:-}"; shift 2 ;;
    --release-id) RELEASE_ID="${2:-}"; shift 2 ;;
    --control-port) CONTROL_PORT="${2:-}"; shift 2 ;;
    --result) RESULT_PATH="${2:-}"; shift 2 ;;
    --components) COMPONENT_CSV="${2:-}"; shift 2 ;;
    *) die "Unknown supervisor option: $1" ;;
  esac
done

[ "$ACTION" = activate ] || die "Usage: sovereign-runtime-supervisor.sh activate --run-id ID --release-id ID --control-port PORT --result FILE --components CSV"
valid_id "$RUN_ID" || die "Invalid run identity."
valid_id "$RELEASE_ID" || die "Invalid release identity."
[[ "$CONTROL_PORT" =~ ^[0-9]+$ ]] || die "Invalid control port."
[ -f "$REPO_ROOT/artifacts/api-server/dist/index.mjs" ] || die "Built API runtime is unavailable."
mkdir -p "$STATE_DIR"; chmod 700 "$STATE_DIR"
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  write_result failed preserved_previous "Another supervisor activation owns the host lock."
  die "Another runtime activation is already in progress."
fi
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT

previous_json=""
[ ! -f "$ACTIVE_FILE" ] || previous_json="$(cat "$ACTIVE_FILE")"
previous_pid="$(node -e 'try{const x=JSON.parse(process.argv[1]);process.stdout.write(String(x.supervisorPid||""))}catch{}' "$previous_json")"
previous_port="$(node -e 'try{const x=JSON.parse(process.argv[1]);process.stdout.write(String(x.activePort||""))}catch{}' "$previous_json")"
previous_run="$(node -e 'try{const x=JSON.parse(process.argv[1]);process.stdout.write(String(x.runId||""))}catch{}' "$previous_json")"
previous_release="$(node -e 'try{const x=JSON.parse(process.argv[1]);process.stdout.write(String(x.releaseId||""))}catch{}' "$previous_json")"

if [ "$previous_port" = "$A_API_PORT" ]; then
  lane=B; api_port="$B_API_PORT"; encoder_port="$B_ENCODER_PORT"; decoder_port="$B_DECODER_PORT"; web_port="$B_WEB_PORT"
else
  lane=A; api_port="$A_API_PORT"; encoder_port="$A_ENCODER_PORT"; decoder_port="$A_DECODER_PORT"; web_port="$A_WEB_PORT"
fi
for candidate_port in "$api_port" "$encoder_port" "$decoder_port" "$web_port"; do
  if [ "$candidate_port" = "$CONTROL_PORT" ] || ! port_free "$candidate_port"; then
    collision_outcome="no_previous_runtime"; [ -z "$previous_json" ] || collision_outcome="preserved_previous"
    write_result failed "$collision_outcome" "Candidate lane ${lane} refused because port ${candidate_port} is occupied or owned by the control plane."
    die "Candidate runtime lane port collision: $candidate_port"
  fi
done

candidate_log="$STATE_DIR/${RUN_ID}.log"
candidate_receipt="$STATE_DIR/${RUN_ID}-startup-receipt.json"
echo "Starting candidate runtime ${RELEASE_ID} in lane ${lane} on API port ${api_port}"
CORE_ONLY=1 OFFLINE_NO_BROWSER=1 DISABLE_AUTO_UPDATE=1 SOVEREIGN_RUNTIME_LANE=1 \
PORT="$api_port" NUCLEUS_ENCODER_PORT="$encoder_port" NUCLEUS_DECODER_PORT="$decoder_port" GUARDIAN_PORT="$web_port" \
SOVEREIGN_RUN_ID="$RUN_ID" SOVEREIGN_RELEASE_ID="$RELEASE_ID" \
SOVEREIGN_RUNTIME_ENTRYPOINT="$REPO_ROOT/artifacts/api-server/dist/index.mjs" \
GP_INSTALLATION_RECEIPT_PATH="$candidate_receipt" \
nohup bash "$REPO_ROOT/scripts/offline/start.sh" --no-open >"$candidate_log" 2>&1 &
candidate_pid=$!
trap on_term INT TERM

identity_file="$STATE_DIR/${RUN_ID}-identity.json"
identity_ok=0
for _ in $(seq 1 "${SOVEREIGN_ACTIVATION_ATTEMPTS:-90}"); do
  if ! kill -0 "$candidate_pid" 2>/dev/null; then break; fi
  if curl -fsS --connect-timeout 1 --max-time 2 "http://127.0.0.1:${api_port}/health/runtime-identity" >"$identity_file" 2>/dev/null &&
     node - "$identity_file" "$RUN_ID" "$RELEASE_ID" <<'NODE'
const fs=require("fs"); const [file,runId,releaseId]=process.argv.slice(2);
try { const x=JSON.parse(fs.readFileSync(file)); process.exit(x.ready===true&&x.runId===runId&&x.releaseId===releaseId?0:1); } catch { process.exit(1); }
NODE
     curl -fsS --connect-timeout 1 --max-time 2 "http://127.0.0.1:${encoder_port}/health" >/dev/null 2>&1 &&
     curl -fsS --connect-timeout 1 --max-time 2 "http://127.0.0.1:${decoder_port}/health" >/dev/null 2>&1 &&
     curl -fsS --connect-timeout 1 --max-time 2 "http://127.0.0.1:${web_port}" >/dev/null 2>&1
  then identity_ok=1; break; fi
  sleep 1
done
rm -f "$identity_file"
if [ "$identity_ok" != 1 ]; then
  terminate_candidate "$candidate_pid"
  outcome="no_previous_runtime"; [ -z "$previous_json" ] || outcome="preserved_previous"
  write_result failed "$outcome" "Candidate did not prove the requested run and release identity." "$previous_port" "$previous_pid"
  die "Candidate runtime failed identity-bound readiness; previous runtime was not changed."
fi

active_tmp="$ACTIVE_FILE.${RUN_ID}.tmp"
node - "$active_tmp" "$RUN_ID" "$RELEASE_ID" "$lane" "$api_port" "$encoder_port" "$decoder_port" "$web_port" "$candidate_pid" "$COMPONENT_CSV" "$previous_run" "$previous_release" <<'NODE'
const fs=require("fs"); const [out,runId,releaseId,lane,api,encoder,decoder,web,pid,components,previousRunId,previousReleaseId]=process.argv.slice(2);
fs.writeFileSync(out,JSON.stringify({schema:"gp.sovereign-runtime-active.v1",runId,releaseId,lane,
 activePort:Number(api),ports:{api:Number(api),nucleusEncoder:Number(encoder),nucleusDecoder:Number(decoder),web:Number(web)},
 supervisorPid:Number(pid),componentIds:components.split(",").filter(Boolean),
 previous:{runId:previousRunId||null,releaseId:previousReleaseId||null},activatedAt:new Date().toISOString()},null,2)+"\n",{mode:0o600});
NODE
mv "$active_tmp" "$ACTIVE_FILE"
phase="committed-reversible"

proxy_pid=""; [ ! -f "$PROXY_PID_FILE" ] || proxy_pid="$(cat "$PROXY_PID_FILE" 2>/dev/null || true)"
if [ -z "$proxy_pid" ] || ! kill -0 "$proxy_pid" 2>/dev/null; then
  for stable_port in "$STABLE_API_PORT" "$STABLE_ENCODER_PORT" "$STABLE_DECODER_PORT" "$STABLE_WEB_PORT"; do
    [ "$stable_port" != "$CONTROL_PORT" ] || { [ -z "$previous_json" ] && rm -f "$ACTIVE_FILE" || printf '%s\n' "$previous_json" >"$ACTIVE_FILE"; terminate_candidate "$candidate_pid"; die "Stable runtime port collides with the control plane: $stable_port"; }
    port_free "$stable_port" || { [ -z "$previous_json" ] && rm -f "$ACTIVE_FILE" || printf '%s\n' "$previous_json" >"$ACTIVE_FILE"; terminate_candidate "$candidate_pid"; die "Stable runtime port is occupied: $stable_port"; }
  done
  SOVEREIGN_RUNTIME_STATE_DIR="$STATE_DIR" SOVEREIGN_STABLE_API_PORT="$STABLE_API_PORT" \
    SOVEREIGN_STABLE_ENCODER_PORT="$STABLE_ENCODER_PORT" SOVEREIGN_STABLE_DECODER_PORT="$STABLE_DECODER_PORT" \
    SOVEREIGN_STABLE_WEB_PORT="$STABLE_WEB_PORT" \
    nohup node "$REPO_ROOT/scripts/offline/sovereign-runtime-proxy.mjs" >"$STATE_DIR/proxy.log" 2>&1 &
  proxy_pid=$!
fi
stable_ok=0
for _ in $(seq 1 10); do
  if curl -fsS "http://127.0.0.1:${STABLE_API_PORT}/health/runtime-identity" |
    node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{const x=JSON.parse(s);process.exit(x.runId===process.argv[1]&&x.releaseId===process.argv[2]?0:1)}catch{process.exit(1)}})' "$RUN_ID" "$RELEASE_ID"; then stable_ok=1; break; fi
  sleep 1
done
if [ "$stable_ok" != 1 ] || [ "$cancel_requested" = 1 ]; then
  [ -z "$previous_json" ] && rm -f "$ACTIVE_FILE" || printf '%s\n' "$previous_json" >"$ACTIVE_FILE"
  terminate_candidate "$candidate_pid"
  write_result failed preserved_previous "Cutover was cancelled or the stable traffic boundary did not prove the candidate."
  exit 143
fi

rollback_outcome="no_previous_runtime"
if [ -n "$previous_pid" ] && [ -n "$previous_port" ] && kill -0 "$previous_pid" 2>/dev/null; then
  if curl -fsS --connect-timeout 1 --max-time 2 "http://127.0.0.1:${previous_port}/health/runtime-identity" |
     node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{const x=JSON.parse(s);process.exit(x.runId===process.argv[1]&&x.releaseId===process.argv[2]?0:1)}catch{process.exit(1)}})' "$previous_run" "$previous_release"; then
    terminate_candidate "$previous_pid"
    rollback_outcome="previous_runtime_retired_after_cutover"
  else
    rollback_outcome="previous_record_not_terminated_identity_mismatch"
  fi
fi
phase="finalized"
write_result ready "$rollback_outcome" "Candidate proved its identity through the stable traffic boundary." "$STABLE_API_PORT" "$candidate_pid"
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT
echo "SOVEREIGN_RUNTIME_READY:${RUN_ID}:${RELEASE_ID}:${api_port}"