/**
 * Dependency-advisory security gate.
 *
 * STRICT-HONESTY CONTRACT (read before editing):
 *   - This gate runs `pnpm audit` only. That is the ONE genuinely shell-runnable,
 *     CI-blockable scanner available here. SAST and dataflow scanning are agent-only
 *     tool callbacks (not CLI commands) and are deliberately NOT claimed by this gate.
 *   - The committed baseline (security/audit-allowlist.json) is a list of advisories
 *     KNOWN AT BASELINE TIME. It is tracked technical debt, NOT a safety determination
 *     and NOT a claim that those advisories are unexploitable. Each waiver is time-boxed
 *     so it must be re-reviewed when it expires.
 *   - The gate's job is to FAIL on any NEW high/critical advisory (or any expired waiver
 *     whose advisory is still present), so regressions are caught immediately. A passing
 *     gate means "no new, un-triaged high/critical dependency risk" — nothing more.
 *
 * Usage:
 *   tsx src/security-gate.ts                 # run the gate (exit 1 on violation)
 *   tsx src/security-gate.ts --update-baseline   # rewrite the baseline from the current tree
 *
 * Threshold defaults to "high" (fails on high + critical). Override with the
 * SECURITY_AUDIT_LEVEL env var (one of: low | moderate | high | critical).
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type Severity = "info" | "low" | "moderate" | "high" | "critical";

const SEVERITY_ORDER: Severity[] = [
  "info",
  "low",
  "moderate",
  "high",
  "critical",
];

const BASELINE_WINDOW_DAYS = 90;

interface Waiver {
  id: string;
  package: string;
  severity: Severity;
  reason: string;
  addedAt: string;
  reviewedAt: string;
  expires: string;
}

interface Allowlist {
  note: string;
  threshold: Severity;
  waivers: Waiver[];
}

interface Advisory {
  id: string;
  package: string;
  severity: Severity;
  title: string;
  url: string;
}

function rank(s: Severity): number {
  const idx = SEVERITY_ORDER.indexOf(s);
  return idx < 0 ? 0 : idx;
}

function findWorkspaceRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    if (existsSync(resolve(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

const ROOT = findWorkspaceRoot();
const ALLOWLIST_PATH = resolve(ROOT, "security/audit-allowlist.json");

function runAudit(): Advisory[] {
  const res = spawnSync("pnpm", ["audit", "--json"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const out = res.stdout || "";
  const start = out.indexOf("{");
  if (start < 0) {
    console.error(
      "[security-gate] could not run `pnpm audit`:\n" + (res.stderr || ""),
    );
    process.exit(2);
  }
  let parsed: { advisories?: Record<string, unknown> };
  try {
    parsed = JSON.parse(out.slice(start));
  } catch (e) {
    console.error(
      "[security-gate] failed to parse `pnpm audit --json` output:",
      (e as Error).message,
    );
    process.exit(2);
  }
  const advisories = parsed.advisories || {};
  const seen = new Set<string>();
  const list: Advisory[] = [];
  for (const raw of Object.values(advisories)) {
    const a = raw as Record<string, unknown>;
    const id = String(
      a.github_advisory_id || a.url || a.id || a.npm_advisory_id || "",
    );
    if (!id) continue;
    const severity = (a.severity as Severity) || "info";
    const pkg = String(a.module_name || "unknown");
    const key = `${id}::${pkg}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({
      id,
      package: pkg,
      severity,
      title: String(a.title || ""),
      url: String(a.url || ""),
    });
  }
  return list;
}

function thresholdFromEnv(fallback: Severity): Severity {
  const env = (process.env.SECURITY_AUDIT_LEVEL || "").toLowerCase();
  if (SEVERITY_ORDER.includes(env as Severity)) return env as Severity;
  return fallback;
}

function loadAllowlist(): Allowlist {
  if (!existsSync(ALLOWLIST_PATH)) {
    return {
      note:
        "Time-boxed baseline of dependency advisories known at baseline time. " +
        "Tracked debt, NOT a safety determination. Regenerate with `pnpm run security:audit:baseline`.",
      threshold: "high",
      waivers: [],
    };
  }
  return JSON.parse(readFileSync(ALLOWLIST_PATH, "utf8")) as Allowlist;
}

function isExpired(w: Waiver, now: Date): boolean {
  const exp = new Date(w.expires);
  return Number.isNaN(exp.getTime()) || exp.getTime() < now.getTime();
}

function updateBaseline(): void {
  const existing = loadAllowlist();
  const threshold = thresholdFromEnv(existing.threshold || "high");
  const advisories = runAudit().filter((a) => rank(a.severity) >= rank(threshold));
  const byId = new Map(existing.waivers.map((w) => [`${w.id}::${w.package}`, w]));
  const now = new Date();
  const expires = new Date(now);
  expires.setUTCDate(expires.getUTCDate() + BASELINE_WINDOW_DAYS);
  const addedAt = now.toISOString().slice(0, 10);
  const expiresAt = expires.toISOString().slice(0, 10);

  // Running --update-baseline IS the review action: it stamps reviewedAt=today and
  // refreshes the expiry window, so a re-reviewed advisory is no longer expired.
  // addedAt (first-seen) is preserved; a custom reason (if hand-edited) is preserved.
  const waivers: Waiver[] = advisories
    .map((a) => {
      const prior = byId.get(`${a.id}::${a.package}`);
      return {
        id: a.id,
        package: a.package,
        severity: a.severity,
        reason:
          prior?.reason ||
          `Pre-existing dependency advisory present at baseline (${addedAt}). ` +
            `Tracked for remediation or formal risk acceptance. Not a safety determination.`,
        addedAt: prior?.addedAt || addedAt,
        reviewedAt: addedAt,
        expires: expiresAt,
      };
    })
    .sort((a, b) => rank(b.severity) - rank(a.severity) || a.id.localeCompare(b.id));

  const next: Allowlist = {
    note: existing.note,
    threshold,
    waivers,
  };
  mkdirSync(dirname(ALLOWLIST_PATH), { recursive: true });
  writeFileSync(ALLOWLIST_PATH, JSON.stringify(next, null, 2) + "\n");
  console.log(
    `[security-gate] baseline updated: ${waivers.length} advisor${waivers.length === 1 ? "y" : "ies"} at/above "${threshold}" → ${ALLOWLIST_PATH}`,
  );
}

function gate(): void {
  const allowlist = loadAllowlist();
  const threshold = thresholdFromEnv(allowlist.threshold || "high");
  const now = new Date();
  const advisories = runAudit();
  const relevant = advisories.filter((a) => rank(a.severity) >= rank(threshold));

  const waiverByKey = new Map(
    allowlist.waivers.map((w) => [`${w.id}::${w.package}`, w]),
  );

  const newViolations: Advisory[] = [];
  const expiredViolations: { adv: Advisory; waiver: Waiver }[] = [];

  for (const a of relevant) {
    const w = waiverByKey.get(`${a.id}::${a.package}`);
    if (!w) {
      newViolations.push(a);
    } else if (isExpired(w, now)) {
      expiredViolations.push({ adv: a, waiver: w });
    }
  }

  const presentKeys = new Set(relevant.map((a) => `${a.id}::${a.package}`));
  const staleWaivers = allowlist.waivers.filter(
    (w) => !presentKeys.has(`${w.id}::${w.package}`),
  );

  console.log("Dependency-advisory gate (`pnpm audit`)");
  console.log(`  threshold:           ${threshold} (fails on this severity and above)`);
  console.log(`  advisories at/above: ${relevant.length}`);
  console.log(`  baselined (waived):  ${relevant.length - newViolations.length - expiredViolations.length}`);
  console.log(`  NEW (unwaived):      ${newViolations.length}`);
  console.log(`  expired waivers hit: ${expiredViolations.length}`);
  console.log(`  stale baseline rows: ${staleWaivers.length}`);

  if (staleWaivers.length > 0) {
    console.log(
      "\nNote: these baselined advisories no longer appear — prune with `pnpm run security:audit:baseline`:",
    );
    for (const w of staleWaivers) console.log(`  - ${w.id} (${w.package})`);
  }

  if (newViolations.length > 0) {
    console.error("\nNEW dependency advisories (not in baseline):");
    for (const a of newViolations) {
      console.error(`  - [${a.severity}] ${a.package} — ${a.title}`);
      console.error(`    ${a.url}`);
    }
  }

  if (expiredViolations.length > 0) {
    console.error("\nExpired baseline waivers (advisory still present — re-review required):");
    for (const { adv, waiver } of expiredViolations) {
      console.error(
        `  - [${adv.severity}] ${adv.package} — ${adv.id} (expired ${waiver.expires})`,
      );
    }
  }

  if (newViolations.length > 0 || expiredViolations.length > 0) {
    console.error(
      "\nGate FAILED. Remediate the dependency, or add a time-boxed, justified waiver via `pnpm run security:audit:baseline` after review.",
    );
    process.exit(1);
  }

  console.log("\nGate PASSED — no new, un-triaged advisories at/above threshold.");
}

const mode = process.argv.includes("--update-baseline") ? "baseline" : "gate";
if (mode === "baseline") updateBaseline();
else gate();
