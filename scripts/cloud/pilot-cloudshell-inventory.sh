#!/usr/bin/env bash
# Run on the operator's authenticated Cloud Shell. Metadata only; no mutations.
set -euo pipefail
export CLOUDSDK_CORE_DISABLE_PROMPTS=1
PROJECT="creatorvault-467515"
REGION="us-central1"

printf '\n=== PROJECT ===\n'
gcloud projects describe "$PROJECT" --quiet \
  --format='json(projectId,name,lifecycleState,parent)'
printf '\n=== BILLING ENABLED ===\n'
gcloud billing projects describe "$PROJECT" --quiet \
  --format='json(projectId,billingEnabled)'
printf '\n=== ENABLED APIS ===\n'
SERVICES="$(gcloud services list --enabled --project="$PROJECT" --quiet \
  --format='value(config.name)')"
printf '%s\n' "$SERVICES"

if grep -Fxq 'compute.googleapis.com' <<< "$SERVICES"; then
  printf '\n=== VMS (ALL ZONES) ===\n'
  gcloud compute instances list --project="$PROJECT" --quiet \
    --format='json(name,zone,machineType,status)'
  printf '\n=== DISKS (ALL ZONES) ===\n'
  gcloud compute disks list --project="$PROJECT" --quiet \
    --format='json(name,zone,region,type,sizeGb,status)'
  printf '\n=== NETWORKS ===\n'
  gcloud compute networks list --project="$PROJECT" --quiet \
    --format='json(name,autoCreateSubnetworks)'
  printf '\n=== SUBNETS ===\n'
  gcloud compute networks subnets list --project="$PROJECT" --quiet \
    --format='json(name,region,network,ipCidrRange)'
  printf '\n=== FIREWALL RULES ===\n'
  gcloud compute firewall-rules list --project="$PROJECT" --quiet \
    --format='json(name,network,direction,priority,disabled)'
  printf '\n=== ROUTERS ===\n'
  gcloud compute routers list --project="$PROJECT" --quiet \
    --format='json(name,region,network)'
  printf '\n=== REGIONAL VM OFFERING (NOT A PRICE QUOTE) ===\n'
  gcloud compute machine-types describe e2-standard-2 \
    --project="$PROJECT" --zone="${REGION}-a" --quiet \
    --format='json(name,guestCpus,memoryMb)'
else
  printf '\nCOMPUTE_API_DISABLED: inventory unavailable, not empty. Nothing enabled.\n'
fi

if grep -Fxq 'cloudbuild.googleapis.com' <<< "$SERVICES"; then
  # These regions are relevant to the proposed pilot, not universal coverage.
  for location in global "$REGION"; do
    printf '\n=== BUILD TRIGGERS: %s ===\n' "$location"
    gcloud builds triggers list --project="$PROJECT" --region="$location" \
      --quiet --format='json(id,name,disabled)'
  done
else
  printf '\nBUILD_API_DISABLED: trigger inventory unavailable, not empty.\n'
fi
printf '\nREAD_ONLY_CHECKS_FINISHED: not a deployment or completeness certificate.\n'
