# White Label documents — Cloud Shell execution result

**2026-11-25: inventory partially completed; deployment NOT_READY.**

The operator approved continuing directly through Cloud Shell, without creating
more project tasks. An authenticated browser session was established, including
Google's separate Cloud Shell authorization. A small checksum-verified helper
was uploaded and launched once. No application candidate was uploaded.

## Direct provider observations

These findings came from the authenticated Cloud Shell run, rather than the
earlier operator-supplied inventory:

| Item | Result |
| --- | --- |
| Project | `white-label-platform-515500`, project number `696794685590`, ACTIVE |
| Bound VM | `gp-wl-staging-vm`, expected instance ID `7284363432981161994`, zone `us-central1-a`; helper identity gate passed; RUNNING, `e2-standard-2` |
| Billing | `billingEnabled: true`; actual bill, credits and incremental headroom were not examined |
| Visible bucket list | Zero returned under this project's current visibility; not proof of absence elsewhere or of bucket-create permissions |
| Zone disk inventory | Two disks: 50 GB and 30 GB, both `pd-balanced`, READY; this does not establish guest free space, mount ownership or backup readiness |
| Enabled APIs | 28 reported, including Compute, IAP, OS Login and Storage; enabled APIs do not establish effective access |
| VM OAuth scopes | Not established from the returned projection |

## Saved outcome and access blocker

- Result directory in Cloud Shell: `~/wl-document-inventory.yfyDIXww`.
- Files: `report/report.json`, `run.log`, `exit-code`.
- Launcher started once; final exit code **2**, `inventory_partial`.
- Release status stayed **NOT_READY**, `deployment_attempted: false`.
- Provider observations were retained; host observation was blocked with
  SSH exit 255.
- One bounded connection diagnostic classified **Permission denied**.
  It did not report host-key-verification failure or the selected IAP/proxy
  error patterns. This supports an authentication rejection for the attempted
  existing key/login pair, not a determination that IAM must be expanded.
- A follow-up OS Login read did not establish a usable alternate identity.
  Terminal input/parsing was unreliable. This does **not** prove that no OS
  Login profile or authorized POSIX account exists. The unfinished input was
  cancelled and the terminal left at an idle prompt.

The helper used the existing Cloud Shell Unix login by default. That login is
not necessarily the authorized VM login. Confirm the intended existing VM SSH
username before choosing any access repair; do not guess identities, register
keys or grant roles just to bypass this failure.

## What did not change

No pilot restart, package installation, new bucket/database/account, IAM or SSH
metadata update, host-key replacement, ingress/DNS change, application signing,
release transfer or deployment occurred. No credentials were copied into this
repository. Ordinary Cloud Shell files and provider/SSH audit events may have
been created.

Host free capacity, scanner readiness, runtime/service readback, all-in costs,
production owner/MFA, trusted release signing and actual browser/GCS,
backup/restore and SpiderClaw/governance acceptance remain unqualified.

The helper and detached launcher passed **11 local synthetic tests**, including
identity mismatch rejection, partial result retention, timeouts, strict
existing-key transport, exact launcher completion and tampered-helper denial.
Those tests do not establish target installation or application acceptance.

Continue from the retained report and the
[staging change order](WHITE-LABEL-DOCUMENTS-STAGING-CHANGE-ORDER.md), rather than
restarting the provider inventory or the full workspace test suite.
