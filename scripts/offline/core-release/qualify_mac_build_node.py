"""WI-SIGN-24: approved exact-release private runtime and retained static review."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import tempfile
import time

import mac_node_readonly_inputs as inputs
from mac_node_compatibility import parse_compatibility
from mac_node_execution_tools import parse, run_bounded
from mac_node_signature_tools import inspect_signature
from review_mac_node_qualification import (
    DIRECTORY, NODE_HASH, NODE_SIZE, RECEIPT_HASH, validate_receipt)

POLICY = {
    "schema": "gp.mac-hub.node-build-execution-policy.v1",
    "authority": "OPERATOR_APPROVED_EXACT_OFFICIAL_SIGNED_RELEASE",
    "release": "v22.23.5",
    "archive": "node-v22.23.5-darwin-arm64.tar.gz",
    "archiveSha256": "e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d",
    "signedManifestSha256": "fa48c3ebf4d3246b12090c0a5e0de342b65c7a035737d5fc7d24d6af8c60b884",
    "verifiedPlaintextManifestSha256": "ac0ca4f1c611a9550597878656e393c13dde62aba301b2a13f55ca72fafe0534",
    "releasePrimaryFingerprint": "5BE8A3F6C8A5C01D106C0AD820B1A390B168D356",
    "manifestVerificationScope": "PRIOR_REVIEW_WORKSPACE_GPGV_NOT_REPEATED_ON_MAC",
    "member": "node-v22.23.5-darwin-arm64/bin/node",
    "memberSha256": NODE_HASH,
    "memberSize": NODE_SIZE,
    "appleStrictSignatureRequired": True,
    "independentAppleTeamReference": "UNRESOLVED_NOT_USED_AS_AUTHORITY",
    "scope": "FRESH_PRIVATE_RUNTIME_VERSION_AND_PINNED_PARSER_STATIC_REVIEW_ONLY",
    "releaseReady": False,
}
POLICY_SHA256 = hashlib.sha256(json.dumps(POLICY, sort_keys=True).encode()).hexdigest()


def write_new(path, data, mode=0o600):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, mode)
    with os.fdopen(fd, "wb") as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


def synthetic_request(assets):
    code = ("import fs from 'node:fs';\n"
            "const x = `${import('fixture-pkg')}`;\n"
            "const r = /require\\('not-a-package'\\)/;\n"
            "throw new Error('MUST_NEVER_EXECUTE');\n")
    return {
        "parserSource": assets["parserSource"], "parserSha256": assets["parserSha256"],
        "parserVersion": assets["parserVersion"], "requiredPlatform": "darwin",
        "requiredArchitecture": "arm64",
        "files": [{"path": "artifacts/api-server/dist/synthetic.mjs", "code": code,
                   "sha256": hashlib.sha256(code.encode()).hexdigest()}]}


def check_synthetic(value, request):
    inputs.require(value.get("schema") == "gp.mac-hub.ast-parser-result.v1" and
                   value.get("nodeVersion") == "22.23.5" and
                   value.get("platform") == "darwin" and value.get("architecture") == "arm64" and
                   value.get("parserVersion") == "8.16.0", "SYNTHETIC_RUNTIME_MISMATCH")
    files = value.get("files", [])
    inputs.require(len(files) == 1 and files[0].get("status") == "AST_PARSED" and
                   files[0].get("path") == request["files"][0]["path"] and
                   files[0].get("sha256") == request["files"][0]["sha256"],
                   "SYNTHETIC_COVERAGE_MISMATCH")
    facts = {(f["kind"], f["specifier"], f["builtin"]) for f in files[0]["imports"]}
    inputs.require(facts == {("import-statement", "node:fs", True),
                             ("dynamic-import", "fixture-pkg", False)} and
                   files[0].get("templateExpressionsParsed") == 1 and
                   files[0].get("regexLiteralsParsed") == 1, "SYNTHETIC_FACT_MISMATCH")


def qualify(payload_pin, policy, assets, expected, folder):
    result = {
        "schema": "gp.mac-hub.private-build-node-qualification.v1",
        "status": "STOPPED_PRIVATE_BUILD_NODE_QUALIFICATION",
        "phase": "HOST_AND_APPROVED_POLICY", "reviewProcedurePayloadSha256": payload_pin,
        "nodeExecutionAttempted": False, "nodeExecuted": False, "parserExecuted": False,
        "invocationsAttempted": [], "releaseReady": False, "installed": False,
        "signingPerformed": False, "keychainAccessed": False, "servicesChanged": False,
        "applicationCodeExecuted": False, "dependenciesInstalled": False,
        "networkRequestedByThisProcedure": False, "globalToolsChanged": False,
        "retainedInputsModified": False, "workingHubModified": False,
        "runtimeDependencyClosure": "NOT_ESTABLISHED", "published": False,
        "limitations": [
            "operator-approved policy and prior PGP verification are not independent Mac attestation",
            "Apple Team reference remains unresolved; it is not this policy's authority",
            "native startup and static imports do not qualify the complete application closure",
            "sanitized child environment and process bounds are not an OS/network sandbox",
            "idle trusted host assumed; observed-drift checks do not defeat a malicious same-user process",
            "no Application/Installer signing, notarization, installation or production acceptance",
        ]}
    stage = None
    try:
        inputs.require(platform.system() == "Darwin" and platform.machine() == "arm64" and
                       os.getuid() != 0, "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        inputs.require(re.fullmatch(r"[a-f0-9]{64}", payload_pin) and
                       hashlib.sha256(json.dumps(policy, sort_keys=True).encode()).hexdigest() ==
                       POLICY_SHA256,
                       "UNAPPROVED_NODE_EXECUTION_POLICY")
        from mac_api_ast_tools import validate_assets
        validate_assets(assets)
        result["executionPolicy"] = policy
        result["executionPolicySha256"] = POLICY_SHA256
        uid, home, deadline = os.getuid(), Path.home(), time.monotonic() + 120
        original = home / DIRECTORY
        result["phase"] = "EXACT_RETAINED_NODE_AND_RECEIPT"
        receipt, _, receipt_meta = inputs.read_regular(
            original / "inspection-receipt.json", uid=uid, mode=0o600, limit=65536,
            owners={0, uid}, deadline=deadline, pin=RECEIPT_HASH, capture_limit=65536, stage=original)
        validate_receipt(receipt)
        data, _, node_meta = inputs.read_regular(
            original / "node", uid=uid, mode=0o600, limit=NODE_SIZE, expected_size=NODE_SIZE,
            owners={0, uid}, deadline=deadline, pin=NODE_HASH, capture_limit=NODE_SIZE, stage=original)
        metadata = parse_compatibility(data, NODE_SIZE)
        host, _ = inputs.read_system_version(deadline)
        inputs.require(metadata["minimumMacOS"] is not None and
                       tuple(host["productVersion"]) >= tuple(metadata["minimumMacOS"]) and
                       metadata["allDeclaredLibrariesUseAppleSystemPrefixes"] and
                       not metadata["declaredRpaths"], "NODE_NATIVE_METADATA_NOT_ACCEPTABLE")
        result["nativeMetadata"] = metadata
        result["hostOS"] = host
        result["phase"] = "FRESH_PRIVATE_RUNTIME"
        # The source read above validates the home ancestry; never alter the original.
        stage = Path(tempfile.mkdtemp(prefix="GuardianPosse-Node-build-runtime.", dir=str(home)))
        result["privateRuntimeFolder"] = "~/" + stage.name
        node = stage / "node"
        write_new(node, data)
        del data
        result["phase"] = "FRESH_APPLE_SIGNATURE_VALIDITY"
        signature = inspect_signature(node, stage)
        result["appleSignature"] = signature
        inputs.require(signature.get("strictVerificationPassed") is True and
                       signature.get("displayExitCode") == 0 and
                       signature.get("signatureKind") == "IDENTITY_BEARING_NOT_PUBLISHER_APPROVED",
                       "FRESH_APPLE_SIGNATURE_REQUIRED")
        # This is the fresh copy only. The historical 0600 source is never chmod'ed.
        os.chmod(node, 0o700, follow_symlinks=False)

        def select():
            inputs.read_regular(
                node, uid=uid, mode=0o700, limit=NODE_SIZE, expected_size=NODE_SIZE,
                owners={0, uid}, deadline=time.monotonic() + 90, pin=NODE_HASH,
                capture_limit=0, stage=stage)
            return node

        result["phase"] = "EXACT_NODE_STARTUP"
        result["nodeExecutionAttempted"] = True
        result["nodeExecuted"] = None  # Execution may occur even if collection fails.
        result["invocationsAttempted"].append("NODE_VERSION")
        version = run_bounded(select(), ["--version"], timeout=20)
        result["nodeExecuted"] = True
        inputs.require(version == b"v22.23.5\n", "NODE_VERSION_MISMATCH")

        def parser_run(target, driver, request):
            inputs.require(target == select() and driver == assets["driverSource"],
                           "PARSER_EXECUTION_OUTSIDE_SCOPE")
            return parse(target, driver, request)

        result["phase"] = "PINNED_SYNTHETIC_PARSER"
        result["parserExecuted"] = None
        result["invocationsAttempted"].append("SYNTHETIC_ACORN_FIXTURE")
        request = synthetic_request(assets)
        check_synthetic(parser_run(node, assets["driverSource"], request), request)
        result["parserExecuted"] = True
        result["syntheticFixturePassed"] = True
        result["phase"] = "RETAINED_API_STATIC_REVIEW"
        from review_mac_api_ast import inspect
        result["invocationsAttempted"].append("RETAINED_API_AST")
        result["retainedApiReview"] = inspect(
            home / folder, expected, folder, assets, run=parser_run, node_selector=select)
        inputs.require(result["retainedApiReview"].get("runtime", {}).get("nodeVersion") == "22.23.5",
                       "RETAINED_PARSER_VERSION_MISMATCH")
        result["phase"] = "FINAL_EXACT_INPUT_RECHECK"
        select()
        for path, bound, pin, mode_before in (
                (original / "node", NODE_SIZE, NODE_HASH, node_meta),
                (original / "inspection-receipt.json", 65536, RECEIPT_HASH, receipt_meta)):
            _, _, current = inputs.read_regular(
                path, uid=uid, mode=0o600, limit=bound, owners={0, uid},
                deadline=time.monotonic() + 90, pin=pin, capture_limit=0, stage=original)
            # Our new sibling changes the home directory's mtime. Preserve exact
            # identities of the historical stage and leaves, not that own-write mtime.
            inputs.require(all(current[p] == mode_before[p] for p in (path, original)),
                           "RETAINED_INPUT_CHANGED")
        result["status"] = ("PRIVATE_NODE_AND_STATIC_API_REVIEW_COMPLETED_CLOSURE_REQUIRED"
                            if result["retainedApiReview"]["parseFailedFileCount"] == 0 else
                            "PRIVATE_NODE_QUALIFIED_API_PARSE_FAILURES_REQUIRE_REVIEW")
        result["phase"] = "FINISHED"
    except Exception as error:
        result["reason"] = str(error) if isinstance(error, inputs.Refusal) else "PRIVATE_QUALIFICATION_FAILED"
    if stage is not None:
        try:
            result["receiptWritten"] = True
            write_new(stage / "qualification-receipt.json", json.dumps(result, sort_keys=True).encode())
        except Exception:
            result["receiptWritten"] = False
            result["status"] = "STOPPED_PRIVATE_BUILD_NODE_QUALIFICATION"
            result["reason"] = "RECEIPT_WRITE_FAILED_PRESERVE_STAGE"
    return result
