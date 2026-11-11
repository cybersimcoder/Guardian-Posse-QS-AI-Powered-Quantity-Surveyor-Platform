import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import express from "express";
import { encodeNC2, decodeNC2, NC2_PROFILE, nc2RuntimeDigest } from "./nc2Binary.js";
import { seal, digest, authorize, verifyPathCEvidence, type Admission, type EvidenceBundle } from "./pathCProtocol.js";
import { mountPathC, type PathCConfig } from "./pathCRuntime.js";
import { createFieldServer } from "./server.js";

const key = () => {
  const p=generateKeyPairSync("ed25519");
  return {private:p.privateKey,public:p.publicKey.export({type:"spki",format:"pem"}).toString()};
};
function fixture() {
  const operator=key(),source=key(),receiver=key(), now=Date.now();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"gp-path-c-")); fs.chmodSync(dir,0o700);
  const admission=seal<Admission>({
    schema:"gp.path-c.admission.v1",id:"capture_test_001",owner:"fixture-owner",workspace:"fixture-workspace",
    sourceNode:"pi-one",receiverNode:"mac-hub",sourceInterface:"fixture0",
    mirrorScope:"fixture switch source/direction; synthetic test only",
    notBefore:now-100,expiresAt:now+120000,maxSeconds:60,maxBytes:8388608,
    profile:NC2_PROFILE,sourceRuntime:nc2RuntimeDigest(),receiverRuntime:nc2RuntimeDigest(),
  },operator.private);
  const config: PathCConfig={
    operatorPublicKey:operator.public,sourcePublicKey:source.public,receiverPublicKey:receiver.public,
    sourceNode:"pi-one",receiverNode:"mac-hub",owner:"fixture-owner",workspace:"fixture-workspace",
    activeAdmissionHashes:[digest(admission)],stateDirectory:path.join(dir,"source"),
    receiverUrl:"https://fixture.invalid/path-c/receive",
  };
  return {operator,source,receiver,admission,config,dir,cleanup:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
async function listen(app: express.Application) {
  const server=app.listen(0,"127.0.0.1");
  if (!server.listening) await new Promise<void>(r=>server.once("listening",r));
  const url=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
  return {url,close:()=>new Promise<void>(r=>{server.close(()=>r());server.closeAllConnections();})};
}
const json = (body: unknown) => ({method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});

test("binary NC2 restores arbitrary bytes, sentinel runs, random expansion and token corruption",()=>{
  for (const data of [randomBytes(8192),Buffer.alloc(8192,254),Buffer.from("repeated-metric ".repeat(500)),Buffer.from([0,128,254,255])]) {
    const encoded=encodeNC2(data);
    assert.deepEqual(decodeNC2(encoded.bytes,encoded.strategy,data.length),data);
    assert.ok(encoded.bytes.length <= data.length);
  }
  assert.throws(()=>decodeNC2(Buffer.from([254,1]),"packed",8),/TRUNCATED/);
  assert.throws(()=>decodeNC2(Buffer.from([254,0,1,20]),"packed",8),/REFERENCE/);
  assert.throws(()=>decodeNC2(Buffer.from([1,254,0,1,255]),"packed",8),/BOUND/);
  assert.throws(()=>decodeNC2(Buffer.from([1]),"raw-passthrough",2),/LENGTH/);
});

test("operator authorization rejects tamper, expiry, revocation, scope and inflated limits",()=>{
  const f=fixture();
  try {
    assert.equal(authorize(f.admission,f.config,Date.now()).id,f.admission.body.id);
    const bad=structuredClone(f.admission); bad.body.maxBytes++;
    assert.throws(()=>authorize(bad,f.config,Date.now()),/SIGNATURE/);
    for (const body of [
      {...f.admission.body,maxBytes:8388609}, {...f.admission.body,maxSeconds:61},
      {...f.admission.body,sourceInterface:"eth0; rm -rf /"},
      {...f.admission.body,receiverNode:"pi-one"},
      {...f.admission.body,owner:"other"},
      {...f.admission.body,expiresAt:Date.now()-1},
    ]) {
      const changed=seal(body,f.operator.private);
      assert.throws(()=>authorize(changed,{...f.config,activeAdmissionHashes:[digest(changed)]},Date.now()));
    }
    assert.throws(()=>authorize(f.admission,{...f.config,activeAdmissionHashes:[]},Date.now()));
  } finally {f.cleanup();}
});

test("separate HTTP source/receiver execute, acknowledge, retain and restart-reverify without raw retention",async()=>{
  const f=fixture(), data=Buffer.from("approved fixture network sample ".repeat(500));
  const receiverApp=express(); receiverApp.use(express.json({limit:"12mb"}));
  mountPathC(receiverApp,{mode:"decoder",nodeId:"mac-hub",privateKey:f.receiver.private,apiToken:"fixture-token",
    config:()=>({...f.config,stateDirectory:path.join(f.dir,"receiver")})});
  const r=await listen(receiverApp);
  let captures=0, bodySent="";
  const context={
    mode:"encoder" as const,nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
    capture:async()=>{captures++;return {bytes:Buffer.from(data),
      capture:{sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED" as const}};},
    // Test-only HTTP hop between distinct listeners; production requires trusted HTTPS.
    send:async(_url: unknown,init?: RequestInit)=>{bodySent=String(init?.body);return fetch(`${r.url}/path-c/receive`,init);},
  };
  const sourceApp=express();sourceApp.use(express.json());mountPathC(sourceApp,context);
  const s=await listen(sourceApp);
  let restart: Awaited<ReturnType<typeof listen>> | undefined;
  try {
    const response=await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}));
    assert.equal(response.status,200);
    const result=await response.json() as {bundle:EvidenceBundle;verification:{verified:boolean}};
    assert.equal(result.verification.verified,true);
    assert.equal(result.bundle.acknowledgement.body.method,"sha256-and-length");
    assert.equal(result.bundle.terminal.body.transport.requestJsonBytes,Buffer.byteLength(bodySent));
    assert.equal(result.bundle.terminal.body.transport.wireBytes,null);
    assert.ok(!bodySent.includes(data.toString()));
    const metadata=fs.readFileSync(path.join(f.config.stateDirectory,"source-capture_test_001","evidence.json"),"utf8");
    assert.ok(!metadata.includes("compressed")); assert.ok(!metadata.includes(data.toString()));
    assert.equal(verifyPathCEvidence(JSON.parse(metadata),f.config).verified,true);
    const again=await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}));
    assert.equal(again.status,409); assert.equal(captures,1);
    const replay=await fetch(`${r.url}/path-c/receive`,json(JSON.parse(bodySent)));
    assert.equal(replay.status,409);
    const fresh=express();fresh.use(express.json());mountPathC(fresh,context);restart=await listen(fresh);
    const retained=await (await fetch(`${restart.url}/path-c/evidence/capture_test_001`)).json() as any;
    assert.equal(retained.verification.verified,true);
    for (const mutate of [
      (b:EvidenceBundle)=>{b.source.body.inputBytes++;},
      (b:EvidenceBundle)=>{b.acknowledgement.body.restoredHash="0".repeat(64);},
      (b:EvidenceBundle)=>{b.terminal.body.acknowledgementHash="0".repeat(64);},
    ]) {
      const bad=structuredClone(result.bundle); mutate(bad);
      assert.equal(verifyPathCEvidence(bad,f.config).verified,false);
    }
    const mismatch=structuredClone(result.bundle);
    mismatch.acknowledgement=seal({...mismatch.acknowledgement.body,restoredHash:"0".repeat(64)},f.receiver.private);
    mismatch.terminal=seal({...mismatch.terminal.body,acknowledgementHash:digest(mismatch.acknowledgement)},f.source.private);
    assert.equal(verifyPathCEvidence(mismatch,f.config).verified,false);
    assert.equal(verifyPathCEvidence(result.bundle,{...f.config,owner:"other"}).verified,false);
    assert.equal(verifyPathCEvidence(result.bundle,{...f.config,activeAdmissionHashes:[]}).verified,false);
    assert.equal(verifyPathCEvidence(result.bundle,f.config,Date.now()+180000).verified,false);
  } finally {await s.close();await r.close();await restart?.close();f.cleanup();}
});

test("missing receiver leaves a failure, never a complete retained bundle or recapture on retry",async()=>{
  const f=fixture(); let captures=0;
  const app=express(); app.use(express.json());
  mountPathC(app,{mode:"encoder",nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
    capture:async()=>{captures++;return {bytes:Buffer.from("no receiver"),capture:{
      sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED"}};},
    send:async()=>{throw Error("unavailable");}});
  const s=await listen(app);
  try {
    assert.equal((await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}))).status,409);
    const folder=path.join(f.config.stateDirectory,"source-capture_test_001");
    assert.ok(fs.existsSync(path.join(folder,"failure.json")));
    assert.equal(fs.existsSync(path.join(folder,"evidence.json")),false);
    assert.equal((await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}))).status,409);
    assert.equal(captures,1);
  } finally {await s.close();f.cleanup();}
});

test("Path C is opt-in and maintained field-server authentication applies to its routes",async()=>{
  const f=fixture();
  const base={mode:"encoder" as const,port:0,nodeId:"pi-one",nodeLabel:"fixture",
    nucleus:{nucleusApiUrl:"",nodeId:"pi-one",nodeLabel:"fixture",mode:"encoder" as const,
      privateKey:f.source.private,credentialId:"fixture",heartbeatIntervalMs:30000}};
  assert.throws(()=>createFieldServer({...base,pathC:()=>f.config}),/AUTH_REQUIRED/);
  const off=await listen(createFieldServer(base).app);
  const on=await listen(createFieldServer({...base,apiToken:"fixture-token",pathC:()=>f.config}).app);
  try {
    assert.equal((await fetch(`${off.url}/path-c/capture`,json({admission:f.admission}))).status,404);
    assert.equal((await fetch(`${on.url}/path-c/capture`,json({admission:f.admission}))).status,401);
  } finally {await off.close();await on.close();f.cleanup();}
});

test("expired/revoked authority after capture prevents forwarding; payload injection never captures",async()=>{
  for (const revoke of [false,true]) {
    const f=fixture(); let captures=0,sends=0;
    const app=express();app.use(express.json());
    mountPathC(app,{mode:"encoder",nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
      capture:async()=>{captures++;if(revoke)f.config.activeAdmissionHashes=[];return {
        bytes:Buffer.from("bounded"),capture:{sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED"}};},
      send:async()=>{sends++;throw Error("must not forward");}});
    const s=await listen(app);
    try {
      const response=await fetch(`${s.url}/path-c/capture`,json({admission:f.admission,...(!revoke?{data:"injected"}:{})}));
      assert.equal(response.status,409);assert.equal(captures,revoke?1:0);assert.equal(sends,0);
    } finally {await s.close();f.cleanup();}
  }
});

test("stale crash capture lock blocks a new process without removing the lock or claiming a run",async()=>{
  const f=fixture();fs.mkdirSync(f.config.stateDirectory,{mode:0o700});
  fs.mkdirSync(path.join(f.config.stateDirectory,".capture-lock"),{mode:0o700});
  const app=express();app.use(express.json());
  mountPathC(app,{mode:"encoder",nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
    capture:async()=>{throw Error("must not capture");}});
  const s=await listen(app);
  try {
    assert.equal((await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}))).status,409);
    assert.ok(fs.existsSync(path.join(f.config.stateDirectory,".capture-lock")));
    assert.equal(fs.existsSync(path.join(f.config.stateDirectory,"source-capture_test_001")),false);
  } finally {await s.close();f.cleanup();}
});

test("HTML, oversized and wrong-receiver acknowledgements never create a terminal bundle",async()=>{
  for (const reply of ["html","oversized","wrong-key"]) {
    const f=fixture(),app=express();app.use(express.json());
    mountPathC(app,{mode:"encoder",nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
      capture:async()=>({bytes:Buffer.from("bounded"),capture:{
        sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED"}}),
      send:async()=>reply==="html" ? new Response("<html>login</html>",{headers:{"content-type":"text/html"}}) :
        reply==="oversized" ? Response.json({padding:"x".repeat(40000)}) :
          Response.json(seal({schema:"gp.path-c.ack.v1"},f.source.private))});
    const s=await listen(app);
    try {
      assert.equal((await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}))).status,409);
      assert.equal(fs.existsSync(path.join(f.config.stateDirectory,"source-capture_test_001","evidence.json")),false);
    } finally {await s.close();f.cleanup();}
  }
});

test("binary NC2 packed representation matches the maintained embedded encoder",async()=>{
  // Dynamic test-only import avoids creating a production SDK dependency on the API.
  const embedded=await import(new URL("../../../artifacts/api-server/src/lib/embeddedCodec.ts",import.meta.url).href);
  for(const text of ["telemetry value 100\n".repeat(2000),"é".repeat(500),"\u0000abc".repeat(800)]) {
    const actual=encodeNC2(Buffer.from(text));
    const reference=embedded.nc2Encode(text);
    assert.equal(actual.strategy,reference.strategy);
    assert.equal(actual.bytes.toString("base64"),reference.compressed);
  }
});

test("revoking authority while capture is running aborts it before transport",async()=>{
  const f=fixture(),app=express();app.use(express.json());let aborted=false,sends=0;
  mountPathC(app,{mode:"encoder",nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
    capture:async(_a,signal)=>new Promise((_resolve,reject)=>{
      signal?.addEventListener("abort",()=>{aborted=true;reject(Error("revoked"));},{once:true});
      f.config.activeAdmissionHashes=[];
    }),
    send:async()=>{sends++;throw Error("must not forward");}});
  const s=await listen(app);
  try {
    assert.equal((await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}))).status,409);
    assert.equal(aborted,true);assert.equal(sends,0);
  } finally {await s.close();f.cleanup();}
});
