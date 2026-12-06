import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
const append = vi.hoisted(() => vi.fn());
vi.mock("./governance-action.js", () => ({ appendGovernanceAction: append }));
import { authorizeSpiderclawInference } from "./spiderclawInferencePolicy.js";

const input = { actor: "legacy:synthetic-operator", route: "sc-rag/query" as const, provider: "local" as const,
  requestBody: JSON.stringify({ model: "synthetic", messages: [{ role: "user", content: "synthetic" }], max_tokens: 100 }) };
beforeEach(() => { append.mockReset().mockResolvedValue({ rowId: 17 }); });

describe("bounded SpiderClaw provider policy", () => {
  it("binds detailed cloud operation routes to their own hosted policy", async () => {
    await authorizeSpiderclawInference({
      ...input, route: "sc-jacob/cloud-consult", provider: "configured-hosted",
      executionRoute: "sc-jacob/cloud/calculator-nuclear",
      requestBody: JSON.stringify({ model: "gpt-5-mini", max_completion_tokens: 8192, store: false,
        stream: false, response_format: { type: "json_object" }, messages: [{ role: "user", content: "Synthetic" }] }),
    });
    expect(append).toHaveBeenCalledWith(expect.objectContaining({
      target: "sc-jacob/cloud-consult", context: expect.objectContaining({ executionRoute: "sc-jacob/cloud/calculator-nuclear" }),
    }));
    await expect(authorizeSpiderclawInference({
      ...input, executionRoute: "sc-jacob/cloud/cmmc",
    })).rejects.toMatchObject({ status: 403 });
  });
  it.each([{ n: 2 }, { web_search_options: {} }, { stream: true }, { metadata: { private: "not allowed" } }])(
    "rejects hidden hosted request parameters %#", async extra => {
      await expect(authorizeSpiderclawInference({
        ...input, route: "sc-jacob/cloud-consult", provider: "configured-hosted",
        requestBody: JSON.stringify({ model: "gpt-5-mini", max_completion_tokens: 8192, store: false,
          messages: [{ role: "user", content: "Synthetic" }], ...extra }),
      })).rejects.toMatchObject({ status: 403 });
    });
  it("retains a principal- and exact-byte-bound decision without granting host or receiver authority", async () => {
    expect(await authorizeSpiderclawInference(input)).toMatch(/:authorization$/);
    expect(append).toHaveBeenCalledWith(expect.objectContaining({
      actor: input.actor, target: input.route, phase: "authorization", decision: "allowed",
      payloadHashes: { inputHash: createHash("sha256").update(input.requestBody).digest("hex") },
      context: expect.objectContaining({ commandAuthority: false, receiverAdmission: "NOT_VERIFIED" }),
    }));
  });
  it.each([null, "", "unverified:operator", "unattributed"])("rejects unverified principal %s", async actor => {
    await expect(authorizeSpiderclawInference({ ...input, actor })).rejects.toMatchObject({ status: 401 });
    expect(append).not.toHaveBeenCalled();
  });
  it("does not authorize a hosted fallback for local operational material", async () => {
    await expect(authorizeSpiderclawInference({ ...input, provider: "configured-hosted" })).rejects.toMatchObject({ status: 403 });
    expect(append).not.toHaveBeenCalled();
  });
  it("bounds Jill's actual model consultation without granting network execution", async () => {
    const jill = { ...input, route: "sc-jill/network-guide" as const };
    await expect(authorizeSpiderclawInference(jill)).resolves.toMatch(/:authorization$/);
    await expect(authorizeSpiderclawInference({ ...jill, provider: "configured-hosted" })).rejects.toMatchObject({ status: 403 });
    await expect(authorizeSpiderclawInference({ ...jill, requestBody: JSON.stringify({
      model: "synthetic", max_tokens: 601, messages: [{ role: "user", content: "synthetic" }],
    }) })).rejects.toMatchObject({ status: 400 });
  });
  it("enforces token bounds, request size and valid request bytes", async () => {
    await expect(authorizeSpiderclawInference({ ...input, requestBody: JSON.stringify({ model: "x", messages: [{}], max_tokens: 801 }) })).rejects.toMatchObject({ status: 400 });
    await expect(authorizeSpiderclawInference({ ...input, requestBody: "x".repeat(262145) })).rejects.toMatchObject({ status: 413 });
    await expect(authorizeSpiderclawInference({ ...input, requestBody: "invalid" })).rejects.toMatchObject({ status: 400 });
    expect(append).not.toHaveBeenCalled();
  });
  it("authorizes Jill's explicit cloud route without changing local-only policies", async () => {
    const request = { model: "gpt-5-mini", max_completion_tokens: 8192, store: false, messages: [{ role: "user", content: "Explain synthetic VLANs." }] };
    const cloud = { ...input, route: "sc-jill/cloud-network-guide" as const, provider: "configured-hosted" as const, requestBody: JSON.stringify(request) };
    await expect(authorizeSpiderclawInference(cloud)).resolves.toMatch(/:authorization$/);
    for (const override of [{ model: "unapproved" }, { store: true }, { tools: [] }, { max_tokens: 10 }])
      await expect(authorizeSpiderclawInference({ ...cloud, requestBody: JSON.stringify({ ...request, ...override }) })).rejects.toMatchObject({ status: 403 });
    await expect(authorizeSpiderclawInference({ ...cloud, provider: "local" })).rejects.toMatchObject({ status: 403 });
    await expect(authorizeSpiderclawInference({ ...cloud, requestBody: JSON.stringify({ ...request, max_completion_tokens: 8193 }) })).rejects.toMatchObject({ status: 400 });
  });
  it.each([null, "error"])("fails closed when governance cannot confirm retention %s", async mode => {
    if (mode === null) append.mockResolvedValueOnce({ rowId: null });
    else append.mockRejectedValueOnce(Error("unavailable"));
    await expect(authorizeSpiderclawInference(input)).rejects.toMatchObject({ status: 503 });
  });
  it("allows hosted use only for the fixed synthetic check, never arbitrary supplied content", async () => {
    const diagnostic = { ...input, route: "sc-audit/model-check" as const, provider: "configured-hosted" as const,
      requestBody: JSON.stringify({ model: "x", max_tokens: 40, messages: [{ role: "user", content: "private document" }] }) };
    await expect(authorizeSpiderclawInference(diagnostic)).rejects.toMatchObject({ status: 403 });
    await expect(authorizeSpiderclawInference({ ...diagnostic, requestBody: JSON.stringify({
      model: "x", max_tokens: 40, messages: [{ role: "user", content: "Reply with the words Jacob audit check. Challenge: 00000000-0000-4000-8000-000000000001" }],
    }) })).resolves.toMatch(/:authorization$/);
  });
});
