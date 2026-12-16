/** Pure cryptographic/protocol tests. No listener, DB or human approval. */
import { describe, expect, it } from "vitest";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { hash, jobSchema } from "./pcmRoundTripContract.js";
import { signBody } from "./verigateNucleusContract.js";
import { createNucleusAuthority, createAuthenticatedNucleusReader } from "./verigateNucleusAuthority.js";

function fixture() {
  const keys = generateKeyPairSync("ed25519"), field = generateKeyPairSync("ed25519"),
    akeys = generateKeyPairSync("ed25519"), clock = Date.now(), id = randomUUID();
  const job = jobSchema.parse({
    schema: "gp.pcm.host-roundtrip.job.v1", id, actor: "unit",
    target: "sandbox-in-process-nc2", operation: "nucleus.nc2.host-roundtrip",
    parameters: { profile: "nc2-lz77-v2-binary" }, inputDigest: hash("input"), inputBytes: 20,
    identity: { sourceDigest: hash("source"), codecDigest: hash("codec"), toolchainDigest: hash("tool") },
    policyVersion: "gp.pcm.host-roundtrip.policy.v1", requestedAt: clock - 1000, expiresAt: clock + 299_000,
    limits: { inputBytes: 4096, dispatches: 1 },
  });
  const expected = {
    job, approval: { reference: "unit-review", approver: "unit-reviewer", jobDigest: hash(job),
      decidedAt: clock, expiresAt: clock + 60_000 },
    admissionDigest: hash("admission"), receiptDigest: hash("receipt"),
    canonical: { approvalRowId: 11, resultRowId: 12, resultMac: hash("result-record"),
      approvalReference: "unit-review", resultReference: `pcm-host:${id}:evidence` },
  };
  const scope = { workspace: "unit-workspace", source: "unit-source", fieldPublicKey: field.publicKey };
  const receiver = { receiver: "unit-receiver", keyId: "receiver-key", publicKey: keys.publicKey };
  const authority = { authority: "canonical-source", keyId: "authority-key", publicKey: akeys.publicKey };
  const signer = { id: receiver.keyId, key: keys.privateKey };
  const authoritySigner = { id: authority.keyId, key: akeys.privateKey };
  const server = createNucleusAuthority(scope, receiver, authority, authoritySigner, async () => expected);
  return { expected, scope, receiver, authority, signer, server, clock, id, keys, akeys,
    reader: (remote: Parameters<typeof createAuthenticatedNucleusReader>[4]) =>
      createAuthenticatedNucleusReader(scope, receiver, signer, authority, remote, () => clock) };
}
describe("separately authenticated canonical authority metadata protocol", () => {
  it("returns expected evidence only through a valid receiver challenge and authority signature", async () => {
    const f = fixture();
    const read = f.reader((query) => f.server(query, f.clock));
    expect(await read(f.scope.workspace, f.scope.source, f.id)).toEqual(f.expected);
    expect(await read("wrong-workspace", f.scope.source, f.id)).toBeNull();
  });
  it("rejects source/receiver/authority credential reuse", () => {
    const f = fixture();
    expect(() => createNucleusAuthority(f.scope, f.receiver,
      { ...f.authority, publicKey: f.keys.publicKey }, f.signer, async () => f.expected))
      .toThrow("separate_authority_credential_required");
    expect(() => createAuthenticatedNucleusReader({ ...f.scope, fieldPublicKey: f.authority.publicKey },
      f.receiver, f.signer, f.authority, async () => null)).toThrow("separate_authority_credential_required");
  });
  it("rejects changed authority result, wrong signature, wrong challenge and expired replies", async () => {
    for (const mutation of [
      (r: any, f: ReturnType<typeof fixture>) => { r.body.expected.receiptDigest = hash("forged"); },
      (r: any, f: ReturnType<typeof fixture>) => { r.body.queryDigest = hash("other query"); r.signature = signBody(r.body, f.akeys.privateKey); },
      (r: any, f: ReturnType<typeof fixture>) => { r.body.expiresAt = f.clock; r.signature = signBody(r.body, f.akeys.privateKey); },
      (r: any, f: ReturnType<typeof fixture>) => { r.signature = signBody(r.body, f.keys.privateKey); },
    ]) {
      const f = fixture(), read = f.reader(async query => {
        const reply = structuredClone(await f.server(query, f.clock)); mutation(reply, f); return reply;
      });
      await expect(read(f.scope.workspace, f.scope.source, f.id)).rejects.toThrow();
    }
  });
  it("rejects a previously valid reply replayed into a different challenge", async () => {
    const f = fixture(); let prior: unknown;
    const read = f.reader(async query => prior ??= await f.server(query, f.clock));
    expect(await read(f.scope.workspace, f.scope.source, f.id)).toEqual(f.expected);
    await expect(read(f.scope.workspace, f.scope.source, f.id)).rejects.toThrow("authority_reply_binding_mismatch");
  });
  it("rejects forged and stale receiver requests before canonical read", async () => {
    const f = fixture(), read = f.reader(async query => {
      query.signature = signBody(query.body, f.akeys.privateKey);
      return f.server(query, f.clock);
    });
    await expect(read(f.scope.workspace, f.scope.source, f.id)).rejects.toThrow("signature_not_verified");
    const stale = f.reader(query => f.server(query, f.clock + 30_001));
    await expect(stale(f.scope.workspace, f.scope.source, f.id)).rejects.toThrow("authority_query_not_admitted");
  });
});
