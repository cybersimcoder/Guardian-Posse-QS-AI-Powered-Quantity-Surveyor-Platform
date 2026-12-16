import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "cloud-reporting-migration-"));
const root = path.join(temp, "state"), config = path.join(temp, "agent.json");
process.env.NODE_ENV = "test";
process.env.PI_FLEET_ROOT = root;
process.env.PI_FLEET_CONFIG = config;
const agent = await import("./pi-fleet-agent.mjs");
agent.enableTestOwnerOverride();
after(() => fs.rmSync(temp, { recursive: true, force: true }));
const pair = crypto.generateKeyPairSync("ed25519");
const fingerprint = crypto.createHash("sha256").update(pair.publicKey.export({type:"spki", format:"der"})).digest("hex");
const from = "https://kojie.works", to = "https://guardianposse.com", node = "pi-fixture";
const keyId = `${node}-ed25519`, key = path.join(root, "identity-ed25519.pem");
const chain = path.join(root, "chain.json");
function fixture() {
  fs.rmSync(root, { recursive: true, force: true });
  fs.mkdirSync(root, { mode: 0o700 });
  fs.mkdirSync(path.join(root, "spool"), { mode: 0o700 });
  fs.writeFileSync(config, JSON.stringify({apiBaseUrl:from, nodeId:node, role:"pentest", label:"Fixture",
    enrolled:true, keyId, retainedOption:{untouched:true}}) + "\n", {mode:0o600});
  fs.writeFileSync(key, pair.privateKey.export({type:"pkcs8",format:"pem"}), {mode:0o600});
  const now = new Date().toISOString(), hash = "a".repeat(64);
  fs.writeFileSync(chain, JSON.stringify({epochSeq:4,receiptHash:hash,
    lastAcceptedHeartbeat:{nodeId:node,keyId,issuedAt:now,verifiedAt:now,receiptHash:hash}}), {mode:0o600});
}
function snapshot() {
  return Object.fromEntries([key,chain,...fs.readdirSync(path.join(root,"spool")).map(x=>path.join(root,"spool",x))]
    .map(file=>[file,fs.readFileSync(file,"utf8")]));
}
function plan(source=from,target=to) {
  return agent.reportingMigrationPlan(source,target,node,fingerprint);
}
function change(p) {
  return agent.migrateReportingOrigin(p.from,p.to,node,fingerprint,p.configSha256,"--confirm-destination-change");
}

test("read-only plan pins public identity/config without writing or reading network", () => {
  fixture();
  const original = snapshot(), raw = fs.readFileSync(config);
  const p = plan();
  assert.equal(p.status,"READ_ONLY_PLAN");
  assert.equal(p.receiverAdmission,"NOT_VERIFIED");
  assert.equal(p.networkAttempted,false);
  assert.equal(p.publicKeyFingerprintSha256,fingerprint);
  assert.deepEqual(fs.readFileSync(config),raw);
  assert.deepEqual(snapshot(),original);
  assert.equal(fs.existsSync(path.join(root,"sendOnce.lock")),false);
});
test("cloud change and rollback preserve exact key, queued bytes, chain and other config", async () => {
  fixture();
  fs.writeFileSync(path.join(root,"spool","00000000000000000005.json"),'{"retained":"signed bytes unchanged"}\n',{mode:0o600});
  const original=snapshot(), raw=fs.readFileSync(config,"utf8"), p=plan();
  const result=await change(p);
  assert.equal(result.status,"DESTINATION_CHANGED_AWAITING_LIVE_ACCEPTANCE");
  assert.equal(result.cachedAcknowledgementProvesNewDestination,false);
  assert.equal(fs.readFileSync(path.join(root,result.backupFile),"utf8"),raw);
  assert.equal(fs.statSync(path.join(root,result.backupFile)).mode&0o777,0o600);
  assert.equal(JSON.parse(fs.readFileSync(config)).apiBaseUrl,to);
  assert.deepEqual(JSON.parse(fs.readFileSync(config)).retainedOption,{untouched:true});
  assert.deepEqual(snapshot(),original);
  assert.equal(agent.identityStatus().freshSignedHeartbeatAccepted,false);
  assert.equal(agent.localEvidenceStatus().reportedAcceptanceFresh,false);
  await change(plan(to,from));
  assert.equal(JSON.parse(fs.readFileSync(config)).apiBaseUrl,from);
  assert.deepEqual(snapshot(),original);
});
test("wrong identity, LAN/customer/path destinations and absent confirmation fail unchanged", async () => {
  fixture(); const raw=fs.readFileSync(config,"utf8");
  for(const target of ["http://192.168.1.20:8080","https://customer.example","https://guardianposse.com/api-server",
    "https://guardianposse.com.untrusted.example","https://user@guardianposse.com",
    "https://gpjacob.com.attacker.example","https://www.gpjacob.com","https://gpjacob.com:8443",
    "http://gpjacob.com","https://gpjacob.com/api","https://gpjacob.com?receiver=other"]) {
    assert.throws(()=>plan(from,target));
  }
  assert.throws(()=>agent.reportingMigrationPlan(from,to,"other",fingerprint));
  assert.throws(()=>agent.reportingMigrationPlan(from,to,node,"b".repeat(64)));
  await assert.rejects(agent.migrateReportingOrigin(from,to,node,fingerprint,plan().configSha256,""));
  assert.equal(fs.readFileSync(config,"utf8"),raw);
  assert.deepEqual(fs.readdirSync(root).sort(),["chain.json","identity-ed25519.pem","spool"]);
});
test("explicit Jacob destination and rollback preserve identity, queued bytes and chain without claiming admission", async () => {
  for (const source of [from, to]) {
    fixture();
    const c = JSON.parse(fs.readFileSync(config)); c.apiBaseUrl = source;
    fs.writeFileSync(config, JSON.stringify(c), { mode: 0o600 });
    fs.writeFileSync(path.join(root, "spool", "00000000000000000005.json"), '{"retained":"exact signed bytes"}\n', { mode: 0o600 });
    const original = snapshot();
    const p = plan(source, "https://gpjacob.com");
    assert.equal(p.networkAttempted, false);
    assert.equal(p.receiverAdmission, "NOT_VERIFIED");
    await change(p);
    assert.equal(JSON.parse(fs.readFileSync(config)).apiBaseUrl, "https://gpjacob.com");
    assert.deepEqual(snapshot(), original);
    assert.equal(agent.identityStatus().freshSignedHeartbeatAccepted, false);
    await change(plan("https://gpjacob.com", source));
    assert.equal(JSON.parse(fs.readFileSync(config)).apiBaseUrl, source);
    assert.deepEqual(snapshot(), original);
  }
});
test("configuration changed after planning is not overwritten", async () => {
  fixture(); const p=plan();
  const c=JSON.parse(fs.readFileSync(config)); c.label="Changed by operator";
  fs.writeFileSync(config,JSON.stringify(c));
  await assert.rejects(change(p),/configuration changed/);
  assert.equal(JSON.parse(fs.readFileSync(config)).label,c.label);
  assert.equal(JSON.parse(fs.readFileSync(config)).apiBaseUrl,from);
});
test("destination change waits behind an existing sender lock", async () => {
  fixture(); const p=plan(), lock=path.join(root,"sendOnce.lock");
  const processStat=fs.readFileSync(`/proc/${process.pid}/stat`,"utf8");
  const startTime=processStat.slice(processStat.lastIndexOf(")")+1).trim().split(/\s+/)[19];
  const bootId=fs.readFileSync("/proc/sys/kernel/random/boot_id","utf8").trim();
  fs.writeFileSync(lock,JSON.stringify({pid:process.pid,token:"fixture-live-sender",startTime,bootId}),{mode:0o600});
  const pending=change(p);
  await new Promise(resolve=>setTimeout(resolve,80));
  assert.equal(JSON.parse(fs.readFileSync(config)).apiBaseUrl,from);
  fs.unlinkSync(lock);
  await pending;
  assert.equal(JSON.parse(fs.readFileSync(config)).apiBaseUrl,to);
});
test("ambiguous sender lock is not removed or bypassed", async () => {
  fixture(); const p=plan(), lock=path.join(root,"sendOnce.lock");
  const lockBytes=JSON.stringify({pid:process.pid,token:"fixture-unknown-process-start"});
  fs.writeFileSync(lock,lockBytes,{mode:0o600});
  await assert.rejects(change(p),/cannot safely recover/);
  assert.equal(fs.readFileSync(lock,"utf8"),lockBytes);
  assert.equal(JSON.parse(fs.readFileSync(config)).apiBaseUrl,from);
});
test("malformed existing backup and symlinked config fail closed", async () => {
  fixture(); const p=plan();
  fs.writeFileSync(path.join(root,`reporting-config-${p.configSha256}.json`),"unrelated",{mode:0o600});
  await assert.rejects(change(p),/backup mismatch/);
  const actual=config+".original"; fs.renameSync(config,actual); fs.symlinkSync(actual,config);
  assert.throws(()=>plan(),/unsafe protected file/);
  fs.unlinkSync(config); fs.renameSync(actual,config);
});
test("a fresh response from the selected destination is distinct from cached old acceptance", async () => {
  fixture(); await change(plan());
  const previous=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async(url,options)=>{
    assert.equal(url,to+"/api/telemetry/ingest");
    assert.equal(options.redirect,"error");
    const receipt=JSON.parse(options.body); calls++;
    return new Response(JSON.stringify({ok:true,receipt:{accepted:true,nodeId:node,epochSeq:receipt.epochSeq,
      verification:{status:"verified",method:"Ed25519",keyId,receiptHash:agent.receiptHash(agent.signingPayload(receipt)),
        verifiedAt:new Date().toISOString()}}}),{status:200});
  };
  try {
    assert.equal(agent.identityStatus().freshSignedHeartbeatAccepted,false);
    await agent.sendOnce({role:"pentest",health:"fixture-only"});
    assert.equal(calls,1);
    const status=agent.identityStatus();
    assert.equal(status.freshSignedHeartbeatAccepted,true);
    assert.equal(status.reportingMigration.ownerReadback,"NOT_VERIFIED_BY_AGENT");
    assert.equal(agent.localEvidenceStatus().reportedAcceptanceFresh,true);
  } finally { globalThis.fetch=previous; }
});
test("failed new-host delivery retains exact signed bytes for explicit rollback replay", async () => {
  fixture(); await change(plan());
  const previous=globalThis.fetch; let wire;
  globalThis.fetch=async(url,options)=>{
    assert.equal(url,to+"/api/telemetry/ingest");
    wire=options.body;
    throw new Error("fixture network unavailable");
  };
  try {
    await assert.rejects(agent.sendOnce({role:"pentest",health:"fixture-only"}),/fixture network unavailable/);
    const names=fs.readdirSync(path.join(root,"spool"));
    assert.equal(names.length,1);
    assert.equal(fs.readFileSync(path.join(root,"spool",names[0]),"utf8"),wire);
    await change(plan(to,from));
    globalThis.fetch=async(url,options)=>{
      assert.equal(url,from+"/api/telemetry/ingest");
      assert.equal(options.body,wire);
      const receipt=JSON.parse(options.body);
      assert.equal(crypto.verify(null,Buffer.from(agent.signingPayload(receipt)),pair.publicKey,Buffer.from(receipt.signature,"base64")),true);
      return new Response(JSON.stringify({ok:true,receipt:{accepted:true,nodeId:node,epochSeq:receipt.epochSeq,
        verification:{status:"verified",method:"Ed25519",keyId,receiptHash:agent.receiptHash(agent.signingPayload(receipt)),
          verifiedAt:new Date().toISOString()}}}),{status:200});
    };
    await agent.sendOnce({role:"pentest",health:"ignored-during-replay"});
    assert.equal(fs.readdirSync(path.join(root,"spool")).length,0);
    assert.equal(agent.identityStatus().freshSignedHeartbeatAccepted,true);
  } finally { globalThis.fetch=previous; }
});
