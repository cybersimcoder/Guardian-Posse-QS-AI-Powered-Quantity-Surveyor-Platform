#!/usr/bin/env node
/**
 * End-to-end test: simulate a candidate uploading a resume and exercise
 * BOTH directions of the matching engine.
 *
 *   1. Upload  docs/test-resume.md  as the caller's primary resume
 *      (POST /api/recruiting/me/resume).
 *   2. Fetch the parsed structure back
 *      (GET  /api/recruiting/me/resume).
 *   3. Ask the engine "which scouts in the catalog do I match?"
 *      (POST /api/recruiting/me/resume/match-scouts) — this is the
 *      reverse direction (candidate -> scouts).
 *   4. Pick the top match and run the existing per-scout apply flow
 *      to confirm the same numbers come out
 *      (POST /api/recruiting/me/resume/apply/:scoutId).
 *
 * Uses an anonymous guest session header so it works without auth.
 * Run via:  node artifacts/kojie-talent-scout/scripts/e2e-resume-match.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RESUME_PATH = path.resolve(__dirname, "..", "docs", "test-resume.md");
const BASE = process.env.API_BASE ?? "http://localhost:8080/api";
const SESSION = process.env.SESSION_ID ?? crypto.randomBytes(12).toString("hex");

const HEADERS = {
  "Content-Type": "application/json",
  "x-recruiting-session": SESSION,
};

function ok(msg)  { console.log(`\x1b[32m✓\x1b[0m ${msg}`); }
function bad(msg) { console.log(`\x1b[31m✗\x1b[0m ${msg}`); }
function info(msg){ console.log(`  \x1b[2m${msg}\x1b[0m`); }
function step(n, msg) { console.log(`\n\x1b[1m── ${n}. ${msg}\x1b[0m`); }

async function call(method, path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { _raw: text.slice(0, 200) }; }
  return { status: r.status, json };
}

async function main() {
  console.log(`\x1b[36mE2E: candidate resume → bidirectional match\x1b[0m`);
  console.log(`API:     ${BASE}`);
  console.log(`Session: guest:${SESSION}`);
  console.log(`Resume:  ${path.relative(process.cwd(), RESUME_PATH)}`);

  if (!fs.existsSync(RESUME_PATH)) {
    bad(`resume fixture missing: ${RESUME_PATH}`);
    process.exit(1);
  }
  const buf = fs.readFileSync(RESUME_PATH);

  // ── 1. Upload ──────────────────────────────────────────────────────
  step(1, "Upload resume as candidate primary");
  const up = await call("POST", "/recruiting/me/resume", {
    filename: "test-resume.md",
    mimeType: "text/markdown",
    content: buf.toString("base64"),
  });
  if (up.status !== 200 || !up.json.resume) {
    bad(`upload failed [${up.status}]: ${JSON.stringify(up.json).slice(0, 400)}`);
    process.exit(1);
  }
  ok(`uploaded ${up.json.resume.sizeBytes} bytes`);
  const parsed = up.json.resume.parsed ?? {};
  info(`parsed.fullName       = ${parsed.fullName ?? "(none)"}`);
  info(`parsed.currentTitle   = ${parsed.currentTitle ?? "(none)"}`);
  info(`parsed.currentCompany = ${parsed.currentCompany ?? "(none)"}`);
  info(`parsed.totalYears     = ${parsed.totalYears ?? "(none)"}`);
  info(`parsed.skills (top 8) = ${(parsed.skills ?? []).slice(0, 8).join(", ")}`);
  info(`parsed.certifications = ${(parsed.certifications ?? []).slice(0, 6).join(", ")}`);
  info(`parsed.experience[0]  = ${parsed.experience?.[0]?.title ?? "?"} @ ${parsed.experience?.[0]?.company ?? "?"}`);

  // ── 2. Fetch back ──────────────────────────────────────────────────
  step(2, "Fetch stored primary resume (round-trip check)");
  const got = await call("GET", "/recruiting/me/resume");
  if (got.status !== 200 || !got.json.resume) {
    bad(`fetch failed [${got.status}]: ${JSON.stringify(got.json).slice(0, 200)}`);
    process.exit(1);
  }
  ok(`round-trip OK (filename=${got.json.resume.filename}, size=${got.json.resume.sizeBytes}b)`);

  // ── 3. REVERSE MATCH: which scouts do I match? ─────────────────────
  step(3, "Reverse match: candidate → all scouts (the bidirectional question)");
  const m = await call("POST", "/recruiting/me/resume/match-scouts");
  if (m.status !== 200 || !Array.isArray(m.json.matches)) {
    bad(`match-scouts failed [${m.status}]: ${JSON.stringify(m.json).slice(0, 400)}`);
    process.exit(1);
  }
  ok(`scored ${m.json.matches.length} of ${m.json.totalScouts} visible scouts`);

  const top = m.json.matches.slice(0, 10);
  if (top.length === 0) {
    info("(no scouts visible to this caller — seed scouts before re-running)");
  } else {
    console.log("");
    console.log("    rank  score  matched  scout");
    console.log("    ────  ─────  ───────  ─────────────────────────────────────────────");
    top.forEach((s, i) => {
      const rank = String(i + 1).padStart(2);
      const score = `${String(s.fit.score).padStart(3)}%`;
      const matched = `${s.fit.matched.length}/${s.tags.length}`.padStart(6);
      const label = `${s.name} ${s.roleTitle ? `· ${s.roleTitle}` : ""}`.slice(0, 56);
      console.log(`    ${rank}    ${score}  ${matched}   ${label}`);
    });
    console.log("");
    const best = top[0];
    info(`Top scout matched tags: ${best.fit.matched.join(", ") || "(none)"}`);
    info(`Top scout missing tags: ${best.fit.missing.join(", ") || "(none)"}`);
  }

  // ── 4. Cross-check: per-scout apply on the top match ──────────────
  step(4, "Cross-check: run per-scout apply on top match (numbers must agree)");
  if (top.length === 0) {
    info("skipped — no scouts to apply to");
  } else {
    const best = top[0];
    const ap = await call("POST", `/recruiting/me/resume/apply/${best.scoutId}`);
    if (ap.status !== 200 || !ap.json.resume) {
      bad(`apply failed [${ap.status}]: ${JSON.stringify(ap.json).slice(0, 400)}`);
      process.exit(1);
    }
    const applied = ap.json.resume;
    const same = applied.fitScore === best.fit.score
              && applied.fitBreakdown?.matched?.length === best.fit.matched.length;
    if (same) {
      ok(`per-scout apply agrees: fit=${applied.fitScore}%, matched=${applied.fitBreakdown.matched.length}/${best.tags.length}`);
      info(`engine is SYMMETRIC — same numbers regardless of direction`);
    } else {
      bad(`numbers diverged: match-scouts=${best.fit.score}% (${best.fit.matched.length} matched) vs apply=${applied.fitScore}% (${applied.fitBreakdown?.matched?.length})`);
      process.exit(1);
    }
    if (applied.outboundDraft?.email) {
      info(`outbound email draft generated (subject: "${applied.outboundDraft.email.subject ?? ""}")`);
    }
  }

  // ── 5. JOB BOARD MATCH: top 3 public nuclear postings ─────────────
  step(5, "Job board match: top 3 USAJobs/Adzuna/Jooble postings for this resume");
  const jb = await call("POST", "/recruiting/me/resume/job-matches");
  if (jb.status !== 200) {
    bad(`job-matches failed [${jb.status}]: ${JSON.stringify(jb.json).slice(0, 400)}`);
    process.exit(1);
  }
  ok(`safety verdict = ${jb.json.safety?.verdict ?? "?"} (source=${jb.json.safety?.source ?? "?"})`);
  info(`queries: ${(jb.json.queries ?? []).join(" | ")}`);
  info(`sources attempted: ${(jb.json.sourcesAttempted ?? []).join(", ")}`);
  if (jb.json.sourcesFailed?.length) {
    info(`sources failed:    ${jb.json.sourcesFailed.join(", ")}`);
  }
  if (jb.json.outOfDomain) {
    bad(`resume scored as OUT OF NUCLEAR DOMAIN — Marcus fixture should hit the allowlist`);
    info(`reason: ${jb.json.outOfDomainReason ?? "(none)"}`);
    process.exit(1);
  }
  const boardMatches = jb.json.matches ?? [];
  ok(`got ${boardMatches.length} job-board matches (cap=3)`);
  if (boardMatches.length === 0) {
    bad(`expected at least 1 job board match for Marcus (nuclear D&D resume)`);
    // Don't hard-fail — boards can have transient zero-result days; just warn.
    info(`continuing without submit step`);
    console.log(`\n\x1b[33m⚠ e2e PARTIAL — job-board returned 0 today, submit step skipped\x1b[0m\n`);
    return;
  }
  boardMatches.forEach((j, i) => {
    info(`#${i + 1} [${j.source}] ${j.fit.score}% · ${j.title} @ ${j.companyName ?? "?"} (${j.location ?? "?"})`);
    info(`    matched: ${j.fit.matched.slice(0, 6).join(", ") || "(none)"}`);
  });

  // ── 6. SUBMIT: send resume for top-ranked job board match ─────────
  step(6, "Submit resume for top-ranked job board posting");
  const topJob = boardMatches[0];
  const sub = await call("POST", `/recruiting/me/resume/job-matches/${encodeURIComponent(topJob.jobKey)}/submit`, {
    jobTitle: topJob.title,
    companyName: topJob.companyName,
    location: topJob.location,
    fitScore: topJob.fit.score,
    note: "e2e test submission",
  });
  if (sub.status !== 200 || !sub.json.application) {
    bad(`submit failed [${sub.status}]: ${JSON.stringify(sub.json).slice(0, 400)}`);
    process.exit(1);
  }
  ok(`application created (id=${sub.json.application.id}, status=${sub.json.application.status}, alreadySubmitted=${sub.json.alreadySubmitted})`);
  if (sub.json.application.emailMessageId) {
    info(`email message id: ${sub.json.application.emailMessageId}`);
  }
  if (sub.json.application.emailError) {
    info(`email error (non-fatal): ${sub.json.application.emailError}`);
  }

  // Idempotency: second submit for the same key returns alreadySubmitted=true
  const sub2 = await call("POST", `/recruiting/me/resume/job-matches/${encodeURIComponent(topJob.jobKey)}/submit`, {});
  if (sub2.status !== 200 || !sub2.json.alreadySubmitted) {
    bad(`idempotency check failed — re-submit didn't return alreadySubmitted=true (status=${sub2.status})`);
    process.exit(1);
  }
  ok(`idempotency verified — re-submit returned alreadySubmitted=true`);

  // Security: invalid jobKey must be rejected
  const sub3 = await call("POST", `/recruiting/me/resume/job-matches/tampered-fake-key/submit`, {});
  if (sub3.status !== 400) {
    bad(`security check failed — invalid jobKey accepted with status=${sub3.status}`);
    process.exit(1);
  }
  ok(`security verified — tampered jobKey rejected with 400`);

  console.log(`\n\x1b[32m✓ e2e PASSED — bidirectional matching + job-board submit verified end-to-end\x1b[0m\n`);
}

main().catch((err) => {
  bad(err?.stack ?? String(err));
  process.exit(1);
});
