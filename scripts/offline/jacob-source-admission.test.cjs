"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { checkAdmission, assertAdminBypassDisabled, REPOSITORY, WORKFLOW, ENVIRONMENT, SOURCE_FILES } = require("./jacob-source-admission.cjs");
const commit = "a".repeat(40);

function fixture() {
  const files = Object.fromEntries(SOURCE_FILES.map(file => [file, Buffer.from(file.endsWith("/jacob-release.json")
    ? JSON.stringify({ schema: "gp.jacob.release.v1", desktopDelivery: { version: "1.1.0" }, qualification: "candidate" })
    : `SYNTHETIC:${file}`)]));
  const api = {
    "/branches/master": { protected: true, commit: { sha: commit } },
    [`/commits/${commit}/check-runs?filter=latest&per_page=100`]: { total_count: 1, check_runs: [{
      name: "source-check", app: { id: 15368 }, head_sha: commit, status: "completed", conclusion: "success",
    }] },
    [`/environments/${ENVIRONMENT}`]: { name: ENVIRONMENT, can_admins_bypass: false,
      protection_rules: [{ type: "required_reviewers", prevent_self_review: true,
        reviewers: [{ type: "User", reviewer: { id: 1 } }] }],
      deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } },
    [`/environments/${ENVIRONMENT}/deployment-branch-policies`]: {
      total_count: 1, branch_policies: [{ name: "master", type: "branch" }],
    },
  };
  const graph = { repository: { nameWithOwner: REPOSITORY, ref: {
    target: { oid: commit },
    branchProtectionRule: { isAdminEnforced: true, requiresStatusChecks: true,
      requiresStrictStatusChecks: true,
      requiredStatusChecks: [{ context: "source-check", app: { databaseId: 15368 } }] },
  } } };
  for (const [file, bytes] of Object.entries(files))
    api[`/contents/${file}?ref=${commit}`] = { type: "file", encoding: "base64", size: bytes.length, content: bytes.toString("base64") };
  const calls = [];
  const input = { eventName: "workflow_dispatch", repository: REPOSITORY, ref: "refs/heads/master",
    sourceCommit: commit, workflowCommit: commit, approvedCommit: commit,
    workflowRef: `${REPOSITORY}/${WORKFLOW}@refs/heads/master`, approveNetwork: true,
    readLocal: file => files[file],
    graphql: async (query, variables) => {
      calls.push("GRAPHQL read master protection");
      assert.match(query, /^query JacobMasterProtection/);
      assert.doesNotMatch(query, /mutation/);
      assert.match(query, /ref\(qualifiedName: "refs\/heads\/master"\)/);
      assert.deepEqual(variables, { owner: REPOSITORY.split("/")[0], name: REPOSITORY.split("/")[1] });
      return graph;
    },
    request: async route => {
      calls.push(route);
      assert.ok(route.startsWith(`GET /repos/${REPOSITORY}/`), "Only canonical read-only API calls are allowed");
      const endpoint = route.slice(`GET /repos/${REPOSITORY}`.length);
      if (!Object.hasOwn(api, endpoint)) throw Error("HTTP 404");
      return { data: api[endpoint] };
    } };
  return { input, api, files, calls, graph, protection: graph.repository.ref.branchProtectionRule,
    environment: api[`/environments/${ENVIRONMENT}`],
    policies: api[`/environments/${ENVIRONMENT}/deployment-branch-policies`],
    checks: api[`/commits/${commit}/check-runs?filter=latest&per_page=100`] };
}

test("exact independently pinned, protected, retrievable source emits only bounded source evidence", async () => {
  // Synthetic complete configuration using the observed REST response shape,
  // not live approval of the actual signing environment or application source.
  const f = fixture(), result = await checkAdmission(f.input);
  assert.equal(result.status, "SOURCE_ADMITTED_NOT_NATIVE_QUALIFIED");
  assert.equal(result.releaseReady, false);
  assert.equal(result.nativeSignatures, "NOT_OBSERVED");
  assert.deepEqual(Object.keys(result.fingerprints), SOURCE_FILES);
  assert.ok(Object.values(result.fingerprints).every(value => /^[a-f0-9]{64}$/.test(value)));
  assert.doesNotMatch(JSON.stringify(result), /reviewer|token|secret/);
});

test("missing read-back policy stays blocked even when other environment evidence is complete", async () => {
  const f = fixture();
  delete f.environment.can_admins_bypass;
  await assert.rejects(checkAdmission(f.input), {
    message: "SOURCE_NOT_ADMITTED:ADMIN_BYPASS_POLICY_NOT_OBSERVABLE",
  });
});

test("sanitized live REST response exposes enabled bypass and the shared predicate refuses it", () => {
  const sample = require("./fixtures/github-environment-preview.json");
  assert.equal(sample.environment.name, "Preview");
  assert.equal(sample.environment.can_admins_bypass, true);
  assert.equal(sample.sourceAdmitted, false);
  assert.equal(sample.nativeOperations, 0);
  assert.throws(() => assertAdminBypassDisabled(sample.environment), {
    message: "SOURCE_NOT_ADMITTED:ADMIN_BYPASS_NOT_DISABLED",
  });
});

test("explicit false satisfies only the bypass predicate, not source admission", () => {
  // Synthetic disabled configuration; no actual environment was modified.
  assert.equal(assertAdminBypassDisabled(JSON.parse('{"can_admins_bypass":false}')), undefined);
});

test("unreadable source protection propagates denial without a weaker fallback", async () => {
  const f = fixture();
  f.input.graphql = async () => { throw Error("HTTP 403"); };
  await assert.rejects(checkAdmission(f.input), /HTTP 403/);
  assert.deepEqual(f.calls, [`GET /repos/${REPOSITORY}/branches/master`]);
});

for (const [name, value] of Object.entries({
  "absent response": undefined,
  "missing field": {},
  "string false": { can_admins_bypass: "false" },
  "numeric zero": { can_admins_bypass: 0 },
  "null field": { can_admins_bypass: null },
  "wrong field name": { canAdminsBypass: false },
})) test(`bypass read-back refuses ${name} rather than assuming disabled`, () => {
  assert.throws(() => assertAdminBypassDisabled(value), {
    message: "SOURCE_NOT_ADMITTED:ADMIN_BYPASS_POLICY_NOT_OBSERVABLE",
  });
});

for (const [name, change] of Object.entries({
  "pull-request events": f => { f.input.eventName = "pull_request"; },
  "missing network approval": f => { f.input.approveNetwork = false; },
  "string network approval": f => { f.input.approveNetwork = "true"; },
  "production repository substitution": f => { f.input.repository = "cybersimcoder/guardian-posse-hub-nucleus-production"; },
  "review branch": f => { f.input.ref = "refs/heads/review/candidate"; },
  "tag named master": f => { f.input.ref = "refs/tags/master"; },
  "workflow from another ref": f => { f.input.workflowRef = `${REPOSITORY}/${WORKFLOW}@refs/heads/review/candidate`; },
  "short commit": f => { f.input.sourceCommit = commit.slice(0, 7); },
  "shell injection": f => { f.input.sourceCommit = "$(touch /tmp/not-executed)"; },
  "missing independent source pin": f => { f.input.approvedCommit = ""; },
  "unadmitted valid commit": f => { f.input.approvedCommit = "b".repeat(40); },
  "different workflow commit": f => { f.input.workflowCommit = "b".repeat(40); },
  "missing source-protection reader": f => { delete f.input.graphql; },
})) test(`refuses ${name} before any API call`, async () => {
  const f = fixture(); change(f);
  await assert.rejects(checkAdmission(f.input), /SOURCE_NOT_ADMITTED/);
  assert.deepEqual(f.calls, []);
});

for (const [name, change] of Object.entries({
  "unprotected master": f => { f.api["/branches/master"].protected = false; },
  "master advanced after approval": f => { f.api["/branches/master"].commit.sha = "b".repeat(40); },
  "redirected GraphQL repository": f => { f.graph.repository.nameWithOwner = "different/owner"; },
  "GraphQL master advanced": f => { f.graph.repository.ref.target.oid = "b".repeat(40); },
  "missing GraphQL protection": f => { f.graph.repository.ref.branchProtectionRule = null; },
  "admin source-check bypass": f => { f.protection.isAdminEnforced = false; },
  "disabled source checks with retained contexts": f => { f.protection.requiresStatusChecks = false; },
  "non-strict source checks": f => { f.protection.requiresStrictStatusChecks = false; },
  "missing source checks": f => { f.protection.requiredStatusChecks = []; },
  "unbound source-check application": f => { f.protection.requiredStatusChecks[0].app = null; },
  "invalid source-check application": f => { f.protection.requiredStatusChecks[0].app.databaseId = 0; },
  "failed source check": f => { f.checks.check_runs[0].conclusion = "failure"; },
  "pending source check": f => { f.checks.check_runs[0].status = "in_progress"; },
  "skipped source check": f => { f.checks.check_runs[0].conclusion = "skipped"; },
  "check on old head": f => { f.checks.check_runs[0].head_sha = "b".repeat(40); },
  "spoofed check name": f => { f.checks.check_runs[0].app.id = 2; },
  "truncated checks": f => { f.checks.total_count = 101; },
  "missing signing environment": f => { delete f.api[`/environments/${ENVIRONMENT}`]; },
  "empty required reviewers": f => { f.environment.protection_rules[0].reviewers = []; },
  "self review": f => { f.environment.protection_rules[0].prevent_self_review = false; },
  "admin signing bypass": f => { f.environment.can_admins_bypass = true; },
  "unverifiable signing bypass policy": f => { delete f.environment.can_admins_bypass; },
  "unbound reviewer": f => { f.environment.protection_rules[0].reviewers[0].reviewer = {}; },
  "unrestricted deployment refs": f => { f.environment.deployment_branch_policy = null; },
  "all protected branches": f => { f.environment.deployment_branch_policy.protected_branches = true; },
  "wildcard refs": f => { f.policies.branch_policies[0].name = "*"; },
  "tag master deployment": f => { f.policies.branch_policies[0].type = "tag"; },
  "additional ref": f => { f.policies.total_count = 2; },
  "missing release contract": f => { delete f.api[`/contents/lib/verigate-contract/src/jacob-release.json?ref=${commit}`]; },
  "truncated remote file": f => { f.api[`/contents/${WORKFLOW}?ref=${commit}`].content = ""; },
  "workflow byte drift": f => { f.input.readLocal = () => Buffer.from("CHANGED"); },
  "wrong product contract": f => {
    const file = "lib/verigate-contract/src/jacob-release.json", bytes = Buffer.from("{}");
    f.files[file] = bytes;
    f.api[`/contents/${file}?ref=${commit}`] = { type: "file", encoding: "base64", size: bytes.length, content: bytes.toString("base64") };
  },
})) test(`refuses ${name} without signing or mutation`, async () => {
  const f = fixture(); change(f);
  await assert.rejects(checkAdmission(f.input), /SOURCE_NOT_ADMITTED|HTTP 404/);
});

test("native jobs depend on hosted admission; the preflight never uses a signing runner or environment", () => {
  const workflow = fs.readFileSync(path.join(__dirname, "../../.github/workflows/release-jacob-desktop.yml"), "utf8");
  const preflight = workflow.split("  source-admission:")[1]?.split("\n  mac:")[0];
  assert.ok(preflight);
  assert.match(preflight, /runs-on: ubuntu-latest/);
  assert.doesNotMatch(preflight, /environment:|self-hosted|id-token: write/);
  assert.match(preflight, /APPROVED_SOURCE_COMMIT: \$\{\{ vars.JACOB_RELEASE_SOURCE_COMMIT \}\}/);
  assert.match(preflight, /checks: read/);
  assert.match(preflight, /graphql: github\.graphql\.bind\(github\)/);
  for (const job of ["mac", "windows"]) {
    const body = workflow.split(`\n  ${job}:`)[1]?.split(/\n  [a-z][a-z-]*:/)[0];
    assert.match(body, /needs: source-admission/);
    assert.match(body, /environment: jacob-native-signing/);
  }
});

test("capability probe uses only hosted read permissions and does not dispatch or sign", () => {
  const workflow = fs.readFileSync(path.join(__dirname, "../../.github/workflows/jacob-source-admission-tests.yml"), "utf8");
  assert.match(workflow, /contents: read/);
  assert.match(workflow, /actions: read/);
  assert.match(workflow, /checks: read/);
  assert.match(workflow, /readMasterProtection/);
  assert.doesNotMatch(workflow, /: write|self-hosted|environment:|createWorkflowDispatch|workflow-dispatch/);
});
