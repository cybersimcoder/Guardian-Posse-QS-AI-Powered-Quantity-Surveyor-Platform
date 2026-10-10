# Sovereign Hub bounded evidence collection

## What was missing

The Edge Control Center's `/sovereign-hub` tiles were passive readers of
tenant audit records with exact GPGV identifiers and receipt references.
Hub connection did not produce those records. The page also converted
authentication and missing-route errors into a null/zero-evidence display.

The current source adds explicit collection, expandable per-role results,
visible HTTP errors, local-token compatibility and isolated local ownership.
This source has not thereby been installed or accepted on a physical Mac.

## Local operation

Use the installed Mac page and its existing local account. Its local API path
is `/api/platform/hub-governor/agent-evidence`; hosted summary reads remain
separate. Local requests omit browser cookies and require a verified platform
bearer. Ownership is `platform:<verified subject>`, never a join by email to a
hosted account. Viewers cannot collect; operators and local administrators can.

Press **Collect Hub Evidence**, review the stated effects, and press
**Confirm read-only collection**. The operation makes two fixed loopback health
GETs (7340 and 7341) and appends twelve diagnostic outcomes to local audit
storage. It never contacts a Pi, scans a network, launches an LLM, activates a
codebook, changes configuration or restarts services.

Collection requires an actual Darwin ARM64 API host. A browser running on a
Mac while connected to a Linux hosted API does not satisfy that requirement.

## Deliberately limited coverage

The implemented operations are:

| Role | Actual operation and qualification limit |
|---|---|
| Intake | Correlates accepted loopback role-health observations; hashes exact diagnostic inputs. |
| Weighting | Runs diagnostic weighting v1 over these observations; not enterprise-approved threat scoring. |
| Watchdog | Bounded point-in-time role/liveness checks, not ongoing enforcement. |
| Handoff | Atomic local audit-storage write/read-back, not remote receiver acceptance. |
| Service declaration | Commits observed codec liveness and collector limitations, not production readiness. |

A healthy pair can support these five limited checks. The number is not seeded
or forced: missing observations block the dependent operations.

The other seven roles remain blocked with explicit explanations until real,
owner-bound adapters exist for threat analysis, vulnerability assessment,
configuration drift, independent peer verdicts, memory-integrity monitoring,
council verdicts and platform attestation. No placeholder or synthetic record
qualifies these roles. Making all twelve fully operational remains separate
unfinished scope, not a capability delivered by this collector.

## Receipt and freshness boundary

Outcomes are committed atomically, keyed with the existing Hub session secret,
and reverified on reads. No fallback key is generated. These are local HMAC
receipts, not independently trusted signatures or compliance determinations.
The exact result, owner, role, input commitment, timestamp and run identity are
bound. Blocked outcomes are inspectable but not counted as successful evidence.

Dedicated owner-scoped history prevents ordinary API traffic from displacing
the check results. The latest stale or unverifiable result supersedes older
green results. Source records use explicit UTC storage and read projection to
avoid native-Mac timezone-dependent verification failures.

Existing reference-only audit receipts retain their legacy display semantics;
they are not upgraded into signed evidence. Full control qualification is
never inferred from a diagnostic receipt.

## Delivery and acceptance

The source changes belong in the existing API, Guardian QS page, API contract
and shared local-governor path helper. Source-based installer builds include
them only when built from the reviewed changes. Prebuilt archives, signatures
and release integrity manifests have not been refreshed merely by editing
source. Preserve those release gates and do not advertise new signed customer
media before regeneration and independent verification.

Before applying to the working Mac, identify its actual source baseline and
runtime entry. Preserve native changes and prepare scoped backups/recovery.
Validate authenticated collection, denial cases, persistence across reload,
actual endpoint failures, blocked-role non-credit and lifecycle recovery on
equipment. Do not replace the working installation with a broad pull.
