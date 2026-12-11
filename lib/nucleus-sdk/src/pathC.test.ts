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

test("real NC2 peers preserve binary capture and reject altered transport or a misbound signed acknowledgement",async()=>{
  for (const scenario of ["packed", "binary", "corrupt-transport", "misbound-ack", "lost-ack"]) {
    const f=fixture();
    const data=scenario==="packed" ? Buffer.alloc(8193,254) : randomBytes(8193);
    const expectedHash=digest({hex:data.toString("hex")});
    const receiverApp=express(); receiverApp.use(express.json({limit:"12mb"}));
    const receiverConfig={...f.config,stateDirectory:path.join(f.dir,"receiver")};
    const receiverContext={mode:"decoder" as const,nodeId:"mac-hub",privateKey:f.receiver.private,
      apiToken:"fixture-token",config:()=>receiverConfig};
    mountPathC(receiverApp,receiverContext);
    const r=await listen(receiverApp);
    let captures=0;
    const sourceContext={
      mode:"encoder" as const,nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",
      config:()=>f.config,
      capture:async()=>{captures++;return {bytes:Buffer.from(data),
        capture:{sourceInterface:"fixture0",stop:"byte-limit",fidelity:"UNQUALIFIED" as const}};},
      send:async(_url:unknown,init?:RequestInit)=>{
        const body=JSON.parse(String(init?.body));
        if(scenario==="corrupt-transport"){
          const changed=Buffer.from(body.compressed,"base64");changed[0]^=1;
          body.compressed=changed.toString("base64");
        }
        const response=await fetch(`${r.url}/path-c/receive`,{...init,body:JSON.stringify(body)});
        if(scenario==="lost-ack")throw Error("synthetic lost response after receiver commit");
        if(scenario==="misbound-ack"){
          assert.equal(response.status,200);
          const ack=await response.json() as EvidenceBundle["acknowledgement"];
          return Response.json(seal({...ack.body,sourceHash:"0".repeat(64)},f.receiver.private));
        }
        return response;
      },
    };
    const app=express();app.use(express.json());mountPathC(app,sourceContext);
    const s=await listen(app);
    let restarted:Awaited<ReturnType<typeof listen>>|undefined;
    try{
      const response=await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}));
      const complete=scenario==="packed"||scenario==="binary";
      assert.equal(response.status,complete?200:409,scenario);
      const folder=path.join(f.config.stateDirectory,"source-capture_test_001");
      assert.equal(fs.existsSync(path.join(folder,"evidence.json")),complete,scenario);
      if(complete){
        const result=await response.json() as {bundle:EvidenceBundle;verification:{verified:boolean}};
        assert.equal(result.verification.verified,true);
        assert.equal(result.bundle.source.body.strategy,scenario==="packed"?"packed":"raw-passthrough");
        assert.equal(result.bundle.acknowledgement.body.restoredBytes,data.length);
        assert.equal(result.bundle.source.body.inputHash,result.bundle.acknowledgement.body.restoredHash);
        const retained=JSON.parse(fs.readFileSync(path.join(receiverConfig.stateDirectory,
          "receiver-capture_test_001","acknowledgement.json"),"utf8"));
        assert.deepEqual(retained,result.bundle.acknowledgement);
        const fresh=express();fresh.use(express.json());mountPathC(fresh,sourceContext);
        restarted=await listen(fresh);
        const readback=await (await fetch(`${restarted.url}/path-c/evidence/capture_test_001`)).json() as any;
        assert.equal(readback.verification.verified,true);
        assert.deepEqual(readback.bundle,result.bundle);
      }else{
        assert.ok(fs.existsSync(path.join(folder,"failure.json")));
        assert.equal((await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}))).status,409);
        assert.equal(captures,1,"failure must not silently recapture a different privacy-bound input");
        if(scenario==="lost-ack"){
          assert.ok(fs.existsSync(path.join(receiverConfig.stateDirectory,"receiver-capture_test_001","acknowledgement.json")));
          const incomplete=await (await fetch(`${r.url}/path-c/evidence/capture_test_001`)).json() as any;
          assert.equal(incomplete.terminalVerified,false);
          assert.equal(incomplete.status,"INCOMPLETE");
        }
      }
      assert.equal(digest({hex:data.toString("hex")}),expectedHash,"caller-owned fixture bytes remain unchanged");
    }finally{await s.close();await r.close();await restarted?.close();f.cleanup();}
  }
});

test("receiver outage recovers via /path-c/resend/:id using exact original compressed bytes without recapturing",async()=>{
  const f=fixture(), data=Buffer.from("approved outage-recovery payload ".repeat(300));
  const receiverApp=express(); receiverApp.use(express.json({limit:"12mb"}));
  const receiverConfig={...f.config,stateDirectory:path.join(f.dir,"receiver")};
  mountPathC(receiverApp,{mode:"decoder",nodeId:"mac-hub",privateKey:f.receiver.private,apiToken:"fixture-token",
    config:()=>receiverConfig});
  const r=await listen(receiverApp);
  let captures=0, receiverOnline=false;
  const sentBodies: string[]=[];
  const sourceContext={
    mode:"encoder" as const,nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
    capture:async()=>{captures++;return {bytes:Buffer.from(data),
      capture:{sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED" as const}};},
    send:async(_url: unknown,init?: RequestInit)=>{
      sentBodies.push(String(init?.body));
      if (!receiverOnline) throw Error("RECEIVER_UNAVAILABLE");
      return fetch(`${r.url}/path-c/receive`,init);
    },
  };
  const sourceApp=express(); sourceApp.use(express.json()); mountPathC(sourceApp,sourceContext);
  const s=await listen(sourceApp);
  let restarted: Awaited<ReturnType<typeof listen>> | undefined;
  try {
    const first=await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}));
    assert.equal(first.status,409);
    assert.equal(captures,1);
    const folder=path.join(f.config.stateDirectory,"source-capture_test_001");
    assert.ok(fs.existsSync(path.join(folder,"failure.json")));
    assert.equal(fs.existsSync(path.join(folder,"evidence.json")),false);
    const pendingPath=path.join(folder,"pending-compressed.bin");
    assert.ok(fs.existsSync(pendingPath));
    assert.equal(fs.statSync(pendingPath).mode & 0o077,0);
    assert.ok(!fs.readFileSync(pendingPath).includes(data));

    receiverOnline=true;
    const resend=await fetch(`${s.url}/path-c/resend/capture_test_001`,{method:"POST"});
    assert.equal(resend.status,200);
    assert.equal(captures,1,"resend must never recapture new bytes");
    assert.equal(sentBodies.length,2);
    assert.equal(sentBodies[1],sentBodies[0],"resend must transmit the exact original request bytes");
    const result=await resend.json() as {bundle:EvidenceBundle;verification:{verified:boolean};recoveredFromOutage:boolean};
    assert.equal(result.recoveredFromOutage,true);
    assert.equal(result.verification.verified,true);
    assert.equal(result.bundle.acknowledgement.body.restoredBytes,data.length);
    assert.equal(result.bundle.source.body.inputHash,result.bundle.acknowledgement.body.restoredHash);
    assert.equal(fs.existsSync(pendingPath),false,"pending compressed bytes are removed on completion");
    assert.equal((await fetch(`${s.url}/path-c/resend/capture_test_001`,{method:"POST"})).status,409);

    const fresh=express(); fresh.use(express.json()); mountPathC(fresh,sourceContext);
    restarted=await listen(fresh);
    const readback=await (await fetch(`${restarted.url}/path-c/evidence/capture_test_001`)).json() as any;
    assert.equal(readback.verification.verified,true);
    assert.deepEqual(readback.bundle,result.bundle);
  } finally {await s.close();await r.close();await restarted?.close();f.cleanup();}
});

test("resend fails closed on tampered spool bytes, symlinks, and revoked admissions",async()=>{
  const f=fixture();
  let activeConfig: PathCConfig=f.config;
  const app=express(); app.use(express.json());
  mountPathC(app,{mode:"encoder",nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",
    config:()=>activeConfig,
    capture:async()=>({bytes:Buffer.from("exact spool check ".repeat(80)),
      capture:{sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED"}}),
    send:async()=>{throw Error("offline");}});
  const s=await listen(app);
  try {
    assert.equal((await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}))).status,409);
    const folder=path.join(f.config.stateDirectory,"source-capture_test_001");
    const pendingPath=path.join(folder,"pending-compressed.bin");
    const original=fs.readFileSync(pendingPath);

    activeConfig={...f.config,activeAdmissionHashes:[]};
    assert.equal((await fetch(`${s.url}/path-c/resend/capture_test_001`,{method:"POST"})).status,409);
    activeConfig=f.config;

    const tampered=Buffer.from(original); tampered[0]^=0xff;
    fs.writeFileSync(pendingPath,tampered,{mode:0o600});
    assert.equal((await fetch(`${s.url}/path-c/resend/capture_test_001`,{method:"POST"})).status,409);

    const decoy=path.join(f.dir,"decoy.bin"); fs.writeFileSync(decoy,original,{mode:0o600});
    fs.unlinkSync(pendingPath); fs.symlinkSync(decoy,pendingPath);
    assert.equal((await fetch(`${s.url}/path-c/resend/capture_test_001`,{method:"POST"})).status,409);
  } finally {await s.close();f.cleanup();}
});

test("Mac-ahead clock skew fails as a diagnosable TIMESTAMP_ORDER without hiding the exact-byte match",async()=>{
  // Regression: a 33 ms Mac-ahead-of-Pi offset produced a valid receiver acknowledgement whose
  // verifiedAt was later than the Pi's terminal completedAt; the run was rejected with no reason.
  const f=fixture(), data=Buffer.from("clock skew regression sample ".repeat(200));
  const receiverApp=express(); receiverApp.use(express.json({limit:"12mb"}));
  mountPathC(receiverApp,{mode:"decoder",nodeId:"mac-hub",privateKey:f.receiver.private,apiToken:"fixture-token",
    config:()=>({...f.config,stateDirectory:path.join(f.dir,"receiver")})});
  const r=await listen(receiverApp);
  const skewMs=60000; // Deterministically larger than the in-process round trip.
  const sourceApp=express(); sourceApp.use(express.json());
  mountPathC(sourceApp,{mode:"encoder",nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
    capture:async()=>({bytes:Buffer.from(data),capture:{sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED"}}),
    send:async(_url:unknown,init?:RequestInit)=>{
      const response=await fetch(`${r.url}/path-c/receive`,init);
      assert.equal(response.status,200,"receiver itself accepts and signs");
      const ack=await response.json() as EvidenceBundle["acknowledgement"];
      // Simulate the receiver (Mac) clock running ahead of the source (Pi) clock.
      return Response.json(seal({...ack.body,verifiedAt:ack.body.verifiedAt+skewMs},f.receiver.private));
    }});
  const s=await listen(sourceApp);
  try {
    const response=await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}));
    assert.equal(response.status,409);
    const body=await response.json() as any;
    assert.equal(body.error,"PATH_C_CAPTURE_DENIED_OR_FAILED");
    assert.equal(body.verification.reason,"TIMESTAMP_ORDER");
    assert.equal(body.verification.exactByteMatch,true,"exact restored hash/length still reported");
    assert.equal(body.verification.timestampOrder.earlier,"acknowledgement.verifiedAt");
    assert.equal(body.verification.timestampOrder.later,"terminal.completedAt");
    assert.ok(body.verification.timestampOrder.inversionMs>0 && body.verification.timestampOrder.inversionMs<=skewMs);
    assert.match(body.verification.timestampOrder.hint,/NTP/);
    const folder=path.join(f.config.stateDirectory,"source-capture_test_001");
    assert.equal(fs.existsSync(path.join(folder,"evidence.json")),false,"skewed run is never a retained PASS");
    const failure=JSON.parse(fs.readFileSync(path.join(folder,"failure.json"),"utf8"));
    assert.equal(failure.verification.reason,"TIMESTAMP_ORDER");
    assert.equal(failure.verification.exactByteMatch,true);
  } finally {await s.close();await r.close();f.cleanup();}
});

test("verifier reports exact 33 ms ordering inversions and keeps byte-mismatch distinct from clock skew",async()=>{
  const f=fixture();
  const receiverApp=express(); receiverApp.use(express.json({limit:"12mb"}));
  mountPathC(receiverApp,{mode:"decoder",nodeId:"mac-hub",privateKey:f.receiver.private,apiToken:"fixture-token",
    config:()=>({...f.config,stateDirectory:path.join(f.dir,"receiver")})});
  const r=await listen(receiverApp);
  const sourceApp=express(); sourceApp.use(express.json());
  mountPathC(sourceApp,{mode:"encoder",nodeId:"pi-one",privateKey:f.source.private,apiToken:"fixture-token",config:()=>f.config,
    capture:async()=>({bytes:Buffer.from("ordering sample ".repeat(100)),capture:{sourceInterface:"fixture0",stop:"time-limit",fidelity:"UNQUALIFIED"}}),
    send:async(_url:unknown,init?:RequestInit)=>fetch(`${r.url}/path-c/receive`,init)});
  const s=await listen(sourceApp);
  try {
    const ok=await (await fetch(`${s.url}/path-c/capture`,json({admission:f.admission}))).json() as {bundle:EvidenceBundle;verification:any};
    assert.equal(ok.verification.verified,true);
    assert.equal(ok.verification.reason,null);
    assert.equal(ok.verification.exactByteMatch,true);
    const resign=(b:EvidenceBundle,ack:Partial<EvidenceBundle["acknowledgement"]["body"]>)=>{
      const out=structuredClone(b);
      out.acknowledgement=seal({...b.acknowledgement.body,...ack},f.receiver.private);
      out.terminal=seal({...b.terminal.body,acknowledgementHash:digest(out.acknowledgement)},f.source.private);
      return out;
    };
    const t=ok.bundle.terminal.body.completedAt, captured=ok.bundle.source.body.capturedAt;
    const ahead=verifyPathCEvidence(resign(ok.bundle,{verifiedAt:t+33}),f.config);
    assert.equal(ahead.verified,false);
    assert.equal(ahead.reason,"TIMESTAMP_ORDER");
    assert.equal(ahead.exactByteMatch,true);
    assert.deepEqual({...ahead.timestampOrder,hint:undefined},
      {earlier:"acknowledgement.verifiedAt",later:"terminal.completedAt",inversionMs:33,hint:undefined});
    const behind=verifyPathCEvidence(resign(ok.bundle,{verifiedAt:captured-33}),f.config);
    assert.equal(behind.reason,"TIMESTAMP_ORDER");
    assert.equal(behind.exactByteMatch,true);
    assert.equal(behind.timestampOrder?.earlier,"source.capturedAt");
    assert.equal(behind.timestampOrder?.inversionMs,33);
    const mismatch=verifyPathCEvidence(resign(ok.bundle,{verifiedAt:t+33,restoredHash:"0".repeat(64)}),f.config);
    assert.equal(mismatch.reason,"EXACT_BYTE_MISMATCH","byte mismatch is never reported as clock skew");
    assert.equal(mismatch.exactByteMatch,false);
    assert.equal(mismatch.timestampOrder,null);
    const forged=structuredClone(ok.bundle); forged.acknowledgement.body.verifiedAt=t+33;
    const unsigned=verifyPathCEvidence(forged,f.config);
    assert.equal(unsigned.reason,"ADMISSION_OR_SIGNATURE");
    assert.equal(unsigned.exactByteMatch,null,"unsigned records never assert a byte-match status");
    assert.equal(verifyPathCEvidence(ok.bundle,f.config,Date.now()+180000).reason,"ADMISSION_OR_SIGNATURE");
  } finally {await s.close();await r.close();f.cleanup();}
});
