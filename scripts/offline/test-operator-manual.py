#!/usr/bin/env python3
"""Documentation checks only: never install, scan, enroll or change host keys."""
import importlib.util
import json
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("operator_manual", HERE / "build-operator-manual.py")
manual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manual)


class OperatorManualTests(unittest.TestCase):
    def test_pi1_setup_plan_is_embedded_without_granting_execution_authority(self):
        plan = (manual.ROOT / manual.PI1_NUCLEUS_PLAN).read_text(encoding="utf-8")
        self.assertEqual(self.text.count("### Pi 1 controlled setup plan — planning only"), 1)
        self.assertNotIn("{{PI1_NUCLEUS_CONTROLLED_SETUP_PLAN}}", self.text)
        for phrase in [
            "All gates below remain pending", "IDENTITY_NOT_ESTABLISHED",
            "New enrollment would be a scope change", "60 seconds",
            "or 8 MiB, whichever occurs first", "two-minute terminal-freshness",
            "not replayable compressed input", "Path C verification does not automatically establish PCM/CRTA",
            "physical acceptance not run", "Do not replace global Node",
            "The Mac is not a cutover target", "No executable installation or enrollment command",
        ]:
            self.assertIn(phrase, plan)
        self.assertNotIn("```sh", plan)
        self.assertIn("PI1_NUCLEUS_PLAN, DESKTOP", (HERE / "build-operator-manual.py").read_text(encoding="utf-8"))
        html, contents = manual.render(self.text)
        anchor = "pi-1-controlled-setup-plan-planning-only"
        self.assertIn('href="#' + anchor + '"', html)
        self.assertIn('id="' + anchor + '"', html)
        self.assertTrue(any(row[1] == "appendix-pi-1-controlled-setup-plan" for row in contents))

    def test_jacob_entry_never_substitutes_source_metadata_for_release_acceptance(self):
        for phrase in [
            "QS-08. One Jacob entry and coordinated release",
            "eleven web modules", "not eleven",
            "The current\n   contract admits no qualified pairs",
            "Existing native Jacob/Pi state",
        ]:
            self.assertIn(phrase, self.text)

    def test_documentation_reconciliation_keeps_source_dependent_holds_explicit(self):
        for phrase in [
            "Revision:** 2.3", "I-00. Choose the rehearsal",
            "60a768db45ab794bd3255773e6b65c9b1ef7c76b",
            "documentation comparison baseline", "source reconciliation holds",
            "workspace dispatcher has not been reconciled",
            "Telemetry source hold resolved, target acceptance still required",
            "Actual delivery and retained readback still require separately",
            "immutable source-specific engineering reference",
            "witnessed isolated restore", "Complete **WI-FORMAL-01**",
            "complete selected-source Hub frontend inventory",
        ]:
            self.assertIn(phrase, self.text)
        self.assertNotIn("requires all eleven active Hub frontends", self.text)
        self.assertNotIn("requires all twelve Hub frontends", self.text)
        engineering = (manual.ROOT / manual.INSTALL).read_text()
        self.assertIn("Preserve role-specific telemetry bindings", engineering)
        self.assertIn("An unset or empty root preserves existing", engineering)
        self.assertIn("Linux behavior is unchanged", engineering)
        self.assertNotIn("workspace launcher does not implement", self.text)
        self.assertNotIn("current workspace launcher does not", engineering)
        self.assertIn("four-session", engineering)

    def test_mac_coordinates_are_session_only_and_do_not_approve_migration(self):
        start = self.text.index("### I-03a.")
        end = self.text.index("## I-04.", start)
        coordinates = self.text[start:end]
        for phrase in [
            "No `etc`", "Terminal on the Mac", "export GP_SOURCE_ROOT",
            "export GP_APPROVED_COMMIT", "export GP_OLD_ROOT",
            "not a git repository", "`git init`", "does not validate the value",
            "unset GP_APPROVED_COMMIT", "not source cleanliness",
        ]:
            self.assertIn(phrase, coordinates)
        for block in re.findall(r"```sh\n(.*?)```", coordinates, re.S):
            result = subprocess.run(["bash", "-n"], input=block, text=True,
                                    capture_output=True, timeout=5)
            self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("install.sh", coordinates)
    def test_pi1_setup_plan_is_embedded_without_granting_execution_authority(self):
        plan = (manual.ROOT / manual.PI1_NUCLEUS_PLAN).read_text()
        self.assertEqual(self.text.count("### Pi 1 controlled setup plan — planning only"), 1)
        self.assertNotIn("{{PI1_NUCLEUS_CONTROLLED_SETUP_PLAN}}", self.text)
        for phrase in [
            "All gates below remain pending", "IDENTITY_NOT_ESTABLISHED",
            "New enrollment would be a scope change", "60 seconds",
            "or 8 MiB, whichever occurs first", "two-minute terminal-freshness",
            "not replayable compressed input", "Path C verification does not automatically establish PCM/CRTA",
            "physical acceptance not run", "Do not replace global Node",
            "The Mac is not a cutover target", "No executable installation or enrollment command",
        ]:
            self.assertIn(phrase, plan)
        self.assertNotIn("```sh", plan)
        self.assertIn("PI1_NUCLEUS_PLAN, DESKTOP", (HERE / "build-operator-manual.py").read_text())
        html, contents = manual.render(self.text)
        anchor = "pi-1-controlled-setup-plan-planning-only"
        self.assertIn('href="#' + anchor + '"', html)
        self.assertIn('id="' + anchor + '"', html)
        self.assertTrue(any(row[1] == "appendix-pi-1-controlled-setup-plan" for row in contents))

    def test_air_monitoring_restart_and_cleanup_preserve_target_acceptance_boundary(self):
        for phrase in [
            "WI-HUB-03", "check-air-monitoring-restart.ts --capture",
            "check-air-monitoring-restart.ts --verify",
            "managedHubRestartWitnessed=false", "operatingSystemRebootWitnessed=false",
            "cleanup-air-monitoring.ts", "minimum age is **24 hours**",
            "Every retained original, saved calculation and report.",
            "There is no automatic",
        ]:
            self.assertIn(phrase, self.text)

    def test_cloud_reporting_work_instruction_is_assembled_with_live_gates(self):
        for phrase in [
            "WI-CLOUD-01", "https://guardianposse.com", "source prepared; live cutover NOT READY",
            "plan-reporting-origin", "--confirm-destination-change",
            "cached old-host", "do not reinstall to force migration",
            "Authenticated guardianposse.com device admission: **Pi 2 existing-key",
            "Other devices and owner-scoped admission remain unverified",
            "Approved Pi 2 one-receipt test", "RuntimeMaxSec=60s",
            "ExecStopPost=/usr/bin/systemctl start pi-fleet-agent.service",
        ]:
            self.assertIn(phrase, self.text)
        self.assertNotIn("{{CLOUD_REPORTING_DOMAIN_MIGRATION}}", self.text)
        body, _ = manual.render(self.text)
        expected = subprocess.run(
            ["node", str(manual.ROOT / manual.PI2_CLOUD_PROBE), "--render"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout.rstrip("\n")
        import html
        match = re.search(r'<pre[^>]*id="pi2-cloud-probe-command"[^>]*><code>(.*?)</code></pre>', body, re.S)
        self.assertIsNotNone(match)
        self.assertEqual(html.unescape(match[1]), expected)
        self.assertIn("Copy approved Pi 2 test", body)

    def test_controlled_restart_handoff_stays_scoped_and_requires_individual_authority(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-controlled-restart.cjs').instructions())"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertIn(expected, self.text)
        for phrase in ["expiring services-only restart approval", "do not themselves grant execution authority",
                       "Never delete these records", "one launchd bootstrap", "not merely bootstrap HTTP 200"]:
            self.assertIn(phrase, expected)

    def test_readonly_reboot_baseline_is_in_canonical_manual_with_closed_native_authority(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-reboot-baseline.cjs').instructions())"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertIn(expected, self.text)
        for phrase in ["GP_MAC_REBOOT_BASELINE_READ_ONLY", "writes no files",
                       "READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE",
                       "This recorder grants no restart, reboot, outage or recovery authority"]:
            self.assertIn(phrase, expected)

    def test_outage_reboot_qualification_stays_synthetic_and_keeps_native_authority_closed(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-resilience-qualification.cjs').instructions())"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertIn(expected, self.text)
        for phrase in ["PREPARED, NATIVE NOT RUN", "Current authority: keep Hub running",
                       "no stale-lock remover", "NOT_QUALIFIED", "not Mac reboot, Keychain"]:
            self.assertIn(phrase, expected)

    def test_controlled_restart_preparation_is_canonical_but_never_grants_downtime(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-restart-procedure.cjs').instructions())"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertIn(expected, self.text)
        for phrase in ["Controlled Hub restart — PREPARATION ONLY, NOT EXECUTED",
                       "downtime and execution are NOT approved", "No executable command or copy button",
                       "No real compression job", "same\nuser GUI domain"]:
            self.assertIn(phrase, expected)

    def test_postedit_readonly_phase_uses_current_source_and_never_infers_restart_or_delivery(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-postedit-readonly.cjs').instructions())"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertIn(expected, self.text)
        for phrase in ["GP_MAC_POST_EDIT_READ_ONLY", "gp.mac.telemetry.postedit-readonly.v1",
                       "there is no automatic-restart history", "No source writes",
                       "401/403 means authorization is required"]:
            self.assertIn(phrase, expected)

    def test_launcher_edit_preparation_discloses_automatic_start_and_separate_authority(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-launcher-edit.cjs').instructions())"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertIn(expected, self.text)
        for phrase in ["execution approval required", "including\nautomatic recovery",
                       "No executable edit handoff is issued before approval",
                       "LAUNCHER_EDIT_VERIFIED_NO_RESTART", "Do not run the old original-only preflight"]:
            self.assertIn(phrase, expected)

    def test_node_only_signature_phase_keeps_preparation_and_execution_separate(self):
        section = self.text.split("## WI-SIGN-17", 1)[1].split("## WI-SIGN-18", 1)[0]
        for phrase in ("Separate Mac-side execution approval", "not read-only",
                       "render_mac_node_signature.py", "mode `0600`",
                       "GP_MAC_NODE_ONLY_SIGNATURE_INSPECTION_BEGIN",
                       "GP_MAC_NODE_ONLY_SIGNATURE_INSPECTION_END",
                       "NODE_STAGED_AS_DATA_SIGNATURE_CHECKED_NOT_EXECUTION_QUALIFIED",
                       "113,024,160", "20-second deadline", "64 KiB combined output",
                       "No Node/parser execution", "unsigned observation",
                       "not publisher-approved", "inspection-receipt.json"):
            self.assertIn(phrase, section)

    def test_existing_stage_read_only_review_keeps_unresolved_gates_explicit(self):
        section = self.text.split("## WI-SIGN-18", 1)[1].split("## WI-SIGN-19", 1)[0]
        for phrase in ("Separate Mac-side execution approval", "render_mac_node_qualification.py",
                       "GuardianPosse-Node-signature-review.hsg6gr4z",
                       "NODE_PUBLISHER_SOURCE_REVIEW.json", "UNRESOLVED", "historical",
                       "dyld shared cache", "No new local receipt",
                       "GP_MAC_NODE_READ_ONLY_QUALIFICATION_BEGIN",
                       "GP_MAC_NODE_READ_ONLY_QUALIFICATION_END",
                       "READ_ONLY_REVIEW_FINISHED_WITH_UNRESOLVED_GATES"):
            self.assertIn(phrase, section)

    def test_offline_build_signature_validation_pins_both_approved_publishers(self):
        section = self.text.split("## WI-SIGN-19", 1)[1].split("## WI-SIGN-20", 1)[0]
        for phrase in ("mac_release_signatures.py", "--apple-policy", "--expected-apple-policy",
                       "Installer **leaf**", "CFBundleExecutable", "Gatekeeper",
                       "notarization", "releaseReady", "not another Node review",
                       "unsigned PKG candidate", "never installs"):
            self.assertIn(phrase, section)

    def test_existing_public_signers_keep_telemetry_and_execution_authority_separate(self):
        section = self.text.split("## WI-SIGN-20", 1)[1].split("## WI-SIGN-21", 1)[0]
        for phrase in ("Separate Mac-side execution approval", "render_mac_public_signers.py",
                       "gp.mac.telemetry.reboot-baseline.v1", "not Application/Installer certificates",
                       "find-identity -v -p basic", "GP_MAC_PUBLIC_SIGNER_IDENTIFIERS_BEGIN",
                       "GP_MAC_PUBLIC_SIGNER_IDENTIFIERS_END", "signerApproved", "releaseReady",
                       "No signing", "no stage/build data", "Keychain metadata",
                       "PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED"):
            self.assertIn(phrase, section)

    def test_installer_issuance_stops_before_import_and_preserves_application_key(self):
        section = self.text.split("## WI-SIGN-21", 1)[1].split("## WI-SIGN-22", 1)[0]
        for phrase in ("explicit operator approval", "before Keychain import",
                       "Account Holder", "Developer ID Installer", "Saved to disk",
                       "Guardian Posse Installer Signing", "GP-Developer-ID-Installer.certSigningRequest",
                       "Do not request a CSR using an existing Application key",
                       "Do not open/double-click", "Never supply `.p12`, `.pfx`, private keys",
                       "certificate revocation", "service changes, restart or reboot",
                       "Approval is not evidence that any step has been executed"):
            self.assertIn(phrase, section)

    def test_public_installer_import_pins_bytes_and_preserves_scope(self):
        section = self.text.split("## WI-SIGN-22", 1)[1].split("## WI-SIGN-23", 1)[0]
        for phrase in ("27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9",
                       "4QUDTVQXHN", "render_mac_installer_import.py", "security add-certificates -k",
                       "not System or System Roots", "default trust", "Do not choose Always Trust",
                       "does not import again", "Mac-Exact-Certificate-Import.html",
                       "--certificate", "No file chooser", "No CSR or private key is included",
                       "GP_MAC_APPROVED_INSTALLER_PUBLIC_IMPORT_BEGIN",
                       "GP_MAC_APPROVED_INSTALLER_PUBLIC_IMPORT_END", "signerApproved:false",
                       "1,481 bytes", "before import", "unknown", "No automatic",
                       "releaseReady", "private-key", "No app/package signing"):
            self.assertIn(phrase, section)

    def test_installer_probe_requires_separate_one_attempt_authority_and_no_installation(self):
        section = self.text.split("## WI-SIGN-23", 1)[1].split("## WI-QUAL-01", 1)[0]
        for phrase in ("separate, explicit operator approval", "public import approval alone is insufficient",
                       "render_mac_installer_signing_probe.py", "Mac-One-Installer-Signing-Test.html",
                       "GuardianPosse-Installer-signing-probe", "Do not delete/rename",
                       "NEVER-INSTALL.txt", "pkgbuild --root", "productbuild --package",
                       "productsign --sign", "--timestamp", "Always Allow", "pkgutil --check-signature",
                       "7b1a181172098cf6bdb821ce1015d9a35a77d657",
                       "27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9",
                       "GP_MAC_DISPOSABLE_INSTALLER_SIGNING_BEGIN",
                       "GP_MAC_DISPOSABLE_INSTALLER_SIGNING_END",
                       "Never open or install", "probe-report.json", "receiptWritten",
                       "256 KiB", "180 seconds", "No Node/parser execution", "releaseReady"):
            self.assertIn(phrase, section)

    def test_backup_only_phase_is_canonical_and_separate_from_downtime(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-recovery-backup.cjs').instructions())"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertIn(expected, self.text)
        for phrase in ["GP_MAC_RECOVERY_BACKUP_ONLY", "gp.mac.telemetry.recovery-backup.v1",
                       "no launcher-edit, downtime or activation authority", "never overwritten or removed"]:
            self.assertIn(phrase, expected)
        self.assertIn("Later maintenance-window approval — NOT granted by backup approval", self.text)

    def test_hosted_telemetry_setup_uses_maintained_terminal_command_and_no_implicit_activation(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-setup.cjs').instructions())"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertIn(expected, self.text)
        self.assertIn("WI-RTOS-06", self.text)
        for phrase in ["not a signing key", "no guessed restart", "RTOS remains NOT_READY"]:
            self.assertIn(phrase, expected)

    def test_telemetry_check_matches_existing_handoff_and_keeps_other_gates_unverified(self):
        expected = subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-nucleus-publisher-readonly.cjs').build().command)"],
            cwd=manual.ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout
        self.assertEqual(manual.publisher_readonly_block(), "```sh\n" + expected + "\n```")
        section = self.text.split(
            "## WI-RTOS-05 — Observe existing telemetry without activating it", 1
        )[1].split("## WI-NUC-01", 1)[0]
        for phrase in ["TARGET RESULTS PENDING / NOT_VERIFIED", "without sudo",
                       "401/403 means authorization is required", "at least two advancing signed events",
                       "Recovery tests are not read-only", "does not collect a hosted session token",
                       "B. Tailscale transport", "C. SSH access scope", "D. Pi 1 and Pi 2",
                       "E. Receiver and freshness", "F. Recovery and native qualification"]:
            self.assertIn(phrase, section)
        self.assertIn(expected, section)

    def test_print_styles_keep_short_command_blocks_on_one_page(self):
        self.assertIn("@media print{pre{break-inside:avoid}}",
                      (HERE / "build-operator-manual.py").read_text())

    def test_professional_layout_keeps_document_status_and_portable_navigation(self):
        builder = (HERE / "build-operator-manual.py").read_text()
        for phrase in [
            'class="cover-title"', 'class="cover-meta"', 'class="cover-note"',
            "Controlled procedure · target acceptance not performed",
            "All prerequisites, hold points and stop conditions remain in force",
            "PDF bookmarks and text search", "min-height:8.45in",
            'counter(page) " of " counter(pages)', "pre.long-code{break-inside:auto",
        ]:
            self.assertIn(phrase, builder)
        self.assertNotIn("@import", builder)
        self.assertNotIn("fonts.googleapis.com", builder)

    def test_indented_command_fences_render_as_exact_preformatted_code(self):
        text, _ = manual.render("3. Run only after approval.\n\n   ```sh\n   node tool.mjs --approve\n   ```\n\n4. Retain the report.")
        self.assertIn("<pre><code>node tool.mjs --approve</code></pre>", text)
        self.assertIn('<ol start="3"><li value="3">', text)
        self.assertIn('<ol start="4"><li value="4">', text)
        self.assertNotIn("```", text)

    def test_numbered_and_bullet_lists_keep_distinct_semantics(self):
        text, _ = manual.render("1. First\n2. Second\n- Separate bullet")
        self.assertIn('<ol start="1">', text)
        self.assertIn('<li value="2">Second</li>', text)
        self.assertIn("<ul><li>Separate bullet</li></ul>", text)

    def test_indented_code_preserves_heredoc_content_without_rendering_markup(self):
        text, _ = manual.render("   ```sh\n   cat <<'END'\n     <literal>&\n   END\n   ```")
        self.assertIn("cat &lt;&lt;&#x27;END&#x27;\n  &lt;literal&gt;&amp;\nEND", text)

    @classmethod
    def setUpClass(cls):
        cls.text = manual.assemble()

    def test_refreshed_native_build_preparation_keeps_execution_on_hold(self):
        section = self.text.split(
            "### Refreshed native Mac build preparation — preparation only", 1
        )[1].split("### Future build command", 1)[0]
        for phrase in [
            "HOLD FOR SOURCE REVIEW AND SEPARATE EXECUTION APPROVAL",
            "cc2ccfaf92dbdac5bbeab8ca03c6c30cec03c873",
            'BUILD="$TMP/mac-source-build"',
            "canonical worker C source differs",
            "old\npin",
            "new private Git checkout",
            "single unsigned",
            "no\n   compile-only mode",
            "builder removes\n   its own temporary workspace",
            "Preserve the original build manifest",
            "No worker was\nbuilt, executed, signed, installed or enrolled",
        ]:
            self.assertIn(phrase, section)
        self.assertEqual(len(re.findall(r"^\d\. \*\*", section, re.M)), 6)
        self.assertEqual(section.count("- [ ]"), 4)
        self.assertEqual(section.count("- [x]"), 3)
        for item in [
            "- [x] One compilation and single unsigned self-test explicitly operator-approved at exact destinations.",
            "- [ ] Fresh Mach-O ARM64 worker, original manifest and actual self-test observed.",
            "- [ ] Signing/release evidence reviewed separately; NOT_READY remains explicit.",
        ]:
            self.assertIn(item, section)
        self.assertNotIn("```sh", section.split("#### Refreshed source-only transfer", 1)[0])

    def test_fresh_signed_timing_handoff_preserves_unqualified_and_unapproved_states(self):
        record = json.loads((manual.ROOT / "docs/offline-edition/GP_RTOS_MAC_COMMISSIONING_REQUEST.json").read_text())
        prior = record["observations"]["historicalReceiptInspection"]
        self.assertEqual(prior["hmacTagsInspected"], 12)
        self.assertEqual(prior["publicDemoKeyMatchingTags"], 12)
        self.assertFalse(prior["trustedSignerEstablished"])
        self.assertFalse(prior["eligibleAsFreshSignedTimingEvidence"])
        self.assertFalse(prior["detachedSignaturesInspected"])
        evaluation = record["firstSignedTimingEvaluation"]
        self.assertEqual(evaluation["attemptsAuthorizedByThisRecord"], 0)
        self.assertEqual(evaluation["scope"], "hosted_posix")
        self.assertIsNone(evaluation["inputSha256"])
        self.assertIsNone(evaluation["inputBytes"])
        self.assertFalse(evaluation["historicalReceiptResigningPermitted"])
        self.assertTrue(evaluation["inspectionRequiresSeparateLocalCredentialReadApproval"])
        self.assertEqual(len(evaluation["gateEvidence"]), 10)
        self.assertEqual(len({g["gate"] for g in evaluation["gateEvidence"]}), 10)
        for gate in evaluation["gateEvidence"]:
            self.assertNotIn(gate["status"], ["PASS", "READY", "WITNESSED"])
            self.assertIsNone(gate["evidenceRef"])
        for field in ["localEvidenceCreatedByPreparation", "receiverEvidenceCreatedByPreparation",
                      "hardwareClockAttested", "wcetQualified", "continuousServiceQualified"]:
            self.assertFalse(evaluation[field])
        for phrase in ["not a credential-free inventory command",
                       "First fresh signed timing report", "zero attempts",
                       "not every surrounding local evidence field",
                       "First unresolved prerequisite"]:
            self.assertIn(phrase, self.text)

    def test_workspace_build_safeguards_do_not_claim_mac_or_canonical_acceptance(self):
        record = json.loads((manual.ROOT / "docs/offline-edition/GP_RTOS_MAC_SOURCE_TRANSFER_REVIEW.json").read_text())
        safeguards = record["workspaceBuildSafeguards"]
        for key in ["sourcePromotionApproved", "physicalExecutionApproved",
                    "stagedCanonicalCheckoutContainsTheseChanges",
                    "existingMacCheckoutsModified", "productionReady"]:
            self.assertIs(safeguards[key], False)
        section = self.text.split(
            "#### Canonically admitted self-test safeguards — not installed on the Mac", 1
        )[1].split("#### Configuration-management", 1)[0]
        for phrase in ["not a hard real-time deadline", "16 KiB", "result.json",
                       "incomplete attempt", "termination to remain UNKNOWN",
                       "exactly the executable plus its separate",
                        "physical source staging was separately authorized and operator-reported",
                        "One build and one bounded self-test were separately operator-approved",
                        "execution approval is consumed and no retry is authorized"]:
            self.assertIn(phrase, section)
        current = record["currentCanonicalCandidate"]
        self.assertTrue(safeguards["historicalPreparationOnly"])
        self.assertTrue(current["canonicalSourceAdmissionObserved"])
        self.assertTrue(current["sourceStagingApproved"])
        self.assertEqual(current["sourceStagingConsent"]["approvedCommit"], current["candidateCommit"])
        self.assertFalse(current["sourceStagingConsent"]["runtimeAuthorityGranted"])
        self.assertTrue(current["buildApproved"])
        self.assertTrue(current["workerExecutionApproved"])
        self.assertTrue(current["nativeBuildConsent"]["nativeExecutionReported"])
        self.assertFalse(current["nativeBuildConsent"]["furtherExecutionApproved"])
        for key in ["signingApproved", "installationApproved", "enrollmentApproved",
                    "productionReady", "sourceTransferredByReview"]:
            self.assertIs(current[key], False)
        self.assertEqual(current["candidateCommit"], current["mergeEvidence"]["mergeCommit"])
        self.assertIn("Production acceptance — Mac Hub and existing Pis", section)
        self.assertEqual(safeguards["deadlineSeconds"], 10)
        self.assertEqual(safeguards["outputLimitBytesPerStream"], 16384)

    def test_workspace_supervisor_diagnostics_keep_promotion_and_mac_execution_unapproved(self):
        record = json.loads((manual.ROOT / "docs/offline-edition/GP_RTOS_MAC_SOURCE_TRANSFER_REVIEW.json").read_text())
        prepared = record["workspaceSupervisionDiagnostics"]
        self.assertEqual(prepared["diagnosticsSchema"], "gp.rtos.mac.build-self-test-diagnostics.v1")
        self.assertTrue(prepared["originalSupervisionOutcomeRetained"])
        for key in ["exceptionMessagesCommandsEnvironmentsOrTracebacksRetained", "acceptancePredicateChanged",
                    "sourcePromotionApproved", "newMacStagingApproved", "newBuildApproved",
                    "newWorkerExecutionApproved", "nativeFailureCauseEstablished",
                    "retainedMacEvidenceModified", "existingMacCheckoutModified", "productionReady"]:
            self.assertIs(prepared[key], False)
        section = self.text.split(
            "#### Workspace-only supervisor diagnostics revision — not a Mac repair", 1
        )[1].split("#### Canonically admitted self-test safeguards", 1)[0]
        for phrase in ["not current process", "first/last metadata", "acceptance predicate are unchanged",
                       "Do not overlay the Mac checkout", "does not establish the original"]:
            self.assertIn(phrase, section)
        self.assertIn("test-gp-rtos-build-diagnostics.py",
                      (HERE / "test-native-capability-source.sh").read_text())

    def test_three_levels_and_required_capabilities(self):
        for value in ["# Part I — Installation", "# Part II — Daily",
                      "# Part III — Tool-specific", "I-10.", "WI-RTOS-00", "WI-RTOS-01",
                      "WI-NUC-01", "WI-NUC-02", "WI-PI2-01", "WI-PI2-02", "WI-PI2-03"]:
            self.assertIn(value, self.text)
        self.assertNotRegex(self.text, r"\{\{[A-Z_]+\}\}")
        self.assertEqual(len(re.findall(r"^\| [a-z][a-z-]+ \| \d+ \|", self.text, re.M)), 11)

    def test_shell_syntax_without_executing_commands(self):
        blocks = re.findall(r"^```(?:sh|bash)\n(.*?)^```", self.text, re.M | re.S)
        self.assertGreater(len(blocks), 20)
        for block in blocks:
            result = subprocess.run(["bash", "-n"], input=block, text=True, capture_output=True)
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_source_staging_reused_exactly(self):
        source = (manual.ROOT / manual.INSTALL).read_text()
        stage = re.search(r"^```sh\nGP_SOURCE_ROOT=.*?^```", source, re.M | re.S)[0]
        self.assertEqual(self.text.count(stage), 1)
        self.assertIn("--no-checkout", stage)
        self.assertIn("--detach", stage)

    def test_preservation_plan_is_embedded_and_is_not_execution_authority(self):
        plan = (manual.ROOT / manual.PRESERVATION_PLAN).read_text()
        for value in ["PLAN_PREPARED", "INSTALLATION_NOT_AUTHORIZED",
                      "ccbab141b6e1101fefea2924ebe296e42d53d053",
                      "GuardianPosseHub-isolated-build.v8Lsk5",
                      "Do not chmod/chown", "Do not start a new API",
                      "Code-directory reversal is insufficient",
                      "No listener was", "native RTOS", "SpiderClaw",
                      "Sovereign Pi 1", "existing-Mac appendix"]:
            self.assertIn(value, plan)
        self.assertNotIn("```", plan)  # Plan contains no executable command blocks.
        self.assertIn("## Existing-Mac preservation-first installation and rollback plan", self.text)
        self.assertEqual(self.text.count("## 6. Immediate disposition".replace("##", "###", 1)), 1)
        for digest in [
            "a58a7ae59100f8903fd6ca1247e044149bd5a66f636b93acfd234701fed35075",
            "d1f59154d4fe7a6d3e2d6fb151aab0a6fd4d4e98cb598ad6acdbd494080352bd",
            "1c8f9410138f9e1e0c5e6eb9a8f52f4e40d072fd9ae542b9ea41583076112c41",
            "b4b8ad32905b4b1916302edb7212a09c6719da8ed724cd2375184666b5c15945",
        ]:
            self.assertEqual(plan.count(digest), 1)

    def test_daily_sop_included_not_replaced_by_installation(self):
        for value in ["## 1. Site card", "## 4. Daily system checks", "## 8. End of shift"]:
            self.assertIn(value.replace("##", "####", 1), self.text)
        self.assertIn("Do not run `install.sh`", self.text)

    def test_command_contracts_and_readiness_boundaries(self):
        routes = (manual.ROOT / "artifacts/api-server/src/routes/pentest-pi.ts").read_text()
        for endpoint in ['router.post("/campaigns"', 'router.get("/campaigns/:campaignId"',
                         'router.post("/campaigns/:campaignId/stop"']:
            self.assertIn(endpoint, routes)
        checker = (manual.ROOT / "scripts/offline/check-gp-rtos-mac-native.mjs").read_text()
        self.assertIn('"--inspect"', checker)
        self.assertIn('"--smoke"', checker)
        self.assertIn("not a read-only `--check`", self.text)
        self.assertIn("No production-install command", self.text)
        self.assertIn("mark active execution BLOCKED", self.text)
        self.assertNotIn("nmap -s", self.text)
        self.assertIn('req.body?.reason', routes)
        self.assertIn('GP_APPROVED_CAMPAIGN_STOP_JSON', self.text)
        self.assertNotIn("--data '{}'", self.text)
        gate = (manual.ROOT / "scripts/offline/test-native-capability-source.sh").read_text()
        core = (manual.ROOT / "scripts/offline/production-repository/test-core.sh").read_text()
        self.assertIn("bash scripts/offline/test-native-capability-source.sh", core)
        self.assertIn("test-with-ephemeral-db.sh", gate)
        self.assertIn("test-gp-rtos-mac-service.sh", gate)
        self.assertIn("test-orchestrator-approval-effects.mjs", gate)
        self.assertIn("test-package-gp-rtos-mac-candidate.py", gate)
        self.assertIn("test-sign-gp-rtos-mac-candidate.py", gate)
        self.assertNotRegex(gate, r"install-gp-rtos-mac-service.sh --(?:stage|activate)")

    def test_mac_build_preparation_discloses_unsigned_worker_execution(self):
        section = self.text.split("## WI-RTOS-00", 1)[1].split("## WI-RTOS-01", 1)[0]
        builder = (manual.ROOT / "scripts/offline/build-gp-rtos-mac-candidate.sh").read_text()
        self.assertIn('gp-rtos-build-self-test.py', builder)
        self.assertIn('--source-commit "$REV"', builder)
        self.assertIn("Preparation-only hold before the build", section)
        self.assertIn("not compile-only", section)
        self.assertIn("execution of the newly built unsigned worker once", section)
        self.assertIn("reading HEAD does not approve it", section)
        self.assertIn("not a complete native build checkout", section)
        self.assertIn("Preserve the\noriginal build manifest", section)
        self.assertLess(section.index("**Execution warning:**"),
                        section.index("bash scripts/offline/build-gp-rtos-mac-candidate.sh"))

    def test_pinned_source_transfer_record_and_fail_closed_command(self):
        record = json.loads((manual.ROOT / "docs/offline-edition/GP_RTOS_MAC_SOURCE_TRANSFER_REVIEW.json").read_text())
        pin = record["candidateCommit"]
        self.assertRegex(pin, r"^[0-9a-f]{40}$")
        self.assertEqual(record["status"], "PREPARED_NOT_STAGED")
        self.assertFalse(record["nativeTree"]["truncated"])
        for key in ["sourceStagingApproved", "buildApproved", "workerExecutionApproved",
                    "signingApproved", "installationApproved", "enrollmentApproved", "productionReady"]:
            self.assertIs(record[key], False)
        self.assertEqual(len(record["requiredCheckConclusionsAtReadback"]), 6)
        self.assertEqual(set(record["requiredCheckConclusionsAtReadback"].values()), {"success"})
        block = re.search(r"```sh\n(/bin/bash <<'GP_RTOS_SOURCE_ONLY'\n.*?)```",
                          self.text, re.S)[1]
        self.assertIn('pin="' + pin + '"', block)
        self.assertIn('destination="$HOME/' + record["proposedDestinationUnderHome"] + '"', block)
        self.assertNotIn("build-gp-rtos-mac-candidate.sh --", block)
        # Execute only against a local fake Git and disposable fake source.
        # No network, real clone, maintained source import, build or worker execution.
        fake = r"""#!/bin/bash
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
    [[ "$SCENARIO" != clone_failure ]] || exit 9
    dest="${@: -1}"
    mkdir -p "$dest/scripts/offline" "$dest/native/gp-rtos-harness/service" "$dest/native/vendor/freertos-kernel"
    touch "$dest/scripts/offline/build-gp-rtos-mac-candidate.sh" \
      "$dest/native/gp-rtos-harness/service/gp_rtos_service.c" \
      "$dest/native/gp-rtos-harness/Makefile" "$dest/native/vendor/freertos-kernel/tasks.c"
    [[ "$SCENARIO" != missing_file ]] || rm "$dest/native/gp-rtos-harness/Makefile"
    printf '%s\n' '#!/bin/bash' \
      '[[ "$SCENARIO" != verifier_failure ]] || exit 8' \
      'printf "SOURCE_PIN_VERIFIED %s\n" "$2"' \
      > "$dest/scripts/offline/verify-mac-hub-source-pin.sh" ;;
  rev-parse)
    [[ "$SCENARIO" != during_drift ]] || { printf '%040d\n' 0; exit 0; }
    printf '%s\n' "$FIXTURE_PIN" ;;
  checkout) [[ "$SCENARIO" != checkout_failure ]] ;;
  cat-file) [[ "$SCENARIO" != missing_object ]] ;;
  *) exit 98 ;;
esac
"""
        for scenario in ["success", "occupied", "symlink", "before_drift", "clone_failure",
                         "during_drift", "checkout_failure", "verifier_failure",
                         "missing_file", "missing_object"]:
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory() as work:
                home = Path(work)
                git = home / "fake-git"
                git.write_text(fake)
                git.chmod(0o700)
                destination = home / record["proposedDestinationUnderHome"]
                if scenario == "occupied":
                    destination.mkdir()
                    (destination / "preserve-me").write_text("retained")
                elif scenario == "symlink":
                    destination.symlink_to(home / "absent")
                result = subprocess.run(["/bin/bash"], input=block.replace("/usr/bin/git", str(git)),
                                        text=True, capture_output=True,
                                        env={"HOME": work, "PATH": os.defpath,
                                             "FIXTURE_PIN": pin, "SCENARIO": scenario}, timeout=10)
                if scenario == "success":
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn("SOURCE_ONLY_STAGED_VERIFIED", result.stdout)
                    self.assertIn("SOURCE_PIN_VERIFIED " + pin, result.stdout)
                else:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertNotIn("SOURCE_ONLY_STAGED_VERIFIED", result.stdout)
                if scenario == "occupied":
                    self.assertEqual((destination / "preserve-me").read_text(), "retained")
                if scenario in {"occupied", "symlink"}:
                    self.assertFalse((home / "git-calls").exists())
                if scenario == "before_drift":
                    self.assertEqual((home / "git-calls").read_text(), "ls-remote\n")

    def test_commissioning_is_requirements_only_and_matches_the_runtime_contract(self):
        record = json.loads((manual.ROOT / "docs/offline-edition/GP_RTOS_MAC_COMMISSIONING_REQUEST.json").read_text())
        self.assertEqual(record["schema"], "gp.rtos.mac.commissioning-requirements.v1")
        self.assertNotEqual(record["schema"], "gp.rtos.mac.bridge-config.v1")
        for name in ["installationApproved", "keyCreationApproved", "enrollmentApproved",
                     "executionApproved", "publicationApproved", "productionReady",
                     "runtimeConfigGenerationPermitted", "automaticRetryPermitted"]:
            self.assertIs(record[name], False)
        runtime = (manual.ROOT / "scripts/offline/gp-rtos-mac-hub-bridge.mjs").read_text()
        declared = re.search(r"const CONFIG_FIELDS = \[(.*?)\];", runtime, re.S)[1]
        fields = re.findall(r'"([^"]+)"', declared)
        self.assertEqual(record["configuration"]["requiredRuntimeFields"], fields)
        for section, field in [
            ("release", "nativeWorkerArchive"), ("release", "approvedAppleTeamId"),
            ("binding", "ownerId"), ("binding", "nodeId"), ("binding", "environment"),
            ("binding", "declaredDeadlineMs"),
            ("nativeAuthority", "ownerProjectIssuerQualificationEvidence"),
            ("configuration", "approvedConfigPath"),
            ("configuration", "independentlyApprovedExactFileSha256"),
            ("timingPublication", "signedApprovalFile"),
        ]:
            self.assertIsNone(record[section][field])
        self.assertIs(record["observations"]["globalBridgeAbsenceEstablished"], False)
        self.assertIs(record["nodeCustody"]["privateKeyMaterialPermittedInRecord"], False)
        self.assertIn("## WI-RTOS-04", self.text)
        self.assertIn("Its separate `--stage` mode", self.text)
        self.assertIn("executes the signed candidate's self-test", self.text)
        self.assertIn("No timing measurement, run UUID", self.text)
        self.assertIn("source-only archive already staged", self.text)
        self.assertIn("no commissioning command to run yet", self.text)

    def test_portable_render_and_anchor_integrity(self):
        body, toc = manual.render(self.text)
        ids = re.findall(r' id="([^"]+)"', body)
        self.assertEqual(len(ids), len(set(ids)))
        for _, anchor, _ in toc:
            self.assertIn(f'id="{anchor}"', body)
        for target in re.findall(r'href="#([^"]+)"', body):
            self.assertIn(target, ids + ["manual-top"])
        self.assertNotRegex(body, r'href="(?:FULL_HUB|DAILY_OPERATOR)')

    def test_public_key_inspection_never_creates_missing_state(self):
        code = re.search(r"<<'GP_PUBLIC_KEYS'\n(.*?)\nGP_PUBLIC_KEYS", self.text, re.S)[1]
        with tempfile.TemporaryDirectory() as root:
            missing = Path(root) / "not-created"
            result = subprocess.run(["node", "--input-type=module", "-", str(missing)],
                                    input=code, text=True, capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(missing.exists())
        self.assertNotRegex(code, r"writeFile|mkdir|private-key|execFile")

    def test_public_key_inspection_accepts_binding_and_rejects_tamper(self):
        code = re.search(r"<<'GP_PUBLIC_KEYS'\n(.*?)\nGP_PUBLIC_KEYS", self.text, re.S)[1]
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            root.chmod(0o700)
            fixture = subprocess.run(["node", "--input-type=module", "-"], input="""
import crypto from 'node:crypto';
const {publicKey} = crypto.generateKeyPairSync('ed25519');
const pem = publicKey.export({type:'spki',format:'pem'});
const fingerprint=crypto.createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
console.log(JSON.stringify({pem,fingerprint}));
""", text=True, capture_output=True, check=True)
            key = json.loads(fixture.stdout)
            for role in ["encoder", "decoder"]:
                folder = root / role
                folder.mkdir(mode=0o700)
                state = {"credentialId": role, "nodeId": role}
                request = dict(state, mode=role, fingerprint=key["fingerprint"], publicKeyPem=key["pem"])
                for name, value in [("credential-state.json", json.dumps(state)),
                                    ("enrollment-request.json", json.dumps(request)),
                                    ("public-key.pem", key["pem"])]:
                    target = folder / name
                    target.write_text(value)
                    target.chmod(0o600)
            before = {str(p): p.read_bytes() for p in root.rglob("*") if p.is_file()}
            good = subprocess.run(["node", "--input-type=module", "-", str(root)],
                                  input=code, text=True, capture_output=True)
            self.assertEqual(good.returncode, 0, good.stderr)
            self.assertEqual(len(good.stdout.splitlines()), 2)
            self.assertIn('"privateKeyPossession":"NOT_CHECKED"', good.stdout)
            self.assertEqual(before, {str(p): p.read_bytes() for p in root.rglob("*") if p.is_file()})
            (root / "decoder/enrollment-request.json").write_text("{}")
            bad = subprocess.run(["node", "--input-type=module", "-", str(root)],
                                 input=code, text=True, capture_output=True)
            self.assertNotEqual(bad.returncode, 0)


if __name__ == "__main__":
    unittest.main()
