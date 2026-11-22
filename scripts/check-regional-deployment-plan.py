#!/usr/bin/env python3
"""Offline review-contract check. Never calls GCP or executes deployment."""
import json
from pathlib import Path
import tomllib

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "docs/deployment-design/guardian-platform-regional.plan.json"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def registry(root):
    result = {}
    for path in sorted((root / "artifacts").glob("*/.replit-artifact/artifact.toml")):
        config = tomllib.loads(path.read_text())
        require(config["kind"] in ("web", "api"), f"Unscoped artifact kind: {path}")
        directory = path.parents[1].name
        production = config["services"][0]["production"]
        result[directory] = {
            "directory": directory,
            "kind": config["kind"],
            "path": config["previewPath"],
            "publicDir": production.get("publicDir"),
        }
        if config["kind"] == "web":
            require(
                config["services"][0]["env"]["BASE_PATH"] == config["previewPath"],
                f"Registry base path drift: {directory}",
            )
    require(bool(result), "Artifact registry is empty")
    return result


def validate(plan, actual):
    require(plan["schemaVersion"] == 1, "Unknown plan schema")
    require(plan["kind"] == "review-only-deployment-design", "Plan must be review-only")
    require(plan["status"] == "PREPARED_NOT_APPROVED", "No approval may be inferred")
    require(plan["projectId"] == "creatorvault-467515", "Wrong platform project")
    require(plan["proposedRegion"] == "us-central1", "Wrong proposed region")
    require(plan["inventory"]["status"] == "UNKNOWN_PENDING_OWNER_REVIEW",
            "Inventory gate must remain pending in this review package")
    require(plan["inventory"]["requiredBeforeImplementation"] is True,
            "Inventory review must precede implementation")
    expected_permissions = {
        "linkBilling", "enableApis", "changeIam", "provisionResources",
        "uploadImagesOrSecrets", "migrateData", "accessExistingDataFromCandidate",
        "publishOrDeploy", "changeDns", "alterReceiver",
    }
    require(set(plan["authorization"]) == expected_permissions,
            "Authorization scope missing or unrecognized")
    require(all(value is False for value in plan["authorization"].values()),
            "Execution is not authorized")
    require(plan["excludedReceiver"] == {
        "projectId": "cpwe-ai-pcaas",
        "domain": "gpcybersecurity.com",
        "changesAllowed": False,
    }, "Receiver exclusion changed")
    require(plan["source"] == {
        "repository": "cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform",
        "branch": "master", "admittedCommit": None,
    }, "Source admission must remain canonical and unqualified")
    require(plan["data"] == {
        "existingCustody": "UNCHANGED",
        "candidateDataset": "SYNTHETIC_ONLY_AFTER_SEPARATE_APPROVAL",
        "candidateUsesExistingDatabase": False,
        "candidateUsesExistingBuckets": False,
        "regulatedDataTransferAuthorized": False,
    }, "Data custody boundary changed")
    entries = plan["artifacts"]
    require(len({entry["directory"] for entry in entries}) == len(entries),
            "Duplicate artifact")
    require(len({entry["path"] for entry in entries}) == len(entries),
            "Duplicate browser route")
    require({entry["directory"]: entry for entry in entries} == actual,
            "Plan artifact inventory differs from artifact.toml registry")
    require(plan["routing"] == {
        "hostname": None, "apiPaths": ["/api", "/api/*"],
        "preserveApiPrefix": True, "unknownApiReturnsSpa": False,
        "webFallback": "artifact-local-index", "directInternetRunAppIngress": False,
    }, "Routing safety contract changed")
    require(plan["secrets"] == {
        "valuesIncluded": False,
        "versionPolicy": "pinned-numeric-after-approval",
        "referencePattern": "projects/creatorvault-467515/secrets/<approved-name>/versions/<number>",
        "runtimeReleaseSigningKeysAllowed": False,
    }, "Secret reference boundary changed")
    require(len(plan["proposedServices"]) == 2, "Unexpected proposed services")
    for service in plan["proposedServices"]:
        require(service["name"] in ("gp-platform-web", "gp-platform-api"),
                "Unexpected service name")
        require(service["region"] == "us-central1", "Nonregional service")
        require(service["ingress"] == "internal-and-cloud-load-balancing",
                "Direct ingress must remain restricted")
    for dependency in plan["proposedDependencies"]:
        require(dependency["region"] == "us-central1", "Nonregional dependency")
        require(dependency["name"] is None, "Resource names need inventory review")
    require(len(plan["implementationBlockers"]) >= 8, "Missing implementation gates")


if __name__ == "__main__":
    try:
        inventory = registry(ROOT)
        validate(json.loads(PLAN.read_text()), inventory)
    except (ValueError, KeyError, TypeError, OSError) as error:
        raise SystemExit(f"Regional design contract failed: {error}")
    print(f"Review-only design contract passed: {len(inventory)} artifacts; "
          "inventory pending; no execution authorized. No cloud calls performed.")
