import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { assertGovernorTestDatabase, governorTestPreflight } from "../../scripts/guardian-governor-test-isolation.js";
import { type Actor } from "./customerCommsPolicy.js";
import type { CommsMail } from "./customerCommsMail.js";
import { chromium, type Page } from "playwright";
import { createServer } from "node:http";
import express from "express";
const evaluate = <T = unknown>(page: Page, script: string) => page.evaluate<T>(`(${script})()`);

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("customer communications disposable PostgreSQL", () => {
  let pool: typeof import("@workspace/db").pool;
  let store: typeof import("./customerCommsStore.js");
  const suffix = randomUUID().slice(0, 8), tenant = `comms-${suffix}`, other = `other-${suffix}`;
  const owner: Actor = { id: `owner-${suffix}`, email: `owner-${suffix}@example.test`, role: "superuser" };
  const peer: Actor = { id: `peer-${suffix}`, email: `peer-${suffix}@example.test`, role: "member" };
  let project: number;
  const mail: CommsMail = { profile: vi.fn(async () => owner.email), send: vi.fn(async () => "provider-fixture-id"),
    readback: vi.fn(async (_email, id) => ({ id, labels: ["SENT"] })) };
  beforeAll(async () => {
    await governorTestPreflight();
    pool = (await import("@workspace/db")).pool;
    await assertGovernorTestDatabase(pool);
    vi.stubEnv("PLATFORM_ENCRYPTION_KEY", "synthetic-comms-integration-key-not-for-production");
    await (await import("../routes/white-label-customers.js")).whiteLabelCustomersReady;
    await pool.query("INSERT INTO white_label_partners(slug,name,status) VALUES($1,'Fixture','active'),($2,'Other fixture','active')", [tenant, other]);
    await pool.query(`INSERT INTO white_label_workspace_members(partner_slug,clerk_user_id,email,role,status)
      VALUES($1,$2,$3,'superuser','active'),($1,$4,$5,'member','active'),($6,$2,$3,'superuser','active')`,
    [tenant, owner.id, owner.email, peer.id, peer.email, other]);
    project = (await pool.query("INSERT INTO qs_projects(name,owner_email) VALUES('Synthetic communications check',$1) RETURNING id", [owner.email])).rows[0].id;
    store = await import("./customerCommsStore.js");
    await store.bindCommsProject(tenant, project, owner);
    await store.customerComms(tenant, project, owner, { action: "policy", domains: ["example.test"], days: 1 }, mail);
    await store.customerComms(tenant, project, owner, { action: "recipient", email: peer.email, approved: true }, mail);
  });
  afterAll(async () => {
    if (pool) {
      await pool.query("DELETE FROM qs_projects WHERE id=$1", [project]);
      await pool.query("DELETE FROM white_label_workspace_members WHERE partner_slug=ANY($1)", [[tenant, other]]);
      await pool.query("DELETE FROM white_label_partners WHERE slug=ANY($1)", [[tenant, other]]);
    }
    vi.unstubAllEnvs();
  });
  async function draft(channel: "messenger" | "email" | "video") {
    const state = await store.customerComms(tenant, project, owner, {
      action: "draft", channel, recipient: peer.email, classification: "NON_CUI", nonCuiConfirmed: true,
      subject: "Synthetic protocol test", body: "No personal or controlled data.",
    }, mail);
    return state.messages.at(-1)!;
  }
  async function authorize(id: string, action: "review" | "send") {
    const state = await store.customerComms(tenant, project, owner);
    return store.customerComms(tenant, project, owner, { action, id, digest: state.messages.find(m => m.id === id)!.digest, authorized: true }, mail);
  }
  it("binds only one tenant and denies cross-tenant project access even to a member of both", async () => {
    await expect(store.bindCommsProject(other, project, owner)).rejects.toThrow("another_workspace");
    await expect(store.customerComms(other, project, owner)).rejects.toThrow("not_found");
    await expect(store.customerComms(tenant, project, { ...owner, id: "forged" })).rejects.toThrow("membership");
  });
  it("persists draft/review/send/readback and encrypted custody across independent database reads", async () => {
    const m = await draft("messenger");
    expect((await store.customerComms(tenant, project, peer)).messages).toHaveLength(0);
    await authorize(m.id, "review"); await authorize(m.id, "send");
    const delivered = await store.customerComms(tenant, project, peer);
    expect(delivered.messages[0].body).toBe("No personal or controlled data.");
    await store.customerComms(tenant, project, peer, { action: "read", id: m.id });
    expect((await store.customerComms(tenant, project, owner)).messages[0].read).toBe(true);
    const raw = (await pool.query("SELECT sealed_state FROM customer_comms_projects WHERE project_id=$1", [project])).rows[0].sealed_state;
    expect(raw).not.toContain("No personal"); expect(raw).not.toContain(peer.email);
  });
  it("serializes competing sends so the injected provider sees exactly one dispatch", async () => {
    await store.customerComms(tenant, project, owner, { action: "connect", authorized: true }, mail);
    const m = await draft("email"); await authorize(m.id, "review");
    const result = await Promise.allSettled([authorize(m.id, "send"), authorize(m.id, "send")]);
    expect(result.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(mail.send).toHaveBeenCalledTimes(1);
    const state = await store.customerComms(tenant, project, owner, { action: "readback", id: m.id }, mail);
    expect(state.messages.find(x => x.id === m.id)?.providerResult).toContain("not_recipient_delivery");
  });
  it("does not share connected provider authority with another active member", async () => {
    await expect(store.customerComms(tenant, project, peer, { action: "connect", authorized: true }, mail)).rejects.toThrow("not_your_account");
    expect((await store.customerComms(tenant, project, peer)).connected).toBe(false);
  });
  it("accepts the UI connect payload over HTTP only with explicit authorization and an injected owner provider", async () => {
    const { customerCommsMail } = await import("./customerCommsMail.js");
    vi.spyOn(customerCommsMail, "profile").mockImplementation(mail.profile);
    const { registerCustomerCommunications } = await import("../routes/customer-communications.js");
    const app = express(); app.use(express.json()); const router = express.Router();
    registerCustomerCommunications(router, { authenticatedMember: async () => ({
      identity: { email: owner.email, clerkUserId: owner.id, provider: "clerk" },
      member: { id: 1, email: owner.email, role: owner.role, status: "active", last_seen: null },
    }) });
    app.use(router);
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/white-label-customers/${tenant}/communications/${project}`;
      const post = (body: object) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      expect((await post({ action: "connect" })).status).toBe(403);
      const connected = await post({ action: "connect", authorized: true });
      expect(connected.status).toBe(200);
      expect(await connected.json()).toMatchObject({ connected: true });
      expect(await (await post({ action: "disconnect" })).json()).toMatchObject({ connected: false });
      expect(mail.profile).toHaveBeenCalledOnce();
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
  });
  it("records uncertain external outcomes without automatic retry and invalidates reviews on reconnect", async () => {
    const m = await draft("email"); await authorize(m.id, "review");
    await store.customerComms(tenant, project, owner, { action: "disconnect" }, mail);
    await store.customerComms(tenant, project, owner, { action: "connect", authorized: true }, mail);
    await expect(authorize(m.id, "send")).rejects.toThrow("fresh_review");
    await authorize(m.id, "review");
    vi.mocked(mail.send).mockRejectedValueOnce(new Error("synthetic lost provider response"));
    const sent = await authorize(m.id, "send");
    expect(sent.messages.find(x => x.id === m.id)?.status).toBe("outcome_unknown");
    await expect(authorize(m.id, "send")).rejects.toThrow("fresh_review");
    expect(mail.send).toHaveBeenCalledTimes(1);
  });
  it("prevents a delayed profile lookup from starting mail after timeout and recipient revocation", async () => {
    await store.customerComms(tenant, project, owner, { action: "connect", authorized: true }, mail);
    const m = await draft("email"); await authorize(m.id, "review");
    const state = await store.customerComms(tenant, project, owner);
    const { customerCommsMail } = await import("./customerCommsMail.js");
    const { ReplitConnectors } = await import("@replit/connectors-sdk");
    let resolveProfile!: (email: string) => void;
    vi.spyOn(customerCommsMail, "profile").mockReturnValue(new Promise(resolve => { resolveProfile = resolve; }));
    const post = vi.fn();
    vi.spyOn(ReplitConnectors.prototype, "createProxyFetch").mockReturnValue(post);
    const result = await store.customerComms(tenant, project, owner, {
      action: "send", id: m.id, digest: state.messages.find(x => x.id === m.id)!.digest, authorized: true,
    }, customerCommsMail);
    expect(result.messages.find(x => x.id === m.id)?.status).toBe("outcome_unknown");
    await store.customerComms(tenant, project, owner, { action: "recipient", email: peer.email, approved: false }, mail);
    resolveProfile(owner.email);
    await new Promise(resolve => setImmediate(resolve));
    expect(post).not.toHaveBeenCalled();
    await store.customerComms(tenant, project, owner, { action: "recipient", email: peer.email, approved: true }, mail);
  });
  it("denies disabled membership and resumes only after explicit reactivation", async () => {
    await pool.query("UPDATE white_label_workspace_members SET status='disabled' WHERE clerk_user_id=$1", [peer.id]);
    await expect(store.customerComms(tenant, project, peer)).rejects.toThrow("membership");
    const m = await draft("messenger"); await authorize(m.id, "review");
    await expect(authorize(m.id, "send")).rejects.toThrow("active_internal_recipient");
    await pool.query("UPDATE white_label_workspace_members SET status='active' WHERE clerk_user_id=$1", [peer.id]);
    await authorize(m.id, "send");
    expect((await store.customerComms(tenant, project, peer)).messages.some(x => x.id === m.id)).toBe(true);
  });
  it("exchanges decoded synthetic video in two Chromium peers using persisted authorized signaling", async () => {
    const server = createServer((_req, res) => { res.setHeader("Content-Type", "text/html"); res.end("<!doctype html><title>Isolated synthetic media qualification</title>"); });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const chromiumPath = [
      process.env.CHROMIUM_PATH,
      "/repl/tools/bin/chromium",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium-browser",
      "/usr/bin/chromium",
    ].find((p): p is string => Boolean(p) && existsSync(p));
    const browser = await chromium.launch({ ...(chromiumPath ? { executablePath: chromiumPath } : {}),
      args: ["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
    try {
      const context = await browser.newContext({ permissions: ["camera", "microphone"] });
      const a = await context.newPage(), b = await context.newPage();
      const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
      await Promise.all([a.goto(url), b.goto(url)]);
      const init = `async () => {
        window.stream = await navigator.mediaDevices.getUserMedia({video:true,audio:true});
        window.pc = new RTCPeerConnection({iceServers:[]});
        for (const track of stream.getTracks()) pc.addTrack(track, stream);
        window.gather = () => new Promise((resolve,reject) => {
          if(pc.iceGatheringState === 'complete') return resolve();
          const timer=setTimeout(()=>reject(Error('gather timeout')),8000);
          pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve();}};
        });
      }`;
      await Promise.all([evaluate(a, init), evaluate(b, init)]);
      const m = await draft("video"); await authorize(m.id, "review"); await authorize(m.id, "send");
      const offer = await evaluate<string>(a, `async()=>{await pc.setLocalDescription(await pc.createOffer()); await gather(); return pc.localDescription.sdp;}`);
      await store.customerComms(tenant, project, owner, { action: "signal", id: m.id, signalType: "offer", sdp: offer });
      const receivedOffer = (await store.customerComms(tenant, project, peer)).messages.find(x => x.id === m.id)!.offer;
      const answer = await evaluate<string>(b, `async()=>{await pc.setRemoteDescription({type:'offer',sdp:${JSON.stringify(receivedOffer)}});await pc.setLocalDescription(await pc.createAnswer());await gather();return pc.localDescription.sdp;}`);
      await store.customerComms(tenant, project, peer, { action: "signal", id: m.id, signalType: "answer", sdp: answer });
      const receivedAnswer = (await store.customerComms(tenant, project, owner)).messages.find(x => x.id === m.id)!.answer;
      await evaluate(a, `()=>pc.setRemoteDescription({type:'answer',sdp:${JSON.stringify(receivedAnswer)}})`);
      const decoded = `async()=> {
        const end=Date.now()+15000;
        while(Date.now()<end){
          const stats=await pc.getStats();
          for(const r of stats.values()) if(r.type==='inbound-rtp' && r.kind==='video' && r.framesDecoded>0)
            return {state:pc.connectionState,frames:r.framesDecoded};
          await new Promise(r=>setTimeout(r,100));
        }
        throw Error('no decoded video');
      }`;
      for (const page of [a, b]) expect(await evaluate(page, decoded)).toMatchObject({ state: "connected", frames: expect.any(Number) });
      await store.customerComms(tenant, project, owner, { action: "end", id: m.id });
      expect((await store.customerComms(tenant, project, peer)).messages.find(x => x.id === m.id)).toMatchObject({ status: "ended" });
      for (const page of [a, b]) {
        expect(await evaluate(page, `()=>{pc.close();stream.getTracks().forEach(t=>t.stop());return stream.getTracks().every(t=>t.readyState==='ended');}`)).toBe(true);
      }
    } finally { await browser.close(); await new Promise<void>(resolve => server.close(() => resolve())); }
  }, 40_000);
  it("persists revocation and deletion, and sweeps expiry without external provider calls", async () => {
    await store.customerComms(tenant, project, owner, { action: "recipient", email: peer.email, approved: false });
    expect((await store.customerComms(tenant, project, peer)).messages).toHaveLength(0);
    const state = await store.customerComms(tenant, project, owner);
    const id = state.messages[0].id;
    await store.customerComms(tenant, project, owner, { action: "delete", id });
    expect((await store.customerComms(tenant, project, owner)).messages.find(m => m.id === id)).toMatchObject({ status: "deleted", body: "" });
    expect(await store.purgeExpiredComms()).toMatchObject({ projectsExamined: expect.any(Number) });
    expect(JSON.stringify(state.audit)).not.toContain(peer.email);
  });
});
