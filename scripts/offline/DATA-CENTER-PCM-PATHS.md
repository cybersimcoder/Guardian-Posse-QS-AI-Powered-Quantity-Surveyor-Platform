# Offline data-center PCM qualification — understood data paths

## Purpose and current status

**Selected workflow: Path C — inline processing of the controlled test stream.**
The operator selected this path, not an automatic workload execution, capture
window or production network change. The source must still be selected and
approved. A known-corpus run does not require SPAN or a production traffic
capture; a captured workload additionally requires the observation/custody
qualification below.

The required setup is the existing offline Mac Hub plus Sovereign Pi 1, with
pentesting Pi 2 optional. The switch mirror supplies observations; the Hub and
Pi 1 participate in an isolated, admitted compression/governance test stream.
This is not an instruction to make Pi 1 the production default gateway or bridge.

**Built:** shared profile, read-only local interface inventory, owner-scoped
signed-presence checks, explicit acceptance blockers, opt-in binary NC2 source
capture/transport and receiver routes in the maintained field SDK, and the
VeriGate signed two-ended metadata verifier.
**Proposed / not yet witnessed:** switch mirror configuration, capture admission,
Hub/Pi 1 codec attachment, governed workload execution and physical transport
measurements. No production route, bridge, firewall or switch changes have been
made by this workflow.

## Path A — production traffic stays on its existing route

```text
Existing servers / clients → existing switch → existing destinations
                                  |
                        approved mirror copies
                                  |
                     Pi 1 dedicated receive NIC
```

Define the mirror source ports or VLANs, ingress/egress direction, capture window
and destination interface before configuration. Do not mirror into the current
management connection or an unapproved capture destination. Do not bridge the
receive NIC to another production port. A port mirror is observation, not an
inline enforcement point.

Record source/destination port speeds, offered versus captured bytes, drops,
duplication and timestamps where measurable. Mirroring both ingress and egress
may duplicate traffic; an oversubscribed mirror may drop it. Unknown loss or
coverage must stay unknown, not become “all traffic captured.”

## Path B — management and governance

```text
Pi 1 management/test NIC ↔ existing isolated management/test LAN ↔ offline Mac Hub
```

Retain the working management/fleet/enclave links and independent identities.
Do not assign Linux interface names from assumptions about built-in versus USB.
Two adapters are operator-reported; qualify actual mapping, driver behavior,
power and link reliability.

Use the existing owner-scoped enrollment, policy and codebook approval
authorities. Capture/replay authority, raw-data custody and execution approval
are separate from mere service connectivity. Never expose loopback-only codec
or model listeners by binding them to every interface to make this path work;
use an explicitly qualified authenticated transport adapter.

## Path C — selected: inline processing of the controlled test stream

```text
Approved capture window OR approved known test corpus
                         |
       Pi 1 intake: source binding, limits, workload identity
                         |
        Owner-scoped policy/admission and test approval
                         |
           Pi 1 Nucleus encoder + actual qualified profile
                         |
             explicitly measured encoded/test leg
                         |
            existing Hub decoder + matching context
                         |
       restored-data integrity + receiver acknowledgement
                         |
       VeriGate verifies both ends + retained terminal receipt
```

These are required boundaries, not a claim that every adapter is delivered.
The simple Mac NC2 roundtrip checker explicitly lacks owner-bound receipt
acceptance and Pi 1 intake provenance. It is a separate codec test, never a
substitute for this chain. Profile `data-center-testbed` now names
`data-center-controlled-stream` as its acceptance gate; it remains NOT_RUN until
the real supported adapters and retained evidence establish the full chain.
Keep raw payload retention disabled until its owner, storage location, limit,
expiry and deletion policy are approved. Retain sanitized manifests, hashes,
counts and outcomes where sufficient. Do not start an unbounded packet capture
or silently store customer payloads.

### Source-side encoding, Hub decoding and VeriGate

For the Pi 1-to-Hub direction, Pi 1 must encode before the measured link and the
Hub must decode after it. Preserve the existing Hub encoder and decoder; this
requires an additional qualified source-side encoder, not removal or relocation
of the working Hub services. Codebook approval authority remains at the existing
Hub/operator boundary; Pi 1 cannot self-approve or promote books.

VeriGate must verify evidence from both ends: approved source/workload identity,
actual encode/decode runtime/profile and applicable exact book, input/restored
digests and lengths, sequence/replay continuity, receiver acknowledgement and
terminal disposition. Retain and reverify those receipts. A service label,
heartbeat or source-only receipt does not close the loop. VeriGate observation
does not automatically constitute admission or production forwarding enforcement.

Send the receiver's authenticated integrity result/receipt back, not a mandatory
full restored-payload echo. Record the verification method honestly: matching
digests/lengths and direct byte comparisons are distinct evidence methods.
Include all framing, authentication, acknowledgement and retransmission traffic
in measured link costs. If a qualification test returns full raw bytes, count
that additional leg too. Neither a Hub-local roundtrip nor a codec ratio alone
proves distributed bandwidth savings.

The current checker explicitly reports the Pi 1 encoder workload binding and
two-ended VeriGate/receiver acknowledgement as NOT_RUN. The native installation
and end-to-end retained acceptance have not been witnessed by this workflow.

### Implemented source/receiver adapter — not installed-device acceptance

The maintained `lib/nucleus-sdk` field process accepts an explicit
`--path-c-config /absolute/operator-reviewed-policy.json` argument. With no
argument, no Path C routes or capture are activated. This is an optional
operation in the existing field process, not a replacement Hub decoder or
competing startup service.

The policy file is owner-owned and not group/world writable. Its fields are:
`operatorPublicKey`, `sourcePublicKey`, `receiverPublicKey`, `sourceNode`,
`receiverNode`, `owner`, `workspace`, `activeAdmissionHashes`,
`stateDirectory`, and (source only) `receiverUrl`.
All three public keys must be distinct Ed25519 identities, independently pinned
by the operator, never adopted from an incoming bundle. The field process must
already possess its existing matching signing identity and API authentication.
No private keys belong in this policy file, commands, chat or customer bundles.
State directories are owner-only, absolute, role-specific and non-symlinked.

An independently operator-signed `gp.path-c.admission.v1` contains:
`id`, `owner`, `workspace`, `sourceNode`, `receiverNode`, `sourceInterface`,
`mirrorScope`, `notBefore`, `expiresAt`, `maxSeconds`, `maxBytes`, `profile`,
`sourceRuntime`, and `receiverRuntime`. Time values are Unix milliseconds;
the approval lasts at most five minutes. Limits cannot exceed 60 seconds or
8,388,608 bytes. The exact signed admission digest must also appear in each
node's current `activeAdmissionHashes`; removing it revokes future operations.
Each runtime field pins the actual delivered `nc2Binary.js` artifact SHA-256.
This file fingerprint is not remote process attestation or complete release
signature verification.

After native approval and existing supervisor configuration review:

1. On Pi 1, an authenticated local request to `POST /path-c/capture` supplies
   only `{"admission": <signed admission>}`. No caller-supplied payload, fallback
   corpus or automatic capture on startup is accepted.
2. The ARM64 Linux source captures with `/usr/bin/tcpdump`, without shell,
   `sudo`, promiscuous mode, persistent payload files or network reconfiguration.
   The configured interface and mirror scope still require physical validation.
   Existing capture privilege must already be approved; the adapter never grants
   it. It stops at the time or byte limit, whichever occurs first.
3. Pi 1 encodes in memory using binary NC2-LZ77-v2 and sends compressed bytes,
   signed source metadata and the admission to the Hub's authenticated
   `POST /path-c/receive`, through an explicitly qualified HTTPS endpoint.
   Certificate validation remains enabled; redirects and credentials in URLs
   are refused. Keep the decoder listener loopback-only and qualify the existing
   TLS gateway/transport route separately; no gateway is configured here.
4. The Hub checks the operator/source signatures, current scope, runtime pin,
   one-use admission and compressed digest/length, then decodes under the
   approved output bound. It returns a signed SHA-256/length acknowledgement,
   not restored raw bytes or a session key.
5. Pi 1 verifies the acknowledgement and retains a signed terminal bundle.
   `GET /path-c/evidence/:id` re-verifies retained source evidence on read.
   The Hub retains the signed source metadata and its acknowledgement; this
   alone is explicitly incomplete without the source terminal.

Run the implemented VeriGate check from the reviewed complete source:

```text
pnpm --filter @workspace/verigate-edge run verify path-c /absolute/retained-evidence.json /absolute/independently-pinned-trust.json
```

The evidence is the `bundle` object, not a fabricated example or whole HTTP
wrapper. Supply current independent trust/policy separately; trust embedded
in evidence is never adopted. The verifier exits 2 on tamper, missing terminal,
wrong owner/node, expired/revoked authority or evidence older than two minutes.
An old valid signature is historical evidence, not current admission.
The existing signed synthetic VeriGate evaluation kit does **not** become a
qualified Path C native release merely because this source verifier exists.

**Custody and failure behavior:** only admission, hashes, lengths, signatures
and outcomes are retained. Durable claims prevent recapture/replay across
restarts. A failed or interrupted transfer cannot be silently recaptured;
use a separately approved new workload. A process crash may leave a capture
lock: verify the old process group has stopped and preserve its incomplete
records before an authorized operator clears that lock. There is no automatic
lock-breaking, packet journal or hidden raw-data recovery.

**Measurement boundaries:** request/acknowledgement JSON byte counts cover
that source-to-receiver application exchange only. HTTP/TLS/framing,
TCP retransmissions, control/readback requests and other legs remain unmeasured;
total wire bytes and net link savings are explicitly unknown. Raw passthrough
may still expand once transport overhead is included. The byte limit can end
mid-PCAP record; capture fidelity, switch mirror loss/duplication and packet
coverage remain unqualified. A digest/length check is not direct byte comparison.
NC2 uses no Full Codebook (`codebookArtifactDigest: null`); configuring a legacy
book elsewhere does not mean this path used it. These receipts are separate
from existing PCM/CRTA ledger acceptance, release signing and native qualification.

### Codec and codebook honesty

Record the actual codec mode and version. NC2 is the baseline production
lossless profile; it is not proof that a Full Codebook was used.
Codebook Full stays evaluation-only until its exact artifact, pinned signer,
workload-specific acceptance and independent promotion requirements pass.
Match encode/decode to the exact artifact digest where applicable.
Configured book paths and successful health checks are not loaded-book evidence.

Encrypted or already-compressed traffic may yield little benefit or expansion.
Record expansion and noncompressible cases; do not discard them from the result.
No TLS interception, decryption-key access or automatic codebook training,
approval or promotion is authorized by this test.

## Path D — optional Pi 2 assessment

Pi 2 may be absent without blocking the Hub/Pi 1 test profile. If included, it
uses its own enrolled identity and the consultation's approved targets,
techniques, exclusions, time window, rate limits and stop conditions.
Startup prepares assessment capability; it does not initiate scans or replay
completed scans. Pi 2 is not silently inserted into the PCM data path.

## Read-only consolidated check

From the complete reviewed Hub checkout, use the established absolute root and
approved public Pi 1 node ID:

```text
node scripts/offline/hub-workflow.mjs verify --root /absolute/existing-hub --profile data-center-testbed --pi1-node-id APPROVED_PI1_PUBLIC_ID --json
```

The root and public ID are operator-supplied values, not runnable defaults.
The protected local signed-fleet route requires an authorized local session
handoff (`--session-file` using an existing owner-private file) where applicable.
No credentials belong in command arguments or chat. No Pi 2 ID is required;
supplying one adds its signed-presence check but never invokes scanning.
The checker does not configure SPAN or capture packets.

## Acceptance sequence

1. Select an approved known corpus or a specific approved capture window; bind
   the input bytes/workload to Pi 1 intake identity and explicit limits.
2. Verify management/recovery access. For capture only, also approve the mirror
   scope, receive interface, maintenance procedure, data custody and rollback.
3. Qualify bounded intake and isolation; for capture, also account for drops and
   duplication. A corpus run does not depend on switch reconfiguration.
4. Verify the actual codec/book endpoints with an approved known corpus.
5. Exercise the approved governed workload; record real tool results and an
   explicit completed/denied/failed/expired/interrupted terminal outcome.
6. Reverify retained source bindings, hashes, exact restoration and receipt chain.
7. Measure each transfer leg against the same defined uncompressed baseline.
8. Test service loss, receiver/book mismatch, expired authority and recovery
   without disrupting production forwarding or resuming completed scans.

The existing inventory is IPv4-focused; it does not qualify IPv6 capture,
protocol coverage or enforcement. Packet transport and compression framing must
be qualified separately from application bytes.

Report compression ratio, delivered/wire bytes, latency, CPU, memory, drops,
exactness and governance disposition independently. This can qualify a defined
workload and test path; it cannot by itself assure an entire data center,
certify compliance or prove that mirrored production delivery was governed.
