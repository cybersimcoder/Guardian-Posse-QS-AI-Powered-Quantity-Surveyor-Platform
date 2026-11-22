"""Negative controls for the review-only design; no cloud access."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "check-regional-deployment-plan.py"
SPEC = importlib.util.spec_from_file_location("regional_plan", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class RegionalPlanTests(unittest.TestCase):
    def setUp(self):
        self.plan = json.loads(MODULE.PLAN.read_text())
        self.actual = MODULE.registry(MODULE.ROOT)

    def reject(self, change):
        plan = copy.deepcopy(self.plan)
        change(plan)
        with self.assertRaises(ValueError):
            MODULE.validate(plan, self.actual)

    def test_current_registry_matches(self):
        MODULE.validate(self.plan, self.actual)
        self.assertEqual(sum(a["kind"] == "web" for a in self.actual.values()), 10)
        self.assertEqual(sum(a["kind"] == "api" for a in self.actual.values()), 1)

    def test_wrong_project_and_region(self):
        for key, value in (("projectId", "cpwe-ai-pcaas"), ("proposedRegion", "europe-west1")):
            with self.subTest(key=key):
                self.reject(lambda p: p.update({key: value}))

    def test_each_execution_permission_stays_false(self):
        for key in self.plan["authorization"]:
            with self.subTest(permission=key):
                self.reject(lambda p: p["authorization"].update({key: True}))

    def test_missing_permission_fails_closed(self):
        self.reject(lambda p: p["authorization"].pop("migrateData"))

    def test_inventory_cannot_be_assumed_empty_or_approved(self):
        for value in ("EMPTY", "APPROVED"):
            self.reject(lambda p: p["inventory"].update(status=value))
        self.reject(lambda p: p["inventory"].update(requiredBeforeImplementation=False))

    def test_receiver_and_source_boundaries(self):
        self.reject(lambda p: p["excludedReceiver"].update(changesAllowed=True))
        self.reject(lambda p: p["source"].update(branch="main"))
        self.reject(lambda p: p["source"].update(admittedCommit="unqualified"))

    def test_current_data_cannot_be_reused(self):
        for key in ("candidateUsesExistingDatabase", "candidateUsesExistingBuckets",
                    "regulatedDataTransferAuthorized"):
            self.reject(lambda p: p["data"].update({key: True}))

    def test_missing_extra_duplicate_and_wrong_path_artifacts(self):
        self.reject(lambda p: p["artifacts"].pop())
        self.reject(lambda p: p["artifacts"].append({
            "directory": "autospec", "kind": "web",
            "path": "/autospec/", "publicDir": "artifacts/autospec/dist/public",
        }))
        self.reject(lambda p: p["artifacts"].append(p["artifacts"][0].copy()))
        self.reject(lambda p: p["artifacts"][1].update(path="/"))
        self.reject(lambda p: p["artifacts"][0].update(publicDir="dist"))

    def test_api_prefix_and_direct_ingress(self):
        self.reject(lambda p: p["routing"].update(preserveApiPrefix=False))
        self.reject(lambda p: p["routing"].update(unknownApiReturnsSpa=True))
        self.reject(lambda p: p["routing"].update(directInternetRunAppIngress=True))

    def test_secret_values_latest_and_signing_are_forbidden(self):
        self.reject(lambda p: p["secrets"].update(valuesIncluded=True))
        self.reject(lambda p: p["secrets"].update(versionPolicy="latest"))
        self.reject(lambda p: p["secrets"].update(runtimeReleaseSigningKeysAllowed=True))

    def test_no_resource_adoption_or_out_of_region_dependency(self):
        self.reject(lambda p: p["proposedDependencies"][0].update(name="old-bartrbarn"))
        self.reject(lambda p: p["proposedDependencies"][0].update(region="us-east1"))
        self.reject(lambda p: p["proposedServices"][0].update(ingress="all"))


if __name__ == "__main__":
    unittest.main()
