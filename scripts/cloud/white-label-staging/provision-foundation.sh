#!/usr/bin/env bash
# Run from an already-authorized Google Cloud operator's Cloud Shell.
set -euo pipefail
export CLOUDSDK_CORE_DISABLE_PROMPTS=1
project=white-label-platform-515500
region=us-central1
zone=us-central1-a
network=gp-wl-staging-network
subnet=gp-wl-staging-subnet
vm=gp-wl-staging-vm
address=gp-wl-staging-ip
firewall=gp-wl-staging-iap-ssh
common=(--project="$project" --quiet)
mode="${1:---check}"
[[ $# -le 1 && ( "$mode" == --check || "$mode" == --apply || "$mode" == --resume-address ) ]] ||
  { echo 'Use --check, --apply, or --resume-address.' >&2; exit 2; }
command -v jq >/dev/null
log=$(mktemp)
trap 'rm -f "$log"' EXIT

# Aggregated list calls can emit partial results but exit successfully.
read_clean() {
  local value
  if ! value=$(gcloud "$@" 2>"$log") || [[ -s "$log" ]]; then
    printf 'STOP: gcloud %s %s returned an error or warning.\n' "$1" "$2" >&2
    return 1
  fi
  printf '%s\n' "$value"
}

read_clean projects describe "$project" --quiet --format=json |
  jq -e --arg project "$project" '.projectId == $project and .lifecycleState == "ACTIVE"' >/dev/null
read_clean billing projects describe "$project" --quiet --format=json |
  jq -e --arg project "$project" '.projectId == $project and .billingEnabled == true' >/dev/null
read_clean services list --enabled "${common[@]}" --format=json |
  jq -e 'map(.config.name) | index("compute.googleapis.com") != null and index("iap.googleapis.com") != null' >/dev/null
read_clean compute zones describe "$zone" "${common[@]}" --format=json |
  jq -e '.status == "UP"' >/dev/null
read_clean compute machine-types describe e2-standard-2 --zone="$zone" "${common[@]}" --format=json |
  jq -e '.guestCpus == 2 and .memoryMb == 8192' >/dev/null
read_clean compute regions describe "$region" "${common[@]}" --format=json |
  jq -e 'def room($metric; $n): any(.quotas[]; .metric == $metric and (.limit - .usage) >= $n);
    room("CPUS";2) and room("E2_CPUS";2) and room("DISKS_TOTAL_GB";80) and
    room("IN_USE_ADDRESSES";1) and room("INSTANCES";1)' >/dev/null
for kind in instances disks addresses networks subnets firewall-rules; do
  args=("$kind")
  if [[ "$kind" == subnets ]]; then args=(networks subnets); fi
  expected=
  if [[ "$mode" == --resume-address ]]; then
    case "$kind" in
      networks) expected=$network;;
      subnets) expected=$subnet;;
      firewall-rules) expected=$firewall;;
    esac
  fi
  inventory=$(read_clean compute "${args[@]}" list "${common[@]}" --format=json)
  if ! jq -e --arg expected "$expected" '
    type == "array" and all(.[]; (.name | type) == "string") and
    ([.[] | .name | select(startswith("gp-wl-staging"))] == (if $expected == "" then [] else [$expected] end))' \
    <<<"$inventory" >/dev/null; then
    echo "STOP: $kind inventory is incomplete, malformed or does not match the expected staging resources." >&2
    exit 1
  fi
  printf '%s: inventory matches expected state\n' "$kind"
done
verify_firewall() {
  read_clean compute firewall-rules describe "$firewall" "${common[@]}" --format=json |
    jq -e --arg n "/projects/$project/global/networks/$network" '
      (.network | endswith($n)) and .direction == "INGRESS" and .disabled == false and
      .sourceRanges == ["35.235.240.0/20"] and .targetTags == ["gp-wl-staging"] and
      .allowed == [{"IPProtocol":"tcp","ports":["22"]}]' >/dev/null
}
if [[ "$mode" == --resume-address ]]; then
  # Adopt only the exact known partial foundation, never an existing VM or IP.
  read_clean compute networks describe "$network" "${common[@]}" --format=json |
    jq -e '.autoCreateSubnetworks == false and ((.peerings // []) | length == 0)' >/dev/null
  read_clean compute networks subnets describe "$subnet" "${common[@]}" --region="$region" --format=json |
    jq -e --arg n "/projects/$project/global/networks/$network" '
      (.network | endswith($n)) and .ipCidrRange == "10.91.44.0/24" and .stackType == "IPV4_ONLY"' >/dev/null
  verify_firewall
  read_clean compute firewall-rules list "${common[@]}" --format=json |
    jq -e --arg n "/projects/$project/global/networks/$network" --arg f "$firewall" '
      [.[] | select(.network | endswith($n)) | .name] == [$f]' >/dev/null
fi
image=$(read_clean compute images describe-from-family debian-12 --project=debian-cloud --quiet --format='value(selfLink)')
[[ "$image" =~ ^https://www.googleapis.com/compute/v1/projects/debian-cloud/global/images/debian-12-[a-z0-9-]+$ ]] ||
  { echo 'STOP: unexpected Debian image' >&2; exit 1; }
echo 'PREFLIGHT_OK: project, billing, APIs, regional quotas, names and Debian image checked.'
[[ "$mode" != --check ]] || exit 0
[[ "${WL_STAGING_SSH_REVIEW:-}" == allowed ]] ||
  { echo 'STOP: confirm the policy reviewer covered this operator and target before setting WL_STAGING_SSH_REVIEW=allowed.' >&2; exit 1; }

echo 'Creating approved billable resources. No public inbound rules or external NIC.'
trap 'echo "STOP: apply or verification failed. Resources may exist and incur charges. Inspect; do not blindly retry or delete." >&2' ERR
if [[ "$mode" == --apply ]]; then
  gcloud compute networks create "$network" "${common[@]}" --subnet-mode=custom
  gcloud compute networks subnets create "$subnet" "${common[@]}" \
    --network="$network" --region="$region" --range=10.91.44.0/24
  gcloud compute firewall-rules create "$firewall" "${common[@]}" \
    --network="$network" --direction=INGRESS --action=ALLOW --rules=tcp:22 \
    --source-ranges=35.235.240.0/20 --target-tags=gp-wl-staging
fi
# Regional external IPv4 is the default. --ip-version is not accepted here.
gcloud compute addresses create "$address" "${common[@]}" --region="$region"
gcloud compute instances create "$vm" "${common[@]}" --zone="$zone" \
  --machine-type=e2-standard-2 --subnet="$subnet" --no-address \
  --no-service-account --no-scopes --image="$image" --tags=gp-wl-staging \
  --boot-disk-size=30GB --boot-disk-type=pd-balanced \
  --create-disk=name=gp-wl-staging-data,device-name=gp-wl-staging-data,size=50GB,type=pd-balanced,auto-delete=no \
  --metadata=enable-oslogin=TRUE,block-project-ssh-keys=TRUE,serial-port-enable=FALSE,disable-legacy-endpoints=TRUE \
  --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring

read_clean compute instances describe "$vm" "${common[@]}" --zone="$zone" --format=json |
  jq -e '.status == "RUNNING" and ((.serviceAccounts // []) | length == 0) and
    (.networkInterfaces | length == 1) and
    all(.networkInterfaces[]; ((.accessConfigs // []) | length == 0) and ((.ipv6AccessConfigs // []) | length == 0)) and
    .shieldedInstanceConfig.enableSecureBoot == true and (.disks | length == 2)' >/dev/null
verify_firewall
read_clean compute addresses describe "$address" "${common[@]}" --region="$region" --format=json |
  jq -e '.status == "RESERVED" and .addressType == "EXTERNAL" and ((.users // []) | length == 0)' >/dev/null
echo 'FOUNDATION_VERIFIED: address reserved and not attached. Verify actual IAP SSH separately.'
