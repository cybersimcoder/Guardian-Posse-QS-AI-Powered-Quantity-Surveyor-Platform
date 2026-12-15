#!/usr/bin/env bash
# Guardian Posse — Azure Government (AzureUSGovernment) FIPS Enclave Provisioner
#
# DRY-RUN BY DEFAULT. Pass --apply to execute Azure CLI commands.
# Targets AzureUSGovernment (usgovvirginia by default) — never commercial Azure.
#
# Prerequisites:
#   1. Approved Azure Government subscription (contractor/solution-provider route).
#   2. Azure CLI installed (`az`) and signed in under AzureUSGovernment:
#        az cloud set --name AzureUSGovernment
#        az login
#
# Usage:
#   bash scripts/azure-fips/provision-azure-gov-fips.sh \
#     --rg gp-enclave-gov-rg \
#     --location usgovvirginia \
#     --vm gp-enclave-fips-01 \
#     --kv gp-enclave-gov-kv01 \
#     --admin-cidr 203.0.113.10/32 \
#     [--apply]

set -euo pipefail

APPLY=0
RG="${AZURE_GOV_RG:-gp-enclave-gov-rg}"
LOCATION="${AZURE_GOV_REGION:-usgovvirginia}"
VM_NAME="${AZURE_GOV_VM:-gp-enclave-fips-01}"
KV_NAME="${AZURE_GOV_KV:-}"
VNET_NAME="${AZURE_GOV_VNET:-gp-enclave-gov-vnet}"
SUBNET_NAME="${AZURE_GOV_SUBNET:-enclave-subnet}"
NSG_NAME="${AZURE_GOV_NSG:-gp-enclave-gov-nsg}"
VM_SIZE="${AZURE_GOV_VM_SIZE:-Standard_D4s_v5}"
VM_IMAGE="${AZURE_GOV_VM_IMAGE:-Canonical:ubuntu-24_04-lts-fips:minimal-fips:latest}"
ADMIN_USER="${AZURE_GOV_ADMIN_USER:-gpadmin}"
ADMIN_CIDR="${AZURE_GOV_ADMIN_CIDR:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --apply) APPLY=1; shift ;;
    --rg) RG="$2"; shift 2 ;;
    --location) LOCATION="$2"; shift 2 ;;
    --vm) VM_NAME="$2"; shift 2 ;;
    --kv) KV_NAME="$2"; shift 2 ;;
    --size) VM_SIZE="$2"; shift 2 ;;
    --image) VM_IMAGE="$2"; shift 2 ;;
    --admin-cidr) ADMIN_CIDR="$2"; shift 2 ;;
    -h|--help)
      sed -n '2,25p' "$0"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

case "$LOCATION" in
  usgovvirginia|usgovtexas|usgovarizona|usdodeast|usdodcentral) ;;
  *)
    echo "ERROR: Location '$LOCATION' is not an approved Azure Government region." >&2
    exit 2
    ;;
esac

if [[ -z "$KV_NAME" ]]; then
  KV_NAME="gp-enclave-kv-$(printf '%s' "$RG" | tr -cd 'a-z0-9' | head -c 10)"
fi

if [[ -z "$ADMIN_CIDR" || "$ADMIN_CIDR" == "0.0.0.0/0" || "$ADMIN_CIDR" == "*" ]]; then
  echo "ERROR: Pass an explicit --admin-cidr <YOUR_IP/32> (never 0.0.0.0/0)." >&2
  exit 2
fi

run_cmd() {
  if [[ "$APPLY" -eq 1 ]]; then
    echo "+ $*"
    "$@"
  else
    echo "[DRY-RUN] $*"
  fi
}

echo "=== Guardian Posse Azure Government FIPS Enclave Plan ==="
echo "  Cloud:      AzureUSGovernment"
echo "  Region:     $LOCATION"
echo "  RG:         $RG"
echo "  VM:         $VM_NAME ($VM_SIZE, image: $VM_IMAGE)"
echo "  Key Vault:  $KV_NAME (Premium HSM-backed, *.vault.usgovcloudapi.net)"
echo "  Admin CIDR: $ADMIN_CIDR"
echo "  Mode:       $([[ "$APPLY" -eq 1 ]] && echo APPLY || echo DRY-RUN)"
echo ""

run_cmd az cloud set --name AzureUSGovernment
run_cmd az group create --name "$RG" --location "$LOCATION"

# Network Security Group: restricted SSH from operator CIDR only + default-deny internet egress
run_cmd az network nsg create --resource-group "$RG" --name "$NSG_NAME" --location "$LOCATION"
run_cmd az network nsg rule create --resource-group "$RG" --nsg-name "$NSG_NAME" \
  --name AllowOperatorSsh --priority 100 --direction Inbound --access Allow \
  --protocol Tcp --source-address-prefixes "$ADMIN_CIDR" --destination-port-ranges 22
run_cmd az network nsg rule create --resource-group "$RG" --nsg-name "$NSG_NAME" \
  --name DenyInternetOutbound --priority 4000 --direction Outbound --access Deny \
  --protocol '*' --source-address-prefixes '*' --destination-address-prefixes Internet --destination-port-ranges '*'

run_cmd az network vnet create --resource-group "$RG" --name "$VNET_NAME" --location "$LOCATION" \
  --address-prefix 10.40.0.0/16 --subnet-name "$SUBNET_NAME" --subnet-prefixes 10.40.1.0/24 \
  --network-security-group "$NSG_NAME"

# Azure Key Vault Premium (HSM-backed) in *.vault.usgovcloudapi.net with RBAC + purge protection
run_cmd az keyvault create --resource-group "$RG" --name "$KV_NAME" --location "$LOCATION" \
  --sku premium --enable-rbac-authorization true --enable-purge-protection true --retention-days 90

# FIPS VM with System-Assigned Managed Identity (SSH key auth only, no password auth)
run_cmd az vm create --resource-group "$RG" --name "$VM_NAME" --location "$LOCATION" \
  --image "$VM_IMAGE" --size "$VM_SIZE" --admin-username "$ADMIN_USER" \
  --generate-ssh-keys --vnet-name "$VNET_NAME" --subnet "$SUBNET_NAME" \
  --nsg "$NSG_NAME" --assign-identity --public-ip-sku Standard

echo ""
if [[ "$APPLY" -eq 0 ]]; then
  echo "Dry-run complete. Re-run with --apply after reviewing the plan above."
else
  echo "Provisioning complete. Next steps:"
  echo "  1. Grant VM Managed Identity 'Key Vault Secrets User' on $KV_NAME."
  echo "  2. SSH to the VM and run verify-azure-fips-host.mjs --require-fips --json."
  echo "  3. Populate /etc/guardian-posse/azure-fips.env (chmod 0600) and start guardian-posse-azure-fips.service."
fi
