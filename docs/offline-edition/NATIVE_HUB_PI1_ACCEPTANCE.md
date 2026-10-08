# Native Hub and Sovereign Pi 1 acceptance

## Selected target

The operator selected the Apple Silicon Hub with Nucleus and integrated
SpiderClaw, connected to Sovereign Pi 1 with a native GP_RTOS appliance.
The existing GCC/POSIX FreeRTOS simulator package is not a substitute for
this selected native target. Pi 2 and a standalone SpiderClaw collector are
outside this acceptance effort.

## First step: board selection without changing equipment

### Hub-first sequence

Finish Hub work before Pi work. Pi 1 is on the management LAN but the operator
does not currently have it at hand. Its physical availability is not a
prerequisite for the Mac-only phase. Do not probe, install or restart Pi 1 as
part of this Mac preflight.

The new read-only Mac preflight composes the board inventory with bounded GET
observations of the loopback Hub health route and anonymous journal-read denial.
It refuses remote addresses, redirects, oversized or non-JSON responses, stale
health and non-Mac runtime responses. It does not load secrets or sessions.

After transferring and reviewing both collectors together:

```bash
node collect-mac-hub-live-preflight.mjs --port 8080
```

Use the actual API port from the working Mac configuration; do not change
listeners, move nginx, or guess a replacement port just to make the test pass.
A pass means the named preflight observations passed. Nucleus restoration,
authenticated workflows, signed receipt custody and lifecycle trials still
require their own actual execution evidence.

The working Mac's operator-supplied health observation on 2026-10-05 used a
legacy service-health schema without API-host metadata. Fresh legacy health
and its reported service checks are retained separately from native upstream
binding. nginx on loopback can proxy another process or host; do not discard
useful service observations, but do not infer the upstream's location or
replace the working runtime just to make it emit newer fields.

### First operator-supplied equipment observation

At the reported API timestamp `2026-10-05T22:52:35.866Z`, the operator copied
Mac-terminal output showing Darwin ARM64, macOS 26.5.1, model Mac17,6,
48 GiB physical memory, and Node v26.10.0 running ARM64. Loopback port 8080
returned HTTP 200 JSON through nginx/1.31.3. PostgreSQL, Ollama, Nucleus encoder,
Nucleus decoder and Guardian QS were all reported `ok`, with API uptime
107835 seconds.

This is an operator-supplied point-in-time observation, not independently
authenticated or signed equipment evidence. It establishes reported hardware
and loopback health observations; it does not establish a codec roundtrip,
native upstream source identity, approval enforcement, lifecycle recovery
or the complete Hub–Pi topology.

At the subsequent operator-supplied timestamp `2026-10-05T22:59:05Z`, encoder
and decoder health returned HTTP 200 with the correct roles on ports 7340 and
7341. The accompanying listener output showed separate Node processes bound
to literal IPv4 loopback on both ports. No codebook artifact digest was
reported. This is local listener/role evidence, not enrolled identity,
compression savings or restoration evidence.

### Controlled NC2 API restoration test

The standalone verifier at
`artifacts/guardian-qs/public/downloads/gp-mac-nucleus-roundtrip.mjs`
needs explicit `--run-controlled-test` approval and ARM64 Darwin execution.
It sends only two fixed loopback requests containing disposable labelled test
data: NC2 compression through the Hub and restoration through the Hub decode
route. It reads no credentials and does not activate codecs, reset sessions,
install, restart or mutate real documents. Normal test receipts/counters may
be appended by the existing API.

Verify the downloaded script's exact source hash and review it before running.
This temporary workspace delivery is not a signed customer release or a
published GitHub baseline. Keep its source hash with the resulting report.

```bash
node gp-mac-nucleus-roundtrip.mjs --run-controlled-test --port 8080
```

A pass qualifies one actual loopback NC2 API restoration only. Standalone
field-server interfaces, native upstream binding, authenticated owner-bound
receipts, lifecycle recovery and full wire savings remain separate checks.
The verifier refuses evaluation-profile fallback. If the current decoder
proxies to a field-server contract instead of decoding NC2, it records the
protocol failure rather than activating embedded mode or changing services.

### First controlled NC2 test result

The operator returned a checksum-matching verifier report captured at
`2026-10-05T23:07:12.214Z`. The Mac ARM64 client submitted a 1919-byte disposable
payload. `/api/nucleus/compress-transfer` returned HTTP 500 JSON; restoration
was not attempted. No API activation, session reset, source replacement or
service restart occurred. This is a failed encode gate, not a codec roundtrip
pass and not evidence that the local encoder/decoder listeners are unavailable.

A current-workspace source reproduction of that same payload encoded to
211 NC2 bytes and restored all 1919 bytes exactly through the strict decoder.
That reproduction is source-only and does not qualify the Mac's installed
runtime.

The operator's follow-up disposable encode request returned HTTP 500 with
`Missing Clerk Secret Key`. This identifies an upstream authentication failure;
it does not establish that the codec handler executed.

The reviewed source repair is limited to the two existing codec POST paths
at both Clerk middleware passes. When Clerk is absent, these paths require the
existing verified platform bearer session, reject anonymous/invalid sessions
with 401, and refuse cookie/bearer identity mixing. No cloud key or global
authentication exemption is required. With Clerk configured, existing hosted
behavior is unchanged. Explicit `mode: "nc2"` decoding now uses the local NC2
contract regardless of field-service activation, validates the stream, and
bounds restoration to 10 MiB without starting or stopping a service.

The full-app source regression confirms local-session restoration, anonymous
denial, wrong-key/expired/forged/non-platform-token denial, cookie isolation,
malformed-stream denial and exact route boundaries. These are source tests,
not Mac installation evidence. The old anonymous verifier should receive 401
after this repair; actual restoration must then be tested using the existing
signed-in local Hub account, with no credentials pasted into chat.

The operator's running API location and baseline must be identified before
staging a backed-up target-specific repair. No Mac source change, restart,
GitHub push or rebuilt signed customer distribution has occurred.

Use actual Mac and Pi 1 terminals. No remote access from the cloud workspace is
assumed. Preserve current runtimes, keys, journals and recovery material.

Before transferring a diagnostic script, verify its exact delivered bytes
against the reviewed source. The new collector is not assumed to exist on the
GitHub default branch. Do not pull a broad update into a dirty working runtime.

Once the reviewed standalone collector has been transferred, run:

```bash
# On the Apple Silicon Mac, with its existing ARM64 Node executable:
node collect-native-appliance-inventory.mjs --target mac-hub

# On the independently identified Sovereign Pi 1:
node collect-native-appliance-inventory.mjs --target pi1
```

This prints a bounded JSON inventory, reads board descriptions and invokes
version/model probes. It never installs, flashes, contacts a network service,
changes services or writes files. Exit 0 means the hardware description
matches the declared role; exit 2 means mismatched or unknown equipment.
Neither exit establishes enrolled node identity or runtime acceptance.

If the new collector has not been transferred, use these existing native
commands to identify the board before choosing the port:

```bash
# Mac terminal — read-only; no checkout needed.
uname -sm
sw_vers -productVersion
/usr/sbin/sysctl -n hw.model hw.memsize

# Pi 1 terminal — read-only; no checkout needed.
uname -sm
if [ -r /sys/firmware/devicetree/base/model ]; then
  tr -d '\000' < /sys/firmware/devicetree/base/model
elif [ -r /proc/device-tree/model ]; then
  tr -d '\000' < /proc/device-tree/model
else
  printf 'Pi board model unavailable'
fi
printf '\n'
```

These outputs contain board/OS/architecture information, not serial numbers,
addresses, credentials or hostnames. Do not paste full environment dumps,
private keys or configuration files.

## Native implementation gap

Current source includes the GP-owned C codec, SHA-256/HMAC, CRTA chain and
governance wrapper, plus the MIT-licensed FreeRTOS kernel. The delivered
FreeRTOS port is GCC/POSIX. Its build uses pthreads on a Linux host.

For the selected Pi model, native delivery must add and validate:

1. ARM64 startup, linker layout, firmware/boot configuration and board port.
2. Scheduler context switching, architectural timer and interrupt handling.
3. Console and bounded memory behavior, with explicit fault reporting.
4. A real Hub exchange transport and hardware-backed enrollment custody
   appropriate to the selected board; a simulator queue is not a LAN driver.
5. GP governance and exact-byte Nucleus restoration in the native runtime.
6. A signed release, independently pinned trust, recoverable boot media and
   target-collected acceptance evidence.

Use separate boot media for initial native qualification. Do not overwrite
Pi 1's existing storage, change its enrolled role or clone its private keys.
A native image boot removes the running Linux agent for that boot session;
plan identity custody, continuity and recovery before cutover.

## Acceptance gates

| Gate | Required observation |
|---|---|
| Hardware identity | Actual target model/architecture plus independently verified enrolled identity |
| Release custody | Exact delivered bytes and signature verified with an independently pinned release authority |
| Native Pi boot | Boot the reviewed native image on the selected Pi, not Linux pthreads or QEMU |
| Scheduler | Observe native tasks, queues, interrupts and bounded scheduling under documented workloads |
| Nucleus | Restore exact input bytes on the Mac and selected native Pi runtime with retained hashes |
| SpiderClaw | Approved bounded test action and denied unauthorized action with actual terminal outcomes |
| Hub–Pi exchange | Real signed, owner-bound messages and receiver-bound acknowledgements over the selected LAN transport |
| Lifecycle | Authorized restart/cold-boot/recovery trials with retained state and documented operator intervention |

Timing measurements apply only to tested workloads and equipment. Do not infer
WCET, safety certification, FIPS certification or universal compliance from
boot success or a passing demonstration.

## Source checks available before equipment access

```bash
node --test scripts/offline/test-native-appliance-inventory.mjs
node --test scripts/offline/test-mac-hub-live-preflight.mjs
node --check scripts/offline/collect-native-appliance-inventory.mjs
```

These qualify the diagnostic's behavior only. Board selection and native
implementation precede the on-equipment acceptance campaign.
