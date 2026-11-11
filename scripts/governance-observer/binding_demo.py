"""One-shot ephemeral fixture demonstration. No real inputs or output files."""
import argparse
import hashlib
import json
from pathlib import Path
import tempfile

from binding_fixtures import FixtureSigners
from binding_model import BindingModel


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fixture-only", action="store_true", required=True)
    parser.parse_args()
    signers = FixtureSigners()
    model = None
    try:
        with tempfile.TemporaryDirectory(prefix="gp_binding_fixture_") as folder:
            path = Path(folder) / "fixture.sqlite3"
            model = BindingModel(path, signers.registry, fixture_only=True)
            now = 100000
            challenge = model.issue("fixture-owner-a", now)
            binding_id = challenge["bindingId"]
            model.consume(binding_id, signers.approvals(challenge), now + 1)
            body = model.event_body(binding_id, hashlib.sha256(b"synthetic-result").hexdigest(), now + 2)
            accepted = model.admit(signers.envelope(body), now + 2)
            model.close()
            model = BindingModel(path, signers.registry, fixture_only=True)
            recovered = model.report(binding_id)
            try:
                model.admit({"body": {"schema": "GP-PI-RECEIPT-v1"}, "signature": "fixture-not-a-real-signature"}, now + 2)
            except ValueError as error:
                legacy_rejection = str(error)
            else:
                raise ValueError("LEGACY_WAS_NOT_REJECTED")
            revocation = model.revocation_body(binding_id, now + 3)
            model.revoke(binding_id, signers.approvals(revocation, device=False), now + 3)
            try:
                model.admit(signers.envelope(body), now + 4)
            except ValueError as error:
                revoked_rejection = str(error)
            else:
                raise ValueError("REVOCATION_WAS_NOT_ENFORCED")
            old = model.report(binding_id)
            second = model.issue("fixture-owner-b", now + 4)
            new = model.consume(second["bindingId"], signers.approvals(second), now + 5)
            print(json.dumps({
                "schema": "gp-observer-binding-fixture-demo-v1", "syntheticOnly": True,
                "operationalStatus": "NOT_QUALIFIED", "restartRecovered": accepted == recovered,
                "legacyRejection": legacy_rejection, "revokedAdmissionRejection": revoked_rejection,
                "retainedPriorEpoch": old, "newSyntheticEpoch": new,
            }, indent=2))
    finally:
        if model:
            model.close()
        signers.close()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("Synthetic binding demonstration failed; no input or key material logged.")
