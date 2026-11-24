import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("benchmark", Path(__file__).with_name("benchmark-video-quality.py"))
benchmark = importlib.util.module_from_spec(spec)
spec.loader.exec_module(benchmark)


class QualityMatchTests(unittest.TestCase):
    target = {"psnrDb": 40.0, "ssim": 0.99}

    def test_both_inclusive_tolerances(self):
        self.assertTrue(benchmark.matches(self.target, {"psnrDb": 40.25, "ssim": 0.9905}))
        self.assertTrue(benchmark.matches(self.target, {"psnrDb": 39.75, "ssim": 0.9895}))

    def test_either_metric_can_disqualify_even_higher_quality(self):
        for q in ({"psnrDb": 40.251, "ssim": 0.99}, {"psnrDb": 40.0, "ssim": 0.990501},
                  {"psnrDb": 39.749, "ssim": 0.99}, {"psnrDb": 40.0, "ssim": 0.989499},
                  {"psnrDb": float("inf"), "ssim": 1.0}):
            self.assertFalse(benchmark.matches(self.target, q))
        self.assertFalse(benchmark.matches({"psnrDb": 29.9, "ssim": 0.99},
                                           {"psnrDb": 29.9, "ssim": 0.99}))

    def test_no_interpolation_or_failed_trial_match(self):
        attempts = [{"crf": 22, "status": "measured", "quality": {"psnrDb": 40.5, "ssim": 0.99}},
                    {"crf": 23, "status": "measured", "quality": {"psnrDb": 39.5, "ssim": 0.99}},
                    {"crf": 24, "status": "failed", "quality": self.target}]
        self.assertIsNone(benchmark.select(self.target, attempts))

    def test_selection_uses_quality_not_size_or_time(self):
        attempts = [{"crf": 22, "status": "measured", "quality": {"psnrDb": 40.2, "ssim": 0.99},
                     "bytes": 1, "encodeMs": 1},
                    {"crf": 23, "status": "measured", "quality": self.target,
                     "bytes": 999, "encodeMs": 999}]
        self.assertEqual(benchmark.select(self.target, attempts)["crf"], 23)

    def test_fixed_budget(self):
        self.assertEqual(len(benchmark.CRFS), 17)
        self.assertEqual((min(benchmark.CRFS), max(benchmark.CRFS)), (20, 28))
        self.assertEqual(benchmark.REPEATS, 3)

    def run_fake_study(self, root, scores):
        def generate(_graph, _audio, cwd):
            (cwd / "input.mkv").write_bytes(b"synthetic fixture")
        with patch.object(benchmark, "CONTROLS", (("fixture", "generated", False),)), \
             patch.object(benchmark, "PRESETS", ("medium",)), \
             patch.object(benchmark, "CRFS", (23,)), \
             patch.object(benchmark, "generate", side_effect=generate), \
             patch.object(benchmark, "frames", return_value=[]), \
             patch.object(benchmark, "encode", return_value={"bytes": 123, "encodeMs": 4}), \
             patch.object(benchmark, "quality", side_effect=scores):
            return benchmark.study(Path(root))[0]

    def test_unmatched_report_has_no_size_or_time(self):
        with tempfile.TemporaryDirectory() as root:
            row = self.run_fake_study(root, [self.target, {"psnrDb": 38, "ssim": 0.98},
                                             self.target, self.target, self.target])
        self.assertEqual(row["presets"][0]["status"], "unmatched")
        self.assertNotIn("measurements", row["target"])
        self.assertNotIn("summary", row["presets"][0])
        self.assertNotIn("bytes", str(row))
        self.assertNotIn("encodeMs", str(row))

    def test_only_reproduced_matches_receive_measurements(self):
        with tempfile.TemporaryDirectory() as root:
            row = self.run_fake_study(root, [self.target] * 8)
        self.assertEqual(row["presets"][0]["status"], "matched")
        self.assertEqual(len(row["presets"][0]["measurements"]), 3)
        self.assertEqual(len(row["target"]["measurements"]), 3)

    def test_repeat_drift_aborts_instead_of_reporting_match(self):
        with tempfile.TemporaryDirectory() as root:
            with self.assertRaisesRegex(ValueError, "did not reproduce"):
                self.run_fake_study(root, [self.target, self.target, self.target,
                                          {"psnrDb": 39, "ssim": 0.98}])


if __name__ == "__main__":
    unittest.main()
