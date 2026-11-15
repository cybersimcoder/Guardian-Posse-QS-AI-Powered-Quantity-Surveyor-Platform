#!/usr/bin/env bash
# Operator-run Cloud Shell foundation only. No application, secrets or IAM grants.
# Does not install the signed payload or constitute production acceptance.
set -euo pipefail
export CLOUDSDK_CORE_DISABLE_PROMPTS=1
PROJECT="creatorvault-467515"
REGION="us-central1"
ZONE="us-central1-a"
NET="gp-cloud-pilot"
SUBNET="gp-cloud-pilot-central1"
ROUTER="gp-cloud-pilot-router"
VM="gp-cloud-pilot-1"
COMMON=(--project="$PROJECT" --quiet)
command -v jq >/dev/null
command -v python3 >/dev/null

if [[ "${1:-}" != "--apply" || "$#" != 1 ]]; then
  echo "Usage: bash provision-pilot-foundation.sh --apply"
  echo "Creates approved billable pilot infrastructure. No automatic deletion or rollback."
  exit 2
fi

gcloud billing projects describe "$PROJECT" --quiet --format=json |
  jq -e '.projectId == "creatorvault-467515" and .billingEnabled == true' >/dev/null
gcloud compute regions describe "$REGION" "${COMMON[@]}" --format=json |
  jq -e '.status == "UP" and
    any(.quotas[]; .metric == "E2_CPUS" and (.limit - .usage) >= 2) and
    any(.quotas[]; .metric == "DISKS_TOTAL_GB" and (.limit - .usage) >= 80)' >/dev/null
gcloud compute machine-types describe e2-standard-2 "${COMMON[@]}" \
  --zone="$ZONE" --format=json |
  jq -e '.guestCpus == 2 and .memoryMb == 8192' >/dev/null

# Each list must succeed. Any existing pilot-prefixed resource stops all creation.
# This deliberately refuses partial retries rather than silently adopting state.
for KIND in instances disks networks firewall-rules routers addresses; do
  NAMES="$(gcloud compute "$KIND" list "${COMMON[@]}" --format='value(name)')"
  if grep -q '^gp-cloud-pilot' <<< "$NAMES"; then
    echo "STOP: existing pilot-prefixed $KIND found. Inspect before retrying." >&2
    exit 1
  fi
done
SUBNETS="$(gcloud compute networks subnets list "${COMMON[@]}" \
  --format='json(name,ipCidrRange,secondaryIpRanges)')"
printf '%s' "$SUBNETS" | python3 -c '
import ipaddress, json, sys
candidate = ipaddress.ip_network("10.90.0.0/24")
for subnet in json.load(sys.stdin):
    if subnet["name"].startswith("gp-cloud-pilot"):
        raise SystemExit("STOP: existing pilot subnet")
    ranges = [subnet.get("ipCidrRange")] + [
        item.get("ipCidrRange") for item in subnet.get("secondaryIpRanges", [])]
    if any(candidate.overlaps(ipaddress.ip_network(r)) for r in ranges if r):
        raise SystemExit("STOP: proposed subnet overlaps an existing range")
'

IMAGE="$(gcloud compute images describe-from-family debian-12 \
  --project=debian-cloud --quiet --format='value(selfLink)')"
[[ "$IMAGE" == https://www.googleapis.com/compute/v1/projects/debian-cloud/global/images/debian-12-* ]] ||
  { echo "STOP: unexpected Debian image identity" >&2; exit 1; }
echo "Resolved OS image: $IMAGE"
echo "Creating one private E2 VM, 80 GiB disks and bounded pilot NAT."
echo "This starts billing within the approved USD 100/month operating target."
trap 'echo "STOP: command failed. Earlier resources may remain billable; do not rerun blindly or delete them automatically." >&2' ERR

gcloud compute networks create "$NET" "${COMMON[@]}" --subnet-mode=custom
gcloud compute networks subnets create "$SUBNET" "${COMMON[@]}" \
  --network="$NET" --region="$REGION" --range=10.90.0.0/24 \
  --enable-private-ip-google-access
gcloud compute firewall-rules create gp-cloud-pilot-iap-ssh "${COMMON[@]}" \
  --network="$NET" --direction=INGRESS --priority=1000 \
  --action=ALLOW --rules=tcp:22 --source-ranges=35.235.240.0/20 \
  --target-tags=gp-cloud-pilot
# Installation egress only; this is NOT a domain allowlist or live-data boundary.
gcloud compute firewall-rules create gp-cloud-pilot-install-web "${COMMON[@]}" \
  --network="$NET" --direction=EGRESS --priority=1000 \
  --action=ALLOW --rules=tcp:80,tcp:443 --destination-ranges=0.0.0.0/0 \
  --target-tags=gp-cloud-pilot
gcloud compute firewall-rules create gp-cloud-pilot-deny-other-egress "${COMMON[@]}" \
  --network="$NET" --direction=EGRESS --priority=2000 \
  --action=DENY --rules=all --destination-ranges=0.0.0.0/0 \
  --target-tags=gp-cloud-pilot
# Google metadata/DNS traffic is governed by platform rules, not these VPC rules.
gcloud compute routers create "$ROUTER" "${COMMON[@]}" \
  --network="$NET" --region="$REGION"
gcloud compute routers nats create gp-cloud-pilot-nat "${COMMON[@]}" \
  --router="$ROUTER" --region="$REGION" \
  --nat-custom-subnet-ip-ranges="$SUBNET" --auto-allocate-nat-external-ips \
  --enable-logging --log-filter=ERRORS_ONLY
gcloud compute instances create "$VM" "${COMMON[@]}" \
  --zone="$ZONE" --machine-type=e2-standard-2 --subnet="$SUBNET" \
  --no-address --no-service-account --no-scopes \
  --image="$IMAGE" --boot-disk-size=30GB --boot-disk-type=pd-balanced \
  --create-disk=name=gp-cloud-pilot-data,device-name=gp-cloud-pilot-data,size=50GB,type=pd-balanced,auto-delete=no \
  --tags=gp-cloud-pilot --labels=purpose=synthetic-pilot \
  --metadata=enable-oslogin=TRUE,block-project-ssh-keys=TRUE,serial-port-enable=FALSE,disable-legacy-endpoints=TRUE \
  --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring

gcloud compute instances describe "$VM" "${COMMON[@]}" --zone="$ZONE" \
  --format=json |
  jq -e '.status == "RUNNING" and
    ([.networkInterfaces[] | (.accessConfigs // [])[]] | length) == 0 and
    ((.serviceAccounts // []) | length) == 0 and
    .shieldedInstanceConfig.enableSecureBoot == true' >/dev/null
echo "FOUNDATION_CREATED: no application installed, no database initialized."
echo "Next: verify IAP access without granting new roles:"
echo "gcloud compute ssh $VM --project=$PROJECT --zone=$ZONE --tunnel-through-iap --command='uname -m; cat /etc/os-release'"
