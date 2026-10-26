import fs from "node:fs";
import path from "node:path";
import { runtime, sessionHeaders } from "./config.mjs";
import { jsonRead, command, macListener, fleetChecks } from "./probes.mjs";
import { gatewayInventory } from "./gateway.mjs";

export async function verifyWorkflow(contract, options, dependencies = {}) {
  const profile = contract.profiles[options.profile];
  if (!profile) throw Error("UNKNOWN_PROFILE");
  const state = runtime(options.root, options.apiUrl);
  const { platform = process.platform, arch = process.arch, nodeVersion = process.versions.node, send = fetch, run = command, now = Date.now() } = dependencies;
  const checks = [], add = (id, ok, code, detail) => checks.push({ id,status:ok ? "PASSED":"BLOCKED",code,detail });
  add("native-platform", platform === profile.platform && arch === profile.arch, "NATIVE_HOST_REQUIRED", `Required ${profile.platform}/${profile.arch}; observed ${platform}/${arch}.`);
  add("node-runtime", +nodeVersion.split(".")[0] >= profile.minimumNodeMajor, `NODE_${profile.minimumNodeMajor}_REQUIRED`, `This native role requires Node.js ${profile.minimumNodeMajor}+; no compiler/model qualification is inferred.`);
  for (const file of [profile.installer,profile.starter].filter(Boolean)) add(`source:${file}`, fs.existsSync(path.join(state.root,file)), "MAINTAINED_ENTRYPOINT_REQUIRED", "Source presence is not proof of running code or signed delivery.");
  const hubProfile = ["mac-hub","hub-and-pis","data-center-testbed"].includes(options.profile);
  if (options.profile !== "pi2") add("api-configuration", Boolean(state.api), "EXPLICIT_API_CONFIGURATION_REQUIRED", "Saved PORT or explicit loopback API required; no API port is guessed.");
  let listener = null;
  if (hubProfile) {
    add("local-identity-configuration", state.config.GP_AUTH_MODE === "local", "EXPLICIT_LOCAL_IDENTITY_REQUIRED", "Selected file only; not proof of the running API environment. Do not add cloud Clerk keys.");
    if (platform === "darwin" && state.api) {
      listener = macListener(state.root, new URL(state.api).port || 80, run);
      add("active-runtime-directory", listener.bindingVerified, listener.reason, listener.note || "Preserve any other runtime; directory matching does not verify its loaded entrypoint.");
    } else add("active-runtime-directory", false, "NATIVE_OBSERVATION_NOT_RUN", "Inspect the physical Mac listener before repair or cutover.");
  }
  const headers = sessionHeaders(options.sessionFile);
  const observe = async (id, url, predicate, detail, authenticated = false) => {
    const result = await jsonRead(url, { send, headers:authenticated ? headers : {} });
    const passed = result.ok && predicate(result.data) === true;
    checks.push({ id,status:passed ? "PASSED":"BLOCKED",code:passed ? "LIVE_RESPONSE_OBSERVED" : result.code || "EXPECTED_STATE_NOT_OBSERVED",
      ...(result.httpStatus ? { httpStatus:result.httpStatus } : {}), detail });
    return result;
  };
  if (state.api && options.profile !== "pi2") {
    await Promise.all([
      observe("api",`${state.api}/health`,d => d?.status === "ok","Transport only; not native workflow acceptance."),
      observe("local-account-setup",`${state.api}/platform/setup-status`,d => d?.setupComplete === true,"Existing local setup; never creates or resets an account."),
    ]);
    if (hubProfile) {
      const serviceChecks=[
        observe("nucleus-decoder",`http://127.0.0.1:${state.decoderPort}/health`,d => d?.status === "ok","Health only; not compression or enforcement acceptance."),
      ];
      if(options.profile!=="data-center-testbed") serviceChecks.push(
        observe("nucleus-encoder",`http://127.0.0.1:${state.encoderPort}/health`,d => d?.status === "ok","Health only. An approved exact-byte roundtrip and codebook acceptance are still required."),
        observe("lsoa-storage",`${state.api}/lsoa/connection-check`,d => d?.service === "guardian-posse-lsoa" && d?.sessionStorageAvailable === true,"HTTP 500 is a Hub/gateway failure; a missing old-build route is not a successful storage check."),
        observe("ollama",`http://127.0.0.1:11434/api/tags`,d => Array.isArray(d?.models) && d.models.length > 0,"Loopback inventory only. No model prompt, download, training or cloud fallback."));
      await Promise.all(serviceChecks);
      if(options.profile==="data-center-testbed") {
        checks.push({id:"pi1-nucleus-encoder",status:"NOT_RUN",code:"SOURCE_ENCODER_WORKLOAD_BINDING_REQUIRED",
          detail:"Require actual Pi 1 encoder execution bound to the approved source, runtime/profile and applicable codebook. Hub encoder health or signed Pi presence is not a substitute."});
        checks.push({id:"verigate-path-c-receipts",status:"NOT_RUN",code:"TWO_ENDED_VERIGATE_AND_RECEIVER_ACK_REQUIRED",
          detail:"Require freshly verified retained source-encode and Hub-decode evidence plus authenticated receiver acknowledgement and terminal disposition. No self-declared JSON acceptance."});
      }
      // Existing native collector understands the aggregate's detailed component predicates.
      // Do not accept a generic health boolean as proof of integrated SpiderClaw activation.
      if(options.profile!=="data-center-testbed") checks.push({id:"integrated-spiderclaw",status:"NOT_RUN",code:"GOVERNED_ACTIVATION_WITNESS_REQUIRED",
        detail:"Use the maintained native SpiderClaw/Hub qualification procedure; service health alone cannot prove activation or enforcement."});
    }
    if (["hub-and-pis","data-center-testbed"].includes(options.profile)) {
      if (options.pi1NodeId && options.pi1NodeId === options.pi2NodeId) throw Error("PI_ROLE_IDENTITIES_MUST_BE_DISTINCT");
      const roles=options.profile==="data-center-testbed" && !options.pi2NodeId ? ["pi1"] : ["pi1","pi2"];
      const result = await jsonRead(`${state.api}/telemetry/hub-local/signed-fleet/mine`, { send, headers });
      if (result.ok) checks.push(...fleetChecks(result.data, {pi1:options.pi1NodeId,pi2:options.pi2NodeId}, now,roles));
      else for (const role of roles) checks.push({id:`${role}-signed-presence`,status:"BLOCKED",code:result.code,
        ...(result.httpStatus ? {httpStatus:result.httpStatus} : {}),detail:"Requires the issuing local Hub's authenticated owner-scoped signed registry. No fallback to cloud or shared-bearer presence."});
    }
  }
  let gatewayObservation;
  if (options.profile === "pi1") {
    gatewayObservation=gatewayInventory({platform,arch,run,now});
    add("gateway-local-inventory",gatewayObservation.status==="OBSERVED",gatewayObservation.code,
      "Read-only OS inventory, not an approved topology, trusted node attestation or verified recovery path.");
  }
  if (["pi1","pi2"].includes(options.profile)) {
    const systemd = platform === "linux" ? run("systemctl",["--version"],state.root) : {ok:false};
    add("systemd-available",systemd.ok,"NATIVE_SUPERVISION_REQUIRED","Tool availability only; existing role-local supervisor and enrollment must be independently verified.");
    checks.push({id:"role-local-governance",status:"NOT_RUN",code:"ENROLLED_NODE_ADAPTER_WITNESS_REQUIRED",detail:"Preserve this Pi's identity and credentials. Complete its existing role-local receipt/terminal verification; the Hub fleet read is separate."});
    checks.push({id:"role-supervisor-activation",status:"NOT_RUN",code:"EXISTING_ROLE_SERVICE_BINDING_REQUIRED",detail:"Do not assume a generic SpiderClaw service is Pi 1 or Pi 2. Reuse the installed role's native supervisor."});
  }
  const acceptance = profile.requiredEvidence.map(id => ({id,status:"NOT_RUN",code:"QUALIFIED_NATIVE_EVIDENCE_REQUIRED",
    detail:contract.gates.find(g => g.id === id)?.description}));
  const operationalChecksPassed = checks.length > 0 && checks.every(c => c.status === "PASSED");
  return {schema:contract.schema,mode:"READ_ONLY",profile:options.profile,capturedAt:new Date(now).toISOString(),
    selectedRoot:state.root,api:state.api,configurationScope:"Selected root only; never infer the active process's environment.",
    operationalChecksPassed,ready:false,productionReady:false,readiness:"NOT_READY",
    operatingIntent:contract.operatingIntent,gatewayObservation,
    checks,acceptance,blockers:[...checks,...acceptance].filter(c => c.status !== "PASSED").map(c => ({id:c.id,code:c.code,status:c.status})),
    mutations:[],listener,
    nextAction:"Preserve the working installation. Resolve the named blocker in the bound runtime; use the runbook's native qualification steps. Do not reinstall, switch ports or paste shared keys."};
}
