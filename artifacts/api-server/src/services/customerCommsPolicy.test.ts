import { describe, it, expect } from "vitest";
import { actionSchema, apply, initialState, openState, sealState, view, type State } from "./customerCommsPolicy.js";

const owner = { id: "fixture-owner", email: "owner@example.test", role: "superuser" };
const peer = { id: "fixture-peer", email: "peer@example.test", role: "member" };
function setup(channel: "email" | "video" | "messenger" = "messenger") {
  const s = initialState();
  apply(s, owner, { action: "policy", domains: ["example.test"], days: 1 });
  apply(s, owner, { action: "recipient", email: peer.email, approved: true });
  apply(s, owner, { action: "draft", channel, recipient: peer.email, subject: "Synthetic check", body: "Non-sensitive fixture",
    classification: "NON_CUI", nonCuiConfirmed: true });
  return s;
}
function authorize(s: State, action: "review" | "send") {
  const m = view(s, owner).messages[0];
  return apply(s, owner, { action, id: m.id, digest: m.digest, authorized: true });
}
describe("customer communications policy", () => {
  it("delivers a real state transition only after exact review and separate send; recipient can read back", () => {
    const s = setup();
    expect(view(s, peer).messages).toHaveLength(0);
    expect(() => authorize(s, "send")).toThrow("fresh_review");
    authorize(s, "review"); authorize(s, "send");
    expect(view(s, peer).messages[0].body).toBe("Non-sensitive fixture");
    apply(s, peer, { action: "read", id: s.messages[0].id });
    expect(view(s, owner).messages[0].read).toBe(true);
    expect(() => authorize(s, "send")).toThrow("fresh_review");
  });
  it("invalidates review on content change and blocks stale digest replay", () => {
    const s = setup(); authorize(s, "review");
    const old = view(s, owner).messages[0];
    apply(s, owner, { action: "draft", id: old.id, channel: "messenger", recipient: peer.email,
      subject: "Edited", body: "Different fixture", classification: "NON_CUI", nonCuiConfirmed: true });
    expect(() => apply(s, owner, { action: "send", id: old.id, digest: old.digest, authorized: true })).toThrow("exact_content");
  });
  it("recipient/domain revocation denies old approvals and removes recipient access", () => {
    const s = setup(); authorize(s, "review"); authorize(s, "send");
    apply(s, owner, { action: "recipient", email: peer.email, approved: false });
    expect(view(s, peer).messages).toHaveLength(0);
    expect(() => apply(s, peer, { action: "read", id: s.messages[0].id })).toThrow("not_found");
  });
  it("blocks CUI classification, obvious restricted markings, missing attestation and header injection", () => {
    expect(actionSchema.safeParse({ action: "draft", classification: "CUI" }).success).toBe(false);
    const s = setup();
    for (const body of ["CUI // controlled", "UCNI restricted", "SGI"]) {
      expect(() => apply(s, owner, { action: "draft", channel: "email", recipient: peer.email, subject: "Fixture",
        body, classification: "NON_CUI", nonCuiConfirmed: true })).toThrow("restricted_content");
    }
    expect(() => apply(s, owner, { action: "draft" })).toThrow("attestation");
    expect(actionSchema.safeParse({ action: "send", tenant: "other" }).success).toBe(false);
  });
  it("encrypts content and fails on a different tenant/project, key, or modified ciphertext", () => {
    const s = setup(), key = "synthetic-test-key-never-use-in-production";
    const encrypted = sealState(s, "tenant-a/project-1", key);
    expect(encrypted).not.toContain("fixture");
    expect(openState(encrypted, "tenant-a/project-1", key)).toEqual(s);
    expect(() => openState(encrypted, "tenant-b/project-1", key)).toThrow();
    expect(() => openState(encrypted, "tenant-a/project-2", key)).toThrow();
    expect(() => openState(encrypted, "tenant-a/project-1", key + "bad")).toThrow();
    const bytes = Buffer.from(encrypted, "base64"); bytes[15] ^= 1;
    expect(() => openState(bytes.toString("base64"), "tenant-a/project-1", key)).toThrow();
    expect(() => sealState(s, "scope", "")).toThrow("key_unavailable");
  });
  it("enforces video participant roles, ordering and revocation", () => {
    const s = setup("video"); authorize(s, "review"); authorize(s, "send");
    const id = s.messages[0].id;
    expect(() => apply(s, peer, { action: "signal", id, signalType: "offer", sdp: "v=0\r\nfixture" })).toThrow("sequence");
    apply(s, owner, { action: "signal", id, signalType: "offer", sdp: "v=0\r\nfixture offer" });
    apply(s, peer, { action: "signal", id, signalType: "answer", sdp: "v=0\r\nfixture answer" });
    expect(view(s, peer).messages[0].offer).toContain("fixture offer");
    apply(s, owner, { action: "recipient", email: peer.email, approved: false });
    expect(s.messages[0].status).toBe("ended");
    expect(s.messages[0].offer).toBeUndefined();
    expect(() => apply(s, owner, { action: "signal", id, signalType: "offer", sdp: "v=0" })).toThrow("active_video");
  });
  it("never exposes unsent video drafts or resurrects deletions after revoke and reapprove", () => {
    for (const status of ["draft", "reviewed", "deleted"]) {
      const s = setup("video");
      if (status === "reviewed") authorize(s, "review");
      if (status === "deleted") apply(s, owner, { action: "delete", id: s.messages[0].id });
      apply(s, owner, { action: "recipient", email: peer.email, approved: false });
      expect(s.messages[0].status).toBe(status);
      apply(s, owner, { action: "recipient", email: peer.email, approved: true });
      expect(s.messages[0].status).toBe(status);
      expect(view(s, peer).messages).toHaveLength(0);
    }
  });
  it("disconnect/reconnect invalidates authorization without resending", () => {
    const s = setup("email");
    s.connections[owner.email] = { email: owner.email, generation: "first" };
    authorize(s, "review");
    apply(s, owner, { action: "disconnect" });
    s.connections[owner.email] = { email: owner.email, generation: "second" };
    expect(() => authorize(s, "send")).toThrow("fresh_review");
    authorize(s, "review"); authorize(s, "send");
    expect(s.messages[0].status).toBe("dispatching");
    expect(() => authorize(s, "send")).toThrow("fresh_review");
  });
  it("deletes expired content, keeps content-free audit, and denies viewers policy changes", () => {
    const s = setup();
    apply(s, owner, { action: "disconnect" }, Date.now() + 2 * 86400000);
    expect(s.messages[0]).toMatchObject({ status: "deleted", body: "", subject: "" });
    expect(JSON.stringify(s.audit)).not.toMatch(/fixture|example.test|Synthetic/);
    expect(() => apply(s, peer, { action: "policy", domains: [], days: 1 })).toThrow("superuser");
    expect(() => apply(s, { ...peer, role: "viewer" }, { action: "draft" })).toThrow("author_role");
  });
});
