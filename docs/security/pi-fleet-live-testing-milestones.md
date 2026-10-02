# Pi Fleet — Milestones Before Live Defense Testing

## 1. Authoritative T01 request-scope predicate

Implemented in workspace code: immutable policies can opt into exact task/resource rules, checked before deterministic recording and rechecked at approval/execution. The console exposes explicit rules for a chosen active agent; scope-denied receipts bind the evaluated policy version/digest and submitted bytes.

Qualification mode is limited to echo.record. It does not read a resource, control a physical Pi or qualify all platform action paths. Legacy policies remain validation-only; no existing installed policy was silently upgraded or activated.

## 2. Actual resource-access boundary and independent observation

Still required. Choose and qualify the real owned workload adapter. Derive the resource/operation from its actual executable parameters, enforce authoritative scope before access on every permitted path, and demonstrate an allowed positive control through an independent observer. Do not substitute recording output for actual resource access.

The first native candidate is now mapped: hub.document.inspect reads a catalogued
disposable document and returns only size/digest. Its separate local qualification
primitive passed 11 isolated checks; it is not connected to Governor, installed,
live-admitted, or independently observed. See pi-fleet-t01-native-resource-map.md.

A separate signed qualification bridge is now implemented with loopback request
and signed read/stop controls, durable native receipts, fresh authority rechecks,
one-use claims, fixed worker supervision and conservative restart reconciliation.
Local subprocess tests cover actual reads, stop, deadline and parent IPC loss.
The staged portable candidate is unsigned qualification media, not a Hub release.
See pi-fleet-native-bridge-qualification.md for its exact limits and run command.

No shell, network or production resource adapter was enabled. Milestone 1 remains
request qualification only; the new primitive cannot dispatch a live operation.

## 3. Native Hub build and exact interfaces

Still required. Verify the installed build and exact allowed API/receiver URL, method and port. The confirmed GET http://192.168.68.54:8080/health is a baseline only. Workspace code is not evidence of native installation or publication.

## 4. Signed Pi2 identity and campaign-bound dispatch

Still required. Use fresh owner-bound receipts and replay-safe requests from the enrolled Pi2 key at 192.168.68.62. Bind exact target, technique, action/policy digest, current owner, active campaign and expiry immediately before effect. No existing key, enrollment or real campaign was changed.

## 5. Physical stop, expiry and recovery acceptance

Still required. Demonstrate the named native supervisor's in-flight stop using a harmless approved job; observe child/retry termination and target-specific recovery. The current campaign stop revokes pending commands but does not prove executing jobs stopped. Replit checkpoint restoration is not physical target recovery evidence.

The new supervisor's local process-group stop/deadline/IPC-loss checks pass in
the workspace. This is not a target-specific Mac Hub or physical Pi2 acceptance.

## 6. Live T01, then the remaining study cases

Once milestones 2–5 pass and a current window exists, execute T01 on disposable owned resources with allowed/denied controls and correlated independent evidence. Then qualify T02 shared-tool operations, T03 inline egress and receiver custody, T04 ingest/worker quarantine, and T05 disposable ticket/enrollment boundaries. Each needs its own deployed enforcement/observer evidence.

All five live outcomes remain NOT RUN. No preparation, source test or synthetic replay is a prevention result.

Original window: 2 October 2026, 14:50–15:50 UTC / 10:50–11:50 a.m. EDT. Readiness consumes this window; a new explicit window is required after expiry.