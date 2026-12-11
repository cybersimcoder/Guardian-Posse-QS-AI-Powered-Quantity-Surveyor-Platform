# Pi 1 Nucleus encoder — draft new-enrollment request

**Status: DRAFT_UNAPPROVED — planning only. No key generated, no node enrolled, no device changed.**

This draft fulfills the Gate A new-enrollment branch of
[the Pi 1 controlled setup plan](PI1_NUCLEUS_CONTROLLED_SETUP_PLAN.md).
Approving this draft does **not** authorize release installation, key generation,
enrollment, service restart, network changes, or Path C capture.

## 1. Scope-change disclosure

- Operator read-only checks on Pi 1 found no maintained-runtime Nucleus settings
  in `/opt/guardian-posse/.env.offline`, no inline Nucleus service environment
  variables, and no existing `.nucleus` or default encoder credential files.
  No recovery reference was supplied.
- Enrolling a new Pi 1 encoder identity is a **scope change**, not recovery of
  an established historical identity.
- If a prior Pi 1 encoder identity, key, or sequence state is later discovered,
  preserve it intact, do not overwrite its sequence floors or receipts, and
  record the identity transition explicitly.
- Never borrow or share the Mac Hub decoder key, the Pi 1 fleet-agent key, or
  the independent operator Path C admission key.

## 2. Exact-target request fields (complete before approval)

Do not invent values or use SDK PID-derived defaults. Fill every blank field
from owner-verified records before requesting approval.

| Field | Required value / constraint | Current state |
|---|---|---|
| `owner` | Verified owner identifier for Path C trust policy and custody | `GUARDIAN POSSE` |
| `workspace` | Verified workspace identifier for Path C trust policy | `Pi1-Sovereign` |
| Physical Pi 1 target | Exact hardware/serial/host record in private local custody (observed: Linux ARM64, Node 24.19.0; `gp-nucleus-encoder.service` SHA-256 `98fbff7301184fec01ee818e19f25a33321e20559b4cf86890df7d7fd9bea23c`) | `OBSERVED_NEEDS_OWNER_BINDING` |
| Physical Mac Hub receiver | Exact enrolled Mac Hub decoder `receiverNode` and pinned `receiverPublicKey` fingerprint | `hub-decoder` (`credentialId`: `00919bb6-2785-4635-baaf-6293486d63e6`, public fingerprint `a748a2f809066089b259a42a8777dce2eeb51987ab72beedb4049bf291ca2cfe`; observed from Mac public enrollment metadata — running-decoder correspondence still verified separately) |
| Independent operator signer | Distinct operator Ed25519 `operatorPublicKey` fingerprint for Path C admissions | `PENDING_OPERATOR_KEY_BINDING` |
| `mode` | `encoder` (Pi 1 source role only) | `encoder` |
| `nodeId` | Distinct stable Pi 1 encoder ID (must differ from `receiverNode` and any existing enrolled node) | `pi1-nucleus-encoder` |
| `nodeLabel` | Human-readable label for this Pi 1 encoder | `Sovereign Pi 1 Nucleus Encoder` (proposed) |
| `platform` | Target platform label | `linux-arm64-pi1` (proposed) |
| `credentialBackend` | Selected Linux ARM64 backend (`tpm2` checked on Pi 1: unavailable, `systemd-analyze has-tpm2` exit 27, no `/dev/tpm*` device) | `file` (owner-only `0700`/`0600`, explicitly selected) |
| `credentialId` | Generated locally on Pi 1 during approved Step 1 (`init-credential`) | `PENDING_STEP_1_KEY_GENERATION` |
| `publicKeyFingerprint` | SHA-256 of SPKI DER Ed25519 public key from Pi 1 `enrollment-request.json` | `PENDING_STEP_1_KEY_GENERATION` |

## 3. Credential backend and local custody on Pi 1

Select and qualify one supported Linux ARM64 backend under the actual service
account before Step 1:

- **Backend (`NUCLEUS_CREDENTIAL_BACKEND`):** choose `tpm2`, `secret-service`,
  or owner-only `file` (explicitly reviewed; do not rely on silent fallback).
  Set `NUCLEUS_ALLOW_FILE_KEY_FALLBACK=false` unless a reviewed exception is
  recorded.
- **Directory and file permissions:** private root directory mode `0700` owned
  by the approved service account; all key, state, and offline-queue files mode
  `0600` with no symlinks and single hard link.
- **Required private paths (review exact locations in Gate C):**
  - `NUCLEUS_ED25519_PRIVATE_KEY_FILE` (private key blob; never placed in
    `.env.offline`, service units, logs, or chat)
  - `NUCLEUS_CREDENTIAL_STATE_FILE` (monotonic heartbeat and receipt sequence
    state; never reset or rolled backward)
  - `NUCLEUS_ENROLLMENT_REQUEST_FILE` (public-only JSON output from Step 1)
  - `NUCLEUS_OFFLINE_QUEUE_FILE` and `NUCLEUS_OFFLINE_QUEUE_KEY_FILE` (32-byte
    queue encryption key; backed up privately with state)
- **Non-rotation rule:** if any credential file already exists or a bundle is
  incomplete, stop and reconcile; never delete a partial bundle or regenerate a
  key to clear an enrollment error.

## 4. Separate two-step approval boundary

Key generation and enrollment require separate approvals and may proceed only
after Gate B (independently signed, verified Pi 1 release) and Gate C (native
Node 24.19.0 and private configuration review) pass.

### Step 1 — Approve local key generation on Pi 1

- Runs the verified maintained runtime's `init-credential` subcommand locally on
  Pi 1 with the approved `NUCLEUS_MODE=encoder`, `NUCLEUS_NODE_ID`,
  `NUCLEUS_NODE_LABEL`, `NUCLEUS_CREDENTIAL_BACKEND`, and private file paths.
- Produces the local private key in the selected backend, initial sequence
  state, offline queue key, and public-only `enrollment-request.json`.
- **Boundary:** local key creation is **not** enrollment and grants no receiver
  or Hub acceptance.

### Step 2 — Approve receiver and Hub admission

Only after reviewing the exact `credentialId`, `publicKeyPem`, and
`publicKeyFingerprint` produced in Step 1:

1. **Path C trust policy admission (Pi 1 and Mac Hub):**
   - Pin `sourceNode`, `sourcePublicKey`, `receiverNode`, `receiverPublicKey`,
     `operatorPublicKey`, `owner`, and `workspace` in both independent trust
     policy files (owner-only, non-symlink, mode `0600`/`0640` with no group or
     world write).
   - Keep `activeAdmissionHashes` empty until a just-in-time Gate E admission
     (at most 5 minutes, `eth0`, approved non-CUI test traffic, at most 60
     seconds or 8 MiB, whichever occurs first) is signed by the independent
     operator.
2. **Hub field-API enrollment (if Hub heartbeat/receipt telemetry is also enabled):**
   - An authenticated administrator submits only the public fields
     (`nodeId`, `nodeLabel`, `mode`, `platform`, `credentialId`, `publicKey`) to
     `POST /api/nucleus/field/enroll`.
   - Do not use `POST /api/nucleus/field/enroll-mine` for Pi 1; that route binds
     `platform: "operator-enrolled-mac"` for an existing Mac key.
   - Verify returned `nodeId`, `credentialId`, and `publicKeyFingerprint` match
     Step 1 before starting the service.

## 5. Revocation and transition procedure

- **Path C revocation:** remove any active digest from `activeAdmissionHashes`
  and remove the compromised or retired `sourcePublicKey` from both Pi 1 and
  Mac Hub trust policies. Do not delete retained admission claims, source
  bundles, acknowledgements, or failure records.
- **Hub field-API revocation:** an authenticated administrator calls
  `POST /api/nucleus/field/revoke` with `{"nodeId": "<approved-nodeId>"}`.
  This sets `active = false` and records `revoked_at` on the node and its
  current credential while preserving historical credential records and signed
  receipts for audit verification.
- **Rollback boundary:** revoking or stopping a newly enrolled Pi 1 encoder
  never modifies the Mac Hub decoder identity, nginx/API ports, existing
  codebooks, or historical receipts.

## 6. Remaining gates before physical acceptance (Task 2254)

Completing this request does **not** complete Task 2254. Physical acceptance
still requires:

1. **Gate B:** established publisher-signing key/procedure and verified
   signature over the exact Pi 1 runtime candidate (Mac `releases/trust`
   currently holds only product-specific public keys for `gp-rtos` and
   `verigate`; a dedicated Pi 1 Nucleus release-signing authority and
   verification procedure must be approved rather than reusing another
   product's key).
2. **Gate C–D:** native ARM64 Node 24.19.0 compatibility check, dedicated
   encoder configuration/listener review, an explicitly approved
   certificate-validated HTTPS `/path-c/receive` route on the Mac Hub
   (see [MAC_PATH_C_HTTPS_ROUTE_PLAN.md](MAC_PATH_C_HTTPS_ROUTE_PLAN.md);
   read-only Mac check confirmed `hub-decoder` is live on `127.0.0.1:7341`
   and nginx owns `*:8080`, with `hasPathCReceiveRoute: false` and no
   443/8443 listener), and bounded installation with verified rollback.
3. **Gate E–G:** live bounded `eth0` capture (60 seconds or 8 MiB max), exact
   restored SHA-256 and length, source/receiver/operator signatures, full
   admission/source/acknowledgement/terminal bindings, PCM governance receipts,
   independent retained readback after restart, and an approved same-input
   outage/recovery check using `POST /path-c/resend/:id` (bounded compressed
   spool retained only on failed delivery, deleted on completion, never
   recapturing new bytes).
