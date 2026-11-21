import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from jacob_cmmc_applicability import SOURCE_IDS, prepare_applicability

ROOT = Path(__file__).resolve().parents[2]


class ApplicabilityTests(unittest.TestCase):
    def setUp(self):
        self.work = tempfile.TemporaryDirectory()
        self.addCleanup(self.work.cleanup)
        self.directory = Path(self.work.name)
        self.manifest = json.loads((ROOT / "docs/lsoa/cmmc-applicability-review.json").read_text())
        for source in self.manifest["sources"]:
            # Synthetic source snippets test structure and integrity, not real-law accuracy.
            relation = next(r for r in self.manifest["relationships"] if r["sourceId"] == source["id"])
            data = ("SYNTHETIC FIXTURE\n" + relation["supportingExcerpt"] + "\n").encode()
            source["sha256"] = hashlib.sha256(data).hexdigest()
            (self.directory / source["file"]).write_bytes(data)

    def test_complete_review_still_has_no_contract_determination_or_model_score(self):
        output = prepare_applicability(self.manifest, self.directory)
        self.assertEqual({s["id"] for s in output["sources"]}, SOURCE_IDS)
        self.assertEqual(output["contractApplicability"], "NOT_ESTABLISHED")
        self.assertIsNone(output["ownerAdmission"])
        self.assertIsNone(output["expertReview"])
        self.assertIsNone(output["actualLocalModelResults"])

    def test_changed_source_and_fabricated_quote_fail(self):
        file = self.directory / self.manifest["sources"][0]["file"]
        file.write_text("Changed bytes")
        with self.assertRaisesRegex(ValueError, "byte drift"):
            prepare_applicability(self.manifest, self.directory)
        # A checksum update alone cannot turn an absent quotation into support.
        self.manifest["sources"][0]["sha256"] = hashlib.sha256(file.read_bytes()).hexdigest()
        with self.assertRaisesRegex(ValueError, "invented excerpt"):
            prepare_applicability(self.manifest, self.directory)

    def test_locator_source_duplicates_context_and_false_admission_fail(self):
        mutations = [
            lambda m: m["relationships"][0].update(sourceId="unavailable-source"),
            lambda m: m["sources"].append(m["sources"][0]),
            lambda m: m["relationships"][0].update(contextRequired=[]),
            lambda m: m["relationships"][0].update(requirementIds=["3.1.1"]),
            lambda m: m["sources"][0].update(url="https://www.acquisition.gov.attacker.test/far"),
            lambda m: m.update(ownerAdmission={"approved": True}),
        ]
        for mutate in mutations:
            manifest = copy.deepcopy(self.manifest)
            mutate(manifest)
            with self.subTest(mutation=mutate):
                with self.assertRaises(ValueError):
                    prepare_applicability(manifest, self.directory)
