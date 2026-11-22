# Dedicated white-label staging handoff

**Target hostname:** `pilot-staging.guardianposse.com`  
**Current state:** closed installation and IP-restricted HTTPS verified via staging DNS; sign-in and customer rehearsal pending.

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

### Approved offline install path for the isolated VM

The closed installation was approved for the checked 50 GiB data disk only.
The target reported Debian 12 `bookworm`, `amd64`, no installed PostgreSQL
server/client packages in the probe, and an unmounted data disk with no
signature reported by `wipefs --no-act`. The installer repeats all disk
checks; this observation alone does not authorize proceeding on a changed
device.

1. Build the staged application with
   `bash scripts/cloud/white-label-staging/build-closed-package.sh` on the
   connected source workspace. It emits a closed Linux amd64 archive and
   digest under `generated-artifacts/white-label-staging/`. The Node runtime
   is checked against the upstream HTTPS checksum manifest. This is byte
   verification, not an independent publisher-signature qualification.
2. Transfer the archive to Cloud Shell, verify its exact SHA-256 against the
   independently recorded value, and unpack it privately. Copy the guest's
   `/var/lib/dpkg/status` and its Debian archive keyring
   (`/usr/share/keyrings/debian-archive-keyring.gpg`) to a private temporary
   Cloud Shell directory via IAP. Do not upload either to a public site. Run
   the archive's `pilot/share/prepare-debian-postgres.sh` there with the
   copied status and keyring and a new destination directory. It uses
   signed Debian Bookworm indexes to resolve and download PostgreSQL 15 for
   that guest, without installing anything in Cloud Shell.
3. Transfer the application archive and checksum-covered `.deb` set via IAP,
   using a new guest temporary directory. Verify both again and stage them
   in root-owned, non-writable directories before execution. When extracting
   as root use `tar --no-same-owner --no-same-permissions -xzf ...` for both
   archives: the Debian archive was created under the Cloud Shell user,
   and root tar otherwise restores its recorded owner. A root-owned parent
   does not make its extracted children root-owned. An ownership refusal
   before package installation can be recovered by verifying the two
   retained archives and extracting them into a new root-owned directory
   with these flags; no SCP retry is needed. Run
   `pilot/share/install-debian-postgres.sh /absolute/path/to/deb-set` as
   root. The helper first simulates package installation without removals,
   then installs from local files in an isolated network namespace with
   no APT repositories configured. Do not use `apt-get --no-download`
   with explicit `.deb` paths: Bookworm APT can reject its local acquisition
   step even when all files are present. If the original command stopped
   at `Unable to fetch some archives`, inspect package state first; the updated
   helper's `--resume-local-apt` requires the exact retained configuration
   and no incomplete package state. It disables Debian's
   default cluster creation and does not replace an existing policy file.
4. Run `pilot/share/install-closed.sh --check` as root. Only if it returns
   `CLOSED_INSTALL_PREFLIGHT_OK`, run the same script with `--install` on this
   approved VM. It repeats the checks, initializes only
   `/dev/disk/by-id/google-gp-wl-staging-data`, starts a dedicated
   Unix-socket-only PostgreSQL instance and mounts its data disk. The
   signature probe uses `wipefs --no-act --noheadings --output TYPE`;
   `-o` selects an offset, not an output column. An offset error is a
   failed probe, not evidence of a signature or permission to format. The
   Composer listens only at `127.0.0.1:18444`, has no active Clerk integration,
   and denies customer reads while suspended. It uses a limited peer-auth
   database role. Keep the separate publisher/service unit for actual Clerk
   staging out of this installation. Do not rerun if installation stops
   after formatting or service creation; inspect the partial state first.
   Private extraction modes must not carry into the installed tree:
   normalize the root-owned installed directories to `0755`, data files to
   `0644`, and the bundled Node binary to `0755`. Leave the authority file
   at `0640`. If the disk is already mounted and only the schema read
   failed, recover from that checkpoint, not by invoking `--install` again.
5. Retain `CLOSED_INSTALL_VERIFIED` only from the target. It verifies local
   synthetic database readback, accepted local health, denied owner route,
   and wrong-host denial. It does not verify protected HTTPS, real Clerk
   sign-in, Hub enrollment, external backup custody, or machine recovery
   after a reboot. Stop if the connected package staging or transfer cannot
   be completed; do not attach an IP or change egress to work around it.

### Closed installation witnessed on the staging VM

The operator returned `OFFLINE_POSTGRES_PREREQUISITES_VERIFIED` after the
verified local packages installed without creating a default PostgreSQL
cluster. The corrected disk probe passed, and the approved data disk was
initialized and mounted. After the schema-loading permission failure, the
operator recovered from the existing disk and database rather than running
the installer again. The VM returned `CLOSED_INSTALL_VERIFIED` after the
runtime role read back the synthetic binding and the loopback checks passed:
health returned `customerReady: false`, owner access returned `403`, and the
wrong hostname returned `421`. Systemd registered the three units for
startup; a reboot was not tested. Public ingress, DNS, Clerk, and real Hub
admission were not part of this run.

### Local HTTPS preflight witnessed

The reserved external address was reported unattached. The effective firewall
readback showed the IAP SSH rule, and the staging hostname returned NXDOMAIN.
The operator obtained the hostname certificate via DNS validation. The VM
verified the chain, hostname and match to its on-host private key. The
certificate expires on 2027-02-20 and requires manual renewal. Nginx was then
installed from the verified offline Debian packages, with its default service
disabled. A temporary loopback-only TLS proxy returned suspended health,
denied owner access, rejected the wrong HTTP host and refused the wrong TLS
hostname. It was stopped after the checks. This preflight did not test an
external allowlist or sign-in; IP attachment and staging DNS remain separate.

### Restricted external HTTPS witnessed before DNS

After approval, the operator verified the dedicated IPv4 outbound deny rule,
the single-address TCP/443 ingress rule and the unchanged IAP SSH rule. The
staging Nginx configuration also denied a local request from outside its
allowlist. Only then was the reserved address attached. A Cloud Shell request
from outside the allowlist timed out, and the approved Mac reached the
staging hostname over trusted HTTPS using an explicit address override:
health returned `customerReady: false`. The external test used a transient
Nginx service, not a reboot-qualified service. This did not publish DNS,
verify browser sign-in or permit new Clerk API egress.

The separately approved A record was then published. The operator confirmed
the approved Mac resolved the reserved address and received suspended health
over trusted HTTPS without a local address override. An independent public
DNS resolver returned the same A record. This verifies the named ingress
path, not Clerk authentication or readiness.

### Later protected-host rehearsal

For the approved side-by-side check, build
`bash scripts/cloud/white-label-staging/build-auth-shadow-package.sh`.
The package contains no credentials and uses the previously installed,
verified Node binary. Stage it separately under
`/opt/gp-wl-staging/auth-shadow`. The shadow unit uses loopback port `18447`
and a service-local host mapping to the fixed Clerk forward on port `18446`;
it must not replace the running closed service, change the Nginx upstream,
or be enabled at boot. The authority must stay suspended with no Hub and no
support grant. Supply dedicated development-instance settings only through
the staging host's root-owned mode `0600` environment file. No shared Clerk
setting belongs in the package or that file.

The operator staged and verified this candidate on the VM. The dedicated
development backend setting was accepted by Clerk over the fixed TLS
forward. Loopback returned suspended health, the HTML contained only the
public setting, and anonymous workspace and support requests were denied.
The candidate was stopped after the check; the proxy still serves the
original closed runtime. Browser sign-in and server-verified owner admission
remain separate checks.

The operator subsequently reported successful synthetic Clerk browser
sign-in at the protected staging origin while the candidate was suspended.
The browser showed **Sign out** and the workspace-denied message, with no
evidence displayed. This witnesses the browser session and the visible
denial behavior, not server-verified owner admission. Cloud Shell then
reported `WL_CLOSED_BROWSER_ROUTE_RESTORED` after the restored configuration
passed Nginx validation and the temporary service stopped.

For the single-session synthetic owner rehearsal, use
[`rehearse-owner-window.sh`](../../scripts/cloud/white-label-staging/rehearse-owner-window.sh)
from the operator's authenticated Cloud Shell. It checks the previously used
Clerk ports `18448` and `18449` and selects a free one. If SSH rejects the forward, the launcher tries a
read-only listener and route check; it does not stop another session or modify
network rules. The rehearsal verifies the existing synthetic Clerk account,
tests loopback denial, then opens the empty owner workspace only on the
protected origin. It suspends the rehearsal authority again for a still-signed-in
denial check. The installed closed authority is never changed; rollback stops
the candidate and restores the closed proxy. After rollback the approved Mac
must see `pilot_installation_closed` at `/api/white-label-pilot/workspace`.
This run neither enrolls a Hub nor grants support or a replacement account.

The operator returned `WL_SYNTHETIC_OWNER_VERIFIED_NOT_ADMITTED` from the
verification-only command. The combined rehearsal can reuse that root-only
candidate record after checking its deployment binding. It looks up the
verified primary email again in Clerk before opening the owner window. The
verification-only marker does not establish owner access.

The combined run then returned `WL_STAGING_LOOPBACK_DENIALS_VERIFIED`,
`WL_OWNER_ADMISSION_OPERATOR_WITNESSED`, and
`WL_OWNER_REVOCATION_OPERATOR_WITNESSED`. The operator witnessed the empty
read-only workspace with no Hub assigned and no checkpointed evidence, then
confirmed denial after suspension while still signed in. Nginx validated the
restored configuration and the VM returned both
`WL_CLOSED_BROWSER_ROUTE_RESTORED` and
`WL_CLOSED_LOOPBACK_DENIAL_VERIFIED`. The post-rollback HTTPS API readback
from the Mac was not included in the reported output. Wrong-account denial,
Hub enrollment and key replacement, isolated restore, and expiring support
were not witnessed in this run.

### Subsequent combined rehearsal observation

The operator subsequently reported successful verification of both additional
synthetic Clerk accounts, followed by
`WL_DISPOSABLE_SOCKET_DATABASE_VERIFIED`,
`WL_STAGING_LOOPBACK_DENIALS_VERIFIED`, and
`WL_COMBINED_BROWSER_WINDOW_OPEN`. This establishes that disposable database
setup and the initial denial checks passed and that the browser window opened.
No subsequent wrong-account, signed Hub submission, replacement, restore or
support-expiry result has been supplied for this run. Its final rollback
readback also remains unreported; do not infer the current remote state from
the scheduled rollback alone.

Physical Mac/Pi inventory is recorded separately in
`guardian-posse-test-device-inventory.md`; it is not cloud pilot acceptance.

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
| Dedicated staging | Approved host, database and Clerk assignment records | Closed VM and database verified; dedicated staging Clerk used for verified synthetic identity |
| Protected ingress | TLS chain, allowed/denied source checks, wrong-host denial | Allowed/denied sources tested; named HTTPS verified from the approved Mac |
| Real owner sign-in | Verified synthetic owner read and wrong-account denial | Empty owner read and signed-in suspension denial witnessed; wrong-account denial pending |
| Enrolled Hub | Approved signed synthetic projection and old-key denial | Not witnessed on host |
| Recovery and support | Restored checkpoint, revoked credentials still denied, expired support grant denied | Not witnessed on host |

No customer invitation, live Hub change, production DNS edit, or customer
readiness decision is part of this handoff.
