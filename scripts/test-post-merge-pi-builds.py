#!/usr/bin/env python3
"""Guard post-merge Pi build ordering without building or touching services."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class PostMergePiBuilds(unittest.TestCase):
    @staticmethod
    def full_qualification_source():
        source = (ROOT / "scripts/post-merge.sh").read_text()
        # The lightweight default path exits before the native release checks.
        return source.split("\nfi\n", 1)[1]

    def test_required_builds_precede_inventory_and_endpoint_guard(self):
        source = self.full_qualification_source()
        lines = [line.strip() for line in source.splitlines()
                 if line.strip() and not line.lstrip().startswith("#")]
        required = [
            "pnpm install --frozen-lockfile",
            "pnpm run typecheck:libs",
            "pnpm --fail-if-no-match --filter @workspace/api-server run enclave:sbom",
            "pnpm --fail-if-no-match --filter @guardian-posse/nucleus-sdk run build",
            "BASE_PATH=/ai-governance-evidence/ pnpm --fail-if-no-match --filter @workspace/ai-governance-evidence run build",
            "BASE_PATH=/ pnpm --filter @workspace/guardian-qs run build",
            "BASE_PATH=/guardianposse-grid/ PORT=8081 pnpm --filter @workspace/guardianposse-grid run build",
            "pnpm --fail-if-no-match --filter @workspace/api-server run build",
            "pnpm run sovereign:integrity",
            "pnpm run sovereign:integrity:check",
            "bash scripts/check-pi-bundle-freshness.sh",
        ]
        positions = []
        for command in required:
            self.assertEqual(lines.count(command), 1, command)
            positions.append(lines.index(command))
        self.assertEqual(positions, sorted(positions))

    def test_guard_runs_before_dependency_or_database_work(self):
        source = self.full_qualification_source()
        guard = source.index("python3 scripts/test-post-merge-pi-builds.py")
        for command in ["pnpm install --frozen-lockfile", "pnpm --filter db push-force"]:
            self.assertLess(guard, source.index(command))


if __name__ == "__main__":
    unittest.main()
