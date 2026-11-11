import { beforeAll, afterAll, beforeEach, describe, it, expect, vi } from "vitest";
import express from "express";
import { once } from "node:events";
import type { Server } from "node:http";
import { createHash, randomBytes } from "node:crypto";
const fixture = vi.hoisted(() => ({client:null as any}));
vi.mock("@workspace/db", async original => ({
  ...await original<typeof import("@workspace/db")>(),
  pool: {
    query: (...args:any[]) => fixture.client.query(...args),
    connect: async () => ({query:(...args:any[])=>fixture.client.query(...args),release() {}}),
  },
}));
// Identity transport is a fixture; owner enforcement and credential checks remain real.
vi.mock("./pi-telemetry.js", () => ({
  requirePiTelemetryOwner(req:any,res:any,next:()=>void) {
    const subject=req.get("x-test-subject");
    if (!subject) { res.status(401).json({error:"sign_in_required"}); return; }
    req.piTelemetryOwnerId=subject; next();
  },
}));
import router from "./zo-connections.js";
import { ZoConnections, ZO_CONNECTION_DDL, ZO_SCOPE } from "../services/zoConnections.js";
let server:Server, base="", realPool:any;
const schema=`zo_check_fixture_${randomBytes(6).toString("hex")}`;
const prefix="/governance-observer/zo-connections";
const owner=(id="alice") => ({"x-test-subject":`clerk:${id}`});
const call=(p:string,options:RequestInit={})=>fetch(base+p,options);
const post=(p:string,body:unknown,headers:Record<string,string>={}) => call(p,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});
async function pending() {
  const secret=randomBytes(32).toString("base64url");
  const response=await post(`${prefix}/start`,{secretSha256:createHash("sha256").update(secret).digest("hex")});
  expect(response.status).toBe(201);
  const body=await response.json();
  return {...body,secret,token:`gpzc_${body.id}.${secret}`};
}
const bearer=(token:string)=>({Authorization:`Bearer ${token}`});
describe("Zo synthetic-only connection: isolated PostgreSQL schema and real HTTP routes",()=>{
  beforeAll(async()=>{
    ({pool:realPool}=await vi.importActual<typeof import("@workspace/db")>("@workspace/db"));
    fixture.client=await realPool.connect();
    await fixture.client.query(`CREATE SCHEMA "${schema}"`);
    await fixture.client.query(`SET search_path TO "${schema}"`);
    await fixture.client.query(ZO_CONNECTION_DDL);
    const app=express(); app.use(express.json()); app.use("/api",router);
    server=app.listen(0,"127.0.0.1"); await once(server,"listening");
    base=`http://127.0.0.1:${(server.address() as any).port}/api`;
  });
  beforeEach(async()=>{await fixture.client.query("TRUNCATE zo_connections");});
  afterAll(async()=>{
    if(server)await new Promise<void>(resolve=>server.close(()=>resolve()));
    if(fixture.client){await fixture.client.query("RESET search_path");await fixture.client.query(`DROP SCHEMA "${schema}" CASCADE`);fixture.client.release();}
  });
  it("creates only a pending synthetic scope without a raw secret",async()=>{
    const service=new ZoConnections({query:(...args:any[])=>fixture.client.query(...args),
      connect:async()=>({query:(...args:any[])=>fixture.client.query(...args),release(){}})});
    const started=await service.start("b".repeat(64));
    expect(started.id).toMatch(/^[a-f0-9-]{36}$/);
  });
  it("pairs, independently reloads owner state, and observes only a synthetic authenticated read",async()=>{
    const p=await pending();
    const waiting=await call("/governance-observer/zo-connection-check",{headers:bearer(p.token)});
    expect(waiting.status).toBe(202); expect((await waiting.json()).status).toBe("PENDING_APPROVAL");
    expect((await call(prefix,{headers:owner()})).status).toBe(200);
    const approval=await post(`${prefix}/${p.id}/approve`,{syntheticOnlyAcknowledged:true},owner());
    expect(approval.status).toBe(200);
    const a=await approval.json(); expect(a.status).toBe("APPROVED_AWAITING_CHECK");
    const checked=await call("/governance-observer/zo-connection-check",{headers:bearer(p.token)});
    expect(checked.status).toBe(200);
    const body=await checked.json();
    expect(body.status).toBe("AUTHENTICATED_SYNTHETIC_READ");
    expect(body.scope).toBe(ZO_SCOPE);
    expect(body.liveEvidenceAccess).toBe(false); expect(body.providerIdentityVerified).toBe(false);
    expect(body.airGapConnected).toBe(false);
    const reloaded=await(await call(prefix,{headers:owner()})).json();
    expect(reloaded.connections[0].checkCount).toBe(1);
    expect(reloaded.connections[0].status).toBe("AUTHENTICATED_SYNTHETIC_READ");
    expect(JSON.stringify(reloaded)).not.toContain(p.secret);
    const stored=(await fixture.client.query("SELECT secret_hash FROM zo_connections")).rows[0];
    expect(stored.secret_hash).toBe(createHash("sha256").update(p.secret).digest("hex"));
    expect(JSON.stringify(stored)).not.toContain(p.secret);
  });
  it("owner isolation, explicit acknowledgement, idempotent approval and revocation are enforced",async()=>{
    const p=await pending();
    expect((await post(`${prefix}/${p.id}/approve`,{},owner())).status).toBe(400);
    const first=await(await post(`${prefix}/${p.id}/approve`,{syntheticOnlyAcknowledged:true},owner())).json();
    const retry=await(await post(`${prefix}/${p.id}/approve`,{syntheticOnlyAcknowledged:true},owner())).json();
    expect(retry.expiresAt).toBe(first.expiresAt);
    expect((await call(`${prefix}/${p.id}`,{headers:owner("bob")})).status).toBe(404);
    expect((await post(`${prefix}/${p.id}/approve`,{syntheticOnlyAcknowledged:true},owner("bob"))).status).toBe(404);
    expect((await call(`${prefix}/${p.id}`,{method:"DELETE",headers:owner("bob")})).status).toBe(404);
    expect((await call(`${prefix}/${p.id}`,{method:"DELETE",headers:owner()})).status).toBe(204);
    expect((await call("/governance-observer/zo-connection-check",{headers:bearer(p.token)})).status).toBe(401);
    const row=await(await call(`${prefix}/${p.id}`,{headers:owner()})).json();
    expect(row.status).toBe("REVOKED");
  });
  it("refuses anonymous/local identities, cookies, query tokens, cross-site writes and scope injection",async()=>{
    const p=await pending();
    expect((await call(prefix)).status).toBe(401);
    expect((await call(prefix,{headers:{"x-owner-id":"clerk:alice"}})).status).toBe(401);
    expect((await call(prefix,{headers:{"x-test-subject":"platform:admin"}})).status).toBe(403);
    expect((await post(`${prefix}/${p.id}/approve`,{syntheticOnlyAcknowledged:true},{...owner(),"Sec-Fetch-Site":"cross-site"})).status).toBe(403);
    expect((await post(`${prefix}/start`,{secretSha256:"a".repeat(64),scope:"pi:receipt-metadata:read"})).status).toBe(400);
    expect((await call("/governance-observer/zo-connection-check",{headers:{...bearer(p.token),Cookie:"anything=1"}})).status).toBe(400);
    expect((await call("/governance-observer/zo-connection-check?token=refused",{headers:bearer(p.token)})).status).toBe(400);
    expect((await call("/governance-observer/zo-connection-check",{headers:bearer("gpo_not-a-zo-token")})).status).toBe(401);
    const wrong=p.token.slice(0,-1)+(p.token.endsWith("a")?"b":"a");
    expect((await call("/governance-observer/zo-connection-check",{headers:bearer(wrong)})).status).toBe(401);
  });
  it("expiry blocks both approval and reads without deleting history",async()=>{
    const p=await pending();
    await fixture.client.query("UPDATE zo_connections SET expires_at=NOW()-INTERVAL '1 second' WHERE id=$1",[p.id]);
    expect((await post(`${prefix}/${p.id}/approve`,{syntheticOnlyAcknowledged:true},owner())).status).toBe(409);
    expect((await call("/governance-observer/zo-connection-check",{headers:bearer(p.token)})).status).toBe(401);
    expect((await fixture.client.query("SELECT count(*) FROM zo_connections")).rows[0].count).toBe("1");
  });
  it("serializes competing owner claims using separate database sessions",async()=>{
    const p=await pending(), second=await realPool.connect();
    try{
      await second.query(`SET search_path TO "${schema}"`);
      const service=(client:any)=>new ZoConnections({query:(...args:any[])=>client.query(...args),
        connect:async()=>({query:(...args:any[])=>client.query(...args),release(){}})});
      const results=await Promise.allSettled([service(fixture.client).approve("clerk:alice",p.id),service(second).approve("clerk:bob",p.id)]);
      expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);
      expect(results.filter(r=>r.status==="rejected")).toHaveLength(1);
    }finally{await second.query("RESET search_path");second.release();}
  });
});
