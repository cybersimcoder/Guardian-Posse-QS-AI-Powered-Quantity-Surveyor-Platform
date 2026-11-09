#!/usr/bin/env python3
"""Prepared source-transfer fixtures only: no network, native code or real Git."""
import importlib.util
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
spec = importlib.util.spec_from_file_location("operator_manual", HERE / "build-operator-manual.py")
manual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manual)

FAKE_GIT = r"""#!/bin/bash
set -eu
while [[ "${1:-}" == -c ]]; do shift 2; done
if [[ "${1:-}" == -C ]]; then shift 2; fi
printf '%s\n' "$1" >> "$HOME/git-calls"
case "$1" in
  ls-remote)
    value="$FIXTURE_PIN"
    [[ "$SCENARIO" != before_drift ]] || value=0000000000000000000000000000000000000000
    printf '%s\trefs/heads/master\n' "$value" ;;
  clone)
    [[ "$*" == *"--depth 1 --no-checkout --single-branch --branch master"* ]] || exit 95
    [[ "$SCENARIO" != clone_failure ]] || exit 9
    dest="${@: -1}"
    mkdir -p "$dest/scripts/offline" "$dest/native/gp-rtos-harness/service"
    if [[ "$SCENARIO" == clone_partial_failure ]]; then
      printf '%s\n' retained > "$dest/partial-transfer"
      exit 9
    fi
    touch "$dest/scripts/offline/build-gp-rtos-mac-candidate.sh" \
      "$dest/scripts/offline/gp-rtos-build-self-test.py" \
      "$dest/native/gp-rtos-harness/service/gp_rtos_service.c"
    printf '%s\n' '#!/bin/bash' \
      'printf "verifier-called\n" >> "$HOME/verifier-calls"' \
      '[[ "$SCENARIO" != verifier_failure ]] || exit 8' \
      '[[ "$GIT_CONFIG_COUNT" = 5 && "$GIT_CONFIG_VALUE_4" = false ]]' \
      'printf "SOURCE_PIN_VERIFIED %s\n" "$2"' \
      > "$dest/scripts/offline/verify-mac-hub-source-pin.sh"
    [[ "$SCENARIO" != missing_builder ]] || rm "$dest/scripts/offline/build-gp-rtos-mac-candidate.sh"
    [[ "$SCENARIO" != missing_supervisor ]] || rm "$dest/scripts/offline/gp-rtos-build-self-test.py"
    if [[ "$SCENARIO" == symlink_verifier ]]; then
      mv "$dest/scripts/offline/verify-mac-hub-source-pin.sh" "$HOME/preserved-verifier"
      ln -s "$HOME/preserved-verifier" "$dest/scripts/offline/verify-mac-hub-source-pin.sh"
    fi ;;
  rev-parse)
    case "${@: -1}" in
      refs/remotes/origin/master)
        [[ "$SCENARIO" != during_drift ]] || { printf '%040d\n' 0; exit 0; }
        printf '%s\n' "$FIXTURE_PIN" ;;
      HEAD:native)
        [[ "$SCENARIO" != tree_mismatch ]] || { printf '%040d\n' 0; exit 0; }
        printf '%s\n' "$FIXTURE_TREE" ;;
      HEAD)
        [[ "$SCENARIO" != head_mismatch ]] || { printf '%040d\n' 0; exit 0; }
        printf '%s\n' "$FIXTURE_PIN" ;;
      *) exit 97 ;;
    esac ;;
  checkout) [[ "$SCENARIO" != checkout_failure ]] ;;
  hash-object)
    item="${@: -1}"
    case "$item" in
      */build-gp-rtos-mac-candidate.sh) value="$FIXTURE_BUILDER" ;;
      */gp-rtos-build-self-test.py)
        value="$FIXTURE_SUPERVISOR"
        [[ "$SCENARIO" != supervisor_blob_mismatch ]] || value=0000000000000000000000000000000000000000 ;;
      */verify-mac-hub-source-pin.sh) value="$FIXTURE_VERIFIER" ;;
      */gp_rtos_service.c) value="$FIXTURE_WORKER" ;;
      *) exit 96 ;;
    esac
    [[ "$SCENARIO" != blob_mismatch ]] || value=0000000000000000000000000000000000000000
    printf '%s\n' "$value" ;;
  *) exit 98 ;;
esac
"""


class RefreshedSourceTransferTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.record = json.loads(
            (ROOT / "docs/offline-edition/GP_RTOS_MAC_SOURCE_TRANSFER_REVIEW.json").read_text()
        )["currentCanonicalCandidate"]
        cls.block = re.search(
            r"```sh\n(/bin/bash <<'GP_RTOS_REFRESHED_SOURCE_ONLY'\n.*?)```",
            manual.assemble(), re.S,
        )[1]

    def test_source_consent_does_not_grant_native_execution_authority(self):
        for key in ["signingApproved", "installationApproved", "enrollmentApproved",
                    "productionReady", "sourceTransferredByReview", "existingMacCheckoutsModified"]:
            self.assertIs(self.record[key], False)
        self.assertTrue(self.record["buildApproved"])
        self.assertTrue(self.record["workerExecutionApproved"])
        build_consent = self.record["nativeBuildConsent"]
        self.assertEqual(build_consent["status"], "OPERATOR_REPORTED_FAILED_AUTHORIZATION_CONSUMED")
        self.assertEqual(build_consent["approvedCommit"], self.record["candidateCommit"])
        self.assertEqual(build_consent["maximumBuildAttempts"], 1)
        self.assertEqual(build_consent["maximumWorkerSelfTests"], 1)
        self.assertEqual(build_consent["workerMode"], "--once")
        self.assertTrue(build_consent["nativeExecutionReported"])
        self.assertEqual(build_consent["attemptsReported"], 1)
        for key in ["furtherExecutionApproved", "automaticRetries", "serviceStartupApproved",
                    "signingApproved", "packagingApproved", "installationApproved",
                    "enrollmentApproved", "productionActivationApproved", "permissionChangesApproved",
                    "toolProvisioningApproved", "workingHubOrPiChangesApproved"]:
            self.assertIs(build_consent[key], False)
        failure = self.record["reportedNativeBuildAttempt"]
        self.assertEqual(failure["reasonReported"], "process_termination_unknown")
        for key in ["selfTestPassedReported", "terminationVerifiedReported", "retryApproved",
                    "processSignalingApproved", "retainedEvidenceMutationApproved", "productionReady"]:
            self.assertIs(failure[key], False)
        inspection = self.record["reportedFailedAttemptInspection"]
        result = inspection["result"]
        self.assertTrue(result["workerStarted"])
        self.assertTrue(result["resultValidated"])
        self.assertTrue(result["binaryUnchanged"])
        self.assertIsNone(result["exitCode"])
        self.assertEqual(result["groupState"], "cleanup_failed")
        for key in ["passed", "terminationVerified", "outputTruncated"]:
            self.assertIs(result[key], False)
        for key in ["candidateDestinationPresentReported", "nativeAcceptanceEstablished",
                    "retryApproved", "processSignalingApproved"]:
            self.assertIs(inspection[key], False)
        raw = inspection["stdout"]["textReported"].encode()
        self.assertEqual(len(raw), inspection["stdout"]["bytesReported"])
        self.assertEqual(hashlib.sha256(raw).hexdigest(), inspection["stdout"]["sha256Reported"])
        self.assertEqual(hashlib.sha256(b"").hexdigest(), inspection["stderr"]["sha256Reported"])
        consent = self.record["sourceStagingConsent"]
        self.assertTrue(self.record["sourceStagingApproved"])
        self.assertEqual(consent["status"], "OPERATOR_AUTHORIZED_ATTEMPT_FAILED")
        self.assertEqual(consent["approvedCommit"], self.record["candidateCommit"])
        self.assertEqual(consent["destinationUnderHome"], self.record["proposedDestinationUnderHome"])
        self.assertFalse(consent["toolProvisioningApproved"])
        self.assertFalse(consent["runtimeAuthorityGranted"])
        self.assertTrue(self.record["canonicalSourceAdmissionObserved"])
        self.assertEqual(len(self.record["reportedCheckConclusions"]), 9)
        self.assertFalse(self.record["nativeTreeTruncated"])
        self.assertIn('pin="' + self.record["candidateCommit"] + '"', self.block)
        self.assertIn('native_tree="' + self.record["nativeTreeSha"] + '"', self.block)
        self.assertIn('-c core.hooksPath=/dev/null -c core.fsmonitor=false', self.block)
        self.assertIn('-c http.version=HTTP/1.1', self.block)
        self.assertIn('clone --depth 1 --no-checkout --single-branch --branch master', self.block)
        retry = self.record["sourceStagingRetryConsent"]
        self.assertEqual(retry["status"], "OPERATOR_REPORTED_COMPLETED")
        self.assertEqual(retry["maximumAttempts"], 1)
        self.assertEqual(retry["approvedCommit"], self.record["candidateCommit"])
        self.assertEqual(retry["destinationUnderHome"], consent["destinationUnderHome"])
        for key in ["automaticRetries", "cleanupAuthorized", "toolProvisioningApproved",
                    "runtimeAuthorityGranted"]:
            self.assertIs(retry[key], False)
        self.assertTrue(retry["verificationGatesUnchanged"])
        attempt = self.record["reportedSourceStagingAttempt"]
        self.assertEqual(attempt["sourcePinVerification"], "NOT_REACHED")
        self.assertEqual(attempt["sourceStagedVerification"], "NOT_REACHED")
        self.assertEqual(attempt["subsequentFolderCheck"], "DESTINATION_ABSENT")
        result = self.record["reportedSourceStagingRetryResult"]
        self.assertEqual(result["reportedCommit"], self.record["candidateCommit"])
        self.assertEqual(result["reportedDestinationUnderHome"], consent["destinationUnderHome"])
        self.assertEqual(
            result["sourcePinVerificationMarker"],
            "SOURCE_PIN_VERIFIED " + self.record["candidateCommit"],
        )
        self.assertEqual(result["sourceStagedVerificationMarker"], "REFRESHED_SOURCE_ONLY_STAGED_VERIFIED")
        self.assertEqual(
            result["reportedNotPerformed"],
            ["build", "worker execution", "signing", "enrollment", "installation"],
        )
        for key in ["independentlyAttested", "furtherRetryAuthorized", "nativeAcceptanceEstablished"]:
            self.assertIs(result[key], False)
        inventory = self.record["reportedPrerequisiteInventory"]
        self.assertEqual(inventory["status"], "PREREQUISITE_INVENTORY_COMPLETE_NOT_BUILD_APPROVAL")
        self.assertEqual(inventory["reportedCommit"], self.record["candidateCommit"])
        self.assertEqual(inventory["host"], "Darwin arm64")
        self.assertEqual(inventory["sourceStateReported"], "CLEAN_AT_APPROVED_PIN")
        self.assertEqual(len(inventory["toolsPresentNotExecutionTested"]), 9)
        self.assertEqual(inventory["buildParentReported"], "PRESENT_NOT_AUTHORIZED_FOR_USE")
        for key in ["toolExecutionTested", "sdkResolutionTested", "compilationTested",
                    "buildParentAuthorityGranted", "independentlyAttested", "nativeAcceptanceEstablished"]:
            self.assertIs(inventory[key], False)
        usability = self.record["reportedToolUsability"]
        self.assertEqual(usability["status"], "TOOL_USABILITY_OBSERVED_NOT_BUILD_APPROVAL")
        self.assertEqual(usability["pythonVersionReported"], "3.9.6")
        self.assertEqual(usability["systemMakeVersionReported"], "GNU Make 3.81")
        self.assertTrue(usability["buildParentEffectiveWriteSearchAccessReported"])
        self.assertEqual(usability["directoryReviewItemsReported"], 0)
        for key in ["aclAuthorizationTested", "nativeBuildTested", "compilationPerformed",
                    "workerExecutionPerformed", "signingPerformed", "enrollmentPerformed",
                    "installationPerformed", "independentlyAttested", "nativeAcceptanceEstablished"]:
            self.assertIs(usability[key], False)
        self.assertIn('-c filter.lfs.process= -c filter.lfs.smudge= -c filter.lfs.required=false', self.block)
        self.assertNotRegex(self.block, r"\b(?:make|codesign|sudo|chmod)\b|--once|--stage|--activate")
        self.assertNotIn("build-gp-rtos-mac-candidate.sh --", self.block)
        self.assertIn(
            "test-gp-rtos-refreshed-source-transfer.py",
            (HERE / "test-native-capability-source.sh").read_text(),
        )

    def test_fail_closed_transfer_with_fixture_git(self):
        scenarios = [
            "success", "occupied", "symlink", "before_drift", "clone_failure", "clone_partial_failure",
            "during_drift", "checkout_failure", "head_mismatch", "tree_mismatch",
            "missing_builder", "missing_supervisor", "supervisor_blob_mismatch",
            "symlink_verifier", "blob_mismatch", "verifier_failure",
        ]
        for scenario in scenarios:
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory() as name:
                home = Path(name)
                fake = home / "fake-git"
                fake.write_text(FAKE_GIT)
                fake.chmod(0o700)
                destination = home / self.record["proposedDestinationUnderHome"]
                if scenario == "occupied":
                    destination.mkdir()
                    (destination / "preserve-me").write_text("retained")
                elif scenario == "symlink":
                    destination.symlink_to(home / "absent")
                result = subprocess.run(
                    ["/bin/bash"], input=self.block.replace("/usr/bin/git", str(fake)),
                    text=True, capture_output=True, timeout=10,
                    env={
                        "HOME": name, "PATH": os.defpath, "SCENARIO": scenario,
                        "FIXTURE_PIN": self.record["candidateCommit"],
                        "FIXTURE_TREE": self.record["nativeTreeSha"],
                        "FIXTURE_BUILDER": self.record["builderGitBlob"],
                        "FIXTURE_SUPERVISOR": self.record["supervisorGitBlob"],
                        "FIXTURE_VERIFIER": self.record["sourceVerifierGitBlob"],
                        "FIXTURE_WORKER": self.record["workerGitBlob"],
                    },
                )
                if scenario == "success":
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn("SOURCE_PIN_VERIFIED " + self.record["candidateCommit"], result.stdout)
                    self.assertIn("REFRESHED_SOURCE_ONLY_STAGED_VERIFIED", result.stdout)
                else:
                    self.assertNotEqual(result.returncode, 0, result.stdout)
                    self.assertNotIn("REFRESHED_SOURCE_ONLY_STAGED_VERIFIED", result.stdout)
                    self.assertNotIn("SOURCE_PIN_VERIFIED", result.stdout)
                calls = (home / "git-calls").read_text().splitlines() if (home / "git-calls").exists() else []
                self.assertLessEqual(calls.count("clone"), 1)
                if scenario in ("clone_failure", "clone_partial_failure"):
                    self.assertIn("source download failed; no automatic retry", result.stderr)
                    self.assertNotIn("checkout", calls)
                if scenario == "clone_partial_failure":
                    self.assertEqual((destination / "partial-transfer").read_text(), "retained\n")
                if scenario not in ("success", "verifier_failure"):
                    self.assertFalse((home / "verifier-calls").exists())
                if scenario == "occupied":
                    self.assertEqual((destination / "preserve-me").read_text(), "retained")
                elif scenario == "symlink":
                    self.assertTrue(destination.is_symlink())
                elif scenario not in ("before_drift", "clone_failure"):
                    self.assertTrue(destination.is_dir(), "partial checkout must be preserved")

    def test_prerequisite_inventory_is_syntax_checked_and_does_not_execute_build_tools(self):
        block = re.search(
            r"```sh\n(/bin/bash <<'GP_RTOS_PREREQUISITE_CHECK'\n.*?)```",
            manual.assemble(), re.S,
        )[1]
        subprocess.run(["/bin/bash", "-n"], input=block, text=True, check=True)
        self.assertNotRegex(block, r"(?m)^\s*(?:sudo|mkdir|chmod|codesign|curl)\b|\bsource_git[^\n]*\b(?:clone|fetch|checkout|reset|clean)\b")
        self.assertNotIn("verify-mac-hub-source-pin.sh", block)
        self.assertNotIn("build-gp-rtos-mac-candidate.sh", block)
        self.assertNotIn("gp-rtos-build-self-test.py", block)
        self.assertNotRegex(block, r"(?m)^\s*/usr/bin/(?:python3|make|clang|xcrun)\s")
        self.assertIn("GIT_OPTIONAL_LOCKS=0", block)
        self.assertIn("core.fsmonitor=false", block)
        self.assertIn("TOOL_EXECUTION_SDK_RESOLUTION_AND_COMPILATION: NOT_TESTED", block)
        self.assertIn("PREREQUISITE_INVENTORY_COMPLETE_NOT_BUILD_APPROVAL", block)
        with tempfile.TemporaryDirectory() as name:
            fake_uname = Path(name) / "uname"
            fake_uname.write_text("#!/bin/bash\nprintf 'Linux\\n'\n")
            fake_uname.chmod(0o700)
            result = subprocess.run(
                ["/bin/bash"], input=block.replace("/usr/bin/uname", str(fake_uname)),
                text=True, capture_output=True, timeout=10,
                env={"HOME": name, "PATH": os.defpath},
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("intended ARM64 macOS host not observed", result.stderr)
            self.assertNotIn("PREREQUISITE_INVENTORY_COMPLETE", result.stdout)
            self.assertEqual(sorted(p.name for p in Path(name).iterdir()), ["uname"])

    def test_prerequisite_inventory_fixture_reads_and_preserves_source(self):
        block = re.search(
            r"```sh\n(/bin/bash <<'GP_RTOS_PREREQUISITE_CHECK'\n.*?)```",
            manual.assemble(), re.S,
        )[1]
        stub = r"""#!/bin/bash
set -eu
case "${0##*/}" in
  uname) [[ "$1" == -s ]] && printf 'Darwin\n' || printf 'arm64\n' ;;
  sw_vers) printf '15.0\n' ;;
  xcode-select)
    [[ "$SCENARIO" != no_developer ]] || exit 1
    printf '%s/developer\n' "$HOME" ;;
  git)
    while [[ "${1:-}" == -c ]]; do shift 2; done
    [[ "${1:-}" != -C ]] || shift 2
    case "$1" in
      rev-parse)
        if [[ "$2" == --show-toplevel ]]; then
          printf '%s/GP-RTOS-Native-Source-Review-cc2ccfaf92db\n' "$HOME"
        else
          [[ "$SCENARIO" != wrong_pin ]] || { printf '%040d\n' 0; exit 0; }
          printf 'cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873\n'
        fi ;;
      ls-files)
        [[ "$SCENARIO" != hidden_index ]] || { printf 'h file\n'; exit 0; }
        printf 'H file\n' ;;
      status)
        [[ "$SCENARIO" != dirty ]] || printf ' M file\n'
        exit 0 ;;
      *) exit 99 ;;
    esac ;;
  *) exit 98 ;;
esac
"""
        for scenario in ["observed", "no_developer", "wrong_pin", "hidden_index", "dirty"]:
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory() as name:
                home = Path(name)
                source = home / self.record["proposedDestinationUnderHome"]
                source.mkdir()
                (source / "preserve-me").write_text("unchanged")
                sdk = home / "developer/SDKs/MacOSX.sdk/usr/include"
                sdk.mkdir(parents=True)
                (sdk / "string.h").write_text("fixture only")
                command = block
                for tool in ["uname", "sw_vers", "xcode-select", "git"]:
                    fake = home / tool
                    fake.write_text(stub)
                    fake.chmod(0o700)
                    command = command.replace("/usr/bin/" + tool, str(fake))
                before = {str(p.relative_to(home)): p.read_bytes() for p in home.rglob("*") if p.is_file()}
                result = subprocess.run(
                    ["/bin/bash"], input=command, text=True, capture_output=True, timeout=10,
                    env={"HOME": name, "PATH": os.defpath, "SCENARIO": scenario},
                )
                after = {str(p.relative_to(home)): p.read_bytes() for p in home.rglob("*") if p.is_file()}
                self.assertEqual(before, after)
                self.assertFalse((home / "Library").exists())
                if scenario in ("observed", "no_developer"):
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn("PREREQUISITE_INVENTORY_COMPLETE_NOT_BUILD_APPROVAL", result.stdout)
                    self.assertIn("BUILD_PARENT: ABSENT_DO_NOT_CREATE", result.stdout)
                    self.assertIn("TOOL_EXECUTION_SDK_RESOLUTION_AND_COMPILATION: NOT_TESTED", result.stdout)
                    if scenario == "no_developer":
                        self.assertIn("SELECTED_DEVELOPER_DIRECTORY: UNAVAILABLE_OR_MISSING", result.stdout)
                    else:
                        self.assertIn("SDK_HEADER_CANDIDATE_NOT_RESOLVED_BY_XCRUN:", result.stdout)
                else:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertNotIn("PREREQUISITE_INVENTORY_COMPLETE", result.stdout)


if __name__ == "__main__":
    unittest.main()
