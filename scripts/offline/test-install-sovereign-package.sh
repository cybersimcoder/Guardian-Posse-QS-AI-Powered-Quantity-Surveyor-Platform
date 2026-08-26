#!/usr/bin/env bash
# Focused contract tests for sovereign package orchestration.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
FAKE="$TMP/repo"; mkdir -p "$FAKE/scripts/offline" "$FAKE/artifacts/api-server/src/data"
mkdir -p "$FAKE/node_modules" "$TMP/bin"
cp "$ROOT/scripts/offline/install-sovereign-package.sh" "$FAKE/scripts/offline/"
for s in install.sh build-codebook.sh provision-governed-nucleus-runtime.sh finetune-regulations.sh start.sh; do
  printf '#!/usr/bin/env bash\necho %s >> "${STAGE_MARKER:?}"\nexit 0\n' "$s" >"$FAKE/scripts/offline/$s"; chmod +x "$FAKE/scripts/offline/$s"
done
printf '#!/usr/bin/env bash\necho start.sh >> "${STAGE_MARKER:?}"\nsleep 3\n' >"$FAKE/scripts/offline/start.sh"
printf '#!/usr/bin/env bash\necho "psql (PostgreSQL) 15"\n' >"$TMP/bin/psql"
printf '#!/usr/bin/env bash\n[ "$1" = list ] && { echo "llama3.1 latest"; exit 0; }\nexit 0\n' >"$TMP/bin/ollama"
chmod +x "$TMP/bin/psql" "$TMP/bin/ollama"
cat >"$FAKE/artifacts/api-server/src/data/sovereign-package-manifest.json" <<'JSON'
{"manifestVersion":"1.0.0","packageId":"test-sovereign","version":"1","minimumDiskGb":0,"requiredTools":["bash","node"],"platforms":[{"id":"linux","architectures":[{"id":"x86_64"}]}],"regulationPacks":[{"id":"nrc"}],"components":[{"id":"calculator-runtime","dependencies":[],"secretReferences":["DATABASE_URL"],"readinessProbes":[{"type":"http","path":"/relative","expectedStatus":204,"authRequired":false}]},{"id":"evidence","optional":true,"dependencies":["calculator-runtime"],"secretReferences":["EVIDENCE_KEY"],"readinessProbes":[{"type":"http","url":"http://localhost:7340/distinct","expectedStatus":201,"authRequired":false},{"type":"http","url":"https://example.com/forbidden","expectedStatus":200,"authRequired":false},{"type":"http","path":"/private","expectedStatus":200,"authRequired":true}]}]}
JSON
export STAGE_MARKER="$TMP/stages"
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
plan1="$(run --mode offline --component evidence --regulation-pack nrc --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --plan-only)"
plan2="$(run --mode offline --regulation-pack nrc --component evidence --secret-ref EVIDENCE_KEY=vault://evidence --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only)"
[ "$plan1" = "$plan2" ] || { echo "FAIL deterministic plan"; exit 1; }
grep -q 'Manifest version: 1.0.0' <<<"$plan1" && grep -q 'Included components: \["calculator-runtime","evidence"\]' <<<"$plan1" ||
  { echo "FAIL component dependency closure plan"; exit 1; }
[ "$(run --mode offline --secret-ref DATABASE_URL=vault://db --non-interactive --plan-only | grep 'Included components:')" = 'Included components: ["calculator-runtime"]; regulation packs: []' ] ||
  { echo "FAIL default non-optional components"; exit 1; }
[ ! -e "$FAKE/.guardian-posse" ] || { echo "FAIL plan-only mutation"; exit 1; }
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
run --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start >/dev/null
cfg="$FAKE/.guardian-posse/sovereign-package.env.template"; receipt="$FAKE/.guardian-posse/sovereign-installation-receipt.json"
sum1="$(sha256sum "$cfg" | awk '{print $1}')"
run --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start >/dev/null
[ "$sum1" = "$(sha256sum "$cfg" | awk '{print $1}')" ] || { echo "FAIL config idempotence"; exit 1; }
grep -q '"state": "NOT_READY"' "$receipt" || { echo "FAIL NOT_READY receipt"; exit 1; }
grep -q '"signed": false' "$receipt" && grep -q '"integrity"' "$receipt" && grep -q '"readinessProbes"' "$receipt" ||
  { echo "FAIL receipt integrity/signature/probe evidence"; exit 1; }
grep -q '"ready": false' "$receipt" || { echo "FAIL selected missing probe did not keep receipt NOT_READY"; exit 1; }
node -e '
 const r=JSON.parse(require("fs").readFileSync(process.argv[1]));
 const s=r.stages.filter(x=>x.id==="calculator-runtime");
 const start=r.stages.find(x=>x.id==="runtime-start");
 process.exit(s.length===1&&s[0].status==="passed"&&!r.stages.some(x=>x.id==="calculator-runtime"&&x.status==="pending")&&
   !r.stages.some(x=>x.id==="base-package"||x.id==="local-governance-provisioning")&&
   start&&start.status==="pending"&&r.readinessProbes.length===4&&r.readinessProbes.every(x=>x.ready===false&&/skipped/.test(x.detail))&&
   r.integrity.artifacts.length===4&&r.integrity.artifacts.every(x=>x.status==="passed"&&x.path&&x.expectedSha256===x.actualSha256)?0:1);
' "$receipt" || { echo "FAIL mapped component duplicated as pending"; exit 1; }
grep -qx 'install.sh' "$STAGE_MARKER" && ! grep -q 'build-codebook.sh\|provision-governed-nucleus-runtime.sh' "$STAGE_MARKER" ||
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
run --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive >/dev/null
node -e '
 const r=JSON.parse(require("fs").readFileSync(process.argv[1]));
 const start=r.stages.find(x=>x.id==="runtime-start"), probes=r.readinessProbes;
 process.exit(start&&start.status==="passed"&&Number.isInteger(start.pid)&&
   probes.some(x=>x.probe.path==="/relative"&&x.ready)&&
   probes.some(x=>x.probe.url==="http://localhost:7340/distinct"&&x.ready)&&
   probes.some(x=>x.probe.url==="https://example.com/forbidden"&&!x.ready&&/rejected/.test(x.detail))&&
   probes.some(x=>x.probe.path==="/private"&&!x.ready&&/authentication/.test(x.detail))?0:1);
' "$receipt" || { echo "FAIL local URL/start/auth readiness lifecycle"; exit 1; }
! grep -q 'example.com\\|/private' "$CURL_MARKER" || { echo "FAIL forbidden/authless probe reached curl"; exit 1; }
# Integrity can pass while activation fails: replace the runtime with a
# correctly declared fixture that lacks the calculator route marker.
printf 'compiled runtime without selected route\n' >"$FAKE/runtime.bin"
NO_MARKER_HASH="$(sha256sum "$FAKE/runtime.bin" | awk '{print $1}')"
node - "$FAKE/artifacts/api-server/src/data/sovereign-package-manifest.json" "$NO_MARKER_HASH" <<'NODE'
const fs=require("fs"); const [file,hash]=process.argv.slice(2),m=JSON.parse(fs.readFileSync(file));
for(const c of m.components) for(const a of c.deliveryIntegrity.artifacts) if(a.path==="runtime.bin") a.sha256=hash;
fs.writeFileSync(file,JSON.stringify(m));
NODE
run --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start >/dev/null
node -e '
 const r=JSON.parse(require("fs").readFileSync(process.argv[1]));
 const s=r.stages.filter(x=>x.id==="calculator-runtime");
 process.exit(s.length===1&&s[0].status==="failed"&&/compiled-route-marker=missing/.test(s[0].detail)?0:1);
' "$receipt" || { echo "FAIL missing component activation marker was not failed"; exit 1; }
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
integrity_out="$(run --mode offline --component evidence --secret-ref DATABASE_URL=vault://db --secret-ref EVIDENCE_KEY=vault://evidence --non-interactive --skip-start 2>&1)"; integrity_rc=$?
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
echo "PASS sovereign orchestration focused tests"