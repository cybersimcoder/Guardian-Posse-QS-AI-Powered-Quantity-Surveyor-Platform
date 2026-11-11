import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import contract from "../../../config/hub-installation-contract.json" with { type:"json" };
import { settings, runtime, sessionHeaders } from "./config.mjs";
import { jsonRead, fleetChecks, macListener } from "./probes.mjs";
import { buildPlan, executePlan } from "./plan.mjs";
import { verifyWorkflow } from "./verify.mjs";
import { parse } from "../hub-workflow.mjs";

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),"gp-workflow-"));
  for (const file of ["scripts/offline/install-mac-hub.sh","scripts/offline/start.sh",
    "scripts/offline/lib/hub-port-config.sh","scripts/spiderclaw-pi/sovereignpi-standalone.sh",
    "scripts/spiderclaw-pi/install-pentest-pi.sh"]) {
    fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
    fs.writeFileSync(path.join(root,file),"# isolated fixture; never executed\n");
  }
  return {root,env:path.join(root,".env.offline"),cleanup:() => fs.rmSync(root,{recursive:true,force:true})};
}
const vacant = () => ({ok:false,noMatch:true,stdout:""});
const native = {platform:"darwin",arch:"arm64",nodeVersion:"22.0.0",run:vacant};

test("selected operating model preserves Hub codecs and gates inline deployment without authorizing scans", () => {
  const intent=contract.operatingIntent;
  assert.equal(intent.evidenceScope,"DECLARED_INTENT_NOT_RUNTIME_EVIDENCE");
  assert.equal(intent.pi2.automaticScanOnBoot,false);
  assert.equal(intent.pi2.scanRequiresApprovedEngagement,true);
  assert.equal(intent.nucleus.placement,"existing-hub");
  assert.equal(intent.nucleus.preserveExistingHubServices,true);
  assert.equal(intent.nucleus.pathCEncoder,"sovereign-pi1");
  assert.equal(intent.nucleus.pathCDecoder,"existing-hub");
  assert.equal(intent.nucleus.pi1EncoderQualified,false);
  assert.equal(intent.nucleus.attachmentVerified,false);
  assert.equal(intent.network.mode,"controlled-stream-path-c");
  assert.equal(intent.network.gatewayDevice,"sovereign-pi1");
  assert.deepEqual(intent.network.reportedHardware,{ethernetInterfaces:2,basis:"operator-report",independentlyVerified:false});
  assert.equal(intent.network.status,"PATH_C_SELECTED_AWAITING_APPROVED_SOURCE");
  assert.equal(intent.network.proposedTopology.mode,"pi1-to-hub-controlled-stream");
  assert.equal(intent.network.proposedTopology.approval,"SITE_VALIDATION_REQUIRED");
  assert.equal(intent.network.proposedTopology.previousProposal,"transparent-l2-bridge");
  assert.equal(intent.network.proposedTopology.routerKeepsDhcpAndDefaultGateway,true);
  assert.equal(intent.network.paths.production.testRigInProductionForwardingPath,false);
  assert.equal(intent.network.paths.observation.governsOriginalTraffic,false);
  assert.equal(intent.network.paths.observation.captureStarted,false);
  assert.equal(intent.network.paths.qualification.remoteDecoderQualified,false);
  assert.equal(intent.network.paths.qualification.encoder,"sovereign-pi1");
  assert.equal(intent.network.paths.qualification.decoder,"existing-hub");
  assert.equal(intent.network.paths.qualification.sourceEncoderQualified,false);
  assert.equal(intent.network.paths.qualification.receiverAcknowledgementRequired,true);
  assert.equal(intent.network.paths.qualification.verigateRequired,true);
  assert.equal(intent.network.paths.qualification.verigateReceiptBindingVerified,false);
  assert.equal(intent.network.paths.qualification.selectedPath,"C");
  assert.equal(intent.network.paths.qualification.sourceSelected,false);
  assert.equal(intent.network.paths.qualification.mirrorRequiredForKnownCorpus,false);
  assert.equal(intent.network.paths.qualification.linkSavingsVerified,false);
  assert.equal(intent.network.paths.assessment.required,false);
  assert.equal(intent.network.proposedTopology.upstreamInterface,null);
  assert.equal(intent.network.proposedTopology.downstreamInterface,null);
  assert.equal(intent.network.routingChangesAuthorized,false);
  assert.equal(intent.network.allTrafficCompressionClaim,false);
  for(const profile of ["pi1","hub-and-pis"]) {
    assert.ok(contract.profiles[profile].requiredEvidence.includes("data-center-controlled-stream"));
    assert.ok(!contract.profiles[profile].requiredEvidence.includes("data-center-mirror-and-test-path"));
  }
});

test("literal settings preserve saved ports and reject ambiguity instead of evaluating shell", () => {
  const f=fixture();
  try {
    fs.writeFileSync(f.env,'export PORT="18080" # saved\nGP_AUTH_MODE=local\nPRIVATE_KEY=never-print\n');
    assert.equal(runtime(f.root).api,"http://127.0.0.1:18080/api");
    assert.deepEqual(settings(f.env),{PORT:"18080",GP_AUTH_MODE:"local"});
    assert.throws(() => runtime(f.root,"http://127.0.0.1:8080/api"),/CONFLICTS/);
    for (const input of ["PORT=18080\nPORT=18081\n","PORT=${OTHER}\n","PORT =18080\n",'if true; then PORT=18080; fi\n']) {
      fs.writeFileSync(f.env,input);
      assert.throws(() => settings(f.env));
    }
  } finally {f.cleanup();}
});

test("Pi 2 preflight does not invent a local Hub server or execute an active campaign", async () => {
  const f=fixture(), requests=[];
  try {
    const report=await verifyWorkflow(contract,{root:f.root,profile:"pi2"},{
      platform:"linux",arch:"arm64",nodeVersion:"22.0.0",
      run:()=>({ok:true,stdout:""}),send:async (...args)=>{requests.push(args);return Response.json({});}});
    assert.deepEqual(requests,[]);
    assert.ok(!report.checks.some(c=>c.id==="api-configuration"));
    assert.ok(report.checks.some(c=>c.id==="role-local-governance" && c.status==="NOT_RUN"));
    assert.equal(report.productionReady,false);
  } finally {f.cleanup();}
});

test("Pi 1 verification includes gateway inventory but leaves topology and recovery unapproved", async () => {
  const f=fixture(), commands=[];
  try {
    const report=await verifyWorkflow(contract,{root:f.root,profile:"pi1"},{
      platform:"linux",arch:"arm64",nodeVersion:"20.20.0",
      run:(program,args)=>{
        commands.push({program,args});
        return {ok:true,stdout:program==="ip"?JSON.stringify(args.includes("link")?[{ifname:"lo",link_type:"loopback"}]:[]):""};
      },
      send:async ()=>{throw Error("No network requests expected");}
    });
    assert.equal(report.gatewayObservation.status,"OBSERVED");
    assert.equal(report.gatewayObservation.routingChangesAuthorized,false);
    assert.equal(report.acceptance.find(g=>g.id==="data-center-controlled-stream").status,"NOT_RUN");
    assert.equal(report.productionReady,false);
    assert.equal(commands.filter(c=>c.program==="ip").length,3);
    assert.deepEqual(report.mutations,[]);
  } finally {f.cleanup();}
});

test("plans are native, fresh-only, fixed-script and approval-bound; drift changes approval", () => {
  const f=fixture();
  try {
    const options={root:f.root,profile:"mac-hub",action:"install",apiUrl:"http://127.0.0.1:18080/api",confirmFreshHost:true};
    const plan=buildPlan(contract,options,native);
    assert.equal(plan.eligible,true);
    assert.equal(plan.script,"scripts/offline/install-mac-hub.sh");
    assert.deepEqual(plan.args,["--port","18080"]);
    assert.deepEqual(plan.mutations,[]);
    fs.appendFileSync(path.join(f.root,plan.script),"# changed after review\n");
    assert.notEqual(buildPlan(contract,options,native).approvalHash,plan.approvalHash);
    fs.writeFileSync(f.env,"PORT=18080\nGP_AUTH_MODE=local\n");
    assert.ok(buildPlan(contract,options,native).blockers.includes("EXISTING_STATE_USE_APPROVED_UPDATE"));
    assert.equal(buildPlan(contract,{...options,action:"repair"},native).eligible,false);
    assert.equal(buildPlan(contract,options,{...native,platform:"linux"}).eligible,false);
    assert.throws(() => executePlan(contract,{...options,approvePlan:"0".repeat(64)},native),/APPROVAL_MISMATCH/);
  } finally {f.cleanup();}
});

test("occupied, unknown and different-root listeners are never stopped or adopted", () => {
  const f=fixture();
  try {
    const options={root:f.root,profile:"mac-hub",action:"install",apiUrl:"http://127.0.0.1:18080/api",confirmFreshHost:true};
    const run=(program,args) => args.includes("cwd") ? {ok:true,stdout:"n/\n"} :
      {ok:true,stdout:`p123\nu${process.getuid()}\n`};
    const listener=macListener(f.root,18080,run);
    assert.equal(listener.bindingVerified,false);
    assert.equal(listener.reason,"ANOTHER_RUNTIME_DIRECTORY");
    assert.ok(buildPlan(contract,options,{...native,run}).blockers.includes("PORT_NOT_PROVEN_VACANT_DO_NOT_STOP_OWNER"));
    assert.ok(buildPlan(contract,options,{...native,run:() => ({ok:false,stdout:""})}).blockers.includes("PORT_NOT_PROVEN_VACANT_DO_NOT_STOP_OWNER"));
  } finally {f.cleanup();}
});

test("fresh source is not permission to overwrite an installed Pi runtime", () => {
  const f=fixture();
  try {
    for (const profile of ["pi1","pi2"]) {
      const plan=buildPlan(contract,{root:f.root,profile,action:"install",confirmFreshHost:true},
        {platform:"linux",arch:"arm64",nodeVersion:"22.0.0",exists:()=>true});
      assert.equal(plan.eligible,false);
      assert.ok(plan.blockers.includes("EXISTING_PI_RUNTIME_REQUIRES_ROLE_NATIVE_MAINTENANCE"));
    }
  } finally {f.cleanup();}
});

test("update uses existing migration guard, exact pin and recovery, rejecting nested roots", () => {
  const old=fixture(), candidate=fixture();
  try {
    fs.writeFileSync(old.env,"PORT=18080\nGP_AUTH_MODE=local\n");
    const options={root:candidate.root,profile:"mac-hub",action:"update",apiUrl:"http://127.0.0.1:18080/api",
      migrateFrom:old.root,recoveryApproved:true,expectedCommit:"a".repeat(40)};
    const plan=buildPlan(contract,options,native);
    assert.equal(plan.eligible,true);
    assert.ok(plan.args.includes("--migrate-from"));
    assert.ok(plan.args.includes("--backup-restore-confirmed"));
    assert.ok(plan.args.includes("--production-baseline"));
    assert.equal(buildPlan(contract,{...options,recoveryApproved:false},native).eligible,false);
    assert.equal(buildPlan(contract,{...options,migrateFrom:candidate.root},native).eligible,false);
    assert.equal(buildPlan(contract,{...options,profile:"pi2"},native).eligible,false);
  } finally {old.cleanup();candidate.cleanup();}
});

test("bounded reads reject 500, HTML and stalled bodies; no data or credentials leak", async () => {
  assert.equal((await jsonRead("http://127.0.0.1/api",{send:async () => new Response("",{status:500})})).code,"SERVER_ERROR");
  assert.equal((await jsonRead("http://127.0.0.1/api",{send:async () => new Response("private",{status:401})})).code,"AUTHORIZATION_REQUIRED");
  assert.equal((await jsonRead("http://127.0.0.1/api",{send:async () => new Response("<html>private</html>")})).ok,false);
  const result=await jsonRead("http://127.0.0.1/api",{timeout:15,send:async () => new Response(new ReadableStream({start(){}}),{headers:{"content-type":"application/json"}})});
  assert.equal(result.ok,false);
  assert.ok(!JSON.stringify(result).includes("private"));
});

test("combined role requires distinct fresh owner-scoped Hub receipts, not cloud presence", () => {
  const now=Date.now(), timestamp=new Date(now-1000).toISOString();
  const row=nodeId => ({nodeId,keyId:"key",ownership:"scoped",lastIssuedAt:timestamp,lastReceivedAt:timestamp,lastVerifiedAt:timestamp,receiptHash:"a".repeat(64),epochSeq:1});
  const data={evidenceClass:"hub_accepted_signed_telemetry",hub:{source:"local_hub_verified_receipt_database",hubId:"hub"},
    capturedAt:new Date(now).toISOString(),freshnessSeconds:120,nodes:[row("one"),row("two")]};
  assert.ok(fleetChecks(data,{pi1:"one",pi2:"two"},now).every(c=>c.status==="PASSED"));
  assert.deepEqual(fleetChecks({...data,nodes:[row("one")]},{pi1:"one"},now,["pi1"]).map(c=>[c.id,c.status]),
    [["pi1-signed-presence","PASSED"]]);
  assert.ok(fleetChecks({...data,nodes:[row("one")]},{pi1:"one"},now).every(c=>c.status==="BLOCKED"));
  assert.ok(fleetChecks(data,{pi1:"one",pi2:"one"},now).every(c=>c.status==="BLOCKED"));
  assert.ok(fleetChecks({...data,hub:null},{pi1:"one",pi2:"two"},now).every(c=>c.status==="BLOCKED"));
  data.nodes[1].lastIssuedAt=new Date(now-3600000).toISOString();
  assert.equal(fleetChecks(data,{pi1:"one",pi2:"two"},now)[1].status,"BLOCKED");
});

test("verification reports missing activation/acceptance instead of fabricating green readiness", async () => {
  const f=fixture(), requests=[];
  try {
    fs.writeFileSync(f.env,"PORT=18080\nGP_AUTH_MODE=local\n");
    const send=async (url,init) => {
      requests.push({url,method:init.method});
      if(url.endsWith("/setup-status"))return Response.json({setupComplete:true,private:"never-print"});
      if(url.endsWith("/connection-check"))return new Response("",{status:500});
      if(url.endsWith("/api/tags"))return Response.json({models:[{name:"local"}]});
      return Response.json({status:"ok",private:"never-print"});
    };
    const report=await verifyWorkflow(contract,{root:f.root,profile:"mac-hub"},{...native,send});
    assert.equal(report.productionReady,false);
    assert.equal(report.ready,false);
    assert.equal(report.checks.find(c=>c.id==="lsoa-storage").httpStatus,500);
    assert.ok(report.acceptance.every(c=>c.status==="NOT_RUN"));
    assert.ok(requests.every(r=>r.method==="GET"));
    assert.ok(!JSON.stringify(report).includes("never-print"));
    assert.deepEqual(report.mutations,[]);
  } finally {f.cleanup();}
});

test("data-center testbed requires Pi 1, permits absent Pi 2 and checks it only when requested", async () => {
  const f=fixture(), now=Date.now(), timestamp=new Date(now-1000).toISOString();
  try {
    fs.writeFileSync(f.env,"PORT=18080\nGP_AUTH_MODE=local\n");
    const row=nodeId=>({nodeId,keyId:"key",ownership:"scoped",lastIssuedAt:timestamp,lastReceivedAt:timestamp,lastVerifiedAt:timestamp,receiptHash:"a".repeat(64),epochSeq:1});
    for(const includePi2 of [false,true]) {
      const requests=[];
      const send=async (url,init)=>{
        requests.push({url,method:init.method});
        if(url.endsWith("/signed-fleet/mine")) return Response.json({
          evidenceClass:"hub_accepted_signed_telemetry",hub:{source:"local_hub_verified_receipt_database",hubId:"hub"},
          capturedAt:new Date(now).toISOString(),freshnessSeconds:120,nodes:includePi2?[row("one"),row("two")]:[row("one")]});
        if(url.endsWith("/setup-status")) return Response.json({setupComplete:true});
        return Response.json({status:"ok"});
      };
      const options={root:f.root,profile:"data-center-testbed",pi1NodeId:"one",...(includePi2?{pi2NodeId:"two"}:{})};
      const report=await verifyWorkflow(contract,options,{...native,send,now});
      assert.equal(report.checks.find(c=>c.id==="pi1-signed-presence").status,"PASSED");
      assert.equal(report.checks.find(c=>c.id==="pi1-nucleus-encoder").status,"NOT_RUN");
      assert.equal(report.checks.find(c=>c.id==="verigate-path-c-receipts").status,"NOT_RUN");
      assert.ok(!report.checks.some(c=>c.id==="nucleus-encoder"));
      assert.equal(report.checks.some(c=>c.id==="pi2-signed-presence"),includePi2);
      if(includePi2) assert.equal(report.checks.find(c=>c.id==="pi2-signed-presence").status,"PASSED");
      assert.equal(report.acceptance.find(g=>g.id==="data-center-controlled-stream").status,"NOT_RUN");
      assert.ok(!report.acceptance.some(g=>g.id==="data-center-mirror-and-test-path"));
      assert.equal(report.operatingIntent.network.paths.qualification.selectedPath,"C");
      assert.equal(report.productionReady,false);
      assert.ok(requests.every(r=>r.method==="GET"));
      assert.ok(requests.every(r=>!r.url.includes("/lsoa/") && !r.url.includes(":11434")));
      assert.deepEqual(report.mutations,[]);
    }
    assert.equal(buildPlan(contract,{root:f.root,profile:"data-center-testbed",action:"install"},native).eligible,false);
  } finally {f.cleanup();}
});

test("private session files require ownership and private permissions; tokens stay off reports", () => {
  const f=fixture(), file=path.join(f.root,"session");
  try {
    fs.writeFileSync(file,"not-a-real-token-123456789",{mode:0o600});
    assert.equal(sessionHeaders(file).Authorization,"Bearer not-a-real-token-123456789");
    fs.chmodSync(file,0o644);
    assert.throws(()=>sessionHeaders(file),/PRIVATE_OWNED/);
  } finally {f.cleanup();}
});

test("CLI validates explicit roots, profiles and duplicate arguments", () => {
  assert.throws(()=>parse(["verify","--root","relative"]));
  assert.throws(()=>parse(["verify","--root","/tmp","--root","/tmp"]));
  assert.throws(()=>parse(["run","--root","/tmp","--approve-plan","not-a-hash"]));
  assert.throws(()=>parse(["verify","--root","/tmp","--profile","unknown"]));
});

test("standalone delivered bytes run via a symlink and produce exactly one safe report", () => {
  const f=fixture();
  try {
    const file=fileURLToPath(new URL("../../../artifacts/guardianposse-grid/public/field-toolkit/hub-workflow.mjs",import.meta.url));
    const alias=path.join(f.root,"download.mjs");
    fs.symlinkSync(file,alias);
    const result=spawnSync(process.execPath,[alias,"verify","--root",f.root,"--profile","mac-hub","--json"],{encoding:"utf8",timeout:10000});
    assert.equal(result.status,2,result.stderr);
    const report=JSON.parse(result.stdout);
    assert.equal(report.schema,contract.schema);
    assert.equal(report.productionReady,false);
    assert.equal(result.stderr,"");
    assert.deepEqual(report.mutations,[]);
  } finally {f.cleanup();}
});
