# White Label documents — unattended Cloud Shell handoff

**Latest run:** the helper was transferred and executed through the authenticated
Cloud Shell session. Provider inventory completed; SSH rejected the existing
key/login pair. See the [saved execution result](WHITE-LABEL-DOCUMENTS-CLOUDSHELL-RESULTS.md).
Do not start another inventory run merely to recover the existing report.

The operator approved proceeding with the staging plan on 2026-11-25 and
requested Cloud Shell automation without more project tasks. That approval
does not supply unknown target access, the still-missing all-in cost estimate,
release signature, production owner or mandatory governance acceptance.

## Run once, return to one report

Use the small `wl-document-cloudshell-kit.zip` delivered with this guide.
It contains reviewed helper source and metadata, **not** the unsigned
application candidate, credentials or a deployment.

1. In the existing authenticated Cloud Shell, upload the ZIP using
   **Open Editor → Explorer → right-click the home folder → Upload Files**.
   An attachment to chat is not automatically in Cloud Shell.
2. Verify the outer ZIP against the separately delivered SHA-256 before
   extraction. Extract into a fresh directory; do not overwrite older helpers.
   Then run `bash run-document-preflight.sh` from that directory.
3. The launcher immediately prints the private result directory and returns.
   It verifies its helper checksums, starts a detached bounded run, and saves
   `report/report.json`, `run.log` and an `exit-code` in that directory.
   If the terminal disconnects, inspect those files before running anything
   again. No exit-code file means completion was not recorded; it is not success.
4. Return the **report.json** file, not terminal history, credentials or a cloud
   environment dump. It contains internal resource names and capacity details;
   treat it as private operational information.

Expected duration is a few minutes, not days of tests. Each provider request
has a 35-second limit; the SSH observation has a 65-second limit.
This is `nohup` detachment, not a managed cloud job: Cloud Shell suspension,
session reclamation, or credential expiry can interrupt it. Already saved
observations remain in the home directory. A rerun uses a new result directory
and rechecks current identity; it never repeats provisioning because none is
implemented here.

## What runs and what does not

- Read-only project/number and VM/instance-ID checks occur **first**. A mismatch,
  stopped VM or inaccessible identity ends the run before SSH.
- Billing-enabled status, projected bucket/disk inventory and enabled API names
  are collected. No full IAM policy, billing account identifier, environment,
  instance metadata, startup script, application record or secret is collected.
  Lists reaching the collection limit are explicitly incomplete. A successful
  empty list is an observation under current visibility, not proof of absence.
- Host observations use **direct SSH through IAP**, an existing SSH key and
  existing host-key trust. Unlike `gcloud compute ssh`, this path does not
  generate keys or write project/VM SSH metadata. Unknown trust or an
  unauthorized key blocks it; no trust-on-first-use or privilege fallback.
  Default files are `~/.ssh/google_compute_engine` and
  `~/.ssh/google_compute_known_hosts`; `--ssh-key`, `--known-hosts` and
  `--ssh-user` can select existing approved transport credentials.
- The host command reads service states, memory/disk capacity, selected
  listener counts, runtime versions, scanner package versions and definition
  timestamps. It does not read database contents, logs, passwords or settings.
  This is an inventory, not TLS, recovery, scanner or application acceptance.
- No packages, resources, accounts, database schemas, IAM, DNS, nginx routes,
  service restarts, deployment, signature creation or public access changes
  are implemented. Existing authentication can create ordinary provider/SSH
  audit entries; local report files and CLI caches are the only intended writes.

Exit `0` means the inventory calls completed, **never release READY**.
Exit `2` means partial/blocked inventory; retain the successful observations.
Missing command stderr is intentional: raw provider errors are not copied into
the report because they can echo sensitive identities or URLs.

## Continue from the saved result

Use the report to finalize a single resource-by-resource cost/change decision,
not another operator checklist. Actual charges, backup design and effective
permissions are not proven by billing-enabled status or an empty bucket list.
Do not install the unsigned archive, infer a production Clerk owner, or
waive SpiderClaw/governance to avoid an explicit blocker.

After exact costs and changes are authorized and a trusted signed release
exists, execution needs a separate admitted installer with isolated staging,
phase checkpoints, target readback and rollback. This inventory helper is
deliberately not such an installer.

Reference:
[approved staging design and unresolved gates](WHITE-LABEL-DOCUMENTS-STAGING-CHANGE-ORDER.md).
The transport follows Google's
[IAP TCP forwarding guide](https://cloud.google.com/iap/docs/using-tcp-forwarding).
