"""WI-SIGN-18: exact existing-stage read-only review; no subprocesses or writes."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import sys
import time

from inspect_mac_node_candidate import identity
from mac_node_compatibility import parse_compatibility
import mac_node_readonly_inputs as inputs

DIRECTORY = "GuardianPosse-Node-signature-review.hsg6gr4z"
NODE_HASH = "ff9365ccf73e95b7ac69867418124973addde63043650c0db96bd6a722c53cd8"
NODE_SIZE = 113024160
RECEIPT_HASH = "5f9d0978b2fb68aa6d314c37a13a73a9a7806eb7be8defbcc312c80ebde33abf"
PRIOR_PAYLOAD = "69a883f3364e617e07699863b2a6b4aaf45c7ac6d65ac102afba00ac63e795b2"
ARCHIVE_HASH = "e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d"


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        inputs.require(key not in result, "DUPLICATE_RECEIPT_JSON_KEY")
        result[key] = value
    return result


def validate_receipt(data):
    value = json.loads(data, object_pairs_hook=unique_object)
    inputs.require(isinstance(value, dict) and
                   value.get("schema") == "gp.mac-hub.node-only-signature-inspection.v1",
                   "UNEXPECTED_RECEIPT_SCHEMA")
    inputs.require(value.get("status") ==
                   "NODE_STAGED_AS_DATA_SIGNATURE_CHECKED_NOT_EXECUTION_QUALIFIED"
                   and value.get("phase") == "OBSERVATION_FINISHED", "RECEIPT_PHASE_NOT_FINISHED")
    inputs.require(value.get("stageDirectory") == "~/" + DIRECTORY and
                   value.get("reviewProcedurePayloadSha256") == PRIOR_PAYLOAD and
                   value.get("observedArchiveSha256") == ARCHIVE_HASH, "RECEIPT_BINDING_MISMATCH")
    for key in ("nodeExecuted", "parserExecuted", "executableBitsActivated",
                "candidateApprovedForExecution", "releaseReady", "signingPerformed"):
        inputs.require(value.get(key) is False, "UNEXPECTED_RECEIPT_AUTHORITY_OR_EXECUTION")
    for key in ("stageCreated", "nodeFileComplete", "evidenceReceiptWritten"):
        inputs.require(value.get(key) is True, "INCOMPLETE_STAGE_RECEIPT")
    node = value.get("stagedNode", {})
    inputs.require(node.get("sha256") == NODE_HASH and node.get("size") == NODE_SIZE
                   and node.get("mode") == "0600" and node.get("executeBitsPresent") is False,
                   "RECEIPT_NODE_BINDING_MISMATCH")
    signature = value.get("appleSignature", {})
    inputs.require(signature.get("strictVerificationPassed") is True and
                   type(signature.get("verifyExitCode")) is int and signature["verifyExitCode"] == 0,
                   "PRIOR_STRICT_SIGNATURE_CHECK_NOT_ESTABLISHED")
    return value


def publisher_finding(source_review):
    inputs.require(isinstance(source_review, dict) and source_review.get("schema") ==
                   "gp.mac-hub.node-publisher-source-review.v1", "INVALID_PUBLISHER_SOURCE_REVIEW")
    inputs.require(source_review.get("status") == "UNRESOLVED" and
                   source_review.get("expectedPublisherIdentityPinned") is False and
                   source_review.get("expectedTeamIdentifier") is None and
                   source_review.get("additionalSignatureCheckJustified") is False,
                   "UNREVIEWED_PUBLISHER_POLICY_CHANGE")
    encoded = json.dumps(source_review, sort_keys=True).encode()
    inputs.require(len(encoded) <= 16 * 1024, "PUBLISHER_SOURCE_REVIEW_BOUND")
    return {
        "status": "UNRESOLVED", "publisherApproved": False,
        "expectedPublisherIdentityPinned": False,
        "additionalSignatureToolInvoked": False,
        "reason": "NO_INDEPENDENT_IDENTITY_PIN_ESTABLISHED_IN_REVIEWED_SOURCES",
        "sourceReviewSha256": hashlib.sha256(encoded).hexdigest(),
        "sourceReview": source_review,
    }


def review(payload_pin, source_review):
    result = {
        "schema": "gp.mac-hub.node-read-only-qualification.v1",
        "status": "STOPPED_NODE_READ_ONLY_REVIEW", "phase": "HOST_AND_HANDOFF",
        "reviewProcedurePayloadSha256": payload_pin,
        "pythonVersion": list(sys.version_info[:3]), "pythonImplementation": sys.implementation.name,
        "stageDirectory": "~/" + DIRECTORY, "expectedNodeSha256": NODE_HASH,
        "expectedNodeSize": NODE_SIZE, "expectedReceiptSha256": RECEIPT_HASH,
        "nodeExecuted": False, "parserExecuted": False, "filesWrittenByThisProcedure": False,
        "filesExtracted": False, "archiveRead": False, "stageCreated": False,
        "networkRequestedByThisProcedure": False, "subprocessInvoked": False,
        "signatureToolInvoked": False, "executableBitsActivated": False,
        "permissionsChanged": False, "pathOrSelectorChanged": False, "signingPerformed": False,
        "keychainCredentialProbePerformed": False, "trustOrQuarantineChanged": False,
        "dependenciesInstalled": False, "servicesChanged": False, "retainedBuildRead": False,
        "appStageRead": False, "installedLsoaRead": False,
        "candidateApprovedForExecution": False, "releaseReady": False,
        "writeScope": "NO_APPLICATION_FILES_WRITTEN",
        "limitations": [
            "pinned receipt is an unsigned historical record, not independent native attestation",
            "publisher identity remains unresolved; no new signature predicate or check is justified",
            "prior strict signature verification is historical, not a fresh signature check",
            "dependency declarations do not establish resolved targets, transitive closure or startup",
            "no Gatekeeper, notarization, runtime version, parser or app/PKG acceptance",
            "trusted idle host assumed; no hostile-filesystem or OS-wide zero-write attestation",
        ],
    }
    try:
        inputs.require(platform.system() == "Darwin" and platform.machine() == "arm64"
                       and os.getuid() != 0, "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        inputs.require(isinstance(payload_pin, str) and re.fullmatch(r"[a-f0-9]{64}", payload_pin),
                       "INVALID_HANDOFF_PAYLOAD_PIN")
        deadline, uid = time.monotonic() + 120, os.getuid()
        result["phase"] = "PUBLISHER_SOURCE_REVIEW"
        result["publisherIdentity"] = publisher_finding(source_review)
        stage = Path.home() / DIRECTORY
        target, receipt = stage / "node", stage / "inspection-receipt.json"
        result["phase"] = "PINNED_EXISTING_RECEIPT"
        raw, receipt_details, receipt_metadata = inputs.read_regular(
            receipt, uid=uid, mode=0o600, limit=64 * 1024, owners={0, uid},
            deadline=deadline, pin=RECEIPT_HASH, capture_limit=64 * 1024, stage=stage)
        prior = validate_receipt(raw)
        result["receipt"] = dict(receipt_details, custody="PINNED_UNSIGNED_LOCAL_RECORD")
        result["priorStrictSignatureCheck"] = {
            "source": "PINNED_WI_SIGN_17_RECEIPT", "freshCheckPerformed": False,
            "strictVerificationPassed": True, "verifyExitCode": 0,
            "observedTeamIdentifier": prior["appleSignature"].get("teamIdentifier"),
            "observedAuthorities": prior["appleSignature"].get("authorities", []),
            "publisherApprovedByThisReview": False,
        }
        result["phase"] = "PINNED_EXISTING_NODE"
        data, node_details, node_metadata = inputs.read_regular(
            target, uid=uid, mode=0o600, limit=NODE_SIZE, owners={0, uid},
            deadline=deadline, pin=NODE_HASH, expected_size=NODE_SIZE, stage=stage)
        result["node"] = dict(node_details, mode="0600", executeBitsPresent=False)
        result["phase"] = "MACH_O_COMPATIBILITY_METADATA"
        result["binaryMetadata"] = parse_compatibility(data, NODE_SIZE)
        result["phase"] = "HOST_OS_METADATA"
        host, host_metadata = inputs.read_system_version(deadline)
        result["hostOS"] = host
        minimum = result["binaryMetadata"]["minimumMacOS"]
        compatible = None if minimum is None else tuple(host["productVersion"]) >= tuple(minimum)
        result["minimumOSVersionGate"] = {
            "status": "UNRESOLVED" if compatible is None else "MET" if compatible else "NOT_MET",
            "hostMeetsDeclaredMinimum": compatible, "runtimeQualified": False}
        result["phase"] = "FINAL_INPUT_RECHECK"
        # Rehash both existing inputs, not merely their metadata.
        _, final_node, final_node_metadata = inputs.read_regular(
            target, uid=uid, mode=0o600, limit=NODE_SIZE, owners={0, uid},
            deadline=deadline, pin=NODE_HASH, expected_size=NODE_SIZE, capture_limit=0, stage=stage)
        _, final_receipt, final_receipt_metadata = inputs.read_regular(
            receipt, uid=uid, mode=0o600, limit=64 * 1024, owners={0, uid},
            deadline=deadline, pin=RECEIPT_HASH, capture_limit=0, stage=stage)
        inputs.require(node_details == final_node and receipt_details == final_receipt and
                       node_metadata == final_node_metadata and receipt_metadata == final_receipt_metadata,
                       "READ_ONLY_INPUTS_CHANGED")
        inputs.require(all(identity(path.lstat()) == expected for path, expected in host_metadata.items()),
                       "HOST_OS_METADATA_CHANGED")
        result["inputRechecksPassed"] = True
        result["status"] = "READ_ONLY_REVIEW_FINISHED_WITH_UNRESOLVED_GATES"
        result["phase"] = "OBSERVATION_FINISHED"
    except Exception as error:
        result["reason"] = str(error) if isinstance(error, inputs.Refusal) else "READ_ONLY_REVIEW_FAILED"
    return result
