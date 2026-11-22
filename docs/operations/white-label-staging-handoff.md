# Dedicated white-label staging handoff

**Target hostname:** `pilot-staging.guardianposse.com`  
**Current state:** foundation running; IAP administrator access verified; application installation and protected-host rehearsal pending.

Use a new nonproduction host or a dedicated nonproduction VM approved for this
pilot. Do not reuse the existing cloud platform pilot, the shared Replit
deployment, the production database, or a live Hub. The hostname is approved
for staging preparation; that does not allocate a VM, authorize recurring
charges, or authorize a DNS change.

## Approve the hosting target

Record the provider and exact account/project, region, permissions, cost limit,
authorized operator, and candidate network ranges. Inspect the target for
resource/name collisions without changing it. Get explicit authorization
before creating resources or changing a DNS zone. If hosted costs apply,
include the dedicated VM/database, ingress, certificates, backups, and egress
in the estimate; do not reuse another pilot's approval.

### Approved project and region for read-only preflight

- Google Cloud project ID supplied by the operator: `white-label-platform-515500`
- Region approved for synthetic staging: Iowa (`us-central1`)
- Operator time zone: `America/Chicago`
- Planning ceiling: $250 USD/month, subject to confirmation of the final billable configuration

The authorized Cloud Shell preflight confirmed that the project is `ACTIVE`
and project billing is enabled. The Cloud Console showed free-trial billing;
do not upgrade it as part of this rehearsal. With explicit operator approval,
the Compute Engine API was enabled and independently verified in the API
Library and enabled-services list. Cloud Shell reported `us-central1-a` as
`UP` and listed `e2-standard-2` (2 vCPUs, 8 GiB). This is not a capacity
reservation. The operator supplied read-only Cloud Shell results showing
zero use against Iowa limits of 200 CPUs, 24 E2 CPUs, 2,048 GiB of persistent
disk, 8 in-use external addresses, and 24 instances. That covers the proposed
2 vCPUs, 80 GiB of disk, one external address and one VM at the time of
the check. The inventory reported no `gp-wl-staging` matches across instances,
disks, addresses, networks and firewall rules. The first three lists warned
that the `name` filter key was absent, so repeat inventory without a server-side
name filter before any write. API enablement did not authorize resource creation
or DNS changes.

Google Cloud's [region inventory](https://cloud.google.com/regions) lists Iowa
(`us-central1`) but does not list an Arkansas or Chicago Compute Engine
region. Use `America/Chicago` for operator-facing time (CST/CDT); keep signed
evidence and audit timestamps in UTC. Time zone does not determine residency.
Do not select Iowa if Arkansas is a physical hosting requirement.

Planning estimate for Iowa: about **$80–$120 USD/month** for a single
on-demand `e2-standard-2` VM (~$49 for 730 hours), 80 GiB of balanced disks
(~$8), one in-use IPv4 address (~$4), and an allowance for modest backups,
logging and egress. This assumes dedicated PostgreSQL on the staging VM and
restricted on-host Nginx ingress, not a separate Cloud SQL instance or managed
load balancer. Taxes and paid identity-provider features are not included.
Confirm identity-provider charges and price the actual configuration before
allocating resources. A Cloud Billing budget alert is not a spending cap.
References: [VM pricing](https://cloud.google.com/products/compute/pricing/general-purpose),
[disk pricing](https://cloud.google.com/compute/disks-image-pricing), and
[network pricing](https://cloud.google.com/vpc/network-pricing).

Before any write, use an authorized session to verify the exact Google Cloud
project ID, billing state, policy, zone availability, and resource name
collisions. A name supplied for this staging target is not authorization to
reuse a different project from another pilot.

If the workspace cannot use an authorized session, this read-only batch can
run in the project operator's signed-in Google Cloud Shell. It does not change
the active project, enable APIs, change DNS, or create resources:

```bash
set -e -o pipefail
project=white-label-platform-515500
region=us-central1
zone=us-central1-a
gcloud projects describe "$project" --quiet --format='table(projectId,lifecycleState)'
gcloud billing projects describe "$project" --quiet --format='table(projectId,billingEnabled)'
gcloud compute zones describe "$zone" --project="$project" --quiet --format='table(name,status)'
gcloud compute machine-types describe e2-standard-2 --zone="$zone" --project="$project" \
  --quiet --format='table(name,guestCpus,memoryMb)'
gcloud compute regions describe "$region" --project="$project" --quiet --format=json |
  jq -r '.quotas[] | select(.metric | IN("CPUS","E2_CPUS","DISKS_TOTAL_GB","IN_USE_ADDRESSES","INSTANCES")) |
    [.metric, .limit, .usage] | @tsv'
gcloud services list --enabled --project="$project" --quiet \
  --filter='config.name=iap.googleapis.com' --format='value(config.name)'
log=$(mktemp)
trap 'rm -f "$log"' EXIT
failed=0
for resource in instances disks addresses networks subnets firewall-rules; do
  args=("$resource")
  if [ "$resource" = subnets ]; then args=(networks subnets); fi
  if output=$(gcloud compute "${args[@]}" list --project="$project" --quiet \
      --format=json 2>"$log") && [ ! -s "$log" ] &&
      names=$(jq -r '.[] | .name | select(startswith("gp-wl-staging"))' <<<"$output"); then
    printf '%s: %s\n' "$resource" "${names:-no matches}"
  else
    printf '%s: INCOMPLETE (list failed or warned)\n' "$resource"
    failed=1
  fi
done
test "$failed" -eq 0
```

An API denial or a missing quota is not a pass. The zone and machine type
checks do not guarantee capacity at allocation time. Project policies and
effective provisioning permissions still require review; the batch does not
give or change permissions. Share only project/status and resource-check
results; do not share credentials or billing account identifiers.

An earlier Cloud Shell run returned permission errors or partial-list
warnings. The operator subsequently supplied output from the unfiltered,
warning-aware check: all six resource lists completed without warnings and
none contained a `gp-wl-staging` name. This clears the inventory check at
the time of that run. The provisioning script repeats the check before
creating anything. No-match messages emitted alongside a permission warning
are not evidence of absence, even when `gcloud` exits successfully.

### Approved foundation, created and verified by the provisioning script

The operator approved the foundation below and separately approved enabling
the Cloud Identity-Aware Proxy API (`iap.googleapis.com`). The API was enabled
and verified in the staging project. The operator later reported creation of
the dedicated VPC, subnet and IAP-only firewall rule. The original apply
stopped at the address command. The corrected resume passed preflight,
reserved the unattached regional IPv4 address and created the VM. The
operator reported `FOUNDATION_VERIFIED` with `gp-wl-staging-vm` running on
`us-central1-a` and no external IP on its network interface. Do not rerun
either write mode. A boot disk warning noted that the provisioned 30 GiB disk
is larger than the base image; confirm guest root filesystem size and the
separate 50 GiB disk without resizing or formatting either one.
Policy Troubleshooter found unconditional allow bindings for
`iap.tunnelInstances.accessViaIAP` and `compute.instances.osAdminLogin`, but
reported the overall outcome as **Unknown** for both: the current viewer
could not inspect deny or principal access boundary policies. The operator
subsequently reported the policy reviewer's effective result as **Allowed**
for both IAP tunneling and administrative OS Login on the proposed staging
target. This is reviewer-supplied evidence; verify actual IAP SSH after
creation. Apply must run as the operator covered by the SSH review. This
result does not grant resource-creation permissions. No IAM grants are
authorized.

Create only a dedicated custom VPC and Iowa subnet, one Debian VM
(`gp-wl-staging-vm`, `e2-standard-2`, `us-central1-a`), a 30 GiB balanced boot
disk, a separate 50 GiB balanced data disk, and one regional static IPv4
address. Attach no VM service account. Keep direct public inbound traffic
blocked; restrict administrative SSH to IAP and existing authorized OS Login
permissions, without new IAM grants or additional API enablement. Confirm that
this access path is available before allocating the VM. Do not attach resources
to the default network. Reserve the public IPv4 address **without attaching
it** in this phase; the VM has no public network interface or public HTTPS.
The unused address can still incur charges. If an existing name collides or the project requires
policy, IAM, billing, or API changes beyond the approval, stop rather than
reusing resources or escalating access.

The already-authorized Google Cloud operator can use the reviewed
`scripts/cloud/white-label-staging/provision-foundation.sh` in their Cloud
Shell. Run `bash provision-foundation.sh --check` first. Only if it passes
and the reviewer confirmed effective SSH permission for that operator and
target, run `WL_STAGING_SSH_REVIEW=allowed bash provision-foundation.sh --apply`
under the recorded foundation approval. Apply reruns preflight. The variable
records the external policy review; the script does not grant or infer IAM
permissions. If apply stops after starting creation, inspect the partial
resources and charges before any retry. The script never deletes resources.

For reference, the recorded partial state was recovered with the updated script and
`WL_STAGING_SSH_REVIEW=allowed bash provision-foundation.sh --resume-address`.
This mode requires the exact existing VPC, subnet and IAP rule, verifies their
configuration, and requires the reserved address, VM and staging disks to be
absent before creating the remaining resources. Regional external IPv4 is
the default; the regional command must omit `--ip-version=IPV4`. Do not use
the original `--apply` against the partial foundation.

This first step does not expose HTTPS, change DNS, allocate managed SQL or a
load balancer, or modify any customer, production or live Hub settings.
After the isolated foundation is verified, separately review application and
database setup, backup custody, restricted TLS access and any DNS change.

### Verify administrative access without changing guest storage

In the reviewed operator's Cloud Shell, connect over IAP only. The CLI may
generate or import an SSH public key with the requested short expiration;
this does not change IAM grants. Use read-only commands in the guest:

```bash
gcloud compute ssh gp-wl-staging-vm \
  --project=white-label-platform-515500 --zone=us-central1-a \
  --tunnel-through-iap --ssh-key-expire-after=10m \
  --command='printf "IAP_SSH_OK\n"; if sudo -n true; then echo OS_ADMIN_OK; else echo OS_ADMIN_NOT_VERIFIED; fi; df -h /; lsblk -o NAME,SIZE,TYPE,MOUNTPOINTS'
```

Record IAP and administrator access separately from cloud policy and VM
status. If this requires another API or an IAM change, stop without granting
it. Do not format or resize disks during this probe.

The operator's first probe reached the guest SSH server and received its host
key, then failed with `Permission denied (publickey)`. This supports IAP
transport reachability only. The operator then confirmed OS Login enabled,
project SSH keys blocked, one POSIX profile, and one matching active public
key. Retrying over IAP with the identified SSH key returned `IAP_SSH_OK` and
`OS_ADMIN_OK`. Guest readback showed a 30 GiB boot disk, approximately 30 GiB
root filesystem with 26 GiB available, and a separate unmounted 50 GiB disk.
No resize is needed. Unmounted is not proof that a disk is empty: verify
the stable GCE device path and absence of signatures, partitions, or mounts
before any separately authorized initialization. Never share the profile,
key material or username in rehearsal evidence.

## Stage a closed deployment

1. Allocate only the approved isolated host and database. Use an isolated
   PostgreSQL instance or dedicated managed database, separate web and
   custodian roles, and a separate encrypted backup destination. Do not open
   PostgreSQL or the API listener to the public network.
2. Provision a separate staging Clerk application for the exact origin and
   invite only synthetic identities. Keep the staging publishable key and
   backend secret matched. Put the backend settings and dedicated database
   URL in the approved host secret store; if delivered to the systemd
   `EnvironmentFile`, that file must be root-managed and mode `0600`.
3. Stage the reviewed source and locked dependencies read-only to the
   service account. Build the Composer pilot as described in the
   [rehearsal runbook](white-label-pilot-rehearsal.md). The example unit under
   `scripts/cloud/white-label-staging/` assumes a qualified Node runtime and
   the indicated dedicated directory layout. Validate the rendered unit on
   the target before enabling it; do not install it in the shared workspace.
4. Seed a suspended authority and separate recovery history. Keep its
   directory root-owned and not writable by the runtime account. Confirm
   access is closed before and after starting the loopback process.
5. Render the ingress template with real certificate paths and narrow client
   and synthetic-Hub CIDRs. Reject `0.0.0.0/0` and `::/0` for these access
   rules. The template assumes Nginx directly sees clients; if a load balancer
   is in front, enforce the client allowlist there and permit traffic to
   Nginx only from that ingress. Never trust arbitrary forwarded headers.
   Validate the effective config, certificate name/chain, exact Host
   routing, and default-host denial before requesting the staging DNS change.
6. After authorized DNS setup, witness real TLS and Clerk sign-in at
   `https://pilot-staging.guardianposse.com`. Run all owner, Hub, evidence,
   revocation, restore, and support checks in the rehearsal runbook. Keep the
   pilot suspended on any failure. Record the approved DNS values only after
   provisioning gives an actual target; no placeholder DNS record should be
   published.

## Evidence to return

| Gate | Required evidence | Status at handoff |
| --- | --- | --- |
| Dedicated staging | Approved host, database and Clerk assignment records | Not provisioned here |
| Protected ingress | TLS chain, allowed/denied source checks, wrong-host denial | Not witnessed |
| Real owner sign-in | Verified synthetic owner read and wrong-account denial | Not witnessed |
| Enrolled Hub | Approved signed synthetic projection and old-key denial | Not witnessed on host |
| Recovery and support | Restored checkpoint, revoked credentials still denied, expired support grant denied | Not witnessed on host |

No customer invitation, live Hub change, production DNS edit, or customer
readiness decision is part of this handoff.
