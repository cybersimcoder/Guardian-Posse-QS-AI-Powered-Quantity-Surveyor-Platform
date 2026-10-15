import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { fetchPocketSource, parsePocketSource, pocketUrl, POCKET_MAX_BYTES, publicPocketPreview, signPocketPreview, verifyPocketPreview } from "./pocketImport.js";

const url = "https://app.heypocket.com/app/share/fixture123";
const source = "# Synthetic candidate interview\n- Date: October 1, 2026\n- Duration: 30m\n\n## Summary\nThe candidate describes experience in project controls.\nAvailable after a two-week notice period.\n\n## Action Items\n- Confirm availability with the candidate.\n- Review their resume.\n\n## Transcript\n[00:01] Interviewer: What skills do you use?\n[00:03] Candidate: My experience includes engineering and scheduling.\n";
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });
describe("Pocket source and preview trust boundary", () => {
  it("accepts only canonical provider shares, never arbitrary fetch targets", () => {
    expect(pocketUrl(url + "/")).toBe(url);
    for (const bad of [
      "http://app.heypocket.com/app/share/fixture123", "https://localhost/app/share/fixture123",
      "https://app.heypocket.com.evil.test/app/share/fixture123", "https://app.heypocket.com:443/app/share/fixture123",
      "https://user@app.heypocket.com/app/share/fixture123", url + "?token=fixture", url + "#fragment",
      "https://app.heypocket.com/app/share/../private", "file:///tmp/test", "https://127.0.0.1/a",
    ]) expect(() => pocketUrl(bad)).toThrow();
  });
  it("organizes source excerpts without inventing facts or treating a transcript as a resume", () => {
    const p = parsePocketSource(source, url);
    expect(p.title).toBe("Synthetic candidate interview");
    expect(p.recordedDate).toBe("October 1, 2026");
    expect(p.duration).toBe("30m");
    expect(p.sourceSha256).toBe(createHash("sha256").update(source).digest("hex"));
    expect(p.sections.experienceSkills).toContain("The candidate describes experience in project controls.");
    expect(p.sections.availabilityPreferences).toContain("Available after a two-week notice period.");
    expect(p.sections.followUpTasks).toHaveLength(2);
    expect(p.transcript).toContain("[00:03]");
    expect(p.warnings.join(" ")).toMatch(/unverified/);
    expect(publicPocketPreview(p)).not.toHaveProperty("sourceText");
  });
  it("parses static HTML without executing scripts or retaining navigation", () => {
    const p = parsePocketSource("<nav>Unrelated</nav><main><h1>Fixture</h1><h2>Summary</h2><p>Engineering experience.</p><h2>Transcript</h2><p>Candidate: available soon.</p><script>throw new Error('must never execute')</script></main>", url, true);
    expect(p.title).toBe("Fixture");
    expect(p.summary).toBe("Engineering experience.");
    expect(p.transcript).not.toContain("must never execute");
    expect(p.transcript).not.toContain("Unrelated");
  });
  it("fails explicitly for login/client-only pages, and warns about unavailable transcripts", () => {
    expect(() => parsePocketSource("<h1>Sign in</h1>", url, true)).toThrow(/does not expose/);
    const p = parsePocketSource("# Fixture\n## Summary\nOnly summary is public.", url);
    expect(p.transcript).toBe("");
    expect(p.warnings.join(" ")).toContain("No transcript");
  });
  it("binds exact snapshot bytes to owner, candidate and expiry", () => {
    vi.stubEnv("SESSION_SECRET", "synthetic-pocket-signing-fixture-not-a-credential");
    const p = parsePocketSource(source, url);
    const token = signPocketPreview(p, "guest:synthetic-owner", 3);
    expect(verifyPocketPreview(token, "guest:synthetic-owner", 3).sourceText).toBe(source);
    expect(() => verifyPocketPreview(token, "guest:foreign-owner", 3)).toThrow(/does not match/);
    expect(() => verifyPocketPreview(token, "guest:synthetic-owner", 4)).toThrow(/does not match/);
    expect(() => verifyPocketPreview(token.replace(/.$/, "x") + ".extra", "guest:synthetic-owner", 3)).toThrow();
    expect(() => verifyPocketPreview(signPocketPreview({ ...p, sourceSha256: "a".repeat(64) }, "owner", 3), "owner", 3)).toThrow(/integrity/);
    const expired = parsePocketSource(source, url, false, Date.now() - 31 * 60_000);
    expect(() => verifyPocketPreview(signPocketPreview(expired, "owner", 3), "owner", 3)).toThrow(/expired/);
  });
  it("fetches only a public provider URL with redirect rejection and a deadline", async () => {
    const fake = vi.fn().mockResolvedValue(new Response(source, { headers: { "content-type": "text/markdown" } }));
    vi.stubGlobal("fetch", fake);
    expect((await fetchPocketSource(url)).transcript).toContain("Candidate:");
    expect(fake.mock.calls[0][1]).toMatchObject({ redirect: "error", signal: expect.any(AbortSignal) });
    expect(fake.mock.calls[0][1]).not.toHaveProperty("credentials");
    await expect(fetchPocketSource("https://evil.test/a")).rejects.toMatchObject({ status: 400 });
    expect(fake).toHaveBeenCalledTimes(1);
  });
  it("rejects advertised and streamed oversized sources, HTTP errors and binary types", async () => {
    const fake = vi.fn();
    vi.stubGlobal("fetch", fake);
    fake.mockResolvedValueOnce(new Response("x", { headers: { "content-type": "text/plain", "content-length": String(POCKET_MAX_BYTES + 1) } }));
    await expect(fetchPocketSource(url)).rejects.toMatchObject({ status: 413 });
    fake.mockResolvedValueOnce(new Response("x".repeat(POCKET_MAX_BYTES + 1), { headers: { "content-type": "text/plain" } }));
    await expect(fetchPocketSource(url)).rejects.toMatchObject({ status: 413 });
    fake.mockResolvedValueOnce(new Response("private", { status: 403 }));
    await expect(fetchPocketSource(url)).rejects.toMatchObject({ code: "pocket_fetch_failed" });
    fake.mockResolvedValueOnce(new Response("audio", { headers: { "content-type": "audio/mpeg" } }));
    await expect(fetchPocketSource(url)).rejects.toMatchObject({ code: "pocket_unsupported_content" });
  });
  it("does not fall back to following redirects or accepting failed network reads", async () => {
    const fake = vi.fn().mockRejectedValue(new Error("synthetic redirect/network error"));
    vi.stubGlobal("fetch", fake);
    await expect(fetchPocketSource(url)).rejects.toMatchObject({ status: 502 });
    expect(fake).toHaveBeenCalledTimes(1);
  });
});
