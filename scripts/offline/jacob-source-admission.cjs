/** Read-only GitHub admission gate. Never dispatches, signs or changes settings. */
"use strict";
const { createHash } = require("node:crypto");

const REPOSITORY = "cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform";
const WORKFLOW = ".github/workflows/release-jacob-desktop.yml";
const ENVIRONMENT = "jacob-native-signing";
const SOURCE_FILES = [
  WORKFLOW,
  "lib/verigate-contract/src/jacob-release.json",
  "scripts/offline/core-release/build_mac_hub_app.py",
  "scripts/offline/core-release/finalize_jacob_mac.py",
  "scripts/offline/core-release/build_windows_jacob.py",
  "scripts/offline/core-release/APP_ONLY.md",
  "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md",
  "pnpm-lock.yaml",
];
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const refuse = reason => { throw Error(`SOURCE_NOT_ADMITTED:${reason}`); };

function assertAdminBypassDisabled(environment) {
  // The live GitHub REST environment response exposes this field even when
  // the REST reference/schema or GraphQL surface omits it. Require the actual
  // read-back boolean: documentation gaps, missing values and strings are
  // never evidence that bypass is disabled.
  if (!environment || !Object.hasOwn(environment, "can_admins_bypass") ||
      typeof environment.can_admins_bypass !== "boolean") refuse("ADMIN_BYPASS_POLICY_NOT_OBSERVABLE");
  if (environment.can_admins_bypass !== false) refuse("ADMIN_BYPASS_NOT_DISABLED");
}

async function readMasterProtection({ graphql, sourceCommit }) {
  if (typeof graphql !== "function") refuse("READABLE_SOURCE_PROTECTION_REQUIRED");
  // Read the rule attached to this exact ref, without assuming GraphQL grants
  // more access than REST. The ordinary workflow token was denied this field
  // in the source-only CI probe. Keep that denial blocking until a separately
  // approved policy reader exists; never fall back to branch.protected alone.
  const result = await graphql(`query JacobMasterProtection($owner: String!, $name: String!) {
    repository(owner: $owner, name: $name) {
      nameWithOwner
      ref(qualifiedName: "refs/heads/master") {
        target { oid }
        branchProtectionRule {
          isAdminEnforced requiresStatusChecks requiresStrictStatusChecks
          requiredStatusChecks { context app { databaseId } }
        }
      }
    }
  }`, { owner: REPOSITORY.split("/")[0], name: REPOSITORY.split("/")[1] });
  if (result?.repository?.nameWithOwner !== REPOSITORY) refuse("CANONICAL_REPOSITORY_REQUIRED");
  if (result.repository.ref?.target?.oid !== sourceCommit) refuse("PROTECTED_CURRENT_MASTER_REQUIRED");
  return result.repository.ref.branchProtectionRule;
}

async function checkAdmission({ request, graphql, eventName, repository, ref, sourceCommit,
  workflowCommit, workflowRef, approvedCommit, approveNetwork, readLocal }) {
  if (eventName !== "workflow_dispatch" || approveNetwork !== true) refuse("EXPLICIT_DISPATCH_APPROVAL_REQUIRED");
  if (repository !== REPOSITORY) refuse("CANONICAL_REPOSITORY_REQUIRED");
  if (ref !== "refs/heads/master" ||
      workflowRef !== `${REPOSITORY}/${WORKFLOW}@refs/heads/master`) refuse("CANONICAL_MASTER_WORKFLOW_REQUIRED");
  if (!/^[a-f0-9]{40}$/.test(sourceCommit || "") ||
      sourceCommit !== workflowCommit || sourceCommit !== approvedCommit) refuse("EXACT_INDEPENDENT_SOURCE_PIN_REQUIRED");
  if (typeof readLocal !== "function") refuse("CHECKED_OUT_SOURCE_REQUIRED");
  if (typeof graphql !== "function") refuse("READABLE_SOURCE_PROTECTION_REQUIRED");
  const prefix = `/repos/${REPOSITORY}`;
  const get = async endpoint => {
    // Exceptions, including unavailable/unauthorized API reads, propagate:
    // unavailable evidence is never interpreted as an absent restriction.
    const result = await request(`GET ${prefix}${endpoint}`);
    return result.data;
  };
  const branch = await get("/branches/master");
  if (branch.protected !== true || branch.commit?.sha !== sourceCommit) refuse("PROTECTED_CURRENT_MASTER_REQUIRED");
  const protection = await readMasterProtection({ graphql, sourceCommit });
  const required = protection?.requiredStatusChecks;
  if (protection?.isAdminEnforced !== true ||
      protection.requiresStatusChecks !== true ||
      protection.requiresStrictStatusChecks !== true ||
      !Array.isArray(required) || required.length === 0 ||
      required.some(check => !check.context || !Number.isInteger(check.app?.databaseId) ||
        check.app.databaseId <= 0)) refuse("BOUND_REQUIRED_SOURCE_CHECKS_REQUIRED");
  const checks = await get(`/commits/${sourceCommit}/check-runs?filter=latest&per_page=100`);
  if (!Array.isArray(checks.check_runs) || !Number.isInteger(checks.total_count) ||
      checks.total_count > checks.check_runs.length) refuse("COMPLETE_SOURCE_CHECK_EVIDENCE_REQUIRED");
  for (const check of required) {
    const matches = checks.check_runs.filter(run => run.name === check.context && run.app?.id === check.app.databaseId);
    if (matches.length !== 1 || matches[0].head_sha !== sourceCommit ||
        matches[0].status !== "completed" || matches[0].conclusion !== "success") refuse("REQUIRED_SOURCE_CHECK_NOT_SUCCESSFUL");
  }
  const environment = await get(`/environments/${ENVIRONMENT}`);
  const reviewers = environment.protection_rules?.filter(rule => rule.type === "required_reviewers");
  if (environment.name !== ENVIRONMENT ||
      reviewers?.length !== 1 || reviewers[0].prevent_self_review !== true ||
      !Array.isArray(reviewers[0].reviewers) || reviewers[0].reviewers.length === 0 ||
      reviewers[0].reviewers.some(row => !["User", "Team"].includes(row.type) ||
        !Number.isInteger(row.reviewer?.id) || row.reviewer.id <= 0)) refuse("INDEPENDENT_NONBYPASSABLE_REVIEW_REQUIRED");
  assertAdminBypassDisabled(environment);
  const policy = environment.deployment_branch_policy;
  if (policy?.protected_branches !== false || policy.custom_branch_policies !== true) refuse("EXPLICIT_MASTER_ONLY_POLICY_REQUIRED");
  const policies = await get(`/environments/${ENVIRONMENT}/deployment-branch-policies`);
  if (policies.total_count !== 1 || policies.branch_policies?.length !== 1 ||
      policies.branch_policies[0].name !== "master" ||
      policies.branch_policies[0].type !== "branch") refuse("EXPLICIT_MASTER_ONLY_POLICY_REQUIRED");
  const fingerprints = {};
  for (const path of SOURCE_FILES) {
    const content = await get(`/contents/${path}?ref=${sourceCommit}`);
    if (content.type !== "file" || content.encoding !== "base64" || typeof content.content !== "string") refuse("RETRIEVABLE_SOURCE_FILE_REQUIRED");
    const bytes = Buffer.from(content.content, "base64");
    if (!Number.isInteger(content.size) || content.size !== bytes.length ||
        !Buffer.from(readLocal(path)).equals(bytes)) refuse("REMOTE_CHECKOUT_BYTES_DIFFER");
    fingerprints[path] = sha256(bytes);
    if (path.endsWith("/jacob-release.json")) {
      const contract = JSON.parse(bytes.toString("utf8"));
      if (contract.schema !== "gp.jacob.release.v1" ||
          contract.desktopDelivery?.version !== "1.1.0" ||
          contract.qualification !== "candidate") refuse("JACOB_CANDIDATE_CONTRACT_REQUIRED");
    }
  }
  return {
    schema: "gp.jacob.source-admission.v1",
    status: "SOURCE_ADMITTED_NOT_NATIVE_QUALIFIED",
    repository, sourceCommit, ref, environment: ENVIRONMENT, fingerprints,
    nativeSignatures: "NOT_OBSERVED", targetAcceptance: "NOT_OBSERVED", releaseReady: false,
  };
}

module.exports = { checkAdmission, assertAdminBypassDisabled, readMasterProtection, REPOSITORY, WORKFLOW, ENVIRONMENT, SOURCE_FILES };
