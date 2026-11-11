# Engineering math and protected GP data exchange

Engineering-math AI Governor enforcement is the intended direction. This
increment enforces policy-authored fixed-point linear bounds on supplied
measurements before the existing deterministic Governor action can proceed.
It does not infer approved limits, attest live sensors, authorize host effects,
or promote an evidence collection into regulatory acceptance.

## Current GP exchange boundary

The legacy OTComply bundle sender is now local-reference-only. Its former
transport used a generic application key, could include a full posture
snapshot, and counted any successful HTTP response as delivery. Those checks
cannot establish protected receiver custody. Local bundle references and
history remain available; no automatic network replay is implied.

This change does not replace or disable the separately scoped Guardian Posse
`submitEvidence` channel or read-only channels, rotate keys, change the selected
relay identity, provision another receiver, or claim that the deployed GP site
has changed. Existing protected channels retain their own authentication and
acknowledgement requirements.

## Required before enabling a new engineering-evidence channel

1. Agree and verify the exact deployed endpoint and schema on the GP receiver.
   Do not relabel engineering results as VeriGate attestations merely to reuse
   its currently supported transport kind.
2. Pin the existing relay and owner/project binding. Fleet, browser, read-only
   and evidence credentials remain distinct. Being online is not authorization.
3. Limit the payload to approved hashes and bounded metadata: project/pilot and
   requirement bindings, policy version/digest, exact input and output digests,
   constraint IDs, scoped outcomes and source-reference status. Do not send raw
   measurements, documents, snapshots, CUI, secrets or advisory model text.
4. Authenticate the exact method, path, raw-body digest, timestamp and nonce
   under a receiver-approved per-binding key with durable replay protection.
   Enforce explicit project grants and disable cross-host redirects.
5. Require a receipt- and digest-bound acknowledgement. Reconcile it with the
   retained receiver record and an exact idempotent retry before claiming
   receiver custody. Sender-only counters and bare HTTP 200 are insufficient.
6. Revalidate source freshness, independent acceptance, engineering-basis
   approval and execution authority separately. A passed arithmetic predicate
   or received bundle never automatically authorizes an external action.

Live receiver changes and protected connectivity have not been established by
local fixture tests. No new engineering channel is enabled by this document.
