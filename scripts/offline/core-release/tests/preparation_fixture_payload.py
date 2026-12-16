"""Synthetic handoff metadata for runner tests, never a native execution grant.

The real historical renderer must keep refusing changed procedure bytes. Runner
tests instead create their own private inputs and use native_check=False plus
an injected simulator. No historical package digest is regenerated or accepted.
"""
import render_stage_plan


def fixture_payload(approved=False):
    previous = render_stage_plan.payload(False)
    return {
        "authority": ("APPROVED_SINGLE_CONNECTED_DEPENDENCY_PREPARATION"
                      if approved else "NOT_GRANTED"),
        "precedingPlanObservationSha256": "0" * 64,
        "procedureFiles": {name: value["sha256"]
                           for name, value in previous["files"].items()},
        "pins": previous["pins"],
    }
