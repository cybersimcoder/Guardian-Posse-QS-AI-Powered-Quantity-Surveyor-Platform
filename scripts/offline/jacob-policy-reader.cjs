/** Restricted policy-reader preparation. Never installs an App or admits source. */
"use strict";
const { createHash } = require("node:crypto");
const { REPOSITORY, assertAdminBypassDisabled } = require("./jacob-source-admission.cjs");

const READER_ENVIRONMENT = "jacob-source-policy-reader";
const READER_WORKFLOW = ".github/workflows/verify-jacob-policy-reader.yml";
const POLICY_PATH = `/repos/${REPOSITORY}/branches/master/protection`;
const POLICY_ROUTE = `GET ${POLICY_PATH}`;
const API = "https://api.github.com";
const fail = reason => { throw Error(`POLICY_READER_NOT_READY:${reason}`); };
const exactCommit = value => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);

function validateReaderContext({ eventName, repository, ref, workflowRef,
  workflowCommit, checkoutCommit, reviewedCommit, requestedCommit, approveRead, clientId }) {
  if (eventName !== "workflow_dispatch" || approveRead !== true) fail("EXPLICIT_READ_APPROVAL_REQUIRED");
  if (repository !== REPOSITORY || ref !== "refs/heads/master" ||
      workflowRef !== `${REPOSITORY}/${READER_WORKFLOW}@refs/heads/master`) fail("CANONICAL_MASTER_WORKFLOW_REQUIRED");
  if (!exactCommit(reviewedCommit) || reviewedCommit !== requestedCommit ||
      reviewedCommit !== workflowCommit || reviewedCommit !== checkoutCommit) fail("INDEPENDENT_REVIEWED_TOOL_PIN_REQUIRED");
  if (typeof clientId !== "string" || !/^[A-Za-z0-9._-]{1,128}$/.test(clientId)) fail("APP_CLIENT_ID_REQUIRED");
}

async function verifyReaderEnvironment({ request }) {
  const prefix = `/repos/${REPOSITORY}/environments/${READER_ENVIRONMENT}`;
  const { data: environment } = await request(`GET ${prefix}`);
  const rules = Array.isArray(environment?.protection_rules)
    ? environment.protection_rules.filter(rule => rule?.type === "required_reviewers") : undefined;
  if (environment?.name !== READER_ENVIRONMENT || rules?.length !== 1 ||
      rules[0].prevent_self_review !== true || !Array.isArray(rules[0].reviewers) ||
      !rules[0].reviewers.length || rules[0].reviewers.some(row =>
        !["User", "Team"].includes(row?.type) || !Number.isInteger(row.reviewer?.id) ||
        row.reviewer.id <= 0)) fail("INDEPENDENT_ENVIRONMENT_REVIEW_REQUIRED");
  assertAdminBypassDisabled(environment);
  if (environment.deployment_branch_policy?.protected_branches !== false ||
      environment.deployment_branch_policy.custom_branch_policies !== true) fail("MASTER_ONLY_ENVIRONMENT_REQUIRED");
  const { data: policies } = await request(`GET ${prefix}/deployment-branch-policies`);
  if (policies?.total_count !== 1 || !Array.isArray(policies.branch_policies) ||
      policies.branch_policies.length !== 1 || policies.branch_policies[0]?.name !== "master" ||
      policies.branch_policies[0].type !== "branch") fail("MASTER_ONLY_ENVIRONMENT_REQUIRED");
}

async function createPolicyRequest({ token, fetchImpl = globalThis.fetch }) {
  if (typeof token !== "string" || !token || token.length > 4096 ||
      /[\r\n]/.test(token) || typeof fetchImpl !== "function") fail("INSTALLATION_TOKEN_REQUIRED");
  const get = async path => {
    let response;
    try {
      response = await fetchImpl(`${API}${path}`, {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "Jacob-source-policy-reader" },
      });
    } catch {
      // Never expose request headers, credentials or raw transport exceptions.
      fail("READ_UNAVAILABLE");
    }
    if (response?.status !== 200) fail(`HTTP_${Number.isInteger(response?.status) ? response.status : "UNAVAILABLE"}`);
    try { return await response.json(); } catch { fail("INVALID_JSON"); }
  };
  // This endpoint requires an installation token. Never accept a PAT as a
  // replacement or infer the scope from the selected repository input alone.
  const repositories = await get("/installation/repositories?per_page=100");
  if (repositories?.total_count !== 1 || !Array.isArray(repositories.repositories) ||
      repositories.repositories.length !== 1 || repositories.repositories[0]?.full_name !== REPOSITORY ||
      repositories.repositories[0].private !== true) fail("SINGLE_PRIVATE_CANONICAL_REPOSITORY_REQUIRED");
  return async route => {
    if (route !== POLICY_ROUTE) fail("ENDPOINT_NOT_ALLOWED");
    return { data: await get(POLICY_PATH) };
  };
}

async function runPolicyReaderProbe({ request, token, expectedCommit, fetchImpl }) {
  if (!exactCommit(expectedCommit)) fail("REVIEWED_TOOL_COMMIT_REQUIRED");
  const branchRoute = `GET /repos/${REPOSITORY}/branches/master`;
  const assertHead = branch => {
    if (branch?.name !== "master" || branch.protected !== true ||
        branch.commit?.sha !== expectedCommit) fail("PROTECTED_CURRENT_MASTER_REQUIRED");
  };
  assertHead((await request(branchRoute)).data);
  const policyRequest = await createPolicyRequest({ token, fetchImpl });
  const { data: protection } = await policyRequest(POLICY_ROUTE);
  const checks = protection?.required_status_checks;
  if (protection?.url !== `${API}${POLICY_PATH}` ||
      protection.enforce_admins?.enabled !== true || checks?.strict !== true ||
      !Array.isArray(checks.checks) || !checks.checks.length ||
      checks.checks.some(check => typeof check?.context !== "string" ||
        !check.context.trim() || !Number.isInteger(check.app_id) || check.app_id <= 0)) fail("COMPLETE_ENFORCED_SOURCE_POLICY_REQUIRED");
  assertHead((await request(branchRoute)).data);
  return {
    schema: "gp.jacob.policy-reader-probe.v1",
    status: "READ_ACCESS_VERIFIED_NOT_SOURCE_ADMISSION",
    repository: REPOSITORY,
    inspectedToolCommit: expectedCommit,
    requiredCheckCount: checks.checks.length,
    tokenRepositoryCount: 1,
    policyResponseSha256: createHash("sha256").update(JSON.stringify(protection)).digest("hex"),
    digestKind: "UNSIGNED_RESPONSE_CHECKSUM",
    sourceAdmitted: false,
    nativeSignatures: "NOT_OBSERVED",
    targetAcceptance: "NOT_OBSERVED",
    releaseReady: false,
  };
}

module.exports = { validateReaderContext, verifyReaderEnvironment, createPolicyRequest,
  runPolicyReaderProbe, READER_ENVIRONMENT, READER_WORKFLOW, POLICY_ROUTE };
