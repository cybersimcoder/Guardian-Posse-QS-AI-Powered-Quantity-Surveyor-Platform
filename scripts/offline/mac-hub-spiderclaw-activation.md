# SpiderClaw activation handoff — existing Mac Hub

## Selected topology and current status

Target: the existing Mac Hub, with integrated SpiderClaw in the existing Hub API.
Preserve its working Nucleus, LSOA, PCM and VeriGate installation, local state,
credentials, model configuration, supervisor and port ownership. Preserve
Sovereign Pi 1 and pentesting Pi 2 as separate devices.

**Prepared, not activated or qualified.** These instructions do not establish
that the current source changes have reached the Mac. No Mac connection, service
restart, installation, skill ingestion or job execution was performed from the
cloud workspace.

## 1. Read-only checks on the Mac

Use Terminal in the **existing Hub source directory**, not the cloud workspace
or a newly cloned replacement. Do not paste credentials, environment files,
raw process listings or raw launchd configuration into chat.

```sh
/usr/bin/uname -s
/usr/bin/uname -m
node scripts/offline/collect-mac-hub-live-preflight.mjs --port "${GP_CONFIRMED_HUB_HTTP_PORT:?Set the confirmed local HTTP Hub port first}"
```

The collector requires an explicit port; it does not guess port 8080. Set
`GP_CONFIRMED_HUB_HTTP_PORT` to the actual port from the working local HTTP URL.
If that port is unknown, stop rather than substitute a hosted URL or guess.
Do not change the Hub port to make a probe pass. The collector performs bounded
literal-loopback GET requests only; it does not install, restart or ingest.
It reports hardware, health-service observations and anonymous journal denial,
not signed-in authority or effective defense enforcement.
An explicit service `error` is a failed observation; missing, unsupported,
unconfigured or unobserved service evidence stays blocked, not a confirmed outage.

Exit 0 means only those preflight observations passed. Exit 2 means a blocked,
failed or unknown observation; exit 1 means an input or collection error.
A missing collector means the installed source lacks this procedure. Stop:
do not download and execute an unverified replacement.

For the standard existing launchd label, this prints only state and PID:

```sh
/bin/launchctl print "gui/$(/usr/bin/id -u)/com.guardianposse.hub" 2>/dev/null | /usr/bin/awk '/^[[:space:]]*(state|pid) =/'
```

No output is **unknown or not found**, not a pass. A different existing
supervisor must be identified before any lifecycle action. Do not share the
unfiltered launchctl output; it may contain private configuration.

## 2. Use the installed Hub, not a standalone service

The maintained Hub startup launches its API with local SpiderClaw operations
enabled. That source configuration is not evidence that an older installed
runtime is using it.

Do **not** run the standalone SpiderClaw installer or `servicectl.sh install`
on this working Mac to activate the integrated path. Do not run a second
`start.sh` alongside its supervisor, kill a port owner, change login settings,
or overwrite source/state. If the installed API lacks the needed routes, first
prepare an exact-source, signed-media update and a recovery plan; obtain approval
for the specific cutover separately.

## 3. Configure roles and review skills

In White Label setup, sign in with the verified workspace account, select the
authorized workspace, inspect/export its package manifest, and save the required
SpiderClaw roles as a workspace superuser. There is no customer-facing switch
that removes the required SpiderClaw baseline.

These settings are control-plane intent for the operator handoff. **They are
not automatically imported by the installed Mac**, do not join local and cloud
identities, and do not establish an active runtime.

On the **installed Mac Hub origin**, open:

- `/spiderclaw-agent-hub` — inspect Status and actual local-model readiness.
- `/spiderclaw-skill-packs` — review and explicitly ingest only approved packs,
  then ask a bounded test question and review the result.
- `/spiderclaw-jobs` — create a disabled analysis job, manually run it, inspect
  its completed/failed history, and only then explicitly enable recurrence.

These are routes, not a claim that the latest pages are already installed.
Use the existing local session flow. A 401/403 is an authorization blocker;
do not work around it by passing a cloud token, copying device keys or disabling
authentication. Skill knowledge is not training or authority to execute tools.
Local jobs are not automatically the cloud workspace's jobs.

## 4. Separate acceptance checks

Keep each result distinct:

1. Verified release/source identity and applicable license/delivery acceptance.
2. Existing supervisor identity, startup configuration and observed health.
3. Target-bound local API and model readiness.
4. Explicitly approved skill ingestion and one reviewed local analysis result.
5. Fresh owner-bound device receipts, independently verified where supported.
6. Governance-journal verification and separate receiver-bound relay acceptance.
7. Separately authorized active-tool/enforcement tests, if any.

A running process, status page, hash, local response or selected role does not
prove all seven. Do not reboot, restart, scan, remediate, modify networking or
exercise shell tools merely to complete this preparation.

## Next handoff

Return the collector's bounded JSON result and the filtered supervisor state/PID,
after reviewing them for private information. Do not include credentials or
`.env.offline`. These observations determine whether the next step is reviewing
an already-running integrated agent or preparing a specifically authorized
native update. They do not grant remote access to the Mac.
