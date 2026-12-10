#!/usr/bin/env bash
set -euo pipefail
script="$(cd "$(dirname "$0")" && pwd)/provision-foundation.sh"
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
export PATH="$root:$PATH" CALLS="$root/calls"
cat >"$root/gcloud" <<'MOCK'
#!/usr/bin/env bash
set -eu
echo "$*" >> "$CALLS"
network_url=https://www.googleapis.com/compute/v1/projects/white-label-platform-515500/global/networks/gp-wl-staging-network
case "$*" in
  'projects describe '*) echo '{"projectId":"white-label-platform-515500","lifecycleState":"ACTIVE"}';;
  'billing projects describe '*) echo '{"projectId":"white-label-platform-515500","billingEnabled":true}';;
  'services list '*) echo '[{"config":{"name":"compute.googleapis.com"}},{"config":{"name":"iap.googleapis.com"}}]';;
  'compute zones describe '*) echo '{"status":"UP"}';;
  'compute machine-types describe '*) echo '{"guestCpus":2,"memoryMb":8192}';;
  'compute regions describe '*) echo '{"quotas":[{"metric":"CPUS","limit":200,"usage":0},{"metric":"E2_CPUS","limit":24,"usage":0},{"metric":"DISKS_TOTAL_GB","limit":2048,"usage":0},{"metric":"IN_USE_ADDRESSES","limit":8,"usage":0},{"metric":"INSTANCES","limit":24,"usage":0}]}';;
  'compute disks list '*)
    if [[ "${MOCK_MODE:-}" == partial ]]; then echo 'WARNING: required compute.disks.list' >&2; fi
    if [[ "${MOCK_MODE:-}" == collision ]]; then echo '[{"name":"gp-wl-staging-data"}]'; else echo '[]'; fi;;
  'compute networks list '*)
    if [[ "${MOCK_MODE:-}" == resume* ]]; then echo '[{"name":"gp-wl-staging-network"}]'; else echo '[]'; fi;;
  'compute networks subnets list '*)
    if [[ "${MOCK_MODE:-}" == resume* ]]; then echo '[{"name":"gp-wl-staging-subnet"}]'; else echo '[]'; fi;;
  'compute firewall-rules list '*)
    if [[ "${MOCK_MODE:-}" == resume* ]]; then printf '[{"name":"gp-wl-staging-iap-ssh","network":"%s"}]\n' "$network_url"; else echo '[]'; fi;;
  'compute '*' list '*) echo '[]';;
  'compute images describe-from-family '*) echo 'https://www.googleapis.com/compute/v1/projects/debian-cloud/global/images/debian-12-test';;
  'compute '*' create '*) ;;
  'compute instances describe '*) echo '{"status":"RUNNING","disks":[{},{}],"networkInterfaces":[{}],"shieldedInstanceConfig":{"enableSecureBoot":true}}';;
  'compute networks describe '*) echo '{"autoCreateSubnetworks":false}';;
  'compute networks subnets describe '*) printf '{"network":"%s","ipCidrRange":"10.91.44.0/24","stackType":"IPV4_ONLY"}\n' "$network_url";;
  'compute firewall-rules describe '*)
    range=35.235.240.0/20
    if [[ "${MOCK_MODE:-}" == resume-drift ]]; then range=0.0.0.0/0; fi
    printf '{"network":"%s","direction":"INGRESS","disabled":false,"sourceRanges":["%s"],"targetTags":["gp-wl-staging"],"allowed":[{"IPProtocol":"tcp","ports":["22"]}]}\n' "$network_url" "$range";;
  'compute addresses describe '*) echo '{"status":"RESERVED","addressType":"EXTERNAL"}';;
  *) exit 19;;
esac
MOCK
chmod +x "$root/gcloud"
assert_no_writes() { if grep -q ' create ' "$CALLS"; then echo 'Unexpected write' >&2; exit 1; fi; }
bash "$script" --check | grep PREFLIGHT_OK
assert_no_writes
export WL_STAGING_SSH_REVIEW=allowed
for mode in partial collision; do
  if MOCK_MODE="$mode" bash "$script" --apply; then echo "Unexpected pass: $mode" >&2; exit 1; fi
  assert_no_writes
done
if WL_STAGING_SSH_REVIEW=unknown bash "$script" --apply; then exit 1; fi
assert_no_writes
bash "$script" --apply | grep FOUNDATION_VERIFIED
test "$(grep -c ' create ' "$CALLS")" -eq 5
grep -q 'instances create gp-wl-staging-vm.* --no-address --no-service-account --no-scopes' "$CALLS"
grep -q -- '--source-ranges=35.235.240.0/20' "$CALLS"
if grep -Eq 'services enable|iam-policy-binding| dns |--address=|--ip-version|0\.0\.0\.0/0' "$CALLS"; then exit 1; fi
: > "$CALLS"
if MOCK_MODE=resume-drift bash "$script" --resume-address; then exit 1; fi
assert_no_writes
MOCK_MODE=resume bash "$script" --resume-address | grep FOUNDATION_VERIFIED
test "$(grep -c ' create ' "$CALLS")" -eq 2
grep -q 'addresses create gp-wl-staging-ip' "$CALLS"
grep -q 'instances create gp-wl-staging-vm' "$CALLS"
if grep -Eq 'compute (networks|networks subnets|firewall-rules) create|--ip-version' "$CALLS"; then exit 1; fi
echo 'Guarded foundation checks passed against the synthetic gcloud fixture.'
