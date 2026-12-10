#!/usr/bin/env python3
"""Read-only source/assembly contracts; never provisions keys or invokes a native service."""
import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("operator_manual", ROOT / "scripts/offline/build-operator-manual.py")
MANUAL = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MANUAL)


class AuditSigningProcedure(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.procedure = (ROOT / MANUAL.AUDIT_SIGNING).read_text()

    def test_single_manual_embeds_all_numbered_steps(self):
        assembled = MANUAL.assemble()
        self.assertNotIn("{{AUDIT_SIGNING_QUALIFICATION}}", assembled)
        self.assertIn("GP-WI-AUDIT-001", assembled)
        for number in range(1, 13):
            self.assertIn(f"#### {number}. ", assembled)
        self.assertIn("NOT EXECUTED ON INSTALLED HARDWARE", assembled)

    def test_key_contract_matches_supported_source(self):
        authority = (ROOT / "artifacts/api-server/src/lib/auditKeyAuthority.ts").read_text()
        ring = (ROOT / "artifacts/api-server/src/lib/auditKeyRing.ts").read_text()
        aur = (ROOT / "artifacts/api-server/src/services/auditTrailReceipt.ts").read_text()
        for setting in ["AUDIT_SIGNING_KEY", "AUDIT_SIGNING_KEY_ID", "AUDIT_SIGNING_KEY_RING"]:
            self.assertIn(setting, ring)
            self.assertIn(setting, self.procedure)
        self.assertIn('process.env.AUDIT_HMAC_ALG ?? "sha384"', authority)
        self.assertIn("defaults to `sha384`", self.procedure)
        core = (ROOT / "lib/governance-documents/aur-integrity.mjs").read_text()
        self.assertIn("currentKey.length < 32", core)
        self.assertIn("COMPLIANCE_RECEIPT_KEY", self.procedure)
        self.assertIn('createHmac("sha256"', core)
        self.assertIn("64 hexadecimal", self.procedure)

    def test_verification_and_retrieval_are_not_conflated(self):
        routes = (ROOT / "artifacts/api-server/src/routes/audit.ts").read_text()
        aur_routes = (ROOT / "artifacts/api-server/src/routes/audittrail.ts").read_text()
        self.assertIn('router.get("/admin/audit/:id/verify"', routes)
        self.assertIn('router.get("/admin/audit/chain/:stream/verify"', routes)
        self.assertIn('req.headers["x-admin-key"]', routes)
        self.assertIn("X-Admin-Key", self.procedure)
        self.assertIn("getAurChain(100)", aur_routes)
        self.assertIn("Not** a cryptographic AUR verifier", self.procedure)
        self.assertIn("COMPLIANCE_RECEIPT_KEY_RING", self.procedure)
        self.assertIn("verify-aur.mjs", self.procedure)
        self.assertIn("never a successful partial export", self.procedure)

    def test_history_and_native_authority_stay_closed(self):
        for boundary in [
            "setting a key today cannot authenticate yesterday's unsigned",
            "switch accounts", "reenroll devices", "separate release work",
            "separately approved native SOP", "active Pi 2 scanning",
            "one calendar year", "No automatic purge",
            "independently", "isolated",
        ]:
            self.assertIn(boundary, self.procedure)
        self.assertIn("Never reuse Hub audit/AUR material", self.procedure)
        self.assertIn("never include it in a customer bundle", self.procedure)


if __name__ == "__main__":
    unittest.main()
