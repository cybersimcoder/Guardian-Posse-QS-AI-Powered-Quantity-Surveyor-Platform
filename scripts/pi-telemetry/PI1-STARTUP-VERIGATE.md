# Pi 1 startup and receipt verification — qualification candidate

This work does not install anything on the physical Pi or change the working Mac
Hub. Preserve Pi 1's enrollment and the existing direct Ethernet addresses.
Leave direct-link gateway/DNS unchanged; do not move Ollama off loopback.

## 1. Inspect existing Pi startup

On Pi 1, from this independently verified source tree:

```sh
sudo bash scripts/pi-telemetry/start-pi1.sh --check
```

The default is read-only. It checks the existing native ARM64 fleet service and
local canonical Pi 1 identity, and reads its loopback evidence endpoint. It does
not scan the LAN, create keys, install services, change networking or grant
execution authority. Custom unit paths, executables and overrides require review.
Local identity configuration is not an operator-bound physical-device identity.

If that installed service is the intended approved startup stack:

```sh
sudo bash scripts/pi-telemetry/start-pi1.sh --start
# Optional, explicit power-on startup:
sudo bash scripts/pi-telemetry/start-pi1.sh --enable-boot
```

These operate only the existing `pi-fleet-agent.service`. An absent or incomplete
installation fails instead of invoking an installer. The installed service already
provides network-online ordering and restart supervision. Network-online is not
proof that the Hub is reachable.

No live Hub probe is performed: recent acceptance is read from the agent's local
evidence. HTTP responses are not authenticated Hub acceptance. Missing Nucleus
restoration/PCM evidence stays explicitly unmeasured/unverified.
After a separately approved reboot, repeat `--check` and witness newly accepted
signed telemetry plus exact restoration and the separate PCM disposition.
Do not reboot the Pi merely to complete a source test.

## 2. Inspect VeriGate and codebooks

- Edge verification checks its locally configured codebook ID/version and CRTA
  keyed codeword binding. Its default registry is demonstration configuration,
  not the Hub's Nucleus production codebook authority.
- A receipt digest detects corruption; anyone can recompute it. It does not prove
  sender identity, owner scope, freshness or absence of replay.
- The existing deterministic core re-derives checks from the supplied payload and
  compares them with the receipt. Missing payload fails closed. Its replay pass
  checks deterministic stability, **not** durable anti-replay admission.
- Nucleus field codebooks separately bind exact entries/provenance to an approved
  artifact digest. PCM4 Full codebooks additionally require detached signatures,
  pinned trust, independent acceptance and explicit promotion/revocation state.
  No codebook is activated or promoted by this work.

## 3. Measure the complete local packet check

On the Hub, in the verified source tree with the qualified Node/pnpm toolchain:

```sh
pnpm --filter @workspace/api-server exec tsx scripts/bench-verigate-receipts.ts --iterations 5000
# Optional local retained UplinkMessage JSON array; packet content is never printed:
pnpm --filter @workspace/api-server exec tsx scripts/bench-verigate-receipts.ts --input local-packets.json --iterations 5000 --enforce
```

`--enforce` fails if **any** measured call takes 1 ms or longer. Reports include
p50/p95/p99/max, miss count, packet size and host information. JSON parsing, schema
validation, re-derivation, receipt checksum comparison and the existing stability
pass are timed together. Warm-up/fixture creation are outside timing. Cloud
synthetic results are not Mac/Pi qualification or a worst-case execution bound.
Keep supplied packets locally in protected storage; the benchmark performs no
network uploads, but the input may contain sensitive payloads.

Edge `timing.totalMicros` now includes receipt construction and digest generation.
The immutable receipt's `latencyMicros` remains the checks-phase duration, avoiding
post-hash mutation. A fast checks phase cannot hide a slow receipt-hashing phase.
The Node core uses native SHA-256 over the same canonical strings as the portable
contract; browser verification keeps its portable implementation. This changes
neither the protocol hashes nor the checks, and does not authenticate the sender.

## AI Governor sub-1 ms requirement

Use a deterministic local verification path, not an LLM invocation, for this
budget. An AI model may explain evidence outside the critical path; it may not
replace signature verification or activate/promote codebooks.

**Not yet connected/qualified:** this benchmark is not an AI Governor admission
adapter. Production admission must bind enrolled signer/owner, exact Nucleus
artifact, current policy and revocation state, freshness, sequence/anti-replay,
and durable receipt custody. Governor authority/lease checks remain separate;
do not bypass their transaction to make a latency result look better.

Before claiming sub-1 ms packet admission, define the receipt wire contract and
packet bounds, qualify that whole admission path on the actual Hub/Pi under load,
and include cold-start and worst-case observations. Report disk/network/queueing
separately, but never describe an excluded stage as meeting the local budget.
JavaScript timings do not establish a hard real-time bound.
