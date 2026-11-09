#!/usr/bin/env python3
"""Prepared source-transfer fixtures only: no network, native code or real Git."""
import importlib.util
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
        for key in ["buildApproved", "workerExecutionApproved",
                    "signingApproved", "installationApproved", "enrollmentApproved",
                    "productionReady", "sourceTransferredByReview", "existingMacCheckoutsModified"]:
            self.assertIs(self.record[key], False)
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


if __name__ == "__main__":
    unittest.main()
