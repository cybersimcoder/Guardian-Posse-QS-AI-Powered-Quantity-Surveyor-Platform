import base64
import copy
import gzip
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]


def module(name, file):
    spec = importlib.util.spec_from_file_location(name, HERE / file)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


M = module("discovery", "inspect_production_inputs.py")
R = module("discovery_renderer", "render_production_inputs.py")


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name).resolve()
        self.stage = "GuardianPosseHub-isolated-build.fixture"
        self.commit = "a" * 40
        self.source = "gp-review"
        self.node = "GuardianPosse-Node-build-runtime.fixture"
        files = {"package.json": b'{"private":true}',
                 "artifacts/api-server/package.json": b'{"name":"@workspace/api-server"}',
                 "artifacts/api-server/build.ts": b"// test compiler\n",
                 "pnpm-lock.yaml": b"lockfileVersion: '9.0'\n",
                 "pnpm-workspace.yaml": b"packages: []\n"}
        rows = []
        for name, raw in files.items():
            self.put(self.source + "/" + name, raw)
            rows.append({"path": name, "mode": "100644", "bytes": len(raw),
                         "sha256": self.digest(raw)})
        self.put(self.source + "/.git/HEAD", b"ref: refs/heads/master\n")
        self.put(self.source + "/.git/refs/heads/master", (self.commit + "\n").encode())
        inventory = self.encode(rows)
        inventory_pin = self.put(self.stage + "/source-inventory.json", inventory)
        receipt_pin = self.put(self.stage + "/build-receipt.json", self.encode({
            "sourceCommit": self.commit, "status": "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
            "sourceInventorySha256": inventory_pin}))
        self.tool = ".cache/node/corepack/v1/pnpm/10.26.1"
        tool_rows = []
        for name, raw in {"bin/pnpm.cjs": b'throw Error("DO NOT RUN");',
                          "package.json": b'{"name":"pnpm","version":"10.26.1"}'}.items():
            self.put(self.tool + "/" + name, raw)
            tool_rows.append({"path": name, "size": len(raw),
                              "sha256": self.digest(raw), "mode": 0o644})
        node_raw = b"never execute a fixture runtime"
        self.node_policy = {"memberSha256": self.digest(node_raw), "memberSize": len(node_raw)}
        self.put(self.node + "/node", node_raw)
        self.node_receipt = {
            "schema": "gp.mac-hub.private-build-node-qualification.v1",
            "status": "PRIVATE_NODE_AND_STATIC_API_REVIEW_COMPLETED_CLOSURE_REQUIRED",
            "phase": "FINISHED", "receiptWritten": True, "nodeExecuted": True,
            "parserExecuted": True, "syntheticFixturePassed": True,
            "appleSignature": {"strictVerificationPassed": True},
            "executionPolicy": self.node_policy, "privateRuntimeFolder": "~/" + self.node,
        }
        self.put(self.node + "/qualification-receipt.json", self.encode(self.node_receipt))
        self.config = {
            "stageName": self.stage, "nodePolicy": self.node_policy,
            "pnpmReview": {"schema": "gp.pnpm-tool-review.v1", "version": "10.26.1",
                           "entry": "bin/pnpm.cjs", "files": tool_rows},
            "policy": {
                "approval": "OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY",
                "releaseReady": False, "nativeCompatibility": "NOT_QUALIFIED",
                "sourceCommit": self.commit, "sourceInventorySha256": inventory_pin,
                "buildReceiptSha256": receipt_pin, "pnpmVersion": "10.26.1",
                "pnpmEntrySha256": tool_rows[0]["sha256"],
                "sourceFiles": {r["path"]: r["sha256"] for r in rows},
            },
        }

    def tearDown(self):
        self.tmp.cleanup()

    def digest(self, raw):
        return hashlib.sha256(raw).hexdigest()

    def encode(self, value):
        return (json.dumps(value) + "\n").encode()

    def put(self, rel, raw):
        p = self.home / rel
        p.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        p.write_bytes(raw)
        p.chmod(0o600)
        return self.digest(raw)

    def run_review(self):
        return M.inspect(self.home, self.config, native_check=False)

    def test_all_inputs_are_read_only_and_never_qualified(self):
        before = {str(p.relative_to(self.home)): self.digest(p.read_bytes())
                  for p in self.home.rglob("*") if p.is_file()}
        result = self.run_review()
        self.assertEqual(result["status"], "STATIC_INPUT_DISCOVERY_COMPLETED_FULL_PRODUCER_PLAN_NOT_RUN")
        self.assertEqual(result["blockers"], [])
        self.assertEqual(result["sourceCandidates"][0]["fileCountVerified"], 5)
        self.assertEqual(result["sourceCandidates"][0]["gitCleanliness"], "NOT_CHECKED")
        self.assertFalse(result["releaseReady"])
        self.assertFalse(result["nodeExecuted"])
        self.assertFalse(result["gitExecuted"])
        self.assertFalse(result["packageManagerExecuted"])
        self.assertEqual(before, {str(p.relative_to(self.home)): self.digest(p.read_bytes())
                                 for p in self.home.rglob("*") if p.is_file()})

    def test_modified_source_is_not_reported_as_matching(self):
        self.put(self.source + "/package.json", b"changed")
        result = self.run_review()
        self.assertIn("MATCHING_ORIGINAL_CHECKOUT_NOT_FOUND_OR_NOT_VERIFIED", result["blockers"])
        self.assertEqual(result["sourceCandidates"][0]["reason"], "INPUT_HASH_MISMATCH")
        self.assertTrue(result["nodeCandidates"][0]["status"].startswith("APPROVED_NODE_BYTES"))

    def test_wrong_head_is_not_a_source_candidate(self):
        self.put(self.source + "/.git/HEAD", ("b" * 40 + "\n").encode())
        self.assertEqual(self.run_review()["sourceCandidates"], [])

    def test_packed_head_is_read_without_git(self):
        (self.home / self.source / ".git/refs/heads/master").unlink()
        self.put(self.source + "/.git/packed-refs", (self.commit + " refs/heads/master\n").encode())
        self.assertEqual(self.run_review()["blockers"], [])

    def test_known_working_hub_is_not_scanned(self):
        (self.home / self.source).rename(self.home / "GuardianPosseHub")
        self.assertEqual(self.run_review()["sourceCandidates"], [])

    def test_nested_review_checkout_is_located(self):
        parent = self.home / "gp-private"
        parent.mkdir(mode=0o700)
        (self.home / self.source).rename(parent / "source")
        result = self.run_review()
        self.assertEqual(result["sourceCandidates"][0]["source"], "~/gp-private/source")

    def test_node_receipt_failure_does_not_hide_tool(self):
        self.node_receipt["parserExecuted"] = False
        self.put(self.node + "/qualification-receipt.json", self.encode(self.node_receipt))
        result = self.run_review()
        self.assertIn("QUALIFIED_PRIVATE_NODE_INPUT_NOT_VERIFIED", result["blockers"])
        self.assertTrue(result["pnpmCandidates"][0]["status"].startswith("REVIEWED_FULL_VENDOR_BYTES"))

    def test_node_binary_tamper(self):
        self.put(self.node + "/node", b"changed")
        self.assertEqual(self.run_review()["nodeCandidates"][0]["reason"], "INPUT_HASH_MISMATCH")

    def test_node_folder_link_is_not_followed(self):
        p = self.home / self.node
        moved = self.home / "moved"
        p.rename(moved)
        p.symlink_to(moved, target_is_directory=True)
        self.assertEqual(self.run_review()["nodeCandidates"][0]["reason"], "UNSAFE_DIRECTORY")

    def test_extra_tool_file_is_refused(self):
        self.put(self.tool + "/unexpected", b"DO NOT READ")
        self.assertEqual(self.run_review()["pnpmCandidates"][0]["reason"], "EXTRA_OR_LINKED_TOOL_FILE")

    def test_corepack_marker_is_not_read(self):
        self.put(self.tool + "/.corepack", b"metadata")
        real_open = os.open
        with patch.object(M.os, "open", wraps=real_open) as opened:
            result = self.run_review()
        self.assertFalse(any(str(c.args[0]).endswith("/.corepack") for c in opened.call_args_list))
        self.assertTrue(result["pnpmCandidates"][0]["corepackMarkerPresent"])
        self.assertFalse(result["pnpmCandidates"][0]["corepackMarkerRead"])
        self.assertTrue(result["pnpmCandidates"][0]["requiresSeparatePrivateToolCopy"])

    def test_missing_tool_file_is_refused(self):
        (self.home / self.tool / "package.json").unlink()
        self.assertEqual(self.run_review()["pnpmCandidates"][0]["reason"], "TOOL_FILE_MISSING")

    def test_linked_tool_file_is_refused(self):
        p = self.home / self.tool / "package.json"
        p.unlink()
        p.symlink_to(self.home / self.source / "package.json")
        self.assertIn(self.run_review()["pnpmCandidates"][0]["reason"],
                      ("UNSAFE_TOOL_MEMBER", "EXTRA_OR_LINKED_TOOL_FILE"))

    def test_linked_cache_ancestor_is_refused_before_tool_enumeration(self):
        cache = self.home / ".cache"
        moved = self.home / "cache-moved"
        cache.rename(moved)
        cache.symlink_to(moved, target_is_directory=True)
        self.assertEqual(self.run_review()["pnpmCandidates"][0]["reason"], "UNSAFE_DIRECTORY")

    def test_changed_vendor_bytes_are_refused(self):
        self.put(self.tool + "/bin/pnpm.cjs", b"changed")
        self.assertEqual(self.run_review()["pnpmCandidates"][0]["reason"], "INPUT_HASH_MISMATCH")

    def test_multiple_matching_sources_are_not_silently_selected(self):
        import shutil
        shutil.copytree(self.home / self.source, self.home / "gp-other")
        result = self.run_review()
        self.assertEqual(len(result["sourceCandidates"]), 2)
        self.assertIn("MULTIPLE_MATCHING_CHECKOUTS_REQUIRE_EXPLICIT_SELECTION", result["blockers"])

    def test_build_receipt_tamper_stops_before_discovery(self):
        self.put(self.stage + "/build-receipt.json", b"{}")
        result = self.run_review()
        self.assertEqual(result["status"], "INPUT_DISCOVERY_STOPPED")
        self.assertEqual(result["reason"], "INPUT_HASH_MISMATCH")
        self.assertEqual(result["sourceCandidates"], [])

    def test_unapproved_policy_stops(self):
        self.config["policy"]["approval"] = "NOT_GRANTED"
        self.assertEqual(self.run_review()["reason"], "EXACT_APPROVED_POLICY_REQUIRED")

    def test_rendered_command_binds_exact_code_and_approved_documents(self):
        text = R.command()
        literal = re.search(r"base64.b64decode\((\(.*?\)), validate=True", text, re.S)[1]
        import ast
        value = json.loads(gzip.decompress(base64.b64decode(ast.literal_eval(literal), validate=True)))
        self.assertEqual(value["source"], (HERE / "inspect_production_inputs.py").read_text())
        self.assertEqual(len(value["config"]["pnpmReview"]["files"]), 1068)
        self.assertEqual(value["config"]["policy"]["approval"],
                         "OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY")
        self.assertIn("/usr/bin/python3 -I -B", text)
        self.assertLess(max(map(len, text.splitlines())), 256)
        compile(value["source"], "<input-discovery>", "exec")
        self.assertIn("Copy command", R.render())

    def test_native_host_gate_has_no_bypass_in_handoff(self):
        if platform_system() != "Darwin":
            result = M.inspect(self.home, self.config)
            self.assertEqual(result["reason"], "NON_ROOT_ARM64_MAC_REQUIRED")


def platform_system():
    return __import__("platform").system()
