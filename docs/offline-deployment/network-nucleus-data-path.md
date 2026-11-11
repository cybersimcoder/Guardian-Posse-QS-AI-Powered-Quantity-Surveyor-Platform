# Network → Nucleus Data Path

## Operator steps

1. Open the installed Mac Hub on the Mac itself, using its local Hub session.
   This capture is not available from the cloud preview or a remote LAN browser.
2. In **Sovereignty → Route & Verify**, choose **Network → Nucleus Data Path**.
   The same entry is available in the sidebar.
3. Confirm the read-only observation scope, then choose
   **Capture, compress, verify and save**.
4. Read the actual input, NC2 payload and encrypted retained sizes. Open
   **Evidence Collection Center** to find the same saved records after reload.
5. View restored evidence, export private JSON, or download the verified `.nc2`
   payload. Exports contain private host/network observations; share deliberately.

The fixed path is:

**Mac Hub read-only operational/network observation → API-host Nucleus NC2-LZ77 v2
→ exact-byte restoration check → encrypted local artifact and owner-keyed audit
manifest → Evidence Collection.**

This is an explicitly selected API-host profile, not a fallback for failed native
encoder/decoder field services. Existing native field-service routes and their
authorization/verification gates are unchanged. No codebook selection or
activation is inferred.

## What it does and does not do

The existing collector reads local default-route/interface information, resource
and supervisor facts and a bounded loopback Hub health snapshot. Missing
observations stay `UNKNOWN`. The source report remains unsigned and
`OBSERVATION_ONLY`; successfully restoring its bytes does not qualify hardware,
prove gateway enforcement or establish PCM approval.

The capture does **not** change the router, firewall, VLANs, static MINT link,
startup configuration, model, Pi enrollment or services. It does not scan peers,
intercept packets, execute Pi commands, or compress arbitrary LAN traffic.

This connects the operational-observation source only. It does not replace the
standing goal of witnessing all participating Hub application data through
Nucleus/codebooks and separately qualifying PCM governance. It does not claim
that Pi 1's own observations have been collected on the Mac.

## Availability and private custody

- Apple Silicon macOS, loopback peer/client, a valid local Hub bearer session and
  the existing native-operation configuration are required.
- The approved installed source must contain
  `scripts/offline/collect-hub-pi1-operations.mjs`. The packaged Mac source guard
  checks that this collector matches the source snapshot.
- The API runs the fixed collector once as the signed-in installation user,
  without a shell or sudo, with output and time limits. Collection is explicit,
  not a background subscription.
- NC2 bytes are encrypted with AES-256-GCM under a purpose- and account-derived
  custody key. Private files stay on the Mac under
  `~/.guardian-posse/network-nucleus/`, with owner-only directory/file permissions.
  They are not uploaded to cloud storage. PostgreSQL holds metadata and keyed
  integrity bindings, not file bytes or base64 payloads.
- History and exports are account-scoped and reverify the stored artifact,
  authenticated envelope, payload digest and exact restored bytes. These are
  local keyed custody checks, **not digital source signatures or CRTA/PCM
  acceptance**.
- The history view shows the latest twenty records; an older known record ID
  remains readable through the account-scoped detail/export endpoints.

## Measurements, failures and backup

Payload savings mean **input bytes minus NC2 bytes**. The encrypted artifact
adds 32 bytes. Audit metadata, HTTP/TLS, disk allocation and link capacity are
not included in payload savings. Do not extrapolate this ratio to other Hub
applications, a Pi workload, total LAN traffic, energy or water.

If capture/save fails, retention is **not confirmed**, rather than assumed
absent. Refresh saved records before retrying. An uncertain database acknowledgement
may leave a recoverable committed record or a private encrypted artifact without
an accepted manifest. No failed operation is reported as accepted evidence.
Missing or modified retained artifacts produce an explicit integrity error.

Backup/recovery must preserve the private artifacts, their database manifests,
and the original custody-key material through the Hub's approved secret backup
process. This initial path uses the existing Hub session-secret-derived key:
rotating or losing that key makes previous records unverifiable/unreadable.
Do not rotate it as part of configuring this path. Downloaded JSON/NC2 exports
are restored/private bytes, not encrypted backups or independent signatures.

Source tests and fresh-instance readback tests are not a physical Mac/Pi
installation acceptance. Live capture, restart/readback and backup recovery
still need to be witnessed on the selected Mac.
