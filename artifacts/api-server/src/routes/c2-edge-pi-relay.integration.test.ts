import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { canonicalJson, canonicalEd25519PublicKey } from "../services/ledgerPrimitives.js";

/* This is intentionally a router integration test: auth, API-key ordering,
 * canonical signatures and the relay's transaction boundary are all real. */
const state = vi.hoisted(() => ({
  bindings: [{id:1,projectId:7,edgeNodeId:"edge-007",piNodeId:"pi-007",active:true,revokedAt:null}],
  delegations: [{id:2,projectId:7,edgeNodeId:"edge-007",piNodeId:"pi-007",operations:["status.collect"],active:true,revokedAt:null,expiresAt:new Date("2030-01-01")}],
  relays: [] as any[], queued: [] as any[], node: null as any, piProject: 7 as number | null, scopeUpdates: 0,
}));
vi.mock("drizzle-orm", () => ({ sql:(strings:TemplateStringsArray,...values:any[]) => ({strings,values}) }));
vi.mock("../middleware/security.js", () => ({
  requireApiKey:(req:any,res:any,next:any) => req.headers["x-api-key"]==="machine-key" ? next() : res.status(401).json({error:"invalid_api_key"}),
  requireAuth:(req:any,res:any,next:any) => {
    if(req.headers.authorization==="Bearer admin"){req.verifiedEmail="admin@example.test";req.verifiedIsAdmin=true;return next();}
    if(req.headers.authorization==="Bearer global-admin"){req.verifiedEmail="global-admin@example.test";req.verifiedIsAdmin=true;return next();}
    if(req.headers.authorization==="Bearer owner"){req.verifiedEmail="owner@example.test";req.verifiedIsAdmin=false;return next();}
    return res.status(401).json({error:"authentication_required"});
  },
  requireAdmin:(req:any,res:any,next:any) => req.verifiedIsAdmin ? next() : res.status(403).json({error:"admin_required"}),
  requireSuperAdmin:(req:any,res:any,next:any) => req.verifiedEmail==="global-admin@example.test" ? next() : res.status(403).json({error:"super_admin_required"}),
}));
vi.mock("../services/agentActivityLedger.js", () => ({ appendLedgerEvent:vi.fn() }));
vi.mock("../services/agentActivityLedgerBootstrap.js", () => ({ ensureAgentActivityLedgerReady:vi.fn() }));
vi.mock("../services/piCommandLifecycle.js", () => ({
  queuePiCommandInTransaction:vi.fn(async (input:any) => {
    const commandId=`00000000-0000-4000-8000-${String(state.queued.length+1).padStart(12,"0")}`;
    state.queued.push(input); return {command:{commandId},commandHash:`hash-${commandId}`};
  }),
}));
vi.mock("@workspace/db", () => {
  const tables:any={fpePiNodes:{name:"pi"},c2EdgePiBindingsTable:{name:"binding"},c2EdgeDelegationsTable:{name:"delegation"},c2EdgeCommandRelaysTable:{name:"relay"}};
  const rows=(table:any) => table===tables.fpePiNodes ? (state.piProject === null ? [{nodeId:"pi-007"}] : [{nodeId:"pi-007",projectId:state.piProject}]) : table===tables.c2EdgePiBindingsTable ? state.bindings : table===tables.c2EdgeDelegationsTable ? state.delegations : state.relays;
  const chain=(table:any) => ({ where:(condition:any)=>({limit:async()=>{
    if(table===tables.fpePiNodes) {
      const project=(condition?.values ?? []).find((v:any)=>typeof v==="number");
      return project === undefined || state.piProject === project ? rows(table) : [];
    }
    if(table!==tables.c2EdgeCommandRelaysTable) return rows(table);
    const values=condition?.values ?? [];
    const relayId=values.find((v:any)=>typeof v==="string" && /^[0-9a-f-]{36}$/i.test(v));
    const nonceHash=values.find((v:any)=>typeof v==="string" && /^[a-f0-9]{64}$/i.test(v));
    return state.relays.filter(r=>(relayId ? r.relayId===relayId : true) && (nonceHash ? r.nonceSha256===nonceHash : true));
  }}), limit:async()=>rows(table) });
  const tx:any={
    select:()=>({from:(table:any)=>chain(table)}),
    execute:async(query:any) => {
      const text=String(query?.strings?.join("") ?? "");
      if(text.includes("FROM c2e_pi_bindings")) return {rows:[{binding_id:1,delegation_id:2}]};
      if(text.includes("FROM c2e_bridge_nodes")) return {rows:state.node?[state.node]:[]};
      if(text.includes("FROM ai_ledger_sources")) return {rows:state.node?.source?[state.node.source]:[]};
      return {rows:[]};
    },
    insert:(table:any)=>({values:async(value:any)=>{ if(state.relays.some(r=>r.relayId===value.relayId||r.nonceSha256===value.nonceSha256)){const e:any=new Error("unique");e.code="23505";throw e;} state.relays.push(value); }}),
  };
  return {...tables,
    pool:{query:vi.fn(async(text:string) => {
      if(text.startsWith("SELECT * FROM c2e_bridge_nodes")) return {rows:state.node?[state.node]:[]};
      if(text.includes("FROM ai_ledger_sources")) return {rows:[state.node?.source]};
      if(text.startsWith("SELECT owner_email")) return {rows:[{owner_email:"owner@example.test"}]};
      return {rows:[]};
    })},
    db:{execute:vi.fn().mockResolvedValue({rows:[]}),transaction:async(fn:any)=>fn(tx),
      select:()=>({from:(table:any)=>chain(table)}),
      insert:(table:any)=>({values:()=>({onConflictDoUpdate:()=>({returning:async()=>rows(table)}),returning:async()=>rows(table)})}),
      update:(table:any)=>({set:(value:any)=>({where:()=>({returning:async()=>{
        if(table!==tables.fpePiNodes) return rows(table);
        if(state.piProject !== null) return [];
        state.piProject=value.projectId; state.scopeUpdates++; return rows(table);
      }})})}),
    },
  };
});

describe("C2 Edge to Pi command relay", () => {
  let server:http.Server, base="";
  const pair=crypto.generateKeyPairSync("ed25519");
  const publicKey=canonicalEd25519PublicKey(String(pair.publicKey.export({type:"spki",format:"pem"})));
  beforeAll(async() => {
    state.node={project_id:7,node_id:"edge-007",capabilities:["PI_BINDING_ELIGIBLE"],last_verified_heartbeat_at:new Date().toISOString(),heartbeat_interval_seconds:60,ledger_source_id:"c2-edge:edge-007",ledger_key_id:"c2-edge-key:edge-007",key_fingerprint:publicKey.fingerprint,public_key_pem:publicKey.canonicalPublicKeyPem,
      source:{tenant_id:"project:7",project_id:7,source_id:"c2-edge:edge-007",key_id:"c2-edge-key:edge-007",active:true,revoked_at:null,expires_at:null,public_key:publicKey.canonicalPublicKeyPem,public_key_fingerprint:publicKey.fingerprint}};
    const {c2EdgeRouter}=await import("./c2-edge.js"); const app=express();app.use(express.json());app.use(c2EdgeRouter);
    server=http.createServer(app);await new Promise<void>(r=>server.listen(0,"127.0.0.1",r));base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(()=>new Promise<void>(r=>server.close(()=>r())));
  const relay=(overrides:any={}) => {
    const body:any={projectId:7,nodeId:"edge-007",piNodeId:"pi-007",relayId:crypto.randomUUID(),observedAt:new Date().toISOString(),nonce:`nonce-${crypto.randomUUID()}`,operation:"status.collect",parameters:{},ttlSeconds:30,...overrides};
    const signed={projectId:body.projectId,nodeId:body.nodeId,piNodeId:body.piNodeId,relayId:body.relayId,observedAt:body.observedAt,nonce:body.nonce,operation:body.operation,parameters:body.parameters??{},ttlSeconds:body.ttlSeconds};
    body.signature=crypto.sign(null,Buffer.from(canonicalJson(signed)),pair.privateKey).toString("base64"); return body;
  };
  const post=(path:string,body:any,headers:any={})=>fetch(base+path,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});

  it("keeps binding and delegation authority admin-only (including revocation)",async()=>{
    expect((await post("/bridge/v1/projects/7/pi-bindings",{edgeNodeId:"edge-007",piNodeId:"pi-007"},{authorization:"Bearer owner"})).status).toBe(403);
    expect((await post("/bridge/v1/projects/7/delegations",{edgeNodeId:"edge-007",piNodeId:"pi-007",operations:["status.collect"],expiresAt:"2030-01-01T00:00:00.000Z"},{authorization:"Bearer owner"})).status).toBe(403);
    expect((await post("/bridge/v1/projects/7/pi-bindings/1/revoke",{}, {authorization:"Bearer admin"})).status).toBe(200);
  });
  it("requires the machine key before parsing relay data",async()=>expect((await post("/bridge/v1/commands/relay",{})).status).toBe(401));
  it("rejects unscoped and cross-project Pi identities at binding and relay boundaries",async()=>{
    const headers={"x-api-key":"machine-key","x-gp-node-id":"edge-007"};
    state.piProject=null;
    expect((await post("/bridge/v1/projects/7/pi-bindings",{edgeNodeId:"edge-007",piNodeId:"pi-007"},{authorization:"Bearer admin"})).status).toBe(403);
    expect((await post("/bridge/v1/commands/relay",relay(),headers)).status).toBe(403);
    state.piProject=8;
    expect((await post("/bridge/v1/projects/7/pi-bindings",{edgeNodeId:"edge-007",piNodeId:"pi-007"},{authorization:"Bearer admin"})).status).toBe(403);
    expect((await post("/bridge/v1/commands/relay",relay(),headers)).status).toBe(403);
    state.piProject=7;
  });
  it("permits exactly one global-super-admin scope assignment",async()=>{
    state.piProject=null; state.scopeUpdates=0;
    expect((await post("/bridge/v1/pi-nodes/pi-007/project-scope",{projectId:7},{authorization:"Bearer owner"})).status).toBe(403);
    expect((await post("/bridge/v1/pi-nodes/pi-007/project-scope",{projectId:7},{authorization:"Bearer admin"})).status).toBe(403);
    expect((await post("/bridge/v1/pi-nodes/pi-007/project-scope",{projectId:7},{authorization:"Bearer global-admin"})).status).toBe(200);
    expect((await post("/bridge/v1/pi-nodes/pi-007/project-scope",{projectId:7},{authorization:"Bearer global-admin"})).status).toBe(409);
    expect((await post("/bridge/v1/pi-nodes/pi-007/project-scope",{projectId:8},{authorization:"Bearer global-admin"})).status).toBe(409);
    expect(state.scopeUpdates).toBe(1); state.piProject=7;
  });
  it("rejects stale data, wrong asserted node, invalid signatures, operations and TTL",async()=>{
    for(const body of [relay({observedAt:"2020-01-01T00:00:00.000Z"}),relay({operation:"shell.exec"}),relay({ttlSeconds:901})])
      expect((await post("/bridge/v1/commands/relay",body,{"x-api-key":"machine-key","x-gp-node-id":"edge-007"})).status).toBeGreaterThanOrEqual(400);
    const invalid=relay(); invalid.signature="x".repeat(80);
    expect((await post("/bridge/v1/commands/relay",invalid,{"x-api-key":"machine-key","x-gp-node-id":"edge-007"})).status).toBe(401);
    expect((await post("/bridge/v1/commands/relay",relay(),{"x-api-key":"machine-key","x-gp-node-id":"other-edge"})).status).toBe(400);
  });
  it("rejects forbidden remediation payload before it consumes a nonce or queues",async()=>{
    const before=state.queued.length; const body=relay({parameters:{source:"spiderclaw"}});
    expect((await post("/bridge/v1/commands/relay",body,{"x-api-key":"machine-key","x-gp-node-id":"edge-007"})).status).toBe(400);
    expect(state.queued).toHaveLength(before);
  });
  it("queues solely through the shared lifecycle and makes relay ids idempotent",async()=>{
    const body=relay(), headers={"x-api-key":"machine-key","x-gp-node-id":"edge-007"};
    const one:any=await (await post("/bridge/v1/commands/relay",body,headers)).json();
    const two:any=await (await post("/bridge/v1/commands/relay",body,headers)).json();
    expect(one.commandId).toBe(two.commandId); expect(two.idempotent).toBe(true);
    expect(state.queued.at(-1)).toMatchObject({nodeId:"pi-007",requestedBy:"c2-edge:edge-007"});
  });
  it("does not treat a reused nonce with a distinct relay id as idempotency",async()=>{
    const headers={"x-api-key":"machine-key","x-gp-node-id":"edge-007"}, first=relay();
    await post("/bridge/v1/commands/relay",first,headers);
    const replay=relay({nonce:first.nonce});
    expect((await post("/bridge/v1/commands/relay",replay,headers)).status).toBe(409);
  });
});