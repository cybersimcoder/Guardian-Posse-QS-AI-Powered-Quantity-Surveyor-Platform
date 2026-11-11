# Native LSOA inside / Hub outside governance handoff

## Implemented boundary

The native LSOA agent has a separate **Inside / outside data ingress** panel.
The agent inside the host points one explicitly selected local UTF-8 file or
operator-entered text snapshot into the co-hosted Hub outside the agent.
Nucleus compression, Hub audit/runtime observations, GP_RTOS proof views, and
PCM/VeriGate review destinations are connected without asserting receiver
admission or on-device real-time enforcement.

This path is deterministic. No new model, training run, trained-model claim,
background file watcher, network capture, shell executor, or containment grant
is included.

## Operator sequence

1. Install/start the separately verified local Hub and an updated native LSOA
   release. Keep the installed Hub's data, keys and prior receipts intact.
2. In the native panel set the actual loopback API and GUI addresses. Defaults
   are `http://127.0.0.1:8080/api` and `http://127.0.0.1:5173/`, not health claims.
   GUI prefixes ending in `/` are supported. Cloud receipt relay settings are
   independent and must not be substituted for the local payload endpoint.
3. Explicitly register the dedicated local ingress session. Its opaque token
   remains in `~/.lsoa/nucleus-ingress/config.json`, never in the renderer,
   exported observations, or delivery packages. Reconnect after an agent restart.
4. Point one regular non-symlink file or stage text, at most 256 KiB, valid
   UTF-8. Review the source SHA-256, byte count and five-minute expiry. The
   selected file is snapshotted; subsequent disk edits cannot change those bytes.
   No filename/path or raw source is retained in the observation journal.
5. Choose **Approve and send to local Hub**. The native main process checks the
   current local policy and codec fingerprint. The Hub authenticates the opaque
   session, validates the exact input hash/bytes/expiry, and durably claims the
   approval ID before the actual NC2 encode and decode-after-encode check.
6. Review the native hash-only observation journal and the Hub result. A
   completion binds source ID/hash/bytes to Hub action, chain hash, compressed
   hash and runtime run ID. The HMAC pre-seal instruction includes the source
   digest, byte count and approved codec fingerprint.
7. Open the fixed PCM, Hub governance, VeriGate and GP_RTOS views. Opening these
   views is navigation, not receiver acknowledgement, admission or certification.

## Custody and recovery

Source bytes exist transiently in renderer memory for typed input, private
native staging memory, and the local Hub request/runtime. They are not persisted
by this bridge. File bytes are never returned to the renderer. The bridge
validates the hash of the returned NC2 representation but does not persist or
export the compressed artifact; export/storage admission is a separate workflow.
Native observations retain hashes and bounded metadata only.

The source is consumed for one attempt. A network error, result mismatch,
configuration change after dispatch, or crash is not proof that the Hub did no
work. `unknown_after_dispatch`, or an accepted observation without completion,
requires inspecting retained Hub evidence before approving a fresh attempt.
Replay of the same approval ID conflicts before compression. Do not delete or
rewrite journals to make an uncertain operation appear successful.

The native observation SHA-256 chain checks local metadata linkage only. It is
not an issuer signature, trusted node enrollment, or a signed CRTA receiver
acknowledgement. The dedicated session does not join local and cloud ownership
identities. Cloud chat receipt relay may be enabled or queued independently;
it does not automatically relay these ingress observations.

## Offline delivery and acceptance

`desktop/lsoa-agent/governance/inside-outside-contract.json` is bundled with the
compiled native application under `dist/governance/`. The operator handoff is
copied there too. The ordinary native build/release pipeline includes these
assets; release qualification must inspect the delivered application, not just
source files or an older archive with the same product version.

The review-package builder creates a reproducible ZIP of the compiled native
tree and a hash manifest, with no Electron runtime, model, credentials, installer
execution or receiver acceptance. It is **not an installable native release**.
Existing previously-built native archives are not updated or requalified by
changing source. Rebuild on/for the target, independently verify the release
signature, macOS signing/notarization as applicable, architecture and installed
capability contract, then perform the real source-to-Hub roundtrip.

Acceptance remains NOT_READY until real target evidence establishes the native
release, source custody, approved codec, Hub chain/runtime readback, relevant
receiver acknowledgement/admission, and any claimed native GP_RTOS enforcement.
Hub simulator/proof evidence does not establish native real-time operating
system acceptance. Checksum manifests are not signatures.
