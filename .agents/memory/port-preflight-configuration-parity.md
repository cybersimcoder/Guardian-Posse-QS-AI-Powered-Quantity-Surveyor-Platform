---
name: Port preflight configuration parity
description: Why host diagnostics require the same literal configuration contract as startup and must preserve unknown probe states.
---

Allocate a new API listener only for an unconfigured installation. Preserve
explicit and saved ports; changing a working port needs a reviewed migration
that includes gateway upstreams, client builds and peer destinations.

**Why:** The operator reported repeated installer conflicts while an existing
Mac/nginx installation was working. Silently moving an existing API can hide
the collision while breaking its callers.

**How to apply:** Choose an available dedicated port before fresh-install
mutations, save the choice, and use the same literal configuration for all
consumers. Never stop/adopt an occupied listener. Repeat the startup preflight:
installation-time availability is not a lifetime port reservation.

Cloud dashboard health must distinguish API response availability from native
Hub loopback probes and owner-bound field receipts. Preserve native preflight
failure semantics rather than making absent services green for a cloud demo.

**Why:** A responding hosted API with a successful database probe was reported
as down because local codec/model/development-server ports were absent. Local
LSOA compression also intentionally rejects cloud/path-routed requests.

**How to apply:** Explain the scope and HTTP failure separately in the GUI.
Do not relax loopback custody guards, launch native services, or fabricate field
receipts to repair a hosted dashboard's appearance.

Read-only host preflights must resolve topology/profile settings under the same precedence and literal-value contract as the actual launcher. Reject unsupported executable shell expressions instead of evaluating them or silently inspecting defaults.

**Why:** A dotenv inspection can disagree with subsequent shell sourcing: an `export` assignment may be missed, and an explicitly empty profile setting may clear an inherited value. That can inspect a different set of listeners from the services actually launched. Supporting arbitrary shell evaluation in a diagnostic would also widen its authority.

**How to apply:** Keep inspection and startup configuration parsing aligned, including empty values, caller overrides, quoting, and unknown command-line flags. Test config parity independently of listener probes. Empty probe output is not proof of a free port when the probe failed or timed out. Missing LAN evidence must remain unknown rather than silently become successful loopback evidence.

Structured listener diagnostics must be parsed as JSON in tests, with exactly
one record per selected service; substring checks for a PID/name are insufficient.
Keep serialized arrays in a separately assigned, quoted shell argument.

**Why:** Physical Mac output contained malformed, duplicated listener records
even though the collision gate remained closed and Linux substring fixtures
passed. Readable-looking diagnostics did not establish a valid data contract.

**How to apply:** Validate complete records, record counts, multiple IPv4/IPv6
owners, and nondefault configured ports. Linux tests with a Darwin probe fixture
are synthetic; retain a separate native-shell acceptance step.

A stopped service entry is not permission to start a second instance when a
different supervisor already owns the active listener.

**Why:** A physical Hub can retain a separate failed API LaunchAgent alongside
a running full-Hub service group. Starting the dormant entry can introduce a
second startup stack rather than repairing the active API.

**How to apply:** Identify the listener's checkout, runtime mode, and supervising
job before restarting it. Keep reverse-proxy upstream selection separate from
service ownership; changing a proxy target does not authorize another runtime.

For a full Hub supervised installation, the selected web-runtime port owns the
health-probe expectation; an independent probe default is not authority to move
an already healthy web service.

**Why:** A native Hub reported degraded web health while the web app answered
both directly and through nginx. The probe was checking a different default
port. Moving the working application would have changed more of the installation
than correcting the diagnostic contract.
Native target acceptance confirmed that the probe could recover without
changing the web listener.

**How to apply:** Pass the supervisor's actual selected web port to its API
child after local configuration and caller overrides resolve. Keep explicit
nondefault-port behavior and child-environment inheritance under regression
tests; verify the corrected probe on the physical target before claiming health.

Database-backed diagnostics must validate the database's actual serialization
contract, not just the shapes invented by mocked client responses.

**Why:** A native read-only preflight rejected metadata after synthetic checks
passed; PostgreSQL's explicit inet-to-text cast retains a netmask, unlike the
bare-address values supplied by the mocks.

**How to apply:** Test real database output semantics as well as parser guards.
Canonicalize representation without broadening permitted endpoints or weakening
identity checks; retain boolean-only failure diagnostics and native acceptance.

The physical Mac's lsof field output included numeric file-descriptor records
even when only process/name fields were requested. A rejected descriptor record
is a parser-format failure, not evidence that the listener is unowned.

**Why:** Sanitized native output established valid process/descriptor/endpoint
framing while the earlier lifecycle parser accepted only process/name lines.
Treating that refusal as an ownership verdict would misdiagnose the working Hub.
The operator subsequently reported a verified source-only repair and recovery
copy on the physical Mac without launcher, service, Keychain or journal changes;
this bounded repair did not require a publisher restart.

**How to apply:** Recognize validated descriptor framing while retaining
process-to-endpoint association, selected-port checks, malformed-record refusal,
and the global-socket unknown-owner sentinel. Do not skip arbitrary unknown
fields or infer that a per-user lsof view proves every listener is absent.
Source repair and native acceptance remain separate from restart approval.
Preserve the recovery copy and re-observe full native status after repair;
successful file replacement alone does not establish listener ownership.

The workspace Linux lsof binary has been observed aborting on the comma-separated
multi-port query while a single-port query completes. A native-controller test
failure at probe availability may therefore precede parser execution.

**Why:** A direct read-only reproduction returned a memory-corruption abort,
independent of controller code; the physical Mac's same query completed normally.

**How to apply:** Reproduce against the current binary before attributing such
failures to the parser. Keep unavailable probes fail-closed, distinguish blocked
integration checks from passing parser fixtures, and do not transfer a Linux
tool workaround to the working Mac without separate qualification.