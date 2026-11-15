# Owner-authorized first-admin enrollment — proposed design

**DESIGN ONLY — NOT IMPLEMENTED OR QUALIFIED.**

Isolated [approval/transaction fixtures](../../scripts/cloud/enrollment-fixtures/README.md)
now exercise selected design invariants. They do not implement the enrollment
ceremony, integrate the validator with a privileged helper, or qualify the VM.

This document specifies a possible future enrollment procedure. It creates no
account, approval capability, credential, schema, key or VM process. Neither
identity mode is selected. The retained signed release and its unconditional
activation barrier remain unchanged.

## 1. Decision and scope

Keep public HTTP `/platform/setup` permanently closed in cloud builds.
Do not add an environment switch, browser token, installation JWT, loopback
exception, or hidden HTTP endpoint that reopens it.

For a separately selected **local-account** pilot, propose a narrowly scoped,
one-shot installation helper, executed by the authorized operator through the
existing IAP-controlled administration channel. It must not import the API,
start workers, mint a login session or enable the service. Account admission,
application activation and live-data admission remain three distinct decisions.

For a **hosted-identity** selection, this local-account procedure is disabled:
no parallel local super-admin is created. Target hosted-user verification,
application role binding and operation under the existing outbound isolation
need a separate admitted adapter. An email match or a workspace development
identity is insufficient. There is no automatic fallback to local accounts.

### Roles and authority

| Role | Permitted authority | Not sufficient by itself |
|---|---|---|
| Accountable owner | Explicitly approve one named human's first-admin grant in one installation | Being named in an email field |
| Installation operator | Present that approval and run the constrained helper on its exact target | Root, IAP/IAM access, or a platform bearer token |
| Publisher | Sign reviewed release bytes, including the helper and closed HTTP setup guard | Permission to choose the customer's first administrator |
| Future runtime app | Use the admitted account through normal server-side authorization | Authority to create/reopen enrollment state |

The owner and operator may be the same human only if the approved policy
permits it; this proposal does not invent a two-person business requirement.
Publisher trust and owner-enrollment trust remain separate even then.

## 2. Prerequisites — all must be admitted first

- A newly built, independently verified and publisher-signed candidate contains
  the deny-only HTTP guard and the reviewed one-shot helper. Its exact manifest
  digest replaces no historical digest by implication.
- An operator revalidates the actual installation-to-signed-archive binding.
  The database schema, helper/runtime privileges and background-effect controls
  have separate acceptance evidence. Bootstrap health is not that evidence.
- A chosen identity mode and independently established owner trust anchor
  exist. An approval cannot bring its own public key and thereby authorize
  itself. Owner-key provisioning, rotation and revocation must be approved
  out of band; keys are never copied from workspace secrets.
- The API is disabled/inactive and the independent activation barrier remains
  loaded. Only the existing intended project `creatorvault-467515` is in scope;
  the separate `cpwe-ai-pcaas` project remains excluded.
- Durable enrollment state, independent recovery/checkpoint custody, and
  dependable approval-time verification are available. If any is missing,
  stop rather than issue a best-effort grant.

## 3. Installation binding and approval envelope

The helper first prepares a non-secret challenge. It must derive target facts
from trusted installation/provider/database evidence, not request headers,
environment overrides, a caller-supplied hostname or the approval itself.
Authenticating those observations is an explicit implementation gate.

The owner approves an exact, domain-separated, versioned payload with:

| Field group | Required binding |
|---|---|
| Purpose | `first-admin-enrollment`, protocol version, `synthetic-only` |
| Cloud installation | Project ID and immutable project number, zone and immutable VM instance ID, separately assigned installation UUID |
| Executable authority | Exact new release-manifest digest, helper digest and qualified binding receipt |
| Database | Cluster identity, database name and OID, schema revision/digest, enrollment-state generation |
| Human grant | Explicit identity mode, canonical agreed human identifier, exact `superAdmin` role and no delegation rights |
| Freshness | Challenge digest, unpredictable one-use challenge ID, unique approval ID, issue/not-before/expiry times, owner-key ID |
| Recovery | Latest independently retained enrollment checkpoint/generation; explicit statement this is first enrollment, not recovery |

Database names/OIDs and VM labels alone are not sufficient identity. Challenge
expiry is proposed at **10 minutes**; both clock policy and the final validity
period require acceptance. If the clock is unavailable, inconsistent or
apparently rolled back, fail closed. Do not extend expiry on retry.

Use a strict schema that rejects unknown/duplicate fields and non-integer
numeric values. Canonical UTF-8 sorted-key JSON with a specified escaping and
encoding contract, test vectors and a fixed protocol domain prefix is proposed.
The exact canonical bytes are retained as the signature preimage. The signed
human identifier must match the exact normalization used for account creation.
The proposed owner signature is Ed25519 under an independently pinned,
purpose-scoped active owner key; final algorithm/policy approval remains open.
A SHA-256 digest or VM-generated signature does not prove owner approval.

An approval is installation-side authority, **never** a browser session or
general API credential. Do not place it in URLs, chat, shell arguments,
application logs or the release payload. Transfer through the approved
operator-controlled channel into bounded, private target-local input.

## 4. Proposed ceremony and durable states

No step below is an executable command or authorization to run a helper now.

1. **Observe:** verify prerequisite evidence, target identity, active owner
   trust and the stopped/blocked service. Use the existing private installation
   lock and a transaction-scoped database enrollment lock. Read only the
   specifically required metadata; stop on existing users or enrollment
   history unless reconciling the exact already-committed operation. Never
   reset or adopt another identity automatically. Keep transactions short:
   release locks while waiting for human approval, then reacquire and recheck
   in the same fixed order for each mutation phase.
2. **Challenge:** persist one target-bound challenge in durable root-controlled
   state with restrictive permissions, bounded reads, no links, and exact
   ownership checks. Do not store it solely under volatile `/run`; that
   directory is suitable for locks, not the enrollment's only history.
3. **Approve:** the owner reviews the complete target/human/role summary and
   signs with the separately admitted owner authority. The operator presents
   the exact approval bytes to the helper. Recheck all bindings, freshness,
   revocation and independent checkpoint state immediately before mutation.
4. **Prepare a disabled account:** acquire both locks in a documented order;
   recheck the challenge and bindings under lock. In one database transaction,
   claim the unique approval/challenge, create exactly one **inactive** named
   human account, persist the immutable grant intent and receipt/outbox, and
   seal the first-enrollment generation. The helper cannot return a login
   token. Initial password input, if selected, uses an approved hidden local
   input path, is hashed with the existing reviewed password scheme and is
   never retained as plaintext. Credential input is a later implementation
   and secret-delivery decision, not part of this design execution.
5. **Retain independently:** export only the bounded non-secret receipt to
   owner-controlled custody outside the VM rollback domain. The owner
   acknowledges its exact digest, instance, approval ID and generation.
   Until an authenticated acknowledgement is reconciled, the account remains
   inactive and the operation is `PENDING_ACK`, not ready.
6. **Finalize:** verify that acknowledgement under lock. In one transaction,
   mark the admission complete and activate only the exact previously prepared
   account; atomically record the final receipt/outbox. Preserve external
   checkpoint obligations until its final outcome is independently retained.
   Revalidate current owner-key authority, target/schema/release/checkpoint
   bindings and the prepared account's identity, role and inactive state.
   The acknowledgement has a separate finalization purpose, approval reference
   and bounded validity; it cannot extend or replay the original challenge.
   Expiry of an already consumed preparation approval never permits another
   insert. The application activation block is **not** removed.

Proposed states:
`CLOSED → CHALLENGE_ISSUED → PREPARED_INACTIVE/PENDING_ACK → ENROLLED_SEALED`.
Expired/revoked challenges are terminal and need a fresh approval. Ambiguous,
conflicting or missing evidence produces `RECOVERY_REQUIRED`, never a reset.
Only a fully reconciled sealed outcome can be reported as enrollment complete.

No transaction can atomically commit to PostgreSQL, a local filesystem and
independent owner custody. The protocol must retain an immutable database
receipt/outbox and reconcile each boundary; a receipt file's presence alone
cannot prove that the database committed or that the owner received it.

## 5. Replay, crash and recovery rules

| Condition | Required outcome |
|---|---|
| Wrong instance, release, database, human, role or purpose | Reject before insertion; no partial grant |
| Missing, forged, expired or revoked approval | Deny; no alternate key or password fallback |
| Concurrent attempts, including different challenge IDs | One installation-generation grant at most; serialize and recheck inside transaction |
| Exact retry after successful commit or lost reply | Return the original bounded receipt/state, never a new account, password or token |
| Same approval ID with different bytes | Reject and retain conflict evidence |
| Crash before initial commit | No account/grant; reconcile durable challenge state before any retry |
| Crash after disabled-account commit | Recover `PENDING_ACK` from committed evidence; no second insert |
| Owner acknowledgement or final reply lost | Reconcile exact acknowledgement/receipt; do not silently bypass the pending state |
| Existing, deleted or disabled administrator / empty users table | First-enrollment seal stays closed; recovery never follows from row count |
| Missing seal, schema change, restore or divergent checkpoint | Stop in `RECOVERY_REQUIRED`; require independently reviewed recovery authority |

Database-only uniqueness cannot prevent replay after a database restore.
Two files on the same VM cannot prove resistance to a whole-VM snapshot rollback.
Independent checkpoint custody and a fresh owner-authorized reconciliation are
required before accepting restored state or later activation; if current
independent state cannot be established under the no-egress boundary, stay
blocked. Do not claim hardware monotonicity or fully automatic offline
rollback detection.

Recovery uses a distinct purpose, authority review and receipt chain. It cannot
delete the first-enrollment history, reissue its original capability, regenerate
an existing password, or reactivate a disabled human as a side effect.

## 6. Privileges and custody

The future helper must be a narrow one-shot entrypoint with no general SQL,
shell, environment-file or HTTP-server interface. It must not execute/import
the API, run migrations, dispatch messages, or manipulate the service unit.
Use a separately reviewed local database identity with only the specific
account/enrollment/receipt privileges needed; no runtime superuser or broad
DDL. Exact peer-auth mapping, table ownership, allowed operations and any
additional role need schema-plan approval. Do not reuse the proposed runtime
role to gain installation authority.

The runtime must not be able to update the enrollment seal, owner trust,
approval-consumption history or admission receipts. Audit metadata retains
exact digests and key IDs with bounded subject references; do not log passwords,
raw capabilities, signing keys or general account records. Root and database
owner compromise remain trust-boundary risks, not something a local hash chain
eliminates.

## 7. Implementation acceptance matrix — not yet run

- Prove the cloud HTTP setup guard stays closed for every auth mode and after
  user-table deletion; normal offline Hub behavior remains unchanged.
- Validate correct/incorrect issuer, key purpose, canonical bytes, all target
  bindings, subject/role, challenge ID, clock bounds, expiry and revocation.
- Deny anonymous callers, installation/session JWTs and spoofed approval
  headers before database mutation.
- Exercise same/different approval concurrency against real disposable
  PostgreSQL with the intended privileges, not only mocked counts.
- Inject crashes at every durable boundary and demonstrate exact retry,
  inactive pending state, lost acknowledgement/reply and conflict handling.
- Restore older database and whole-VM fixtures; show independent-state
  disagreement blocks enrollment and activation without false anti-rollback claims.
- Verify no runtime DDL, superuser access, token issuance, worker startup,
  secret logging, outbound-policy relaxation or cross-product authority.
- Verify local browser/API role ownership separately after enrollment;
  first-admin completion alone does not establish all-product coverage.

## 8. Remaining decisions and implementation scope

Identity topology, the real owner's trust-anchor admission, canonical encoding
test vectors, reliable time and checkpoint custody, narrowly scoped DB grants,
password delivery and explicit recovery policy remain unapproved. No real
identity, key, password or receipt is requested in this document.

The next bounded implementation would be **schema/transaction and crash-recovery
fixtures on a disposable synthetic database**, with no live enrollment and no
new API activation. Only after design acceptance should the helper and owner
approval tooling be implemented, independently reviewed, built into a new
complete candidate, signed and qualified on its exact target.
