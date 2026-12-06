"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { REPOSITORY } = require("./jacob-source-admission.cjs");
const { validateReaderContext, verifyReaderEnvironment, createPolicyRequest,
  runPolicyReaderProbe, READER_ENVIRONMENT, READER_WORKFLOW, POLICY_ROUTE } = require("./jacob-policy-reader.cjs");

const commit = "a".repeat(40);
const token = "synthetic-installation-token-not-a-credential";
function context() {
  return { eventName: "workflow_dispatch", repository: REPOSITORY, ref: "refs/heads/master",
    workflowRef: `${REPOSITORY}/${READER_WORKFLOW}@refs/heads/master`,
    workflowCommit: commit, checkoutCommit: commit, reviewedCommit: commit, requestedCommit: commit,
    approveRead: true, clientId: "Iv1.synthetic-client-id" };
}
function fixture() {
  const environment = { name: READER_ENVIRONMENT, can_admins_bypass: false,
    protection_rules: [{ type: "required_reviewers", prevent_self_review: true,
      reviewers: [{ type: "User", reviewer: { id: 1 } }] }],
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
  const policies = { total_count: 1, branch_policies: [{ name: "master", type: "branch" }] };
  const branch = { name: "master", protected: true, commit: { sha: commit } };
  const repositories = { total_count: 1, repositories: [{ full_name: REPOSITORY, private: true }] };
  const protection = { url: `https://api.github.com${POLICY_ROUTE.slice(4)}`,
    enforce_admins: { enabled: true },
    required_status_checks: { strict: true, checks: [{ context: "source-check", app_id: 15368 }] } };
  const calls = [];
  const input = { token, expectedCommit: commit,
    request: async route => {
      calls.push(route);
      const prefix = `GET /repos/${REPOSITORY}/`;
      assert.ok(route.startsWith(prefix), "Normal-token calls stay canonical and read-only");
      if (route === `${prefix}branches/master`) return { data: structuredClone(branch) };
      if (route === `${prefix}environments/${READER_ENVIRONMENT}`) return { data: environment };
      if (route === `${prefix}environments/${READER_ENVIRONMENT}/deployment-branch-policies`) return { data: policies };
      throw Error("Unexpected normal-token endpoint");
    },
    fetchImpl: async (url, options) => {
      calls.push(url);
      assert.equal(options.method, "GET");
      assert.equal(options.redirect, "error");
      assert.equal(options.headers.Authorization, `Bearer ${token}`);
      assert.equal(options.headers["User-Agent"], "Jacob-source-policy-reader");
      assert.ok(options.signal instanceof AbortSignal);
      if (url === "https://api.github.com/installation/repositories?per_page=100")
        return { status: 200, json: async () => repositories };
      if (url === `https://api.github.com${POLICY_ROUTE.slice(4)}`)
        return { status: 200, json: async () => protection };
      throw Error("Unexpected App-token endpoint");
    },
  };
  return { input, environment, policies, branch, repositories, protection, calls };
}

test("reviewed diagnostic context is distinct from source admission and signing", () => {
  assert.equal(validateReaderContext(context()), undefined);
});
for (const [name, change] of Object.entries({
  "PR event": v => { v.eventName = "pull_request"; },
  "missing read approval": v => { v.approveRead = false; },
  "string approval": v => { v.approveRead = "true"; },
  "another repository": v => { v.repository = "different/owner"; },
  "review branch": v => { v.ref = "refs/heads/review/candidate"; },
  "master tag": v => { v.ref = "refs/tags/master"; },
  "workflow from a review branch": v => { v.workflowRef = `${REPOSITORY}/${READER_WORKFLOW}@refs/heads/review/candidate`; },
  "missing independent tool pin": v => { v.reviewedCommit = ""; },
  "short tool pin": v => { v.reviewedCommit = "a".repeat(7); },
  "unreviewed workflow": v => { v.workflowCommit = "b".repeat(40); },
  "different checked-out code": v => { v.checkoutCommit = "b".repeat(40); },
  "different requested commit": v => { v.requestedCommit = "b".repeat(40); },
  "missing public Client ID": v => { v.clientId = ""; },
})) test(`context refuses ${name} without any credential or API access`, () => {
  const value = context(); change(value);
  assert.throws(() => validateReaderContext(value), /POLICY_READER_NOT_READY:/);
});

test("key-storage preflight requires actual independent master-only protection", async () => {
  const f = fixture();
  await verifyReaderEnvironment({ request: f.input.request });
  assert.equal(f.calls.length, 2);
  assert.ok(f.calls.every(v => v.startsWith("GET ")));
});
for (const [name, change] of Object.entries({
  "another environment": f => { f.environment.name = "Preview"; },
  "no reviewers": f => { f.environment.protection_rules[0].reviewers = []; },
  "self-review": f => { f.environment.protection_rules[0].prevent_self_review = false; },
  "invalid reviewer identity": f => { f.environment.protection_rules[0].reviewers[0].reviewer.id = 0; },
  "enabled admin bypass": f => { f.environment.can_admins_bypass = true; },
  "missing admin bypass": f => { delete f.environment.can_admins_bypass; },
  "string false bypass": f => { f.environment.can_admins_bypass = "false"; },
  "all protected refs": f => { f.environment.deployment_branch_policy.protected_branches = true; },
  "wildcard ref": f => { f.policies.branch_policies[0].name = "*"; },
  "master tag policy": f => { f.policies.branch_policies[0].type = "tag"; },
  "additional allowed branch": f => { f.policies.total_count = 2; },
})) test(`key-storage preflight refuses ${name}`, async () => {
  const f = fixture(); change(f);
  await assert.rejects(verifyReaderEnvironment({ request: f.input.request }), /NOT_READY|NOT_ADMITTED/);
});
test("unreadable key-storage policy does not fall back to an empty environment", async () => {
  await assert.rejects(verifyReaderEnvironment({ request: async () => { throw Error("HTTP 403"); } }), /HTTP 403/);
});

test("restricted App adapter allows only the canonical policy GET", async () => {
  const f = fixture(), request = await createPolicyRequest(f.input);
  for (const route of ["POST /anything", "DELETE /anything",
    `GET /repos/${REPOSITORY}/contents/private`, "GET https://example.com",
    `${POLICY_ROUTE}?redirect=elsewhere`]) {
    await assert.rejects(request(route), /ENDPOINT_NOT_ALLOWED/);
  }
  assert.equal(f.calls.length, 1, "No prohibited request reached the network");
  assert.equal((await request(POLICY_ROUTE)).data, f.protection);
});
for (const [name, change] of Object.entries({
  "multiple repositories": f => { f.repositories.total_count = 2; },
  "truncated listing": f => { f.repositories.repositories = []; },
  "different repository": f => { f.repositories.repositories[0].full_name = "different/owner"; },
  "public source substitution": f => { f.repositories.repositories[0].private = false; },
})) test(`App scope refuses ${name}`, async () => {
  const f = fixture(); change(f);
  await assert.rejects(createPolicyRequest(f.input), /SINGLE_PRIVATE_CANONICAL_REPOSITORY_REQUIRED/);
  assert.equal(f.calls.length, 1);
});
for (const status of [301, 401, 403, 404, 500]) test(`App read refuses HTTP ${status} without printing response bodies`, async () => {
  await assert.rejects(createPolicyRequest({ token,
    fetchImpl: async () => ({ status, json: async () => { throw Error(token); } }),
  }), new RegExp(`HTTP_${status}$`));
});
test("transport and JSON failures never disclose the token through error text", async () => {
  for (const fetchImpl of [async () => { throw Error(token); },
    async () => ({ status: 200, json: async () => { throw Error(token); } })]) {
    await assert.rejects(createPolicyRequest({ token, fetchImpl }), error =>
      /^POLICY_READER_NOT_READY:/.test(error.message) && !error.message.includes(token));
  }
});
test("missing token refuses before network access", async () => {
  await assert.rejects(createPolicyRequest({ token: "", fetchImpl: () => assert.fail("No request allowed") }),
    /INSTALLATION_TOKEN_REQUIRED/);
});

test("synthetic successful reader emits bounded unsigned diagnostics, never source admission", async () => {
  const f = fixture(), result = await runPolicyReaderProbe(f.input);
  assert.equal(result.status, "READ_ACCESS_VERIFIED_NOT_SOURCE_ADMISSION");
  assert.equal(result.sourceAdmitted, false);
  assert.equal(result.releaseReady, false);
  assert.equal(result.nativeSignatures, "NOT_OBSERVED");
  assert.equal(result.requiredCheckCount, 1);
  assert.match(result.policyResponseSha256, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(token));
  assert.equal(f.calls.length, 4);
});
for (const [name, change] of Object.entries({
  "unprotected master": f => { f.branch.protected = false; },
  "different master": f => { f.branch.commit.sha = "b".repeat(40); },
  "redirected policy URL": f => { f.protection.url = "https://example.com/protection"; },
  "admin exemption": f => { f.protection.enforce_admins.enabled = false; },
  "non-strict checks": f => { f.protection.required_status_checks.strict = false; },
  "no required checks": f => { f.protection.required_status_checks.checks = []; },
  "unbound check application": f => { f.protection.required_status_checks.checks[0].app_id = null; },
})) test(`diagnostic refuses ${name}`, async () => {
  const f = fixture(); change(f);
  await assert.rejects(runPolicyReaderProbe(f.input), /POLICY_READER_NOT_READY:/);
});
test("master advancing during inspection refuses", async () => {
  const f = fixture(), fetchImpl = f.input.fetchImpl;
  f.input.fetchImpl = async (...args) => {
    const value = await fetchImpl(...args);
    if (args[0].endsWith("/protection")) f.branch.commit.sha = "b".repeat(40);
    return value;
  };
  await assert.rejects(runPolicyReaderProbe(f.input), /PROTECTED_CURRENT_MASTER_REQUIRED/);
});
test("invalid commit refuses before either token is used", async () => {
  const f = fixture(); f.input.expectedCommit = "bad";
  await assert.rejects(runPolicyReaderProbe(f.input), /REVIEWED_TOOL_COMMIT_REQUIRED/);
  assert.deepEqual(f.calls, []);
});
test("prepared workflow is manual-only, protected and cannot sign or admit source", () => {
  const workflow = fs.readFileSync(path.join(__dirname, "../../.github/workflows/verify-jacob-policy-reader.yml"), "utf8");
  const preflight = workflow.split("  reader-context:")[1].split("\n  inspect-policy:")[0];
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /\n  (pull_request|pull_request_target|push|schedule):|self-hosted|id-token: write|jacob-native-signing|checkAdmission\(/);
  assert.doesNotMatch(preflight, /secrets\.|environment:|create-github-app-token@/);
  assert.match(preflight, /validateReaderContext/);
  assert.match(preflight, /verifyReaderEnvironment/);
  assert.match(workflow, /needs: reader-context/);
  assert.match(workflow, /checkoutCommit !== process\.env\.REVIEWED_COMMIT/);
  assert.match(workflow, /ref: \$\{\{ github\.workflow_sha \}\}/);
  assert.ok(workflow.indexOf("Recheck reviewed code") < workflow.indexOf("id: policy-token"));
  assert.match(workflow, /environment: jacob-source-policy-reader/);
  assert.match(workflow, /create-github-app-token@[a-f0-9]{40}/);
  for (const match of workflow.matchAll(/uses: actions\/[^@\s]+@([^\s]+)/g))
    assert.match(match[1], /^[a-f0-9]{40}$/, "Credential workflow actions must have immutable pins");
  assert.match(workflow, /permission-administration: read/);
  assert.match(workflow, /skip-token-revoke: false/);
  assert.doesNotMatch(workflow, /permission-\S+: write|GITHUB_PAT|ADMIN_KEY|APPLE_|AZURE_/);
});
