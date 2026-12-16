/** Offline JSON Schema conformance: synthetic records, never production receipts. */
import { describe, expect, it } from "vitest";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import {
  publicJsonSchema, diagnosticJsonSchema, decisions,
  consistentDiagnostic, consistentRejection,
  consistentTransport, denialEffects,
} from "./localAcceptanceSchemas.js";
import { rejectionCodes } from "./localAccountAuthority.js";
import { parseStrictJson } from "./localAcceptanceRequest.js";
const ajv = new Ajv({ strict: true, allErrors: true, validateFormats: true });
addFormats(ajv);
const publicCheck = ajv.compile(publicJsonSchema);
const diagnosticCheck = ajv.compile(diagnosticJsonSchema);
const id = "rq_00000000000000000000000000000001";
const body = () => ({ schema: "gp.pcm.local-account-rejection.v1",
  error: { code: "local_session_unusable", requestId: id } });
const diagnostic = (): any => ({
  schema: "gp.pcm.local-account-diagnostic.v2", eventId: "ev_00000000000000000000000000000001",
  recordedAt: "2033-05-18T03:33:20Z", requestId: id,
  composition: "sandbox-browser-acceptance", operation: "authenticate",
  decision: ["session", 401, "local_session_unusable", "SIGNATURE_INVALID", "NO_PROTECTED_EFFECT"],
  effects: { accountReads: 0, handlerEntries: 0, approvalWrites: 0, admissionGrants: 0,
    spentTransitions: 0, dispatchCalls: 0, codecCalls: 0, publicationWrites: 0, forbiddenIoAttempts: 0 },
});
describe("versioned local acceptance JSON schemas", () => {
  it.each(rejectionCodes)("SC-P-02 accepts public enum %s, no dynamic schema loading", code => {
    const value = body(); value.error.code = code;
    expect(publicCheck(value)).toBe(true);
  });
  it("SC-P-03 corrected tuple accepts a valid diagnostic (regression for items placement)", () => {
    expect(diagnosticCheck(diagnostic())).toBe(true);
    expect(consistentDiagnostic(diagnostic())).toBe(true);
  });
  it.each(decisions.map((schema, index) => ({ schema, index })))("SC-P-04 every branch $index accepts each reason", ({ schema }) => {
    const json = (schema as any).toJSONSchema({ target: "draft-2020-12" });
    const parts = json.prefixItems;
    const reasons: string[] = parts[3].enum ?? [parts[3].const];
    for (const reason of reasons) {
      const value = diagnostic();
      value.decision = parts.map((p: any, i: number) => i === 3 ? reason : p.const);
      const gate = value.decision[0];
      if (gate === "composition" || gate === "qualification") {
        value.requestId = null; value.operation = gate === "composition" ? "compose" : "qualification";
      }
      if (gate === "history") value.operation = "verify-history";
      if (gate === "approval-authority") value.operation = "authorize";
      if (gate === "admission") value.operation = "consume";
      if (gate === "publication") { value.operation = "publish-evidence"; value.effects.publicationWrites = null; }
      expect(diagnosticCheck(value), `branch ${gate}, reason ${reason}`).toBe(true);
      expect(consistentDiagnostic(value)).toBe(true);
    }
  });
  it.each([
    (v: any) => { v.extra = true; }, (v: any) => { v.error.message = "fixture"; },
    (v: any) => { delete v.error; }, (v: any) => { v.error.code = "unknown"; },
    (v: any) => { v.error.requestId = null; }, (v: any) => { v.error.requestId = "rq_A"; },
  ])("SC-N rejects public mutation %#", mutate => {
    const v = body(); mutate(v); expect(publicCheck(v)).toBe(false);
  });
  it.each([
    (v: any) => { v.extra = true; }, (v: any) => { v.effects.email = "fixture@example.invalid"; },
    (v: any) => { v.decision.pop(); }, (v: any) => { v.decision.push("extra"); },
    (v: any) => { v.decision[1] = 403; }, (v: any) => { v.decision[2] = "request_invalid"; },
    (v: any) => { v.decision[3] = "UNKNOWN_REASON"; }, (v: any) => { v.decision[4] = "PUBLICATION_UNKNOWN"; },
    (v: any) => { v.effects.accountReads = -1; }, (v: any) => { v.effects.accountReads = 0.5; },
    (v: any) => { v.effects.accountReads = "0"; }, (v: any) => { delete v.effects.accountReads; },
    (v: any) => { v.recordedAt = "2033-02-30T00:00:00Z"; },
    (v: any) => { v.recordedAt = "2033-05-18T03:33:20"; },
    (v: any) => { v.eventId = 1; }, (v: any) => { v.composition = "production"; },
  ])("SC-N rejects diagnostic mutation for intended structural reason %#", mutate => {
    expect(diagnosticCheck(diagnostic())).toBe(true);
    const v = diagnostic(); mutate(v); expect(diagnosticCheck(v)).toBe(false);
  });
  it("SC-J duplicate keys are rejected before schema validation", () => {
    const check = () => publicCheck(parseStrictJson(
      '{"schema":"gp.pcm.local-account-rejection.v1","error":{"code":"local_session_unusable","code":"request_invalid","requestId":"rq_00000000000000000000000000000001"}}'));
    expect(check).toThrow("duplicate_property");
  });
  it("SC-X separates structural validity from correlation/status/code consistency", () => {
    const d = diagnostic(), p = body();
    expect(consistentRejection(p, d, 401)).toBe(true);
    expect(consistentRejection(p, d, 403)).toBe(false);
    p.error.requestId = "rq_00000000000000000000000000000002";
    expect(publicCheck(p)).toBe(true);
    expect(consistentRejection(p, d, 401)).toBe(false);
    p.error.requestId = id; p.error.code = "request_invalid";
    expect(consistentRejection(p, d, 401)).toBe(false);
  });
  it("SC-X non-HTTP events, publication uncertainty and operation ownership are separate checks", () => {
    const d = diagnostic();
    d.decision = ["qualification", null, null, "ATOMIC_REVOCATION_UNQUALIFIED", "NOT_ATTEMPTED"];
    expect(diagnosticCheck(d)).toBe(true); expect(consistentDiagnostic(d)).toBe(false);
    d.requestId = null; d.operation = "qualification";
    expect(consistentDiagnostic(d)).toBe(true);
    d.decision = ["publication", 503, "evidence_publication_unconfirmed", "PUBLICATION_CONFIRMATION_LOST", "PUBLICATION_UNKNOWN"];
    d.requestId = id; d.operation = "publish-evidence";
    expect(diagnosticCheck(d)).toBe(true); expect(consistentDiagnostic(d)).toBe(false);
    d.effects.publicationWrites = null;
    expect(consistentDiagnostic(d)).toBe(true);
    d.operation = "review"; expect(consistentDiagnostic(d)).toBe(false);
  });
  it("SC-X checks transport headers without case-sensitive header-name comparison", () => {
    const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
      "WWW-Authenticate": "Bearer" };
    expect(consistentTransport(401, headers)).toBe(true);
    expect(consistentTransport(401, { ...headers, "WWW-Authenticate": "" })).toBe(false);
    expect(consistentTransport(401, { ...headers, "Cache-Control": "" })).toBe(false);
    expect(consistentTransport(401, { ...headers, "Content-Type": "text/plain" })).toBe(false);
  });
  it("SC-X zero, unknown and contradictory effects are different outcomes", () => {
    const d = diagnostic();
    expect(denialEffects(d)).toBe("PASS");
    d.effects.accountReads = null; expect(denialEffects(d)).toBe("BLOCKED");
    d.effects.accountReads = 1; expect(denialEffects(d)).toBe("FAIL");
    d.effects.accountReads = 0; d.effects.spentTransitions = 1;
    expect(denialEffects(d)).toBe("FAIL");
    d.effects.spentTransitions = 0; d.effects.publicationWrites = null;
    expect(denialEffects(d)).toBe("BLOCKED");
  });
});
