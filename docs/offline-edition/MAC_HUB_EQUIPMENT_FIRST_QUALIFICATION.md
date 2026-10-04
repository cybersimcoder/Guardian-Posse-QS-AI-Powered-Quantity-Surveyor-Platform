# Equipment-first Mac Hub qualification

## Operating rule

Test on the operator's own Apple Silicon Hub before claiming customer readiness.
Preserve the working installation, private credentials, source edits, journals
and recovery materials. Pis remain optional for Hub-only qualification.

Select existing PCM mechanisms according to the gap they close: source custody,
freshness, exact-byte integrity/restoration, actor and node identity, bounded
human-approved authority, execution receipts and independent effect verification.
An invention catalogue or a passing source test is not physical acceptance.
This process does not modify patent materials or allocate new PCM identifiers.

## Non-mutating equipment run

The new collector uses the existing baseline and native security collectors.
It neither installs nor changes services, security policy, power preferences,
networking, credentials or mission authority. It can create one explicitly
requested private JSON file, without overwriting an existing file.

First verify an approved source transfer containing
`scripts/offline/collect-mac-hub-qualification.mjs`. The collector is not
currently guaranteed to exist on GitHub's default branch. Do not run an older
clone expecting new command files.

On the Mac, using its existing selected Node executable:

```bash
node scripts/offline/collect-mac-hub-qualification.mjs \
  --expected-source-commit "$PIN" \
  --receipt "$RECEIPT" \
  --phase online \
  --output "$HOME/mac-hub-online-qualification.json"
```

`PIN` is the independently approved full source commit. `RECEIPT` is the
existing installation receipt; do not generate a replacement merely to remove
a failed or stale gate. Choose a new output name outside the checkout so that
report creation does not dirty the source pin.

For a non-default API port, supply `--health-url` with the exact loopback HTTP
URL ending in `/api/hub/health`. Remote URLs, embedded credentials, arbitrary
local routes and redirects are refused. A Linux/cloud API, stale health
snapshot, missing profile or unreachable local service cannot count as a
healthy native Hub observation.

### Optional local inference exercise

Add `--exercise-local-model "$LOCAL_MODEL"` only if you explicitly want one
bounded, synthetic inference on an already installed local Ollama model.
Use its exact tag. No model is downloaded or trained, no customer document is
sent, and no cloud model is called. The result is represented by a hash, not
retained generated text or model inventories. This exercise consumes local
compute and may warm the existing model; it does not prove model integrity,
performance capacity or governance acceptance.

If needed, `--ollama-url` accepts a credential-free loopback HTTP origin.
The prompt, endpoint, context and output limit are fixed by the collector.

### Offline pass

Use the existing approved configuration process to select the Hub's `offline`
intelligence mode. Do not let the collector modify or restart the installation.
Then repeat with `--phase offline` and a different new report filename.

This observes local core reachability and the reported intelligence-mode
configuration. It **does not** disconnect the WAN or prove zero egress. Actual
WAN-loss and recovery testing require a separately approved, target-bound
procedure that preserves management access.

Exit code **20** is intentional: the report remains **NOT_READY** and
**OBSERVATION_ONLY**, even when the requested observations succeed.
Exit code 1 means collection/input/output failure. Do not wrap exit 20 with
an unconditional success claim.

## Separate production acceptance gates

| Gate | Required equipment evidence |
| --- | --- |
| Source and release | Approved clean source; exact delivered bytes; independently anchored release signatures |
| Local core | Local PostgreSQL, Nucleus encoder/decoder and selected local model; fresh owner-scoped runtime evidence |
| Compression | Identical approved input, exact restored bytes, measured delivered/wire-byte costs |
| Governance | Fresh actor/node identities, bounded policy, exact-action approval, durable terminal receipts |
| Cybersecurity | Approved own-equipment action, independent verified effect, rollback/recovery evidence |
| Availability | Signed-in AC assertions, restart, locked-FileVault reboot and power-loss recovery |
| Online V3 | Qualified GP contract, bounded advisory intelligence, owner-bound durable receiver acknowledgement |
| Offline | Actual controlled WAN-loss test; retained local custody; honest queued relay state |

The read-only collector closes the repeatability/observation gap. It does not
substitute for these remaining acceptance gates or permit automatic corrective
changes. The existing LaunchAgent still starts after sign-in.

## GitHub, workspace and production are separate baselines

Use the authenticated GitHub integration to verify the live private repository,
default-branch tip and exact required files. Preserve its existing branch
until the intended authoritative source and transfer scope have been approved.

An optional `--github-source-commit FULL_SHA` records a previously verified
GitHub pin for comparison. The collector labels it **operator-supplied**, not
live-verified. Matching declared commits does not establish published-source
parity, artifact signatures or physical runtime bytes.

Before synchronization:

1. The operator selected the **working Mac Hub** as the authoritative source
   baseline. Preserve its local fixes and integrate reviewed workspace
   improvements; do not substitute the cloud release or candidate workspace.
2. Obtain the Mac's clean/dirty status and immutable source evidence without
   uploading secrets, local backups, model files or customer data.
3. Verify the live GitHub tip and ancestry. Missing local remote objects means
   ancestry is unknown, not ahead-only or safe to push.
4. Review the exact incoming file set and preserve Mac-local differences.
5. Validate the transferred source independently, including every workspace
   package dependency. Only then perform an approved non-force reconciliation.
6. Fetch onto the Mac separately; qualify delivered bytes and runtime behavior
   before calling the candidate production-ready.

No branch creation, default-branch update, Mac pull, installer execution,
mission, reboot or remediation is performed by this collector.