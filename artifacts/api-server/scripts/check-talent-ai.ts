/**
 * Explicit live provider check using synthetic data only.
 * Never writes to the database, sends mail, or submits an application.
 */
import assert from "node:assert/strict";
import { chat } from "../src/lib/aiClient.js";
import { geminiText } from "../src/lib/webSearch.js";
import { triageReply } from "../src/services/llmReplyTriage.js";

const checks = [
  {
    name: "OpenAI structured drafting",
    run: async () => {
      const result = await chat<{ subject: string; body: string }>([
        { role: "system", content: "Return JSON with subject and body. Use fictional details only." },
        { role: "user", content: "Draft a short recruiter introduction for a fictional environmental engineer. Do not invent salary or credentials." },
      ], { provider: "openai", pinProvider: true, jsonMode: true, maxTokens: 2000, timeoutMs: 45_000 });
      console.log(`OpenAI output: ${result.content.length} characters, parsed JSON: ${result.json !== null}`);
      assert.ok(result.json?.subject && result.json?.body);
    },
  },
  {
    name: "Grok fallback provider",
    run: async () => {
      const result = await chat<{ ok: boolean }>([
        { role: "user", content: 'Return exactly this JSON object: {"ok":true}' },
      ], { provider: "grok-fast", pinProvider: true, jsonMode: true, maxTokens: 100, timeoutMs: 30_000 });
      assert.equal(result.json?.ok, true);
    },
  },
  {
    name: "Gemini recruiting analysis",
    run: async () => {
      const result = await geminiText("Explain in one sentence why a resume must be reviewed against job-specific requirements.", { maxOutputTokens: 200 });
      assert.ok(result.ok, "Gemini request failed");
      if (result.ok) assert.ok(result.data.text.trim());
    },
  },
  {
    name: "Candidate reply triage",
    run: async () => {
      const result = await triageReply({
        inboundBodyMd: "Thanks, I am interested in this opportunity. Please send the full job description.",
        outboundSubject: "Fictional environmental engineer opportunity",
        outboundBodyMd: "Would you be interested in reviewing a fictional environmental engineer role?",
        scout: { roleTitle: "Environmental Engineer", brief: "Fictional verification input, not an actual opening." },
        candidate: { fullName: "Synthetic Candidate", firstName: "Synthetic", title: "Environmental Engineer", companyName: null },
        recruiterName: "Synthetic Recruiter",
      });
      assert.equal(result.intent, "interested");
      assert.ok(result.suggestedReplyMd.trim());
      assert.ok(result.confidence >= 0 && result.confidence <= 100);
    },
  },
];
const selected = process.argv.includes("--openai-only") ? checks.filter(check => check.name.startsWith("OpenAI")) : checks;
const results = await Promise.all(selected.map(async check => {
  try {
    await check.run();
    console.log(`PASS ${check.name}`);
    return true;
  } catch (error) {
    // Do not log provider error bodies, request headers, or credentials.
    const status = error instanceof Error ? error.message.match(/\bHTTP (\d{3})/)?.[1] : undefined;
    console.error(`FAIL ${check.name}${status ? ` (HTTP ${status})` : ""}`);
    return false;
  }
}));
if (results.some(result => !result)) process.exitCode = 1;
