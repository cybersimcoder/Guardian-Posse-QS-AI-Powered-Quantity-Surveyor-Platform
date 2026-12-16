// Shared operator copy only. These strings are never executed by the browser.
export { default as hubPlatformGuidance } from "../../../../config/hub-platform-guidance.json";
export { default as gpjacobExistingMacUpgrade } from "../../../../config/gpjacob-existing-mac-upgrade.json";
export { default as gpjacobReleaseCatalogue } from "../../../../config/gpjacob-release-catalogue.json";
const sourceRoot = '"${GP_SOURCE_ROOT:?Set the verified source root from the installation guide}"';
const approvedPin = '"${GP_APPROVED_COMMIT:?Review and approve the full live master commit first}"';
const oldRoot = '"${GP_OLD_ROOT:?Confirm the existing runtime root before migration}"';
const fromSource = (command: string) => `(cd ${sourceRoot} && ${command})`;
const baseline = `--production-baseline --expected-source-commit ${approvedPin}`;

export const hubSourceRepository = "cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform";
export const hubSourceRepositoryUrl = `https://github.com/${hubSourceRepository}`;
export const hubInstallCommands = {
  liveBranch: `git ls-remote --exit-code https://github.com/${hubSourceRepository}.git refs/heads/master`,
  prepareOffline: fromSource("bash scripts/offline/prepare-mac-hub-offline.sh"),
  freshOnline: fromSource(`bash scripts/offline/install.sh ${baseline}`),
  freshOffline: fromSource(`bash scripts/offline/install.sh --strict-offline ${baseline}`),
  migrateOnline: fromSource(`bash scripts/offline/install.sh --full-hub ${baseline} --migrate-from ${oldRoot} --backup-restore-confirmed`),
  checkLinks: `node ${sourceRoot}/scripts/offline/check-full-hub-links.mjs --api-port "\${GP_API_PORT:?Use the commissioned API port}" --guardian-port "\${GP_GUARDIAN_PORT:?Use the commissioned Guardian port}"`,
  manualStart: fromSource("bash scripts/offline/start.sh"),
};
