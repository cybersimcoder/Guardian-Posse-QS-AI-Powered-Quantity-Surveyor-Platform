#!/usr/bin/env bash
# Focused contract tests for sovereign package orchestration.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
ROLE_ROOT="$TMP/role-guard"
FAKE="$TMP/repo"; mkdir -p "$FAKE/scripts/offline" "$FAKE/artifacts/api-server/src/data"
mkdir -p "$FAKE/node_modules" "$TMP/bin"
cp "$ROOT/scripts/offline/install-sovereign-package.sh" "$FAKE/scripts/offline/"
sed -i "s|ROLE_GUARD_ROOT=\"/\"|ROLE_GUARD_ROOT=\"$ROLE_ROOT\"|" "$FAKE/scripts/offline/install-sovereign-package.sh"
cat >"$TMP/bin/uname" <<'SH'
#!/usr/bin/env bash
case "${1:-}" in
  -s) printf 'Linux\n' ;;
  -m) printf 'x86_64\n' ;;
  *) exec /usr/bin/uname "$@" ;;
esac
SH
chmod +x "$TMP/bin/uname"
for s in install.sh build-codebook.sh provision-governed-nucleus-runtime.sh finetune-regulations.sh start.sh; do
  printf '#!/usr/bin/env bash\necho %s >> "${STAGE_MARKER:?}"\nexit 0\n' "$s" >"$FAKE/scripts/offline/$s"; chmod +x "$FAKE/scripts/offline/$s"
done
printf '#!/usr/bin/env bash\necho install-calculator-runtime.sh >> "${STAGE_MARKER:?}"\nexit 0\n' >"$FAKE/scripts/offline/install-calculator-runtime.sh"
chmod +x "$FAKE/scripts/offline/install-calculator-runtime.sh"
cat >"$FAKE/scripts/offline/sovereign-runtime-supervisor.sh" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
result="" run="" release="" components=""
shift
while (($#)); do
  case "$1" in
    --result) result="$2"; shift 2 ;;
    --run-id) run="$2"; shift 2 ;;
    --release-id) release="$2"; shift 2 ;;
    --components) components="$2"; shift 2 ;;
    --control-port) shift 2 ;;
  esac
done
node - "$result" "$run" "$release" "$components" "$$" <<'NODE'
const fs=require("fs"); const [out,runId,releaseId,components,pid]=process.argv.slice(2);
fs.writeFileSync(out,JSON.stringify({schema:"gp.sovereign-runtime-activation.v1",state:"ready",runId,releaseId,
 rollback:{outcome:"previous_runtime_retired_after_cutover",detail:"fixture cutover"},
 activePort:18080,ports:{api:18080,nucleusEncoder:17340,nucleusDecoder:17341,web:15173},
 supervisorPid:Number(pid),componentIds:components.split(",").filter(Boolean)}));
NODE
SH
chmod +x "$FAKE/scripts/offline/sovereign-runtime-supervisor.sh"
printf '#!/usr/bin/env bash\necho start.sh >> "${STAGE_MARKER:?}"\nsleep 3\n' >"$FAKE/scripts/offline/start.sh"
printf '#!/usr/bin/env bash\necho "psql (PostgreSQL) 15"\n' >"$TMP/bin/psql"
printf '#!/usr/bin/env bash\n[ "$1" = list ] && { echo "llama3.1 latest"; exit 0; }\nexit 0\n' >"$TMP/bin/ollama"
chmod +x "$TMP/bin/psql" "$TMP/bin/ollama"
cat >"$FAKE/artifacts/api-server/src/data/sovereign-package-manifest.json" <<'JSON'
{"manifestVersion":"1.0.0","packageId":"test-sovereign","version":"1","minimumDiskGb":0,"requiredTools":["bash","node"],"platforms":[{"id":"linux","architectures":[{"id":"x86_64"},{"id":"aarch64"}]}],"supportMatrix":{"linux/x86_64":{"nativeServiceComponentIds":[]},"linux/aarch64":{"nativeServiceComponentIds":["spiderclaw"]}},"regulationPacks":[{"id":"nrc"}],"components":[{"id":"calculator-runtime","dependencies":[],"secretReferences":["DATABASE_URL"],"readinessProbes":[{"type":"http","path":"/relative","expectedStatus":204,"authRequired":false}]},{"id":"evidence","optional":true,"dependencies":["calculator-runtime"],"secretReferences":["EVIDENCE_KEY"],"readinessProbes":[{"type":"http","url":"http://localhost:7340/distinct","expectedStatus":201,"authRequired":false},{"type":"http","url":"https://example.com/forbidden","expectedStatus":200,"authRequired":false},{"type":"http","path":"/private","expectedStatus":200,"authRequired":true}]},{"id":"spiderclaw","optional":true,"requiredOnTargets":["linux/aarch64"],"platforms":["linux"],"architectures":["aarch64"],"dependencies":[],"readinessProbes":[]}]}
JSON
export STAGE_MARKER="$TMP/stages"
# The production native-service declaration must authenticate every sourced
# controller dependency and the target Linux runtime, not a legacy archive
# triplet. This is independent of the minimal fixture manifest below.
if ! node - "$ROOT/artifacts/api-server/src/data/sovereign-package-manifest.json" "$ROOT" <<'NODE'
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const [file,root]=process.argv.slice(2), component=JSON.parse(fs.readFileSync(file)).components.find(x=>x.id==="spiderclaw");
if(component.optional!==true||!component.requiredOnTargets?.includes("linux/aarch64")) process.exit(1);
const artifacts=component.deliveryIntegrity.artifacts, required=["native-service-controller","native-service-contract","native-service-systemd","native-service-runtime"];
for(const kind of required) {
 const a=artifacts.find(x=>x.kind===kind&&(!x.platform||x.platform==="linux"));
 if(!a||crypto.createHash("sha256").update(fs.readFileSync(path.join(root,a.path))).digest("hex")!==a.sha256) process.exit(1);
}
NODE
then
  echo "FAIL native service controller/contract/adapter/runtime integrity declaration"; exit 1
fi
printf 'approved fixture bootstrap\n' >"$FAKE/bootstrap.bin"
printf 'compiled recommend-calculators route marker\n' >"$FAKE/runtime.bin"
BOOT_HASH="$(sha256sum "$FAKE/bootstrap.bin" | awk '{print $1}')"
RUNTIME_HASH="$(sha256sum "$FAKE/runtime.bin" | awk '{print $1}')"
node - "$FAKE/artifacts/api-server/src/data/sovereign-package-manifest.json" "$BOOT_HASH" "$RUNTIME_HASH" <<'NODE'
const fs=require("fs"); const [file,bootHash,runtimeHash]=process.argv.slice(2); const m=JSON.parse(fs.readFileSync(file));
for(const c of m.components) c.deliveryIntegrity={integrityScope:"delivered-artifact",artifacts:[
  {kind:"api-bootstrap",path:"bootstrap.bin",sha256:bootHash,signature:{status:"unsigned"}},
  {kind:"api-runtime",path:"runtime.bin",sha256:runtimeHash,signature:{status:"unsigned"}}
]};
fs.writeFileSync(file,JSON.stringify(m));
NODE
run() { PATH="$TMP/bin:$PATH" SOVEREIGN_REPO_ROOT="$FAKE" SOVEREIGN_CONFIG_DIR="$FAKE/.guardian-posse" bash "$FAKE/scripts/offline/install-sovereign-package.sh" "$@"; }
mkdir -p "$TMP/arm-bin"
cat >"$TMP/arm-bin/uname" <<'SH'
#!/usr/bin/env bash
case "${1:-}" in
  -s) printf 'Linux\n' ;;
  -m) printf 'aarch64\n' ;;
  *) exec /usr/bin/uname "$@" ;;
esac
SH
chmod +x "$TMP/arm-bin/uname"
run_arm() {
  PATH="$TMP/arm-bin:$TMP/bin:$PATH" \
    SOVEREIGN_REPO_ROOT="$FAKE" SOVEREIGN_CONFIG_DIR="$FAKE/.guardian-posse" \
    bash "$FAKE/scripts/offline/install-sovereign-package.sh" "$@"
}
run_root() {
  PATH="$TMP/bin:$PATH" unshare -Ur env \
    PATH="$TMP/bin:$PATH" \
    SOVEREIGN_REPO_ROOT="$FAKE" \
    SOVEREIGN_CONFIG_DIR="$FAKE/.guardian-posse" \
    STAGE_MARKER="$STAGE_MARKER" \
    bash "$FAKE/scripts/offline/install-sovereign-package.sh" "$@"
}
run_arm_root() {
  PATH="$TMP/arm-bin:$TMP/bin:$PATH" unshare -Ur env \
    PATH="$TMP/arm-bin:$TMP/bin:$PATH" \
    SOVEREIGN_REPO_ROOT="$FAKE" \
    SOVEREIGN_CONFIG_DIR="$FAKE/.guardian-posse" \
    STAGE_MARKER="$STAGE_MARKER" \
    bash "$FAKE/scripts/offline/install-sovereign-package.sh" "$@"
}
grep -Fq 'const governedAcceptanceReady=!spiderclawIncluded;' "$FAKE/scripts/offline/install-sovereign-package.sh" &&
  grep -Fq '&&governedAcceptanceReady' "$FAKE/scripts/offline/install-sovereign-package.sh" &&
  grep -Fq 'ownerBoundReceiptRelay:"NOT_READY:' "$FAKE/scripts/offline/install-sovereign-package.sh" ||
  { echo "FAIL SpiderClaw package readiness must require governed-action and owner-bound receipt evidence"; exit 1; }
plan1="$(run --mode offline --component evidence --regulation-pack nrc --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --plan-only)"
plan2="$(run --mode offline --regulation-pack nrc --component evidence --secret-ref EVIDENCE_KEY=vault://evidence --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only)"
[ "$plan1" = "$plan2" ] || { echo "FAIL deterministic plan"; exit 1; }
grep -q 'Manifest version: 1.0.0' <<<"$plan1" && grep -q 'Included components: \["calculator-runtime","evidence"\]' <<<"$plan1" ||
  { echo "FAIL component dependency closure plan"; exit 1; }
[ "$(run --mode offline --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only | grep 'Included components:')" = 'Included components: ["calculator-runtime"]; regulation packs: []' ] ||
  { echo "FAIL default non-optional components"; exit 1; }
[ "$(run_arm --mode offline --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only | grep 'Included components:')" = 'Included components: ["calculator-runtime","spiderclaw"]; regulation packs: []' ] ||
  { echo "FAIL SpiderClaw is not a default on supported ARM64 Linux"; exit 1; }
[ "$(run_arm --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --plan-only | grep 'Included components:')" = 'Included components: ["calculator-runtime","evidence","spiderclaw"]; regulation packs: []' ] ||
  { echo "FAIL explicit unrelated picks bypassed the mandatory Linux ARM64 SpiderClaw component"; exit 1; }
[[ "$(run --mode offline --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only | grep 'Included components:')" != *spiderclaw* ]] ||
  { echo "FAIL unsupported x86_64 default unexpectedly selected SpiderClaw"; exit 1; }
set +e
unsupported_spider="$(run --mode offline --component spiderclaw --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only 2>&1)"; unsupported_spider_rc=$?
set -e
[ "$unsupported_spider_rc" -ne 0 ] && grep -q 'Manifest validation failed' <<<"$unsupported_spider" ||
  { echo "FAIL explicit unsupported SpiderClaw selection was not rejected"; exit 1; }
[ ! -e "$FAKE/.guardian-posse" ] || { echo "FAIL plan-only mutation"; exit 1; }
mkdir -p "$ROLE_ROOT/etc/systemd/system"
printf 'owned by pre-existing role\n' >"$ROLE_ROOT/etc/systemd/system/spiderclaw.service"
printf '#!/usr/bin/env bash\necho spiderclaw-installer >> "${STAGE_MARKER:?}"\n' >"$FAKE/scripts/offline/install-spiderclaw.sh"
chmod +x "$FAKE/scripts/offline/install-spiderclaw.sh"
set +e
collision_out="$(run_arm_root --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start 2>&1)"; collision_rc=$?
set -e
[ "$collision_rc" -ne 0 ] &&
  grep -q 'Existing operational role state detected' <<<"$collision_out" &&
  [ ! -e "$FAKE/.guardian-posse" ] &&
  [ ! -e "$STAGE_MARKER" ] &&
  grep -qx 'owned by pre-existing role' "$ROLE_ROOT/etc/systemd/system/spiderclaw.service" ||
  { echo "FAIL role/unit collision was not refused before package mutation"; exit 1; }
# Networking defaults to none and configuration is fail-closed until all three
# explicit operator inputs are present. These are plan-only checks: no scanner
# or network/device command can be invoked.
grep -q 'Networking mode: none' <<<"$plan1" || { echo "FAIL networking default"; exit 1; }
set +e
network_guard="$(run --mode offline --networking-mode configure --component calculator-runtime --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only 2>&1)"; rc=$?
set -e
[ "$rc" -ne 0 ] && grep -q 'NetworkTarget\|network-target' <<<"$network_guard" ||
  { echo "FAIL network configure target guard"; exit 1; }
set +e
network_guard="$(run --mode offline --networking-mode configure --network-target hub-a --component calculator-runtime --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only 2>&1)"; rc=$?
set -e
[ "$rc" -ne 0 ] && grep -q 'operator-approval' <<<"$network_guard" ||
  { echo "FAIL network operator approval guard"; exit 1; }
set +e
network_guard="$(run --mode offline --networking-mode configure --network-target hub-a --operator-approval --component calculator-runtime --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only 2>&1)"; rc=$?
set -e
[ "$rc" -ne 0 ] && grep -q 'rollback-acknowledgment' <<<"$network_guard" ||
  { echo "FAIL network rollback acknowledgment guard"; exit 1; }
set +e
leak="$(run --mode offline --secret-ref DATABASE_URL=actual-secret-value --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --plan-only 2>&1)"; rc=$?
set -e
[ "$rc" -ne 0 ] && ! grep -q 'actual-secret-value' <<<"$leak" || { echo "FAIL secret handling"; exit 1; }
# Legacy installer must stop before corepack/npm/package-manager downloads when
# the sovereign launcher exports strict mode.
STRICT_ROOT="$TMP/strict"; mkdir -p "$STRICT_ROOT/scripts/offline" "$TMP/strict-bin"
cp "$ROOT/scripts/offline/install.sh" "$STRICT_ROOT/scripts/offline/install.sh"
printf '#!/bin/sh\necho 20\n' >"$TMP/strict-bin/node"; chmod +x "$TMP/strict-bin/node"
ln -s /usr/bin/dirname "$TMP/strict-bin/dirname"
ln -s /usr/bin/uname "$TMP/strict-bin/uname"
set +e
strict_out="$(PATH="$TMP/strict-bin:/bin:/usr/bin" GP_STRICT_OFFLINE=1 /bin/bash "$STRICT_ROOT/scripts/offline/install.sh" --strict-offline --skip-start 2>&1)"; strict_rc=$?
set -e
[ "$strict_rc" -ne 0 ] && grep -q 'automatic corepack/npm installation is disabled' <<<"$strict_out" ||
  { echo "FAIL strict mode did not block legacy network install"; exit 1; }
# Exercise the install.sh dependency block itself: an existing verified bundle
# must bypass both network-capable pnpm commands.
mkdir -p "$TMP/dependency-root/node_modules" "$TMP/dependency-bin"
cat >"$TMP/dependency-bin/pnpm" <<'SH'
#!/bin/sh
echo "$*" >>"${PNPM_MARKER:?}"
SH
chmod +x "$TMP/dependency-bin/pnpm"
dependency_block="$(awk '/^bold "5\\. Installing dependencies"/{on=1} /^bold "6\\. Applying database schema"/{on=0} on' "$ROOT/scripts/offline/install.sh")"
PNPM_MARKER="$TMP/pnpm-calls" PATH="$TMP/dependency-bin:$PATH" REPO_ROOT="$TMP/dependency-root" STRICT_OFFLINE=1 \
  /bin/bash -c 'bold(){ :; }; info(){ :; }; warn(){ :; }; offline_missing(){ exit 90; }; eval "$1"' _ "$dependency_block"
[ ! -e "$TMP/pnpm-calls" ] || { echo "FAIL strict existing node_modules invoked pnpm install/approve-builds"; exit 1; }
run_root --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start >/dev/null
cfg="$FAKE/.guardian-posse/sovereign-package.env.template"; receipt="$FAKE/.guardian-posse/sovereign-installation-receipt.json"
sum1="$(sha256sum "$cfg" | awk '{print $1}')"
run_root --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start >/dev/null
[ "$sum1" = "$(sha256sum "$cfg" | awk '{print $1}')" ] || { echo "FAIL config idempotence"; exit 1; }
grep -q '"state": "NOT_READY"' "$receipt" || { echo "FAIL NOT_READY receipt"; exit 1; }
grep -q '"signed": false' "$receipt" && grep -q '"integrity"' "$receipt" && grep -q '"readinessProbes"' "$receipt" ||
  { echo "FAIL receipt integrity/signature/probe evidence"; exit 1; }
node -e 'const r=require(process.argv[1]);process.exit(r.networking?.mode==="none"&&r.networking.deviceChangesApplied===false&&r.networkDeviceChanges===false?0:1)' "$receipt" ||
  { echo "FAIL truthful default networking receipt"; exit 1; }
grep -q '"ready": false' "$receipt" || { echo "FAIL selected missing probe did not keep receipt NOT_READY"; exit 1; }
node -e '
 const r=JSON.parse(require("fs").readFileSync(process.argv[1]));
 const s=r.stages.filter(x=>x.id==="calculator-runtime");
 const start=r.stages.find(x=>x.id==="runtime-start");
  process.exit(s.length===1&&s[0].status==="pending"&&
   !r.stages.some(x=>x.id==="base-package"||x.id==="local-governance-provisioning")&&
    start&&start.status==="pending"&&r.readinessProbes.length===5&&r.readinessProbes.every(x=>x.ready===false)&&
   r.integrity.artifacts.length===4&&r.integrity.artifacts.every(x=>x.status==="passed"&&x.path&&x.expectedSha256===x.actualSha256)?0:1);
' "$receipt" || { echo "FAIL mapped component duplicated as pending"; exit 1; }
grep -qx 'install-calculator-runtime.sh' "$STAGE_MARKER" && ! grep -q 'install.sh\|build-codebook.sh\|provision-governed-nucleus-runtime.sh' "$STAGE_MARKER" ||
  { echo "FAIL unselected stages ran"; exit 1; }
# Exercise distinct local URLs and prove an arbitrary host is rejected without
# ever being handed to curl.
cat >"$TMP/bin/curl" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"${CURL_MARKER:?}"
last="${!#}"
case "$last" in
  *"/relative") status=204 ;;
  "http://localhost:7340/distinct"*) status=201 ;;
  *) status=200 ;;
esac
[[ " $* " == *" -w "* ]] && printf '%s' "$status"
exit 0
SH
chmod +x "$TMP/bin/curl"
export CURL_MARKER="$TMP/curl-calls"
run_root --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive >/dev/null
node -e '
 const r=JSON.parse(require("fs").readFileSync(process.argv[1]));
 const start=r.stages.find(x=>x.id==="runtime-start"), probes=r.readinessProbes;
  process.exit(start&&start.status==="passed"&&start.pid===null&&
    probes.some(x=>x.type==="supervisor-identity"&&x.ready&&x.runId===r.runId&&x.releaseId===r.runtimeReleaseId)&&
     probes.some(x=>x.probe?.path==="/relative"&&x.ready&&x.live===true)&&
     probes.some(x=>x.probe?.url==="http://localhost:7340/distinct"&&x.ready&&x.live===true)&&
    probes.some(x=>x.probe?.url==="https://example.com/forbidden"&&!x.ready&&/rejected/.test(x.detail))&&
    probes.some(x=>x.probe?.path==="/private"&&!x.ready&&/authentication/.test(x.detail))?0:1);
' "$receipt" || { echo "FAIL local URL/start/auth readiness lifecycle"; exit 1; }
node -e '
 const r=JSON.parse(require("fs").readFileSync(process.argv[1])), included=[...new Set(r.includedComponentIds)];
 const allLive=included.every(id=>r.readinessProbes.some(p=>p.componentId===id&&p.ready===true&&p.live===true));
 process.exit(r.state==="READY"&&!allLive?1:0);
' "$receipt" || { echo "FAIL receipt reported READY without every component-specific live probe"; exit 1; }
! grep -q 'example.com\\|/private' "$CURL_MARKER" || { echo "FAIL forbidden/authless probe reached curl"; exit 1; }
# A separately packaged calculator no longer depends on a compiled route marker
# in the shared API runtime.
printf 'compiled runtime without selected route\n' >"$FAKE/runtime.bin"
NO_MARKER_HASH="$(sha256sum "$FAKE/runtime.bin" | awk '{print $1}')"
node - "$FAKE/artifacts/api-server/src/data/sovereign-package-manifest.json" "$NO_MARKER_HASH" <<'NODE'
const fs=require("fs"); const [file,hash]=process.argv.slice(2),m=JSON.parse(fs.readFileSync(file));
for(const c of m.components) for(const a of c.deliveryIntegrity.artifacts) if(a.path==="runtime.bin") a.sha256=hash;
fs.writeFileSync(file,JSON.stringify(m));
NODE
run_root --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start >/dev/null
node -e '
 const r=JSON.parse(require("fs").readFileSync(process.argv[1]));
 const s=r.stages.filter(x=>x.id==="calculator-runtime");
 process.exit(s.length===1&&s[0].status==="pending"?0:1);
' "$receipt" || { echo "FAIL separate calculator package inherited shared-runtime marker"; exit 1; }
# Restore the approved declaration, then tamper the file without changing it.
printf 'compiled recommend-calculators route marker\n' >"$FAKE/runtime.bin"
node - "$FAKE/artifacts/api-server/src/data/sovereign-package-manifest.json" "$RUNTIME_HASH" <<'NODE'
const fs=require("fs"); const [file,hash]=process.argv.slice(2),m=JSON.parse(fs.readFileSync(file));
for(const c of m.components) for(const a of c.deliveryIntegrity.artifacts) if(a.path==="runtime.bin") a.sha256=hash;
fs.writeFileSync(file,JSON.stringify(m));
NODE
# A changed declared artifact must abort before an installer can be called and
# leave per-component expected/actual evidence in the NOT_READY receipt.
stage_count="$(wc -l <"$STAGE_MARKER")"
printf 'tampered fixture runtime\n' >"$FAKE/runtime.bin"
set +e
integrity_out="$(run_root --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start 2>&1)"; integrity_rc=$?
set -e
[ "$integrity_rc" -ne 0 ] && [ "$stage_count" = "$(wc -l <"$STAGE_MARKER")" ] &&
  grep -q 'delivered-artifact integrity verification failed' <<<"$integrity_out" &&
  grep -q '"actualSha256"' "$receipt" && grep -q '"status": "failed"' "$receipt" ||
  { echo "FAIL integrity mismatch did not abort before stages"; exit 1; }
set +e
cp "$ROOT/scripts/offline/finetune-regulations.sh" "$FAKE/scripts/offline/finetune-regulations-real.sh"
lora="$(bash "$FAKE/scripts/offline/finetune-regulations-real.sh" --lora 2>&1)"; rc=$?
set -e
[ "$rc" -ne 0 ] && grep -q 'Apple Silicon macOS' <<<"$lora" && [ ! -e "$FAKE/.nucleus/modelfiles/gp-governer.Modelfile" ] ||
  { echo "FAIL unsupported LoRA created context fallback"; exit 1; }

# Exercise the real supervisor: refuse the control port, prove a candidate's
# identity before cutover, and preserve that runtime when a replacement lies.
SROOT="$TMP/supervisor-repo"
mkdir -p "$SROOT/scripts/offline" "$SROOT/artifacts/api-server/dist" "$SROOT/.guardian-posse"
cp "$ROOT/scripts/offline/sovereign-runtime-supervisor.sh" "$SROOT/scripts/offline/"
cp "$ROOT/scripts/offline/sovereign-runtime-proxy.mjs" "$SROOT/scripts/offline/"
printf 'fixture entrypoint\n' >"$SROOT/artifacts/api-server/dist/index.mjs"
cat >"$SROOT/scripts/offline/start.sh" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
if [ "${SOVEREIGN_RELEASE_ID:-}" = "bad-release" ]; then
  sleep 30
  exit 1
fi
node - <<'NODE' &
const http=require("http");
const runId=process.env.SOVEREIGN_RUN_ID;
const releaseId=process.env.SOVEREIGN_RELEASE_ID;
const ports=[Number(process.env.PORT),Number(process.env.NUCLEUS_ENCODER_PORT),Number(process.env.NUCLEUS_DECODER_PORT),Number(process.env.GUARDIAN_PORT)];
for(const [i,port] of ports.entries()) http.createServer((req,res)=>{
  res.setHeader("content-type","application/json");
  res.end(i===0&&req.url==="/health/runtime-identity"
    ?JSON.stringify({status:"ok",ready:true,runId,releaseId,pid:process.pid})
    :JSON.stringify({status:"ok"}));
}).listen(port,"127.0.0.1");
NODE
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT INT TERM
wait "$server_pid"
SH
chmod +x "$SROOT/scripts/offline/start.sh"
LANE_PORTS="SOVEREIGN_LANE_A_API_PORT=28080 SOVEREIGN_LANE_A_ENCODER_PORT=27340 SOVEREIGN_LANE_A_DECODER_PORT=27341 SOVEREIGN_LANE_A_WEB_PORT=25173 SOVEREIGN_LANE_B_API_PORT=28081 SOVEREIGN_LANE_B_ENCODER_PORT=27342 SOVEREIGN_LANE_B_DECODER_PORT=27343 SOVEREIGN_LANE_B_WEB_PORT=25174 SOVEREIGN_STABLE_API_PORT=28100 SOVEREIGN_STABLE_ENCODER_PORT=27400 SOVEREIGN_STABLE_DECODER_PORT=27401 SOVEREIGN_STABLE_WEB_PORT=25200"
collision_result="$TMP/collision-result.json"
set +e
env $LANE_PORTS SOVEREIGN_REPO_ROOT="$SROOT" SOVEREIGN_RUNTIME_STATE_DIR="$SROOT/.guardian-posse/runtime" \
  bash "$SROOT/scripts/offline/sovereign-runtime-supervisor.sh" activate \
  --run-id collision-run --release-id collision-release --control-port 28080 \
  --result "$collision_result" --components calculator-runtime >/dev/null 2>&1
collision_rc=$?
set -e
[ "$collision_rc" -ne 0 ] && node -e 'const x=require(process.argv[1]);process.exit(x.state==="failed"&&x.rollback.outcome==="no_previous_runtime"?0:1)' "$collision_result" ||
  { echo "FAIL supervisor did not refuse control-port collision"; exit 1; }

ready_result="$TMP/ready-result.json"
env $LANE_PORTS SOVEREIGN_REPO_ROOT="$SROOT" SOVEREIGN_RUNTIME_STATE_DIR="$SROOT/.guardian-posse/runtime" \
  SOVEREIGN_ACTIVATION_ATTEMPTS=10 \
  bash "$SROOT/scripts/offline/sovereign-runtime-supervisor.sh" activate \
  --run-id ready-run --release-id ready-release --control-port 8080 \
  --result "$ready_result" --components calculator-runtime >/dev/null
active_pid="$(node -e 'const x=require(process.argv[1]);process.stdout.write(String(x.supervisorPid))' "$ready_result")"
node -e 'const x=require(process.argv[1]);process.exit(x.state==="ready"&&x.runId==="ready-run"&&x.releaseId==="ready-release"&&x.activePort===28100?0:1)' "$ready_result" ||
  { echo "FAIL supervisor did not record identity-bound cutover"; kill "$active_pid" 2>/dev/null || true; exit 1; }

failed_result="$TMP/failed-replacement.json"
set +e
env $LANE_PORTS SOVEREIGN_REPO_ROOT="$SROOT" SOVEREIGN_RUNTIME_STATE_DIR="$SROOT/.guardian-posse/runtime" \
  SOVEREIGN_ACTIVATION_ATTEMPTS=2 \
  bash "$SROOT/scripts/offline/sovereign-runtime-supervisor.sh" activate \
  --run-id bad-run --release-id bad-release --control-port 8080 \
  --result "$failed_result" --components calculator-runtime >/dev/null 2>&1
failed_rc=$?
set -e
[ "$failed_rc" -ne 0 ] && kill -0 "$active_pid" 2>/dev/null &&
  node -e 'const fs=require("fs"),x=require(process.argv[1]),a=JSON.parse(fs.readFileSync(process.argv[2]));process.exit(x.state==="failed"&&x.rollback.outcome==="preserved_previous"&&a.runId==="ready-run"?0:1)' \
    "$failed_result" "$SROOT/.guardian-posse/runtime/active.json" ||
  { echo "FAIL failed cutover did not preserve previous runtime"; kill "$active_pid" 2>/dev/null || true; exit 1; }
kill "$active_pid" 2>/dev/null || true
proxy_pid="$(cat "$SROOT/.guardian-posse/runtime/proxy.pid" 2>/dev/null || true)"
[ -z "$proxy_pid" ] || kill "$proxy_pid" 2>/dev/null || true
echo "PASS sovereign orchestration focused tests"