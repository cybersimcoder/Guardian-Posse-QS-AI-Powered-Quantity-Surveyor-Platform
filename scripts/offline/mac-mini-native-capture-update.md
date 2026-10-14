# Mac mini native-capture permission update

## Candidate scope

This source-only candidate is based on the installed Mac mini source commit
`c9cad4f42311df512de66111004b8254fd327af2`. Use the immutable review commit and
tree supplied with the handoff, not the default branch or a moving branch tip.
Git IDs and byte comparisons are integrity references, not release signatures.

The only runtime change admits the verified installation-local operator to
`POST /api/nucleus/encode` with `source: native-host-telemetry`. The native
Darwin ARM64, loopback, signed local session, Host/Origin, no-forwarding,
cookie-isolation, server-input, roundtrip and local field-destination checks
remain enforced. The operator is not promoted to an administrator or a named
human. Enrollment, Codebook lifecycle, PCM approval and cloud authority stay
separate. Ordinary local super-admin capture remains supported.

The candidate deliberately excludes unrelated newer bandwidth/catalogue routes
and Codebook promotion changes. It does not contain every later workspace fix
or the runtime-uninstall GUI. The failed retained HTTP 403 remains historical;
it must not be rewritten as a successful capture.

## 1. Source-only staging

Use the supplied host-labeled staging command on the **Mac mini**, not the
original Hub. It checks the existing installation's Git identity, fetches the
immutable candidate and creates an exclusive detached worktree at
`$HOME/GuardianPosse-Mini-Hub-Native-Capture-Review`. Stop if that destination is
occupied, linked or the original installation no longer has the expected HEAD.
Git fetch/worktree creation changes Git metadata and creates source files;
it does not install dependencies, copy configuration, read device keys, change
the database, execute candidate application code or restart services.

Retain the original installation and earlier review/build folders. Authenticate
to the private repository through the Mac's existing secure Git configuration.
Do not put tokens into URLs, commands or chat. A fetch failure is a stop, not
permission to use an arbitrary alternative source.

## 2. Compile before changing runtime

Compile the pinned source in an isolated build directory using the existing
native isolated builder. Use native Node 22 and the qualified pnpm 10.26.1;
frozen dependencies and disabled package hooks remain required. Keep workspace
package links inside that isolated source tree. No live `.env.offline`, Keychain
identity, enrollment, database or pending-work directory belongs in the build.

Run the candidate's codec/native-egress authentication regressions, the existing
offline governance-read and platform authentication regressions, the Nucleus
panel tests and the existing Mac build gate. Build the SDK, API and affected
frontends and inventory the resulting bytes. Run UI regressions in test mode,
not the compiler's production-mode environment.

Keep logs and failed attempts. A successful build is not permission to replace
the running Hub, and Linux source tests are not native runtime acceptance.

## 3. Controlled cutover and restart — HOLD pending target review

Do not rerun `install-mac-hub.sh`, initialize credentials, auto-enroll nodes,
apply schema changes, change firewall policy, or copy another Mac's identity.
Do not copy a new API build over old source: startup fingerprints must continue
to bind the actual source and output together.

Before supplying executable cutover commands:

1. Reconfirm the physical Mac mini, the currently loaded
   `com.guardianposse.hub` owner and its actual supervisor/child tree. Verify
   that its source, configuration and listeners belong to this installation.
2. Bind the operator-confirmed tested recovery to the **current** database,
   documents, identities, enrollment state and pending receipt journals.
   Establish a consistent recovery point for all writers and preserve it locally.
3. Read only approved local custody-path metadata. Define explicit same-Mac
   bindings to the existing database and stores; never let a new source root
   select fresh default identity directories. Preserve configuration secrets and
   Keychain references without printing or uploading their values.
4. Specify the exact source/output inventory, supervisor configuration delta,
   bounded pause, process-group drain, rollback copies and rollback deadline.
   Account for all products supervised by the shared Hub job, not just the API.
5. Obtain approval for that exact interruption. Stop only the verified Hub
   supervisor, observe its children exit, apply the reviewed bindings and resume
   that same supervisor. Leave nginx, PostgreSQL, Ollama, Edge and Pi services
   alone. Never kill arbitrary listener PIDs or start a competing Hub.
6. If readiness fails, preserve the failure evidence and restore only the
   reviewed runtime/supervisor delta. Do not reset data, identities or journals.

There is intentionally no unconditional `launchctl kickstart` command here.
Restarting before deploying the reviewed, custody-bound outputs would merely
restart the older permission policy or risk selecting new state.

## 4. Native readback after the approved update

Open the Mac mini Hub directly through loopback, refresh the application and
obtain its verified installation-operator session. Run the one-shot native
capture. Retain the actual HTTP outcome, input/payload/restored-byte measures,
exact roundtrip result and local receipt disposition; do not reuse a manual
sample encode or relabel the earlier failure. Repeat under the bounded native
qualification procedure and verify preserved manual-session behavior.

Check FileVault's actual status separately; "encryption started" does not prove
completion. Reconfirm local availability and all preserved product workflows.
Then witness integrated SpiderClaw, PCM disposition, terminal VeriGate readback
and fresh owner-bound enrolled Pi1 signatures/continuity under their own gates.
Keep offline local receipt verification separate from hosted receiver acceptance.
Rejected relay credentials remain a blocker; never replace them with invented
keys, acknowledgements or another device's credentials.

## Remaining acceptance gates

The permission fix does not establish release signing/notarization, independently
trusted Hub identity, operator-approved enrollment, hardware acceptance,
FileVault completion, Pi1 continuity, terminal VeriGate acceptance or online
receiver acknowledgement. Missing gates remain NOT_READY or NOT_VERIFIED.
